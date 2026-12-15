// Dinner Decisions: Easy Mode, server side. ("plus" in the code and the
// database; Easy Mode is the name families see.)
//
// The page talks to Firestore directly for everything else. These functions
// exist for what a phone must not do itself: decide who has Easy Mode, and
// talk to the grocery stores with keys the page must not hold. One more thing
// only a server can do: tell a phone that is not looking that everyone has
// voted (votesChanged, at the end of "the beta" below).
//
// A store the list can be sent to comes from a provider. Each provider
// answers the same three questions (which stores are near a ZIP code, which
// products match a list item at a store, and how the list reaches the cart)
// and keeps its own rules:
//
//   kroger   the Kroger family of chains, each shown under its own name.
//            Which chains are offered is one list (CHAINS_OFFERED in
//            kroger.js: Kroger, Harris Teeter and Food 4 Less). The
//            shopper signs in to their store account once, and the server
//            adds the products to their cart. Kroger does not allow keeping
//            what a shopper searched for or added, so nothing is remembered
//            from week to week and only the chosen store's id is stored.
//   walmart  the list opens as a Walmart cart link. Chosen products are
//            remembered. Switched off until Walmart's product search works.
//
// STORE_PROVIDERS says which are on. Adding a retailer is a new provider
// here; the page's store sheet does not change.
//
// Every function checks that the caller's phone is a member of the family it
// names, as the security rules do, and that the family has Easy Mode. Store
// calls are counted per family per day, and Kroger's also across the whole
// app, so nobody can run through the shared allowance.

import crypto from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { onDocumentDeleted, onDocumentWritten } from "firebase-functions/v2/firestore";
import { setGlobalOptions, logger } from "firebase-functions/v2";
import { defineSecret, defineString } from "firebase-functions/params";
import { walmartClient, DEFAULT_BASE as WALMART_DEFAULT_BASE } from "./walmart.js";
import { krogerClient, KROGER_CALLS, searchTerm, cartUrl, pkce, KrogerError, KROGER_FAMILY, DEFAULT_BASE as KROGER_DEFAULT_BASE } from "./kroger.js";
import { seal, open } from "./tokenbox.js";
import { fetchPage, parseRecipe, RecipeError } from "./recipe.js";
import { everyoneVoted, currentWeek, newWeek, tokenOk, allVotedMessage, pushMessage, deadToken, MAX_PEOPLE } from "./notify.js";
import { shoppingList, productList, ListError } from "./lists.js";
import { onMessagePublished } from "firebase-functions/v2/pubsub";
import { GoogleAuth } from "google-auth-library";
import { stripeClient, playClient, verifyWebhook, planFromStripe, planFromPlay, tokenKey, BillingError, INTERVALS } from "./billing.js";

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: "us-central1", maxInstances: 5 });

// Every callable needs the App Check pass the page gets from reCAPTCHA
// Enterprise, so only the real app can spend store calls. The emulator has
// no reCAPTCHA, so tests run without it.
const CALL = { enforceAppCheck: process.env.FUNCTIONS_EMULATOR !== "true" };

const WALMART_CONSUMER_ID = defineSecret("WALMART_CONSUMER_ID");
const WALMART_PRIVATE_KEY = defineSecret("WALMART_PRIVATE_KEY");
const WALMART_KEY_VERSION = defineString("WALMART_KEY_VERSION", { default: "1" });
const WALMART_BASE = defineString("WALMART_BASE", { default: WALMART_DEFAULT_BASE });
// Emulator only (functions/.env.local): lets Import a recipe read the tests'
// pretend recipe site on 127.0.0.1, which the live server never does.
const RECIPE_LOCAL = defineString("RECIPE_LOCAL", { default: "0" });

const KROGER_CLIENT_ID = defineSecret("KROGER_CLIENT_ID");
const KROGER_CLIENT_SECRET = defineSecret("KROGER_CLIENT_SECRET");
// Locks each family's store tokens (tokenbox.js). 32 random bytes in base64.
const KROGER_TOKEN_KEY = defineSecret("KROGER_TOKEN_KEY");
const KROGER_BASE = defineString("KROGER_BASE", { default: KROGER_DEFAULT_BASE });
// Where Kroger sends a shopper back after sign-in. It must be listed on the
// Kroger developer app, character for character. Firebase Hosting hands this
// path to storeCallback (firebase.json).
const KROGER_REDIRECT = defineString("KROGER_REDIRECT", { default: "https://dinnerdecisions.app/store/kroger/callback" });
const APP_URL = defineString("APP_URL", { default: "https://dinnerdecisions.app/" });
const STORE_PROVIDERS = defineString("STORE_PROVIDERS", { default: "kroger" });
// Where a notification goes: "fcm" is Firebase Cloud Messaging, to real
// phones. The emulator has no phones to reach, so tests and the local demo
// set "log", which writes down what would have been sent (config/pushLog).
const PUSH_SINK = defineString("PUSH_SINK", { default: "fcm" });

// Paying for Easy Mode (billing.js). The two prices are Stripe's ids for
// $2.99 a month and $24.99 a year; while they are empty, subscribing is
// closed and says so. TRIAL_DAYS is the free week, given once per family.
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");
const STRIPE_BASE = defineString("STRIPE_BASE", { default: "https://api.stripe.com" });
// The API version every call is made under. Managed Payments (Stripe as the
// seller, handling sales tax) needs 2026-04-22.dahlia or later.
const STRIPE_VERSION = defineString("STRIPE_VERSION", { default: "2026-04-22.dahlia" });
const MANAGED_PAYMENTS = defineString("MANAGED_PAYMENTS", { default: "true" });
const STRIPE_PRICE_MONTH = defineString("STRIPE_PRICE_MONTH", { default: "" });
const STRIPE_PRICE_YEAR = defineString("STRIPE_PRICE_YEAR", { default: "" });
const TRIAL_DAYS = defineString("TRIAL_DAYS", { default: "7" });
// Google Play: the subscription's product id in Play Console, and the
// Pub/Sub topic Play's notifications are sent to.
const PLAY_BASE = defineString("PLAY_BASE", { default: "https://androidpublisher.googleapis.com" });
const PLAY_PRODUCT = defineString("PLAY_PRODUCT", { default: "easy_mode" });
const PLAY_PACKAGE = "app.dinnerdecisions";
const PLAY_TOPIC = "play-billing";

const STORE_SECRETS = [WALMART_CONSUMER_ID, WALMART_PRIVATE_KEY, KROGER_CLIENT_ID, KROGER_CLIENT_SECRET, KROGER_TOKEN_KEY];
const KROGER_SECRETS = [KROGER_CLIENT_ID, KROGER_CLIENT_SECRET, KROGER_TOKEN_KEY];

const BETA_CAP = 10;            // families, unless config/plusBeta says otherwise
const PLUS = ["beta", "active"];

