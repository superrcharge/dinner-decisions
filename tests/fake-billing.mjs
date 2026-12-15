// A pretend Stripe and a pretend Google Play for the browser tests, so they
// never touch the real ones. The server talks to it as to the real APIs
// (functions/.env.local); a test's phone opens its checkout and portal
// pages as a family would open Stripe's.
//
//   node tests/fake-billing.mjs [port]
//
// Stripe: Checkout sessions, subscriptions and the customer portal, with
// webhooks signed with the tests' secret (scripts/test-keys.mjs) and sent to
// the Functions emulator, as Stripe sends them to the live server.
// Google Play: subscriptionsv2, acknowledge and cancel, for purchase tokens
// a test registers first (POST /_play).
//
// For the tests: GET /_calls says what happened; POST /_end/<sub> ends a
// subscription as its period runs out; POST /_pastdue/<sub> fails a renewal.

import { createServer } from "node:http";
import crypto from "node:crypto";

const port = Number(process.argv[2] || 5196);
const KEY = "sk_test_fake_billing";
const WEBHOOK_SECRET = "whsec_test_fake_billing";
const WEBHOOK = "http://127.0.0.1:5001/demo-dinner-decisions/us-central1/stripeWebhook";
const PRICES = { price_test_month: { interval: "month", amount: "$2.99 a month" }, price_test_year: { interval: "year", amount: "$24.99 a year" } };

const sessions = new Map();
const subs = new Map();
const play = new Map();
const calls = { checkouts: [], expired: [], portals: 0, webhooks: [], acknowledged: [], playCancelled: [] };
// Where the server asks the portal to return (APP_URL in functions/.env.local).
const APP_RETURN = "http://127.0.0.1:5180/index.html?emu=1#plus=manage";
let n = 0;
const id = (prefix) => `${prefix}_${Date.now().toString(36)}${(++n).toString(36)}`;
const now = () => Math.floor(Date.now() / 1000);

// Stripe's form encoding, read back into objects: a[b][0][c]=x. Built in
// Maps first, so no key can reach an object's prototype; a level whose keys
// are all numbers becomes an array.
function parseForm(text) {
  const root = new Map();
  for (const [k, v] of new URLSearchParams(text)) {
    const path = k.replace(/\]/g, "").split("[");
    let at = root;
    path.forEach((p, i) => {
      if (i === path.length - 1) at.set(p, v);
      else {
        if (!(at.get(p) instanceof Map)) at.set(p, new Map());
        at = at.get(p);
      }
    });
  }
  const plain = (m) => [...m.keys()].every((k) => /^\d+$/.test(k))
    ? [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => (v instanceof Map ? plain(v) : v))
    : Object.fromEntries([...m.entries()].map(([k, v]) => [k, v instanceof Map ? plain(v) : v]));
  return plain(root);
}

async function webhook(type, object) {
  const body = JSON.stringify({ id: id("evt"), type, created: now(), data: { object } });
  const t = now();
  const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex");
  const r = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": `t=${t},v1=${sig}` }, body });
  calls.webhooks.push({ type, status: r.status });
}

