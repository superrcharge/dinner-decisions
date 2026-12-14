// Paying for Easy Mode: what the server needs from Stripe and from Google
// Play, kept apart from the functions that use it so it can be tested alone.
//
//   Website and the iPhone app   Stripe Checkout (a page on stripe.com),
//                                 then Stripe's customer portal to change or
//                                 cancel. Stripe tells the server what
//                                 happened through a signed webhook.
//   Android app                   Google Play billing, checked with the
//                                 Google Play Developer API and kept current
//                                 by Play's notifications.
//
// Whichever way a family pays, the result is the same document:
// households/<id>/billing/plan, written only by the server. Its status is
// "active" for as long as the family has paid for Easy Mode.

import crypto from "node:crypto";

export const INTERVALS = ["month", "year"];
const WEBHOOK_TOLERANCE_S = 300;

export class BillingError extends Error {
  constructor(message, status = 0, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* ---------------- Stripe ---------------- */

// Stripe takes form-encoded bodies, with nested fields in brackets:
// line_items[0][price]=... Fields left undefined or null are not sent.
export function formBody(obj) {
  const out = [];
  const walk = (value, key) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, `${key}[${i}]`));
    if (typeof value === "object") return Object.entries(value).forEach(([k, v]) => walk(v, key ? `${key}[${k}]` : k));
    out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
  };
  walk(obj, "");
  return out.join("&");
}

// A webhook is Stripe's only if its signature matches: an HMAC-SHA256 of
// "<timestamp>.<the exact bytes sent>" under the endpoint's secret. Anything
// older or newer than five minutes is refused, so a recorded one cannot be
// played back later.
export function verifyWebhook(raw, header, secret, now = Date.now()) {
  const body = Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw || "");
  const parts = String(header || "").split(",").map((p) => p.trim().split("="));
  const t = Number((parts.find(([k]) => k === "t") || [])[1]);
  const sigs = parts.filter(([k, v]) => k === "v1" && /^[0-9a-f]{64}$/.test(v || "")).map(([, v]) => v);
  if (!secret || !Number.isFinite(t) || !sigs.length) throw new BillingError("No valid signature.");
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest();
  if (!sigs.some((s) => crypto.timingSafeEqual(Buffer.from(s, "hex"), expected))) throw new BillingError("No valid signature.");
  if (Math.abs(now / 1000 - t) > WEBHOOK_TOLERANCE_S) throw new BillingError("Signature is too old.");
  try {
    return JSON.parse(body);
  } catch (e) {
    throw new BillingError("Body is not JSON.");
  }
}

const iso = (seconds) => (Number(seconds) > 0 ? new Date(Number(seconds) * 1000).toISOString() : "");

// The family's plan from a Stripe subscription, or null when it no longer
// gives Easy Mode. A failed renewal ("past_due") keeps Easy Mode while
// Stripe retries the card, and says so, so Manage can ask for a new one.
export function planFromStripe(sub, prices) {
  if (!sub || !["active", "trialing", "past_due"].includes(sub.status)) return null;
  const item = (sub.items && Array.isArray(sub.items.data) && sub.items.data[0]) || {};
  const priceId = item.price && item.price.id;
  const interval = INTERVALS.find((i) => prices[i] && prices[i] === priceId);
  if (!interval) return null;
  return {
    status: "active",
    source: "stripe",
    interval,
    // Since API version 2025-03-31 the billing period is on each item.
    until: iso(item.current_period_end || sub.current_period_end),
    renews: !sub.cancel_at_period_end,
    pastDue: sub.status === "past_due",
    trialUntil: sub.status === "trialing" ? iso(sub.trial_end) : ""
  };
}