// Calls one family may make in a day.
const FAMILY_DAILY = {
  walmart: 300,        // Walmart lookups
  krogerProducts: 300, // product searches
  krogerStores: 240,   // Kroger store calls (two per lookup): ZIP lookups, and a store's details each time it is shown, matched at or sent to
  krogerCart: 20,      // lists sent to a cart
  krogerSignIn: 15,    // sign-ins started
  walmartLists: 0,     // no limit: lists matched to Walmart, one per cart screen (tallied only)
  recipe: 40           // recipe pages read for Import a recipe
};
// Kroger allows the whole app 10,000 product calls, 1,600 store calls and
// 5,000 cart calls a day. The app stops a little short of each, with a plain
// "try again tomorrow", rather than run into Kroger's refusal. What is
// counted is Kroger's own calls (kroger.js, KROGER_CALLS): a store lookup is
// two, because it also asks for the list of chains.
const KROGER_DAILY = { products: 9000, locations: 1400, cart: 4500 };
const SIGN_IN_MINUTES = 10;

const today = () => new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function member(req) {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const hid = String((req.data && req.data.hid) || "");
  if (!/^[A-Za-z0-9]{1,40}$/.test(hid)) throw new HttpsError("invalid-argument", "No family given.");
  const m = await db.doc(`households/${hid}/members/${req.auth.uid}`).get();
  if (!m.exists) throw new HttpsError("permission-denied", "This phone is not in that family.");
  return hid;
}

async function hasPlus(hid) {
  const p = await db.doc(`households/${hid}/billing/plan`).get();
  return p.exists && PLUS.includes(p.get("status"));
}

async function plus(hid) {
  if (!(await hasPlus(hid))) throw new HttpsError("failed-precondition", "Easy Mode is not on for this family.");
}

// Counts n calls of one kind against the family's daily allowance, and for
// Kroger against the whole app's (shared names which), or refuses. The
// family's document also keeps, across the day's reset, a running total of
// each kind and the last day it happened (totals, last): that is how the
// morning count tells a family that uses Walmart from one that only joined.
async function spend(hid, kind, n, shared) {
  if (!n) return;
  const mine = db.doc(`households/${hid}/private/usage`);
  const all = shared ? db.doc("config/krogerUsage") : null;
  await db.runTransaction(async (tx) => {
    const [a, b] = await Promise.all([tx.get(mine), all ? tx.get(all) : null]);
    const day = today();
    const prev = a.exists ? a.data() : {};
    const d = prev.day === day ? prev : { totals: prev.totals || {}, last: prev.last || {} };
    const used = Number(d[kind]) || 0;
    const limit = FAMILY_DAILY[kind];
    if (limit && used + n > limit) {
      throw new HttpsError("resource-exhausted", kind === "walmart"
        ? "That is a lot of Walmart lookups for one day. Try again tomorrow."
        : kind === "recipe"
          ? "That is a lot of recipes for one day. Try again tomorrow."
          : "That is a lot of store lookups for one day. Try again tomorrow.");
    }
    if (all) {
      const g = b.exists && b.get("day") === day ? b.data() : {};
      const total = Number(g[shared]) || 0;
      if (total + n > KROGER_DAILY[shared]) {
        logger.warn("kroger daily allowance reached", { shared, total });
        throw new HttpsError("resource-exhausted", "Dinner Decisions has reached today's limit with this store. Try again tomorrow.");
      }
      tx.set(all, { ...g, day, [shared]: total + n });
    }
    const totals = { ...(d.totals || {}), [kind]: (Number(d.totals && d.totals[kind]) || 0) + n };
    const last = { ...(d.last || {}), [kind]: day };
    tx.set(mine, { ...d, day, [kind]: used + n, totals, last });
  });
}

function enabled() {
  return STORE_PROVIDERS.value().split(",").map((s) => s.trim()).filter((p) => p === "kroger" || p === "walmart");
}

function walmart() {
  return walmartClient({
    base: WALMART_BASE.value(),
    consumerId: WALMART_CONSUMER_ID.value(),
    keyVersion: WALMART_KEY_VERSION.value(),
    privateKey: WALMART_PRIVATE_KEY.value()
  });
}

// One client per running instance, so the app's own Kroger token is fetched
// once and reused until it runs out.
let krogerKept = null;
function kroger() {
  const made = [KROGER_BASE.value(), KROGER_CLIENT_ID.value(), KROGER_CLIENT_SECRET.value()].join("\n");
  if (!krogerKept || krogerKept.made !== made) {
    krogerKept = { made, client: krogerClient({ base: KROGER_BASE.value(), clientId: KROGER_CLIENT_ID.value().trim(), clientSecret: KROGER_CLIENT_SECRET.value().trim() }) };
  }
  return krogerKept.client;
}

function unavailable(e, who) {
  // "detail", not "message": the logger keeps "message" for its own line.
  logger.warn("store call failed", { who, status: e && e.status, code: e && e.code, detail: String(e && e.message).slice(0, 300) });
  return new HttpsError("unavailable", who === "walmart"
    ? "Walmart is not answering right now. Try again in a minute."
    : "The store is not answering right now. Try again in a minute.");
}

/* ---------------- the beta ---------------- */

// A family turns the beta on from Manage. Spots are limited; config/plusBeta
// holds the cap and which families have one. Once subscribing opens
// (config/billing), no family joins the beta any more: Easy Mode is paid for.
export const joinPlusBeta = onCall(CALL, async (req) => {
  const hid = await member(req);
  const planRef = db.doc(`households/${hid}/billing/plan`);
  const cfgRef = db.doc("config/plusBeta");
  const billingCfgRef = db.doc("config/billing");
  return db.runTransaction(async (tx) => {
    const [plan, cfg, billingCfg] = await Promise.all([tx.get(planRef), tx.get(cfgRef), tx.get(billingCfgRef)]);
    if (plan.exists && PLUS.includes(plan.get("status"))) return { status: plan.get("status") };
    if (billingCfg.exists && billingCfg.get("open") === true) {
      throw new HttpsError("failed-precondition", "The free beta has ended. Subscribe to Easy Mode in Manage.");
    }
    const c = cfg.exists ? cfg.data() : {};
    const cap = Number.isInteger(c.cap) ? c.cap : BETA_CAP;
    const hids = Array.isArray(c.hids) ? c.hids : [];
    if (!hids.includes(hid) && hids.length >= cap) {
      throw new HttpsError("resource-exhausted", "The beta is full right now.");
    }
    tx.set(cfgRef, { cap, hids: hids.includes(hid) ? hids : hids.concat(hid) }, { merge: true });
    tx.set(planRef, { status: "beta", since: new Date().toISOString() });
    return { status: "beta" };
  });
});

// Leaving keeps the stores the family picked, and signs it out of every
// store account: Dinner Decisions holds a shopper's tokens only while it
// uses them. The sign-out comes first: a phone sees the family as out of
// Easy Mode the moment its spot is freed, and no token may outlast that.
export const leavePlusBeta = onCall(CALL, async (req) => {
  const hid = await member(req);
  // A family that pays leaves by cancelling, which keeps what it paid for to
  // the end of the period.
  const plan = await db.doc(`households/${hid}/billing/plan`).get();
  if (plan.exists && plan.get("status") === "active") {
    throw new HttpsError("failed-precondition", "Easy Mode is paid for. Cancel it under Manage Subscription instead.");
  }
  await signOutAll(hid);
  await freeSpot(hid);
  return { status: "off" };
});

