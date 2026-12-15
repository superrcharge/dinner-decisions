import { test, expect } from "@playwright/test";
import { phone, stored, noErrors, plannedFamily, betaConfig, billingOpen, billingTester, billingCalls, planOf, BILLING } from "./helpers.mjs";

// Paying for Easy Mode on the website: Stripe's checkout page, the webhook
// that turns Easy Mode on for the whole family, Stripe's portal to cancel,
// and the end of a subscription. The server talks to the pretend Stripe
// (tests/fake-billing.mjs), which signs its webhooks as Stripe does. The
// Android app's Google Play purchase is in app.spec.mjs.

const WEBHOOK = "http://127.0.0.1:5001/demo-dinner-decisions/us-central1/stripeWebhook";
const subOf = async (hid) => (await billingCalls()).subs.filter((s) => s.metadata.hid === hid);

test.beforeEach(() => billingOpen(true));
test.afterEach(() => billingOpen(null));

test("a family subscribes on the website: the first week is free, Easy Mode turns on, and cancelling keeps it to the end", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);

  // The terms sit right above the buttons, before anything is charged.
  await ana.click("#tab-manage");
  await expect(ana.locator("#plusJoin")).toHaveCount(0);
  await expect(ana.locator("#plusTerms")).toContainText("$2.99 a month or $24.99 a year, plus tax where it applies.");
  await expect(ana.locator("#plusTerms")).toContainText("It renews automatically until you cancel.");
  await expect(ana.locator("#plusMonth")).toHaveText("Subscribe Monthly");
  await expect(ana.locator("#plusYear")).toHaveText("Subscribe Yearly");
  await ana.locator("#plusHead").scrollIntoViewIfNeeded();
  await ana.locator("#plusHead").evaluate((e) => e.scrollIntoView({ block: "center" }));
  await ana.screenshot({ path: "test-results/screens/pay-offer.png" });

  // Going to Stripe and coming back without paying changes nothing.
  await ana.click("#plusMonth");
  await expect(ana.locator("#price")).toHaveText("$2.99 a month");
  await expect(ana.locator("#trial")).toHaveText("7 days free");
  await ana.click("#back");
  await expect(ana.locator("#plusMonth")).toBeVisible();
  expect(await planOf(hid)).toBeNull();

  // A second checkout page closes the first, so nobody can pay twice.
  await ana.click("#plusMonth");
  await expect(ana.locator("#price")).toBeVisible();
  let calls = await billingCalls();
  const mine = calls.sessions.filter((s) => s.params.client_reference_id === hid);
  expect(mine.map((s) => s.status)).toEqual(["expired", "open"]);
  expect(mine[1].params.subscription_data.metadata.hid).toBe(hid);
  expect(mine[1].params.managed_payments).toEqual({ enabled: "true" });
  expect(mine[1].params.origin_context).toBeUndefined();

  await ana.click("#pay");
  // Back in the app: Manage, and Easy Mode on as soon as Stripe has said so.
  await expect(ana.locator("#plusPlan")).toHaveText(/^Free until \w+ \d+, then billed monthly\.$/);
  await expect(ana.locator("#plusManage")).toHaveText("Manage Subscription");
  await expect(ana.locator("#plusLeave")).toHaveCount(0);
  expect(await planOf(hid)).toEqual({ status: "active", source: "stripe", interval: "month", renews: true });
  await ana.locator("#plusHead").scrollIntoViewIfNeeded();
  await ana.locator("#plusHead").evaluate((e) => e.scrollIntoView({ block: "center" }));
  await ana.screenshot({ path: "test-results/screens/pay-on.png" });
  // The cart button is there now.
  await ana.click("#tab-shop");
  await expect(ana.locator("#storeBuy")).toBeVisible();

  // Cancelling on Stripe's page: still on, ending at the period's end.
  await ana.click("#tab-manage");
  await ana.click("#plusManage");
  await expect(ana.locator("#plan")).toHaveText("$2.99 a month");
  await ana.click("#cancel");
  await expect(ana.locator("#plusPlan")).toHaveText(/^Ends \w+ \d+\. It will not renew\.$/);
  expect((await planOf(hid)).renews).toBe(false);

  // The period runs out: Easy Mode ends, and subscribing again has no free week.
  const [sub] = await subOf(hid);
  await fetch(`${BILLING}/_end/${sub.id}`, { method: "POST" });
  await expect(ana.locator("#plusMonth")).toBeVisible();
  expect(await planOf(hid)).toBeNull();
  // One free week per family: the offer no longer promises one.
  await expect(ana.locator("#plusTerms")).toHaveText(/^\$2\.99 a month or \$24\.99 a year, plus tax where it applies\. It renews/);
  await ana.click("#plusYear");
  await expect(ana.locator("#price")).toHaveText("$24.99 a year");
  await expect(ana.locator("#trial")).toHaveCount(0);
  calls = await billingCalls();
  const again = calls.sessions.filter((s) => s.params.client_reference_id === hid).pop();
  // The same Stripe customer, so the family keeps one billing history.
  expect(again.params.customer).toBe(sub.customer);
  await ana.click("#pay");
  await expect(ana.locator("#plusPlan")).toHaveText(/^Renews yearly on /);
  noErrors(ana);
});