// The few Stripe calls the server makes, with the secret key. base is
// Stripe's API, or the tests' pretend Stripe.
export function stripeClient({ base, key, version, fetchImpl = fetch }) {
  async function call(method, path, params) {
    const headers = { Authorization: `Bearer ${key}` };
    if (version) headers["Stripe-Version"] = version;
    let url = base.replace(/\/$/, "") + path;
    let body;
    if (params && method === "GET") url += "?" + formBody(params);
    else if (params) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = formBody(params);
    }
    const r = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(20000) });
    const text = await r.text();
    let data = {};
    try { data = JSON.parse(text); } catch (e) { /* not JSON: handled below */ }
    if (!r.ok) {
      const err = (data && data.error) || {};
      throw new BillingError(String(err.message || `Stripe answered ${r.status}`).slice(0, 300), r.status, String(err.code || err.type || ""));
    }
    return data;
  }
  const id = (s) => encodeURIComponent(String(s));
  return {
    checkout: (params) => call("POST", "/v1/checkout/sessions", params),
    expireCheckout: (sessionId) => call("POST", `/v1/checkout/sessions/${id(sessionId)}/expire`),
    portal: (params) => call("POST", "/v1/billing_portal/sessions", params),
    subscription: (subId) => call("GET", `/v1/subscriptions/${id(subId)}`),
    cancel: (subId) => call("DELETE", `/v1/subscriptions/${id(subId)}`)
  };
}

/* ---------------- Google Play ---------------- */

// The family's plan from a Play subscription (purchases.subscriptionsv2), or
// null. A cancelled subscription keeps Easy Mode to the end of what was paid
// for; a renewal that failed keeps it during Play's grace period.
export function planFromPlay(sub, productId, now = Date.now()) {
  if (!sub) return null;
  const item = (Array.isArray(sub.lineItems) ? sub.lineItems : []).find((l) => l && l.productId === productId);
  if (!item) return null;
  const state = String(sub.subscriptionState || "");
  const until = String(item.expiryTime || "");
  const live = state === "SUBSCRIPTION_STATE_ACTIVE" || state === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" ||
    (state === "SUBSCRIPTION_STATE_CANCELED" && Date.parse(until) > now);
  if (!live) return null;
  const basePlan = String((item.offerDetails && item.offerDetails.basePlanId) || "");
  return {
    status: "active",
    source: "play",
    interval: /year|annual/i.test(basePlan) ? "year" : "month",
    until,
    renews: state !== "SUBSCRIPTION_STATE_CANCELED" && !!(item.autoRenewingPlan && item.autoRenewingPlan.autoRenewEnabled),
    pastDue: state === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
    // In the free week the line's expiry is the week's end. The offer's id
    // stays on the subscription after the week, so only the phase counts.
    trialUntil: item.offerPhase && item.offerPhase.freeTrial ? until : ""
  };
}

// The Google Play Developer API calls the server makes. token() gives an
// OAuth access token with the androidpublisher scope.
export function playClient({ base, packageName, token, fetchImpl = fetch }) {
  async function call(method, path, body) {
    const headers = { Authorization: `Bearer ${await token()}` };
    if (body) headers["Content-Type"] = "application/json";
    const r = await fetchImpl(base.replace(/\/$/, "") + `/androidpublisher/v3/applications/${encodeURIComponent(packageName)}` + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000)
    });
    const text = await r.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (e) { /* handled below */ }
    if (!r.ok) {
      const err = (data && data.error) || {};
      throw new BillingError(String(err.message || `Google Play answered ${r.status}`).slice(0, 300), r.status, String(err.status || ""));
    }
    return data;
  }
  const t = (s) => encodeURIComponent(String(s));
  return {
    subscription: (purchaseToken) => call("GET", `/purchases/subscriptionsv2/tokens/${t(purchaseToken)}`),
    acknowledge: (productId, purchaseToken) => call("POST", `/purchases/subscriptions/${t(productId)}/tokens/${t(purchaseToken)}:acknowledge`, {}),
    cancel: (productId, purchaseToken) => call("POST", `/purchases/subscriptions/${t(productId)}/tokens/${t(purchaseToken)}:cancel`, {})
  };
}

// A purchase token is long and is the key to someone's subscription; the
// database keeps only its hash where it maps tokens to families.
export const tokenKey = (purchaseToken) => crypto.createHash("sha256").update(String(purchaseToken)).digest("hex");