async function freeSpot(hid) {
  const planRef = db.doc(`households/${hid}/billing/plan`);
  const cfgRef = db.doc("config/plusBeta");
  await db.runTransaction(async (tx) => {
    const [plan, cfg] = await Promise.all([tx.get(planRef), tx.get(cfgRef)]);
    if (cfg.exists && Array.isArray(cfg.get("hids"))) {
      tx.update(cfgRef, { hids: cfg.get("hids").filter((h) => h !== hid) });
    }
    if (plan.exists && plan.get("status") === "beta") tx.delete(planRef);
  });
}

// Subscribing opens (config/billing { open: true }): the free beta ends.
// Each beta family leaves it as if it had pressed Leave Easy Mode, signed
// out of its store accounts (no store sign-in is kept for a family without
// Easy Mode), keeping the stores it picked. It has not had its free week, so
// subscribing gives it one. A family that already pays is not in the list.
export const billingOpened = onDocumentWritten("config/billing", async (event) => {
  const was = event.data.before.exists && event.data.before.get("open") === true;
  const now = event.data.after.exists && event.data.after.get("open") === true;
  if (was || !now) return;
  const cfg = await db.doc("config/plusBeta").get();
  const hids = cfg.exists && Array.isArray(cfg.get("hids")) ? cfg.get("hids").filter(validHid) : [];
  for (const hid of hids) {
    try {
      await signOutAll(hid);
      await freeSpot(hid);
    } catch (e) {
      logger.error("beta family not moved off the beta", { hid, detail: String(e && e.message) });
    }
  }
  logger.info("free beta ended", { families: hids.length });
});

// A deleted family gives its beta spot back, and its server-only records go
// with it. The page deletes everything a phone can see.
export const familyDeleted = onDocumentDeleted({ document: "households/{hid}", secrets: [STRIPE_SECRET_KEY] }, async (event) => {
  const hid = event.params.hid;
  // A deleted family stops paying: its subscription ends now.
  await endSubscription(hid);
  await signOutAll(hid);
  await freeSpot(hid);
  await trialDoc(hid).delete();
  await testerDoc(hid).delete();
  await db.doc(`households/${hid}/private/usage`).delete();
  // Its phones' notification addresses, which no phone can list.
  const addresses = await db.collection(`households/${hid}/notify`).get();
  await Promise.all(addresses.docs.map((d) => d.ref.delete()));
  await db.doc(`households/${hid}/private/notify`).delete();
});

/* ---------------- paying for Easy Mode ---------------- */

// A family pays on the website or from the iPhone app with Stripe, or from
// the Android app with Google Play (billing.js). Either way the server
// writes billing/plan from what the payment service says, never from what a
// phone says. Kept where no phone can read it (private/billing): the
// family's Stripe customer and subscription, or its Play purchase token.
// billingCustomers/<customer> and playPurchases/<token hash> say which
// family a payment belongs to.
//
// A family gets one free week, ever, whichever way it subscribes:
// billing/trial says it has had it. Every phone in the family reads it, so
// the page can say so and the Android app can ask Google Play for the plan
// without the free week; Stripe's checkout is decided here.

const billingRef = (hid) => db.doc(`households/${hid}/private/billing`);
const planDoc = (hid) => db.doc(`households/${hid}/billing/plan`);
const trialDoc = (hid) => db.doc(`households/${hid}/billing/trial`);
// A test family may subscribe before subscribing opens for everyone. Only
// the owner writes the flag (admin/billing.mjs); a phone can only read it.
const testerDoc = (hid) => db.doc(`households/${hid}/billing/tester`);
async function subscribingOpen(hid) {
  const cfg = await db.doc("config/billing").get();
  if (cfg.exists && cfg.get("open") === true) return true;
  const t = await testerDoc(hid).get();
  return t.exists && t.get("on") === true;
}

async function freeWeekUsed(hid) {
  return (await trialDoc(hid).get()).exists;
}

// The first subscription a family starts, by any route, uses its free week,
// whether or not that subscription had one.
async function useFreeWeek(hid, source, playKey) {
  const rec = { used: true, source, at: new Date().toISOString() };
  if (playKey) rec.playKey = playKey;
  await trialDoc(hid).create(rec).catch((e) => {
    if (e.code !== 6) throw e; // ALREADY_EXISTS: had it before
  });
}
const validHid = (hid) => /^[A-Za-z0-9]{1,40}$/.test(String(hid || ""));

function stripe() {
  return stripeClient({ base: STRIPE_BASE.value(), key: STRIPE_SECRET_KEY.value().trim(), version: STRIPE_VERSION.value().trim() });
}
const stripePrices = () => ({ month: STRIPE_PRICE_MONTH.value().trim(), year: STRIPE_PRICE_YEAR.value().trim() });

// The server's own Google identity, with access to the app in Play Console.
// The tests' pretend Play needs no real token.
let playAuth = null;
function play() {
  const base = PLAY_BASE.value();
  return playClient({
    base,
    packageName: PLAY_PACKAGE,
    token: async () => {
      if (/^http:\/\/127\.0\.0\.1[:/]/.test(base)) return "test";
      playAuth = playAuth || new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/androidpublisher"] });
      return playAuth.getAccessToken();
    }
  });
}

function billingDown(e, who) {
  logger.warn("billing call failed", { who, status: e && e.status, code: e && e.code, detail: String(e && e.message).slice(0, 300) });
  return new HttpsError("unavailable", who === "play"
    ? "Google Play is not answering right now. Try again in a minute."
    : "Payments are not answering right now. Try again in a minute.");
}

// Writes the family's plan from what the payment service says now. With no
// plan, Easy Mode ends, but only if it came from the same service: a Stripe
// subscription ending does not end one paid through Google Play. Ending it
// signs the family out of its store accounts, as leaving the beta does.
async function setPlan(hid, plan, source) {
  const ref = planDoc(hid);
  if (plan) {
    await ref.set({ ...plan, updatedAt: new Date().toISOString() });
    // A beta family that starts paying gives its free spot back.
    await db.runTransaction(async (tx) => {
      const cfgRef = db.doc("config/plusBeta");
      const cfg = await tx.get(cfgRef);
      const hids = cfg.exists && Array.isArray(cfg.get("hids")) ? cfg.get("hids") : [];
      if (hids.includes(hid)) tx.update(cfgRef, { hids: hids.filter((h) => h !== hid) });
    });
    return;
  }
  const was = await ref.get();
  if (was.exists && was.get("status") === "active" && was.get("source") === source) {
    await signOutAll(hid);
    await ref.delete();
  }
}

