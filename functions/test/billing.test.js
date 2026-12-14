import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { formBody, verifyWebhook, planFromStripe, planFromPlay, BillingError, INTERVALS } from "../billing.js";

const SECRET = "whsec_test_secret";
const sign = (body, t, secret = SECRET) =>
  `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
const NOW = 1797000000000;

test("Stripe's form encoding: nested objects and lists in brackets, nothing empty sent", () => {
  assert.equal(
    formBody({ mode: "subscription", line_items: [{ price: "price_1", quantity: 1 }], subscription_data: { metadata: { hid: "abc" }, trial_period_days: 7 }, customer: undefined, note: null }),
    "mode=subscription&line_items%5B0%5D%5Bprice%5D=price_1&line_items%5B0%5D%5Bquantity%5D=1" +
    "&subscription_data%5Bmetadata%5D%5Bhid%5D=abc&subscription_data%5Btrial_period_days%5D=7"
  );
  assert.equal(formBody({ url: "https://dinnerdecisions.app/#plus=done" }), "url=https%3A%2F%2Fdinnerdecisions.app%2F%23plus%3Ddone");
});

test("a webhook is trusted only when Stripe's signature over its exact bytes matches", () => {
  const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated", data: { object: { id: "sub_1" } } });
  const t = Math.floor(NOW / 1000);
  assert.equal(verifyWebhook(body, sign(body, t), SECRET, NOW).id, "evt_1");
  // Stripe may send several v1 signatures while a secret is being rolled.
  assert.equal(verifyWebhook(body, `t=${t},v1=${"0".repeat(64)},` + sign(body, t).split(",")[1], SECRET, NOW).id, "evt_1");
  // A Buffer, as the Functions runtime hands over the raw body.
  assert.equal(verifyWebhook(Buffer.from(body), sign(body, t), SECRET, NOW).id, "evt_1");

  const bad = (b, header, msg) => assert.throws(() => verifyWebhook(b, header, SECRET, NOW), (e) => e instanceof BillingError && msg.test(e.message));
  bad(body, "", /signature/);
  bad(body, sign(body, t, "whsec_other"), /signature/);
  bad(body.replace("updated", "deleted"), sign(body, t), /signature/);
  // Older than five minutes, or from the future: a replay.
  bad(body, sign(body, t - 301), /old/);
  bad(body, sign(body, t + 301), /old/);
  bad("not json", sign("not json", t), /JSON/);
});

test("a Stripe subscription becomes the family's plan, from the item's own billing period", () => {
  const sub = {
    id: "sub_1", status: "active", cancel_at_period_end: false, trial_end: null,
    items: { data: [{ current_period_end: 1799000000, price: { id: "price_year" } }] }
  };
  const prices = { month: "price_month", year: "price_year" };
  assert.deepEqual(planFromStripe(sub, prices), {
    status: "active", source: "stripe", interval: "year", until: new Date(1799000000 * 1000).toISOString(), renews: true, pastDue: false, trialUntil: ""
  });
  // Older API versions keep the period on the subscription itself.
  const old = { ...sub, current_period_end: 1798000000, items: { data: [{ price: { id: "price_month" } }] } };
  assert.equal(planFromStripe(old, prices).interval, "month");
  assert.equal(planFromStripe(old, prices).until, new Date(1798000000 * 1000).toISOString());

  assert.equal(planFromStripe({ ...sub, status: "trialing", trial_end: 1797600000 }, prices).trialUntil, new Date(1797600000 * 1000).toISOString());
  assert.equal(planFromStripe({ ...sub, cancel_at_period_end: true }, prices).renews, false);
  // A failed renewal keeps Easy Mode while Stripe retries the card.
  assert.deepEqual([planFromStripe({ ...sub, status: "past_due" }, prices).status, planFromStripe({ ...sub, status: "past_due" }, prices).pastDue], ["active", true]);
  // Over: no plan.
  for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "something-new"]) {
    assert.equal(planFromStripe({ ...sub, status }, prices), null, status);
  }
  // A price that is not one of ours is not Easy Mode.
  assert.equal(planFromStripe({ ...sub, items: { data: [{ current_period_end: 1, price: { id: "price_other" } }] } }, prices), null);
});

test("a Google Play subscription becomes the family's plan only while Play says it is paid for", () => {
  const sub = {
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    lineItems: [{ productId: "easy_mode", expiryTime: "2027-01-14T10:00:00.000Z", autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: "yearly" } }]
  };
  assert.deepEqual(planFromPlay(sub, "easy_mode"), {
    status: "active", source: "play", interval: "year", until: "2027-01-14T10:00:00.000Z", renews: true, pastDue: false, trialUntil: ""
  });
  assert.equal(planFromPlay({ ...sub, lineItems: [{ ...sub.lineItems[0], offerDetails: { basePlanId: "monthly", offerId: "trial" } }] }, "easy_mode").interval, "month");
  // The free week: only while Play says the phase is the free trial, not
  // for as long as the subscription carries the offer's name.
  const week = { ...sub.lineItems[0], offerDetails: { basePlanId: "yearly", offerId: "free-trial" } };
  assert.equal(planFromPlay({ ...sub, lineItems: [{ ...week, offerPhase: { freeTrial: {} } }] }, "easy_mode").trialUntil, "2027-01-14T10:00:00.000Z");
  assert.equal(planFromPlay({ ...sub, lineItems: [{ ...week, offerPhase: { basePrice: {} } }] }, "easy_mode").trialUntil, "");
  assert.equal(planFromPlay({ ...sub, subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" }, "easy_mode").pastDue, true);
  assert.equal(planFromPlay({ ...sub, lineItems: [{ ...sub.lineItems[0], autoRenewingPlan: { autoRenewEnabled: false } }] }, "easy_mode").renews, false);
  // Cancelled but paid to the end of the period: still on until then.
  assert.equal(planFromPlay({ ...sub, subscriptionState: "SUBSCRIPTION_STATE_CANCELED" }, "easy_mode").renews, false);
  for (const s of ["SUBSCRIPTION_STATE_ON_HOLD", "SUBSCRIPTION_STATE_PAUSED", "SUBSCRIPTION_STATE_EXPIRED", "SUBSCRIPTION_STATE_PENDING", "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED", "SUBSCRIPTION_STATE_UNSPECIFIED"]) {
    assert.equal(planFromPlay({ ...sub, subscriptionState: s }, "easy_mode"), null, s);
  }
  // Someone else's product.
  assert.equal(planFromPlay({ ...sub, lineItems: [{ ...sub.lineItems[0], productId: "other" }] }, "easy_mode"), null);
  // Cancelled and already past its end.
  assert.equal(planFromPlay({ ...sub, subscriptionState: "SUBSCRIPTION_STATE_CANCELED", lineItems: [{ ...sub.lineItems[0], expiryTime: "2020-01-01T00:00:00Z" }] }, "easy_mode", Date.parse("2026-12-14T00:00:00Z")), null);
});

test("only the two plans can be bought", () => {
  assert.deepEqual(INTERVALS, ["month", "year"]);
});