test("deleting a family that pays cancels its subscription", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);
  await ana.click("#plusMonth");
  await ana.click("#pay");
  await expect(ana.locator("#plusPlan")).toBeVisible();

  await ana.click("#deleteFamily");
  await expect(ana.locator("#dialog .menu-note")).toContainText("The Easy Mode subscription is cancelled too, and nothing more is charged.");
  await ana.fill("#deleteConfirm", "The Riveras");
  await ana.click("#deleteGo");
  await expect(ana.locator("#barStatus")).toHaveText(/Not joined/i);
  await expect.poll(async () => (await subOf(hid)).map((s) => s.status)).toEqual(["canceled"]);
  await expect.poll(() => stored(`households/${hid}/private/billing`)).toBeNull();
  noErrors(ana);
});

test("the webhook believes only Stripe's signature", async () => {
  const body = JSON.stringify({ id: "evt_x", type: "checkout.session.completed", data: { object: { mode: "subscription", client_reference_id: "someone", subscription: "sub_x" } } });
  const t = Math.floor(Date.now() / 1000);
  for (const sig of ["", `t=${t},v1=${"a".repeat(64)}`]) {
    const r = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": sig }, body });
    expect(r.status).toBe(400);
  }
  expect((await fetch(WEBHOOK)).status).toBe(405);
});

test("a phone cannot open a checkout for a family it is not in, join the closed beta, or leave a paid family's Easy Mode", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);
  const eve = await phone(browser);
  // Eve's phone is in no family: the server refuses whatever the page sends.
  const refused = await eve.evaluate(async (h) => {
    try {
      await firebase.functions().httpsCallable("billingCheckout")({ hid: h, interval: "month" });
      return "opened";
    } catch (e) { return e.code; }
  }, hid);
  expect(refused).toBe("functions/permission-denied");

  // With subscribing open, the free beta is closed on the server too, not
  // only hidden on the page.
  const beta = await ana.evaluate(async (h) => {
    try {
      await firebase.functions().httpsCallable("joinPlusBeta")({ hid: h });
      return "joined";
    } catch (e) { return e.message; }
  }, hid);
  expect(beta).toBe("The free beta has ended. Subscribe to Easy Mode in Manage.");
  expect(await planOf(hid)).toBeNull();

  await ana.click("#plusMonth");
  await ana.click("#pay");
  await expect(ana.locator("#plusPlan")).toBeVisible();
  const left = await ana.evaluate(async (h) => {
    try {
      await firebase.functions().httpsCallable("leavePlusBeta")({ hid: h });
      return "left";
    } catch (e) { return e.message; }
  }, hid);
  expect(left).toBe("Easy Mode is paid for. Cancel it under Manage Subscription instead.");
  expect((await planOf(hid)).status).toBe("active");
  const twice = await ana.evaluate(async (h) => {
    try {
      await firebase.functions().httpsCallable("billingCheckout")({ hid: h, interval: "year" });
      return "opened";
    } catch (e) { return e.message; }
  }, hid);
  expect(twice).toBe("Easy Mode is already paid for in this family.");
  noErrors(ana, eve);
});

test("when subscribing opens, the free beta ends: a beta family gets its free week by subscribing", async ({ browser }) => {
  await billingOpen(null);
  await betaConfig({ cap: 10, hids: [] });
  const { ana, hid } = await plannedFamily(browser);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  expect((await planOf(hid)).status).toBe("beta");

  await billingOpen(true);
  await expect(ana.locator("#plusMonth")).toBeVisible();
  await expect(ana.locator("#plusTerms")).toContainText("A family’s first 7 days are free.");
  await expect.poll(() => planOf(hid)).toBeNull();
  await ana.click("#plusMonth");
  await expect(ana.locator("#trial")).toHaveText("7 days free");
  await ana.click("#pay");
  await expect(ana.locator("#plusPlan")).toHaveText(/^Free until /);
  noErrors(ana);
});

test("before subscribing opens, only a test family can subscribe, and the server refuses everyone else", async ({ browser }) => {
  await billingOpen(null);
  const tested = await plannedFamily(browser);
  const other = await plannedFamily(browser);
  await expect(tested.ana.locator("#plusJoin")).toHaveText("Try Easy Mode");
  await billingTester(tested.hid);
  await tested.ana.click("#tab-manage");
  await expect(tested.ana.locator("#plusMonth")).toBeVisible();
  await expect(tested.ana.locator("#plusJoin")).toHaveCount(0);
  await expect(other.ana.locator("#plusJoin")).toHaveText("Try Easy Mode");
  await expect(other.ana.locator("#plusMonth")).toHaveCount(0);

  // The other family cannot open a checkout page by asking the server itself.
  const refused = await other.ana.evaluate(async (h) => {
    try {
      await firebase.functions().httpsCallable("billingCheckout")({ hid: h, interval: "month" });
      return "opened";
    } catch (e) { return e.message; }
  }, other.hid);
  expect(refused).toBe("Subscribing is not open yet.");

  await tested.ana.click("#plusMonth");
  await expect(tested.ana.locator("#trial")).toHaveText("7 days free");
  await tested.ana.click("#pay");
  await expect(tested.ana.locator("#plusPlan")).toHaveText(/^Free until /);
  // Taking the test flag away leaves what it paid for.
  await billingTester(tested.hid, false);
  await expect(tested.ana.locator("#plusManage")).toBeVisible();
  noErrors(tested.ana, other.ana);
});

test("until subscribing opens, Manage offers the free beta as before", async ({ browser }) => {
  await billingOpen(null);
  const { ana } = await plannedFamily(browser);
  await expect(ana.locator("#plusJoin")).toHaveText("Try Easy Mode");
  await expect(ana.locator("#plusMonth")).toHaveCount(0);
  await expect(ana.locator("#plusBox .hint").first()).toContainText("Free while it’s being tested.");
  noErrors(ana);
});