// Opens Stripe's checkout page for this family: the month or the year, with
// the free week if the family has not had one. Only one checkout page is
// open per family at a time: making a new one closes the last, so nobody
// can pay twice from two tabs.
export const billingCheckout = onCall({ ...CALL, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const hid = await member(req);
  const interval = String((req.data && req.data.interval) || "");
  if (!INTERVALS.includes(interval)) throw new HttpsError("invalid-argument", "Pick monthly or yearly.");
  const price = stripePrices()[interval];
  if (!price || !(await subscribingOpen(hid))) throw new HttpsError("failed-precondition", "Subscribing is not open yet.");
  const plan = await planDoc(hid).get();
  if (plan.exists && plan.get("status") === "active") throw new HttpsError("failed-precondition", "Easy Mode is already paid for in this family.");

  const ref = billingRef(hid);
  const b = (await ref.get()).data() || {};
  if (b.checkout) {
    // Already completed or expired is fine: either way it cannot be paid now.
    await stripe().expireCheckout(b.checkout).catch(() => {});
  }
  const days = Number(TRIAL_DAYS.value());
  const app = APP_URL.value();
  let session;
  try {
    session = await stripe().checkout({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: hid,
      customer: b.customer || undefined,
      metadata: { hid },
      subscription_data: { metadata: { hid }, trial_period_days: !(await freeWeekUsed(hid)) && days > 0 ? days : undefined },
      success_url: app + "#plus=done",
      cancel_url: app + "#plus=cancel",
      // From the iPhone app the page opens in Safari; Stripe lays it out for
      // a phone that came from an app.
      origin_context: req.data && req.data.app === true ? "mobile_app" : undefined,
      managed_payments: MANAGED_PAYMENTS.value() === "true" ? { enabled: true } : undefined
    });
  } catch (e) {
    throw billingDown(e, "stripe");
  }
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1[:/]/.test(String(session.url || ""))) throw billingDown({ message: "checkout had no url" }, "stripe");
  await ref.set({ checkout: String(session.id), checkoutAt: new Date().toISOString() }, { merge: true });
  return { url: session.url };
});

// Stripe's own page for changing the plan, the card, or cancelling.
export const billingPortal = onCall({ ...CALL, secrets: [STRIPE_SECRET_KEY] }, async (req) => {
  const hid = await member(req);
  const b = (await billingRef(hid).get()).data() || {};
  if (!b.customer) throw new HttpsError("failed-precondition", "This family has no subscription paid on the website.");
  try {
    const s = await stripe().portal({ customer: b.customer, return_url: APP_URL.value() + "#plus=manage" });
    return { url: s.url };
  } catch (e) {
    throw billingDown(e, "stripe");
  }
});

// What Stripe says happened. Reached by Stripe, not by the app, so what it
// trusts is the signature. The subscription is read again from Stripe each
// time rather than taken from the event, so events arriving out of order or
// twice leave the plan as Stripe has it now.
export const stripeWebhook = onRequest({ secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET], invoker: "public" }, async (req, res) => {
  if (req.method !== "POST") return res.status(405).send("");
  let event;
  try {
    event = verifyWebhook(req.rawBody, req.get("stripe-signature"), STRIPE_WEBHOOK_SECRET.value().trim());
  } catch (e) {
    logger.warn("stripe webhook refused", { detail: e.message });
    return res.status(400).send("");
  }
  const type = String(event.type || "");
  const obj = (event.data && event.data.object) || {};
  try {
    if (type === "checkout.session.completed") {
      await checkoutDone(obj);
    } else if (type.startsWith("customer.subscription.")) {
      await stripeChanged(String(obj.id || ""), obj.metadata && obj.metadata.hid);
    } else if (type.startsWith("invoice.")) {
      const sub = obj.subscription || (obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.subscription);
      if (sub) await stripeChanged(String(typeof sub === "object" ? sub.id : sub), "");
    }
  } catch (e) {
    // Stripe sends it again later.
    logger.error("stripe webhook failed", { type, detail: String(e && e.message).slice(0, 300) });
    return res.status(500).send("");
  }
  return res.status(200).json({ received: true });
});

async function checkoutDone(session) {
  const hid = String(session.client_reference_id || "");
  if (session.mode !== "subscription" || !validHid(hid) || !session.subscription) return;
  const customer = String(session.customer || "");
  const b = db.batch();
  b.set(billingRef(hid), { customer, checkout: FieldValue.delete() }, { merge: true });
  if (customer) b.set(db.doc(`billingCustomers/${customer}`), { hid });
  await b.commit();
  await stripeChanged(String(session.subscription), hid);
}

async function stripeChanged(subId, hint) {
  if (!/^sub_[A-Za-z0-9]+$/.test(subId)) return;
  const sub = await stripe().subscription(subId);
  let hid = String((sub.metadata && sub.metadata.hid) || hint || "");
  if (!validHid(hid)) {
    const c = await db.doc(`billingCustomers/${String(sub.customer || "x")}`).get();
    hid = c.exists ? String(c.get("hid")) : "";
  }
  if (!validHid(hid)) return logger.warn("stripe subscription with no family", { subId });
  const plan = planFromStripe(sub, stripePrices());

  // The family is gone: nothing may go on charging it.
  if (!(await db.doc(`households/${hid}`).get()).exists) {
    if (plan) await stripe().cancel(subId).catch((e) => logger.warn("cancel failed", { subId, detail: e.message }));
    return;
  }
  const b = (await billingRef(hid).get()).data() || {};
  if (b.subscription && b.subscription !== subId) {
    if (!plan) return; // an old subscription ending changes nothing
    const current = b.source === "stripe" ? planFromStripe(await stripe().subscription(b.subscription).catch(() => null), stripePrices()) : null;
    if (current) {
      // Paid twice: the second one is stopped. Its first payment has to be
      // refunded by hand in the Stripe dashboard; the log says which.
      logger.error("second subscription for one family cancelled; refund it in Stripe", { hid, subId, kept: b.subscription });
      await stripe().cancel(subId);
      return;
    }
  }
  await billingRef(hid).set({ source: "stripe", customer: String(sub.customer || b.customer || ""), subscription: subId }, { merge: true });
  if (plan) await useFreeWeek(hid, "stripe");
  await setPlan(hid, plan, "stripe");
}

// The Android app has just bought (or restored) Easy Mode through Google
// Play: the phone hands over the purchase token, and the server asks Play
// what it really is. The purchase carries the family's id, set by the app
// when it bought, and a token is only ever good for one family.
export const playVerify = onCall(CALL, async (req) => {
  const hid = await member(req);
  const token = String((req.data && req.data.token) || "");
  if (!/^[A-Za-z0-9._:-]{10,1000}$/.test(token)) throw new HttpsError("invalid-argument", "That purchase could not be read.");
  let sub;
  try {
    sub = await play().subscription(token);
  } catch (e) {
    if (e instanceof BillingError && (e.status === 400 || e.status === 404 || e.status === 410)) {
      throw new HttpsError("invalid-argument", "Google Play does not know that purchase.");
    }
    throw billingDown(e, "play");
  }
  const owner = sub.externalAccountIdentifiers && sub.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (owner && owner !== hid) throw new HttpsError("permission-denied", "That purchase belongs to another family.");
  await claimPlay(hid, token);
  const plan = await playChanged(hid, token, sub);
  if (!plan) throw new HttpsError("failed-precondition", "Google Play has not confirmed that subscription yet. Try again in a minute.");
  return { status: plan.status };
});

async function claimPlay(hid, token) {
  const ref = db.doc(`playPurchases/${tokenKey(token)}`);
  await db.runTransaction(async (tx) => {
    const m = await tx.get(ref);
    if (m.exists && m.get("hid") !== hid) throw new HttpsError("permission-denied", "That purchase belongs to another family.");
    if (!m.exists) tx.set(ref, { hid, at: new Date().toISOString() });
  });
}