const html = (res, status, title, inner) => {
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body><h1>${title}</h1>${inner}</body>`);
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function subscribe(s) {
  const price = s.params.line_items[0].price;
  const days = Number((s.params.subscription_data || {}).trial_period_days || 0);
  const customer = s.params.customer || id("cus");
  const end = now() + (days ? days * 86400 : (PRICES[price].interval === "year" ? 365 : 30) * 86400);
  const sub = {
    id: id("sub"), object: "subscription", customer, status: days ? "trialing" : "active",
    cancel_at_period_end: false, trial_end: days ? end : null,
    metadata: (s.params.subscription_data || {}).metadata || {},
    items: { data: [{ price: { id: price }, current_period_end: end }] }
  };
  subs.set(sub.id, sub);
  return sub;
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const text = await new Promise((r) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => r(d)); });
  const json = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  const fail = (status, message) => json(status, { error: { message, type: "invalid_request_error" } });
  let m;

  /* ---- test controls ---- */
  if (p === "/_calls") return json(200, { ...calls, subs: [...subs.values()], sessions: [...sessions.values()].map((s) => ({ id: s.id, status: s.status, params: s.params })) });
  if ((m = p.match(/^\/_(end|pastdue)\/(sub_\w+)$/)) && req.method === "POST") {
    const sub = subs.get(m[2]);
    if (!sub) return fail(404, "No such subscription");
    sub.status = m[1] === "end" ? "canceled" : "past_due";
    await webhook(m[1] === "end" ? "customer.subscription.deleted" : "customer.subscription.updated", sub);
    return json(200, sub);
  }
  if (p === "/_play" && req.method === "POST") {
    const b = JSON.parse(text);
    play.set(b.token, {
      subscriptionState: b.state || "SUBSCRIPTION_STATE_ACTIVE",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
      externalAccountIdentifiers: b.hid ? { obfuscatedExternalAccountId: b.hid } : undefined,
      lineItems: [{ productId: b.product || "easy_mode", expiryTime: new Date(Date.now() + (/trial/.test(b.offerId || "") ? 7 : 30) * 86400000).toISOString(), autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: b.basePlan || "monthly", offerId: b.offerId || undefined }, offerPhase: /trial/.test(b.offerId || "") ? { freeTrial: {} } : { basePrice: {} } }]
    });
    return json(200, {});
  }

  /* ---- pages a phone opens ---- */
  if ((m = p.match(/^\/pay\/(cs_\w+)$/))) {
    const s = sessions.get(m[1]);
    if (!s) return html(res, 404, "Not found", "");
    if (s.status !== "open") return html(res, 200, "This checkout has expired", `<a id="back" href="${esc(s.params.cancel_url)}">Back</a>`);
    if (req.method === "POST") {
      const sub = subscribe(s);
      s.status = "complete";
      await webhook("checkout.session.completed", { id: s.id, object: "checkout.session", mode: "subscription", client_reference_id: s.params.client_reference_id, customer: sub.customer, subscription: sub.id });
      await webhook("customer.subscription.created", sub);
      res.writeHead(303, { Location: s.params.success_url });
      return res.end();
    }
    const trial = (s.params.subscription_data || {}).trial_period_days;
    return html(res, 200, "Pretend Stripe Checkout",
      `<p id="price">${esc(PRICES[s.params.line_items[0].price].amount)}</p>${trial ? `<p id="trial">${esc(trial)} days free</p>` : ""}` +
      `<form method="post"><button id="pay" type="submit">Subscribe</button></form><a id="back" href="${esc(s.params.cancel_url)}">Back</a>`);
  }
  if ((m = p.match(/^\/portal\/(cus_\w+)(\/cancel)?$/))) {
    const sub = [...subs.values()].reverse().find((s) => s.customer === m[1] && s.status !== "canceled");
    // Back only to the app's own Manage tab, the one place it returns to.
    const back = url.searchParams.get("return") === APP_RETURN ? APP_RETURN : "/";
    if (m[2] && req.method === "POST" && sub) {
      sub.cancel_at_period_end = true;
      await webhook("customer.subscription.updated", sub);
      res.writeHead(303, { Location: back });
      return res.end();
    }
    return html(res, 200, "Pretend Stripe Portal", sub
      ? `<p id="plan">${esc(PRICES[sub.items.data[0].price.id].amount)}</p><form method="post" action="/portal/${m[1]}/cancel?return=${encodeURIComponent(back)}"><button id="cancel" type="submit">Cancel subscription</button></form>`
      : "<p>No subscription</p>");
  }

  /* ---- the APIs the server calls ---- */
  if (p.startsWith("/androidpublisher/")) {
    if (req.headers.authorization !== "Bearer test") return json(401, { error: { message: "no token", status: "UNAUTHENTICATED" } });
    if ((m = p.match(/\/purchases\/subscriptionsv2\/tokens\/([^/]+)$/))) {
      const s = play.get(decodeURIComponent(m[1]));
      return s ? json(200, s) : json(404, { error: { message: "not found", status: "NOT_FOUND" } });
    }
    if ((m = p.match(/\/purchases\/subscriptions\/([^/]+)\/tokens\/([^/:]+):(acknowledge|cancel)$/)) && req.method === "POST") {
      const token = decodeURIComponent(m[2]);
      const s = play.get(token);
      if (!s) return json(404, { error: { message: "not found", status: "NOT_FOUND" } });
      if (m[3] === "acknowledge") { s.acknowledgementState = "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"; calls.acknowledged.push(token); }
      else { s.subscriptionState = "SUBSCRIPTION_STATE_CANCELED"; s.lineItems[0].autoRenewingPlan.autoRenewEnabled = false; calls.playCancelled.push(token); }
      return json(200, {});
    }
    return json(404, { error: { message: "no such call" } });
  }

  if (req.headers.authorization !== `Bearer ${KEY}`) return fail(401, "Invalid API Key provided");
  const form = parseForm(text);
  if (p === "/v1/checkout/sessions" && req.method === "POST") {
    if (!PRICES[form.line_items && form.line_items[0] && form.line_items[0].price]) return fail(400, "No such price");
    const s = { id: id("cs"), status: "open", params: form };
    s.url = `http://127.0.0.1:${port}/pay/${s.id}`;
    sessions.set(s.id, s);
    calls.checkouts.push(form);
    return json(200, { id: s.id, object: "checkout.session", url: s.url });
  }
  if ((m = p.match(/^\/v1\/checkout\/sessions\/(cs_\w+)\/expire$/)) && req.method === "POST") {
    const s = sessions.get(m[1]);
    if (!s || s.status !== "open") return fail(400, "Only open sessions can be expired");
    s.status = "expired";
    calls.expired.push(s.id);
    return json(200, { id: s.id, status: "expired" });
  }
  if (p === "/v1/billing_portal/sessions" && req.method === "POST") {
    calls.portals++;
    return json(200, { url: `http://127.0.0.1:${port}/portal/${form.customer}?return=${encodeURIComponent(form.return_url)}` });
  }
  if ((m = p.match(/^\/v1\/subscriptions\/(sub_\w+)$/))) {
    const sub = subs.get(m[1]);
    if (!sub) return fail(404, "No such subscription");
    if (req.method === "DELETE") {
      sub.status = "canceled";
      await webhook("customer.subscription.deleted", sub);
    }
    return json(200, sub);
  }
  return fail(404, "Unrecognized request URL");
}).listen(port, "127.0.0.1");