async function playChanged(hid, token, sub) {
  const product = PLAY_PRODUCT.value();
  const plan = planFromPlay(sub, product);
  const b = (await billingRef(hid).get()).data() || {};
  // A later purchase replaces an earlier one (Play links them); an older
  // token's news changes nothing once a newer one is the family's.
  if (b.playToken && b.playToken !== token && sub.linkedPurchaseToken !== b.playToken) {
    const current = b.source === "play" ? planFromPlay(await play().subscription(b.playToken).catch(() => null), product) : null;
    if (current || !plan) return current;
  }
  if (plan && sub.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING") {
    // Play refunds a purchase not acknowledged within three days.
    await play().acknowledge(product, token);
  }
  if (plan && plan.trialUntil) {
    // Google Play leaves the free week to the app ("developer determined"),
    // so the server holds the line: a family that has had its free week
    // gets no second one from a purchase made any other way than the page's.
    const t = await trialDoc(hid).get();
    if (t.exists && t.get("playKey") !== tokenKey(token) && t.get("playKey") !== tokenKey(String(sub.linkedPurchaseToken || ""))) {
      logger.warn("second free week refused", { hid });
      await play().cancel(product, token).catch((e) => logger.warn("cancel failed", { detail: e.message }));
      throw new HttpsError("failed-precondition", "This family has had its free week. Subscribe without it in Manage.");
    }
  }
  if (plan) {
    await billingRef(hid).set({ source: "play", playToken: token }, { merge: true });
    await useFreeWeek(hid, "play", tokenKey(token));
  }
  await setPlan(hid, plan, "play");
  return plan;
}

// Google Play's real-time notifications: renewals, cancellations, refunds,
// a card that failed. Each names a purchase token; the subscription is read
// again from Play, as with Stripe. A purchase the app never got to report
// (the phone was closed) is found by the family id it carries.
export const playNotify = onMessagePublished(PLAY_TOPIC, async (event) => {
  const data = (event.data && event.data.message && event.data.message.json) || {};
  const n = data.subscriptionNotification;
  if (!n || data.packageName !== PLAY_PACKAGE) return;
  const token = String(n.purchaseToken || "");
  if (!token) return;
  const sub = await play().subscription(token);
  const m = await db.doc(`playPurchases/${tokenKey(token)}`).get();
  let hid = m.exists ? String(m.get("hid")) : "";
  if (!hid) {
    hid = String((sub.externalAccountIdentifiers && sub.externalAccountIdentifiers.obfuscatedExternalAccountId) || "");
    if (!validHid(hid) || !(await db.doc(`households/${hid}`).get()).exists) return logger.warn("play purchase with no family", { type: n.notificationType });
    await claimPlay(hid, token);
  }
  try {
    await playChanged(hid, token, sub);
  } catch (e) {
    // A refused purchase is settled (cancelled); Play need not send it again.
    if (e instanceof HttpsError) return;
    throw e;
  }
});

// The family is being deleted: its subscription ends now, wherever it was
// bought, and what was kept about it goes.
async function endSubscription(hid) {
  const ref = billingRef(hid);
  const b = (await ref.get()).data();
  if (!b) return;
  if (b.subscription) {
    await stripe().cancel(b.subscription).catch((e) => {
      if (e.status !== 404) logger.error("could not cancel a deleted family's subscription", { hid, detail: e.message });
    });
  }
  if (b.playToken) {
    // Play stops the renewal; what was paid for runs out by itself.
    await play().cancel(PLAY_PRODUCT.value(), b.playToken).catch((e) => logger.error("could not cancel a deleted family's Play subscription", { hid, detail: e.message }));
    await db.doc(`playPurchases/${tokenKey(b.playToken)}`).delete();
  }
  if (b.customer) await db.doc(`billingCustomers/${b.customer}`).delete();
  await ref.delete();
}

/* ---------------- everyone has voted ---------------- */

// A phone that runs Manage can ask to be told when the whole family has
// voted. It keeps its notification address in notify/<its own id>, which
// only it can read. Every vote lands here; when one completes the week,
// those phones are told, once per family per week (private/notify holds the
// newest week already announced, so two last votes at the same moment send
// one message, a vote taken back and put back sends none, and switching
// votes between two weeks sends none either).
//
// It is free for every family, not part of Easy Mode. A family with nobody
// asking costs one small read per vote and stops there.
export const votesChanged = onDocumentWritten("households/{hid}/votes/{id}", async (event) => {
  const after = event.data && event.data.after;
  if (!after || !after.exists) return;      // a vote taken away never completes a week
  const hid = event.params.hid;
  const weekId = String(after.get("weekId") || "");
  if (!currentWeek(weekId)) return;

  const house = db.doc(`households/${hid}`);
  const wanted = await house.collection("notify").where("allVoted", "==", true).limit(50).get();
  if (wanted.empty) return;

  // One more than any family has, so a family stuffed with names is seen to
  // be one and not counted (notify.js, everyoneVoted).
  const [people, votes] = await Promise.all([
    house.collection("people").limit(MAX_PEOPLE + 1).get(),
    house.collection("votes").where("weekId", "==", weekId).limit(4 * MAX_PEOPLE).get()
  ]);
  if (!everyoneVoted(people.docs.map((d) => ({ id: d.id })), votes.docs.map((d) => d.data()))) return;

  const mark = house.collection("private").doc("notify");
  const first = await db.runTransaction(async (tx) => {
    const m = await tx.get(mark);
    if (m.exists && !newWeek(m.get("allVotedWeek"), weekId)) return false;
    tx.set(mark, { allVotedWeek: weekId, at: new Date().toISOString() });
    return true;
  });
  if (!first) return;

  // Only phones still in the family, with an address that could be real. A
  // phone that left without tidying up is forgotten here.
  const members = new Set((await house.collection("members").get()).docs.map((d) => d.id));
  const targets = [];
  for (const d of wanted.docs) {
    if (members.has(d.id) && tokenOk(d.get("token"))) targets.push({ ref: d.ref, token: d.get("token") });
    else await d.ref.delete();
  }
  if (targets.length) await push(hid, targets, allVotedMessage(APP_URL.value()));
});

async function push(hid, targets, msg) {
  if (PUSH_SINK.value() === "log") {
    await db.collection("config/pushLog/sent").add({
      hid, tokens: targets.map((t) => t.token), title: msg.title, body: msg.body, link: msg.link, at: new Date().toISOString()
    });
    return;
  }
  // One notification, replaced rather than stacked; a tap opens the app, on
  // the website and in the store apps alike (notify.js, pushMessage).
  const sent = await getMessaging().sendEachForMulticast(pushMessage(targets.map((t) => t.token), msg));
  await Promise.all(sent.responses.map((r, i) =>
    !r.success && deadToken(r.error && r.error.code, r.error && r.error.message) ? targets[i].ref.delete() : null));
  logger.info("everyone-has-voted sent", { hid, sent: sent.successCount, failed: sent.failureCount });
}

/* ---------------- a family's stores ---------------- */

// A family may set up several stores, one per chain: stores/<chain> holds
// the store it picked there ("hart" for Harris Teeter, "kroger", "food4less",
// "walmart"). A chain that needs a sign-in also has links/<chain>, written
// by the server once the store has confirmed it, and its tokens in
// private/store-<chain>, which no phone can read.

function chainOf(req) {
  const chain = String((req.data && req.data.chain) || "");
  if (!/^[a-z0-9]{1,20}$/.test(chain)) throw new HttpsError("invalid-argument", "No store given.");
  return chain;
}

async function saved(hid, chain) {
  const s = await db.doc(`households/${hid}/stores/${chain}`).get();
  const provider = s.exists ? String(s.get("provider") || "") : "";
  if (!provider) throw new HttpsError("failed-precondition", "Pick a store first.");
  // Walmart's record is "walmart"; every other one is a Kroger-family chain.
  if (!enabled().includes(provider) || (provider === "walmart") !== (chain === "walmart")) {
    throw new HttpsError("failed-precondition", "That store is not available right now. Pick another store.");
  }
  return { provider, chain, id: String(s.get("storeId") || ""), name: String(s.get("name") || ""), address: String(s.get("address") || "") };
}

// Every store the list can be sent to near a ZIP code, across the providers
// that are on, each under the name its own chain gives it. With `chain`,
// only that chain's stores, which is how one account is connected.
export const storeFind = onCall({ ...CALL, secrets: STORE_SECRETS }, async (req) => {
  const hid = await member(req);
  await plus(hid);
  const zip = String((req.data && req.data.zip) || "").trim();
  if (!/^\d{5}$/.test(zip)) throw new HttpsError("invalid-argument", "Type a 5-digit ZIP code.");
  const only = req.data && req.data.chain ? chainOf(req) : "";

  const find = {
    async kroger() {
      await spend(hid, "krogerStores", KROGER_CALLS.stores, "locations");
      return (await kroger().stores(zip, only)).map((s) => ({ provider: "kroger", chain: s.chain, chainName: s.chainName, id: s.id, name: s.name, address: s.address }));
    },
    async walmart() {
      await spend(hid, "walmart", 1);
      return (await walmart().stores(zip)).map((s) => ({ provider: "walmart", chain: "walmart", chainName: "Walmart", id: s.id, name: s.name, address: s.address, zip: s.zip }));
    }
  };
  const on = enabled().filter((p) => !only || (p === "walmart") === (only === "walmart"));
  const done = await Promise.allSettled(on.map((p) => find[p]()));
  const stores = [];
  let failed = null;
  done.forEach((r, i) => {
    if (r.status === "fulfilled") return stores.push(...r.value);
    const e = r.reason instanceof HttpsError ? r.reason : unavailable(r.reason, on[i]);
    failed = failed || e;
  });
  // One provider being down does not hide the others' stores.
  if (failed && !done.some((r) => r.status === "fulfilled")) throw failed;
  return { stores };
});

// The store accounts a family can connect, and where each one stands: the
// chains on offer by their own names, the store the family picked at each,
// and whether it is signed in. Store names are asked for now, not kept.
export const storeAccounts = onCall({ ...CALL, secrets: STORE_SECRETS }, async (req) => {
  const hid = await member(req);
  await plus(hid);
  const on = enabled();
  const [stores, links] = await Promise.all([
    db.collection(`households/${hid}/stores`).get(),
    db.collection(`households/${hid}/links`).get()
  ]);
  const mine = {};
  stores.forEach((s) => { mine[s.id] = s.data(); });
  const linked = new Set();
  links.forEach((l) => { if (l.get("linked") === true) linked.add(l.id); });

  const accounts = [];
  const notes = [];
  if (on.includes("kroger")) {
    await spend(hid, "krogerStores", KROGER_CALLS.chains, "locations");
    // Kroger not answering must not take the other stores down with it:
    // its chains are left out, with a line saying so.
    let chains = new Map();
    try {
      chains = await kroger().chains();
    } catch (e) {
      unavailable(e, "kroger");
      notes.push(KROGER_FAMILY + " are not answering right now. Try again later.");
    }
    // Only a store picked at a chain on offer is looked up, so only those are
    // counted: any number of other records under stores/ costs nothing.
    const picked = [...chains.values()].filter((c) => mine[c.slug] && mine[c.slug].provider === "kroger");
    await spend(hid, "krogerStores", KROGER_CALLS.store * picked.length, "locations");
    for (const c of chains.values()) {
      let store = null;
      if (mine[c.slug] && mine[c.slug].provider === "kroger") {
        try {
          const at = await kroger().store(String(mine[c.slug].storeId || ""));
          if (at && at.chain === c.slug) store = { id: at.id, name: at.name, address: at.address };
        } catch (e) {
          throw unavailable(e, "kroger");
        }
      }
      accounts.push({ chain: c.slug, name: c.name, provider: "kroger", mode: "account", store, picked: !!mine[c.slug], linked: linked.has(c.slug) });
    }
  }
  if (on.includes("walmart")) {
    const w = mine.walmart && mine.walmart.provider === "walmart" ? mine.walmart : null;
    accounts.push({
      chain: "walmart", name: "Walmart", provider: "walmart", mode: "link",
      store: w ? { id: String(w.storeId || ""), name: String(w.name || "Walmart"), address: String(w.address || "") } : null,
      picked: !!w, linked: !!w
    });
  }
  return { accounts, note: notes.join(" ") };
});

// The list a phone sent, checked (lists.js), or refused in plain words.
function sentList(check, req) {
  try {
    return check(req.data && req.data.items);
  } catch (e) {
    if (e instanceof ListError) throw new HttpsError("invalid-argument", e.message);
    throw e;
  }
}

// A few at a time: quick for a long list, gentle on the store.
async function searchAll(items, search, who) {
  const found = {};
  let failures = 0;
  for (let n = 0; n < items.length; n += 4) {
    await Promise.all(items.slice(n, n + 4).map(async (i) => {
      try {
        found[i.key] = await search(i.name);
      } catch (e) {
        failures++;
        logger.warn("store search failed", { who, status: e.status, code: e.code });
        found[i.key] = [];
      }
    }));
  }
  if (items.length && failures === items.length) throw unavailable({ status: "all", message: "every search failed" }, who);
  return found;
}

/* ---------------- matching the list to products ---------------- */

// One of the family's stores, and for each item on the list the products
// that match it there. What "remembered" means is the provider's to say:
// Walmart's chosen products come back from earlier weeks; Kroger's are
// searched for every time. With refresh, an item is searched again even when
// a product is remembered, which is how "Change" offers other choices.
export const storeMatch = onCall({ ...CALL, secrets: STORE_SECRETS, timeoutSeconds: 120 }, async (req) => {
  const hid = await member(req);
  await plus(hid);
  const items = sentList(shoppingList, req);
  const store = await saved(hid, chainOf(req));
  const refresh = !!(req.data && req.data.refresh);
  return store.provider === "walmart" ? walmartMatch(hid, store, items, refresh) : krogerMatch(hid, store, items);
});

async function walmartMatch(hid, store, items, refresh) {
  const remembered = {};
  if (!refresh) {
    const snaps = await db.getAll(...items.map((i) => db.doc(`households/${hid}/matches/${i.key}`)));
    snaps.forEach((s, n) => { if (s.exists) remembered[items[n].key] = s.data(); });
  }
  const toSearch = items.filter((i) => !remembered[i.key]);
  await spend(hid, "walmartLists", 1);
  await spend(hid, "walmart", toSearch.length);
  const client = toSearch.length ? walmart() : null;
  const found = await searchAll(toSearch, async (name) => (await client.search(name, 5)).map((p) => ({ id: p.itemId, name: p.name, size: "", price: p.price, image: p.image })), "walmart");
  return {
    store: { provider: "walmart", chain: "walmart", id: store.id, name: store.name || "Walmart", address: store.address, chainName: "Walmart", mode: "link", remembers: true },
    items: items.map((i) => {
      const r = remembered[i.key];
      return r
        ? { name: i.name, key: i.key, remembered: true, options: [{ id: String(r.itemId), name: String(r.name), size: "", price: typeof r.price === "number" ? r.price : null, image: String(r.image || "") }] }
        : { name: i.name, key: i.key, remembered: false, options: found[i.key] || [] };
    })
  };
}

// A Kroger-family store, as Kroger describes it now. Its name and address
// are asked for each time rather than kept, and asking is also what enforces
// the list of chains on offer: a phone can write any store id as its choice,
// so the store is looked up before anything is matched against it or sent
// to it. One whose chain is not offered, or is not the chain it is filed
// under, is refused.
async function krogerStore(hid, store) {
  await spend(hid, "krogerStores", KROGER_CALLS.store, "locations");
  let at;
  try {
    at = await kroger().store(store.id);
  } catch (e) {
    throw unavailable(e, "kroger");
  }
  if (!at || at.chain !== store.chain) throw new HttpsError("failed-precondition", "That store is not available any more. Pick another store.");
  return at;
}

async function krogerMatch(hid, store, items) {
  const at = await krogerStore(hid, store);
  const toSearch = items.filter((i) => searchTerm(i.name));
  await spend(hid, "krogerProducts", toSearch.length, "products");
  const found = await searchAll(toSearch, (name) => kroger().search(name, at.id, 5), "kroger");
  return {
    store: { provider: "kroger", chain: at.chain, id: at.id, name: at.name, address: at.address, chainName: at.chainName, mode: "account", cartUrl: cartUrl(at.domain), remembers: false },
    items: items.map((i) => ({ name: i.name, key: i.key, remembered: false, options: found[i.key] || [] }))
  };
}

/* ---------------- store accounts (Kroger family) ---------------- */

// Where a family's store tokens are kept: private/ has no rule, so no phone
// can read it. What phones may see is only that the family is signed in.
const tokenRef = (hid, chain) => db.doc(`households/${hid}/private/store-${chain}`);
const linkRef = (hid, chain) => db.doc(`households/${hid}/links/${chain}`);

const needsSignIn = () => new HttpsError("failed-precondition", "Connect this store account again in Store Accounts.", { reason: "sign-in" });

// Signs the family out of one store account: its tokens are deleted.
async function signOut(hid, chain) {
  const b = db.batch();
  b.delete(tokenRef(hid, chain));
  b.delete(linkRef(hid, chain));
  (await db.collection("storeSignin").where("hid", "==", hid).get()).forEach((s) => { if (s.get("chain") === chain) b.delete(s.ref); });
  await b.commit();
}

// And out of all of them: leaving Easy Mode, or the family being deleted.
async function signOutAll(hid) {
  const b = db.batch();
  for (const ref of await db.collection(`households/${hid}/private`).listDocuments()) {
    if (ref.id.startsWith("store-")) b.delete(ref);
  }
  for (const ref of await db.collection(`households/${hid}/links`).listDocuments()) b.delete(ref);
  (await db.collection("storeSignin").where("hid", "==", hid).get()).forEach((s) => b.delete(s.ref));
  await b.commit();
}

async function accountStore(req) {
  const hid = await member(req);
  await plus(hid);
  const store = await saved(hid, chainOf(req));
  if (store.provider !== "kroger") throw new HttpsError("failed-precondition", "That store does not use a sign-in.");
  return { hid, store };
}

// Starts a sign-in: hands the page the link to the store's own sign-in page.
// The answer comes back to storeCallback carrying `state`, which is how the
// server knows which family and which of its stores it belongs to. A state
// works once, for ten minutes.
export const storeSignIn = onCall({ ...CALL, secrets: KROGER_SECRETS }, async (req) => {
  const { hid, store } = await accountStore(req);
  // Only a real store of a chain on offer can have an account connected.
  await krogerStore(hid, store);
  await spend(hid, "krogerSignIn", 1);
  const stale = await db.collection("storeSignin").where("hid", "==", hid).get();
  const b = db.batch();
  stale.forEach((s) => { if (!(Number(s.get("expiresAt")) > Date.now())) b.delete(s.ref); });
  const state = crypto.randomBytes(24).toString("base64url");
  const { verifier, challenge } = pkce();
  // From a store app the store's page opens in a sheet over the app, so the
  // last page says to close it rather than linking back (storeCallback).
  const inApp = req.data && req.data.app === true;
  b.set(db.doc(`storeSignin/${state}`), { hid, chain: store.chain, uid: req.auth.uid, verifier, inApp, expiresAt: Date.now() + SIGN_IN_MINUTES * 60000 });
  await b.commit();
  return { url: kroger().authorizeUrl({ redirectUri: KROGER_REDIRECT.value(), state, challenge }) };
});

function page(res, status, title, text, inApp = false) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Back in the app, #accounts opens Store Accounts, where the sign-in shows.
  const back = APP_URL.value() + "#accounts";
  res.status(status).set({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff"
  }).send(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex"><title>' + esc(title) + " - Dinner Decisions</title><style>" +
    "body{margin:0;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;background:#F4F6F1;color:#1C241C}" +
    "main{max-width:26rem;margin:0 auto;padding:4rem 1.25rem}h1{font-size:1.375rem;line-height:1.25;margin:0 0 .5rem}p{margin:0 0 1.5rem;color:#55604F}" +
    "a{display:inline-block;background:#176B4B;color:#fff;font-weight:600;text-decoration:none;border-radius:999px;padding:.7rem 1.4rem}" +
    "@media (prefers-color-scheme:dark){body{background:#141A13;color:#E8EDE4}p{color:#AEB8A7}a{background:#57C28E;color:#0F1A12}}" +
    "</style></head><body><main><h1>" + esc(title) + "</h1><p>" + esc(text) + "</p>" +
    // In a store app's sheet a link would open the website inside the sheet.
    (inApp ? "" : '<a href="' + esc(back) + '">Back to Dinner Decisions</a>') + "</main></body></html>"
  );
}

// Where the store sends the shopper back after sign-in. Reached by a browser,
// not by the app, so it carries no App Check pass and no Firebase sign-in:
// what it trusts is the one-time state made by storeSignIn. It may open in a
// different browser from the app (an iPhone home-screen app signs in through
// Safari), which is why the family is found from the state, not the phone.
export const storeCallback = onRequest({ secrets: KROGER_SECRETS, invoker: "public" }, async (req, res) => {
  const again = "Go back to Dinner Decisions and try again.";
  if (req.method !== "GET") return page(res, 405, "Sign-in was not finished", again);
  const state = String(req.query.state || "");
  if (!/^[A-Za-z0-9_-]{32}$/.test(state)) return page(res, 400, "Sign-in was not finished", again);

  // Taken out as it is read, so the same link never works twice.
  const ref = db.doc(`storeSignin/${state}`);
  const pending = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return null;
    tx.delete(ref);
    return s.data();
  });
  if (!pending || !(Number(pending.expiresAt) > Date.now())) {
    return page(res, 400, "That sign-in link has expired", again);
  }
  // Known from here on: whether the sign-in was opened from a store app.
  const inApp = pending.inApp === true;
  const done = (status, title, text) => page(res, status, title, text, inApp);
  const tryAgain = inApp ? "Close this page and try again in Dinner Decisions." : again;
  const code = String(req.query.code || "");
  if (req.query.error || !code || code.length > 2000) {
    return done(200, "Sign-in was not finished", "Nothing was connected. " + tryAgain);
  }
  const hid = String(pending.hid);
  const chain = String(pending.chain || "");
  const still = await db.doc(`households/${hid}/members/${pending.uid}`).get();
  if (!/^[a-z0-9]{1,20}$/.test(chain) || !still.exists || !(await hasPlus(hid))) return done(400, "Sign-in was not finished", tryAgain);

  let tokens;
  try {
    tokens = await kroger().exchange({ code, verifier: String(pending.verifier), redirectUri: KROGER_REDIRECT.value() });
  } catch (e) {
    logger.warn("kroger sign-in exchange failed", { status: e.status, code: e.code });
    return done(502, "Sign-in was not finished", "The store did not confirm the sign-in. " + tryAgain);
  }
  const b = db.batch();
  b.set(tokenRef(hid, chain), { box: seal(tokens, KROGER_TOKEN_KEY.value(), `${hid}/${chain}`), rev: 1, linkedAt: new Date().toISOString(), linkedBy: String(pending.uid) });
  b.set(linkRef(hid, chain), { linked: true, since: new Date().toISOString() });
  await b.commit();
  // Which family it went to, in so many words: a sign-in link sent by someone
  // else would connect this shopper's cart to their family, and this is
  // where the shopper would see it. (page() escapes it.)
  const house = await db.doc(`households/${hid}`).get();
  const name = String((house.exists && house.get("name")) || "").replace(/\s+/g, " ").trim().slice(0, 40) || "your family";
  const to = `This store account is now connected to ${name} in Dinner Decisions. `;
  return done(200, "Your store account is connected", to + (inApp
    ? "Your list can go straight to this store's cart from now on. Close this page to go back to Dinner Decisions."
    : "Go back to Dinner Decisions. Your list can go straight to this store's cart from now on."));
});

// The shopper's access token for one store account, refreshed when it has
// run out. A refresh token works once and the answer carries the next one,
// so only one refresh runs per account at a time: a second phone sending at
// the same moment waits for the first one's result instead of spending the
// same token.
async function shopperToken(hid, chain, fresh) {
  const ref = tokenRef(hid, chain);
  const key = KROGER_TOKEN_KEY.value();
  const bound = `${hid}/${chain}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const snap = await ref.get();
    if (!snap.exists) throw needsSignIn();
    let t;
    try {
      t = open(snap.get("box"), key, bound);
    } catch (e) {
      logger.error("store token box would not open", { hid, chain });
      await signOut(hid, chain);
      throw needsSignIn();
    }
    if (!fresh && t.access && Number(t.accessUntil) - 60000 > Date.now()) return t.access;

    const rev = Number(snap.get("rev")) || 0;
    const mine = await db.runTransaction(async (tx) => {
      const now = await tx.get(ref);
      if (!now.exists || (Number(now.get("rev")) || 0) !== rev) return false;
      const busy = Number(now.get("refreshing")) || 0;
      if (busy && Date.now() - busy < 20000) return false;
      tx.update(ref, { refreshing: Date.now() });
      return true;
    });
    if (!mine) {
      fresh = false; // someone else is refreshing: their new token will do
      await sleep(1200);
      continue;
    }
    let next;
    try {
      next = await kroger().refresh(String(t.refresh));
    } catch (e) {
      if (e instanceof KrogerError && (e.status === 400 || e.status === 401)) {
        // Unused for six months, or withdrawn by the shopper: connect again.
        await signOut(hid, chain);
        throw needsSignIn();
      }
      await ref.update({ refreshing: FieldValue.delete() }).catch(() => {});
      throw unavailable(e, "kroger");
    }
    await ref.update({ box: seal(next, key, bound), rev: rev + 1, refreshing: FieldValue.delete() });
    return next.access;
  }
  throw unavailable({ status: "busy", message: "token refresh did not settle" }, "kroger");
}

// Adds the products the family chose to the cart of one of its connected
// store accounts: one of each, and only what the page sent after the family
// tapped the button.
export const storeSend = onCall({ ...CALL, secrets: KROGER_SECRETS }, async (req) => {
  const { hid, store } = await accountStore(req);
  const upcs = sentList(productList, req);
  if (!(await tokenRef(hid, store.chain).get()).exists) throw needsSignIn();
  // Nothing goes to a store whose chain is not offered, whatever the page asks.
  await krogerStore(hid, store);
  await spend(hid, "krogerCart", 1, "cart");

  for (const fresh of [false, true]) {
    const access = await shopperToken(hid, store.chain, fresh);
    try {
      await kroger().cartAdd(access, upcs);
      return { added: upcs.length };
    } catch (e) {
      // A token the store no longer accepts: one refresh, one more try.
      if (e instanceof KrogerError && e.status === 401 && !fresh) continue;
      if (e instanceof KrogerError && (e.status === 401 || e.status === 403)) {
        await signOut(hid, store.chain);
        throw needsSignIn();
      }
      if (e instanceof KrogerError && e.status === 400) {
        logger.warn("kroger cart add refused", { code: e.code });
        throw new HttpsError("invalid-argument", "The store would not take one of those products. Change it or leave it off, then try again.");
      }
      throw unavailable(e, "kroger");
    }
  }
  throw needsSignIn();
});

// Import a recipe: reads the recipe out of a web page for a member of the
// family (any member: the page shows Import only with Manage unlocked, and
// the meal itself is written by the phone under the ordinary rules). The
// address checks and the size and time caps are in recipe.js; here the page
// is read at most 40 times a day per family, and nothing about it is kept.
export const recipeFetch = onCall({ ...CALL, timeoutSeconds: 30 }, async (req) => {
  const hid = await member(req);
  await spend(hid, "recipe", 1);
  try {
    const { html } = await fetchPage(req.data && req.data.url, { allowLocal: RECIPE_LOCAL.value() === "1" });
    const recipe = parseRecipe(html);
    if (!recipe) throw new RecipeError("invalid-argument", "No recipe found on that page. Paste the recipe text instead.");
    return recipe;
  } catch (e) {
    if (e instanceof RecipeError) throw new HttpsError(e.code, e.message);
    logger.warn("recipe fetch failed", { message: String(e && e.message) });
    throw new HttpsError("unavailable", "That website did not answer.");
  }
});

// Disconnects one store account: its tokens are deleted. The page removes
// the store it had picked there.
export const storeSignOut = onCall(CALL, async (req) => {
  const hid = await member(req);
  await signOut(hid, chainOf(req));
  return { linked: false };
});
