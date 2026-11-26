import { test, expect } from "@playwright/test";
import { phone, startFamily, pick, stored, EMU, noErrors, noInternet, betaConfig, plannedFamily } from "./helpers.mjs";

// Easy Mode with the Kroger family of stores on offer: Kroger, Harris Teeter
// and Food 4 Less, each under its own name. A family finds its store by ZIP
// code, signs in to its store account once on the store's own page, and the
// week's list goes into that cart. The server talks to the pretend Kroger
// (tests/fake-kroger.mjs), which checks the app's keys, the sign-in's proof
// key and the shopper's token as the real one does.
//
// Kroger's rules are part of what is tested: names, prices and photos as
// Kroger gives them, no shopper's ZIP code or chosen products kept, only the
// cart asked for at sign-in, and nothing added without a tap.

const KROGER = "http://127.0.0.1:5198/_calls";
const asked = async () => (await fetch(KROGER)).json();
const knob = (body) => fetch(KROGER, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const title = (page) => page.locator("#dialog .dialog-title");
const teeters = (page) => page.locator(".store-pick", { hasText: "Harris Teeter" });
const today = () => new Date().toISOString().slice(0, 10);

async function put(path, fields) {
  const r = await fetch(EMU + "/" + path, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields })
  });
  if (!r.ok) throw new Error("put " + path + " " + r.status);
}
const remove = (path) => fetch(EMU + "/" + path, { method: "DELETE", headers: { Authorization: "Bearer owner" } });

const call = (page, name, data) => page.evaluate(([n, d]) =>
  firebase.functions().httpsCallable(n)(d).then((r) => r.data, (e) => String(e.code).replace(/^functions\//, "")), [name, data]);

// Easy Mode on, the Harris Teeter on Raeford Road picked, the matched list showing.
async function atHarrisTeeter(browser, opts) {
  const { ana, hid } = await plannedFamily(browser, opts);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await ana.fill("#storeZip", "28303");
  await ana.click("#storeFind");
  await teeters(ana).first().click();
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  return { ana, hid };
}

// The store's own sign-in page opens in a new tab; `answer` is what the
// shopper taps there. Returns that tab, on the page the store sent it to.
async function signIn(ana, answer = "#allow") {
  await ana.click("#storeSignIn");
  await expect(ana.locator("#storeSignInGo")).toHaveText("Continue to Harris Teeter");
  const [tab] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  await expect(tab.locator("h1")).toHaveText("Pretend store sign-in");
  await tab.click(answer);
  await tab.waitForURL(/storeCallback/);
  return tab;
}

test.beforeEach(async () => {
  await betaConfig({ cap: 10, hids: [] });
  await knob({ reset: true });
  await remove("config/krogerUsage");
});

test("Harris Teeter: find the store by ZIP, sign in once, and the list goes into the family's cart, with nothing about it kept", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Your Store");

  // Nowhere the app can send to: it says so plainly and offers what always works.
  await ana.fill("#storeZip", "00000");
  await ana.click("#storeFind");
  await expect(ana.locator("#storeNone")).toContainText("Dinner Decisions can’t send a list to a store near 00000 yet. You can still share or print your list.");
  await expect(ana.locator(".store-pick")).toHaveCount(0);
  await expect(ana.locator("#dlgError")).toHaveText("");
  await ana.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await ana.click("#storeShare");
  await expect(ana.locator("#storeShare")).toHaveText("Copied");
  expect(await ana.evaluate(() => navigator.clipboard.readText())).toContain("• Ground beef");
  await expect(ana.locator("#storePrint")).toHaveText("Print List");

  // Stores by their own chain's name; the fuel center, the gas station and
  // the clinic that Kroger also lists near this ZIP code are left out.
  await ana.fill("#storeZip", "28303");
  await ana.press("#storeZip", "Enter");
  await expect(ana.locator("#storeNone")).toBeHidden();
  await expect(ana.locator(".store-pick")).toHaveCount(5);
  await expect(teeters(ana).locator(".store-pick-name")).toHaveText(["Harris Teeter - Highland Centre", "Harris Teeter - Traemoor Village"]);
  await expect(teeters(ana).first().locator(".store-pick-addr")).toHaveText("2800 Raeford Rd, FAYETTEVILLE, NC 28303");
  await expect(ana.locator("#storeList")).not.toContainText(/Fuel|Shell|Clinic|Jewel/);
  await teeters(ana).first().click();

  // The list, matched at that store, under the chain's own name.
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await expect(ana.locator(".store-where-name")).toHaveText("Harris Teeter - Highland Centre");
  await expect(ana.locator(".store-where-addr")).toHaveText("2800 Raeford Rd, FAYETTEVILLE, NC 28303");
  await expect(ana.locator(".store-item")).toHaveCount(3);
  await expect(ana.locator(".store-for")).toHaveText(["For Ground beef", "For Onion", "For Tortillas"]);
  await expect(ana.locator(".store-missing")).toContainText("Unobtainium");
  const beef = ana.locator('[data-storerow="ground-beef"]');
  await expect(beef.locator(".store-row .store-name")).toHaveText("Harris Teeter™ Ground Beef");
  await expect(beef.locator(".store-row .store-price")).toHaveText("$2.49 · 16 oz");
  await expect(beef.locator("img.store-img")).toHaveAttribute("src", /^https:\/\/www\.kroger\.com\/product\/images\/small\/front\/\d{13}$/);

  // Only the store's id is kept: no ZIP code, name or address.
  const choice = (await stored(`households/${hid}/store/choice`)).fields;
  expect(Object.keys(choice).sort()).toEqual(["provider", "storeId", "updatedAt"]);
  expect(choice.provider.stringValue).toBe("kroger");
  expect(choice.storeId.stringValue).toBe("09700025");

  // Other choices: the store's own names in full, the sale price while there
  // is one, and nothing that is sold on the shelf only.
  const onion = ana.locator('[data-storerow="onion"]');
  await onion.locator("[data-storechange]").click();
  await expect(onion.locator(".store-option")).toHaveCount(4);
  await expect(onion.locator(".store-options")).not.toContainText("Shelf Only");
  await onion.locator(".store-option").nth(1).click();
  const long = "Simple Truth Organic® Onion, Family Size, in a Resealable Bag for Keeping It Fresh All Week";
  await expect(onion.locator(".store-row .store-name")).toHaveText(long);
  await expect(onion.locator(".store-row .store-price")).toHaveText("$4.99 · 2 lb");
  // Shown whole, not cut off.
  expect(await onion.locator(".store-row .store-name").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const tortillas = ana.locator('[data-storerow="tortillas"]');
  await tortillas.locator("[data-storechange]").click();
  await tortillas.locator(".store-skip").click();
  await expect(tortillas.locator(".store-row .store-name")).toHaveText("Left off the cart");

  // Not signed in yet: nothing can be added, and the link out is to the
  // store's own sign-in page, asking for the cart and nothing else.
  await expect(ana.locator("#storeAdd")).toHaveCount(0);
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  await expect(ana.locator(".store-fine").last()).toHaveText("Dinner Decisions is not affiliated with Harris Teeter.");
  await ana.click("#storeSignIn");
  const link = new URL(await ana.locator("#storeSignInGo").getAttribute("href"));
  expect(link.origin + link.pathname).toBe("http://127.0.0.1:5198/v1/connect/oauth2/authorize");
  expect(link.searchParams.get("scope")).toBe("cart.basic:write");
  expect(link.searchParams.get("code_challenge_method")).toBe("S256");
  await expect(ana.locator("#storeSignInGo")).toHaveAttribute("target", "_blank");

  // Cancelled on the store's page: nothing is connected, and it can be tried again.
  const [cancelled] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  await cancelled.click("#deny");
  await expect(cancelled.locator("h1")).toHaveText("Sign-in was not finished");
  await cancelled.close();
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  expect(await stored(`households/${hid}/store/kroger`)).toBeNull();
  expect(await stored(`households/${hid}/private/kroger`)).toBeNull();

  // Signed in: the store's page hands back to Dinner Decisions, and the
  // sheet moves on by itself.
  const tab = await signIn(ana);
  await expect(tab.locator("h1")).toHaveText("You're signed in");
  await expect(tab.locator("a")).toHaveAttribute("href", "http://127.0.0.1:5180/index.html?emu=1");
  const callback = tab.url();
  await tab.screenshot({ path: "test-results/screens/stores-signed-in-page.png" });
  await tab.close();
  await expect(ana.locator("#storeAdd")).toHaveText("Add to Harris Teeter Cart");
  await expect(ana.locator(".store-fine").first()).toContainText("2 items go into your Harris Teeter cart, one of each.");
  expect((await asked()).carts).toEqual([]); // nothing is added until the button is tapped

  // The same link from the store a second time is refused.
  const again = await (await fetch(callback)).text();
  expect(again).toContain("That sign-in link has expired");

  // Phones see only that the family is signed in. The tokens are in a
  // record no phone can read, and locked: they are not there in plain sight.
  expect((await stored(`households/${hid}/store/kroger`)).fields.linked.booleanValue).toBe(true);
  const box = (await stored(`households/${hid}/private/kroger`)).fields.box.stringValue;
  expect(box).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
  expect(box).not.toMatch(/refresh-|access-/);

  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("2 items are in your Harris Teeter cart.");
  await expect(ana.locator("#storeOpenCart")).toHaveText("Open Harris Teeter Cart");
  await expect(ana.locator("#storeOpenCart")).toHaveAttribute("href", "https://www.harristeeter.com/cart");
  const carts = (await asked()).carts;
  expect(carts).toHaveLength(1);
  expect(carts[0]).toHaveLength(2);
  for (const line of carts[0]) expect(line).toMatch(/^\d{13}x1$/);
  const [cart] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeOpenCart")]);
  await cart.waitForLoadState();
  expect(cart.url()).toBe("https://www.harristeeter.com/cart");
  await cart.close();

  // Kroger does not allow keeping what a shopper chose: nothing is remembered.
  expect(await stored(`households/${hid}/matches/onion`)).toBeNull();
  expect(await stored(`households/${hid}/matches/ground-beef`)).toBeNull();

  // Next time: straight to the list at the same store, searched afresh, with
  // the first choices again and the family still signed in.
  await ana.click("#dlgCancel");
  const before = (await asked()).searches;
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await expect(onion.locator(".store-row .store-name")).toHaveText("Harris Teeter™ Onion");
  await expect(ana.locator("#storeAdd")).toBeVisible();
  expect((await asked()).searches - before).toBe(4); // Ground beef, Onion, Tortillas, Unobtainium

  // Change Store goes back to the ZIP search, remembering the ZIP only while the page is open.
  await ana.click("#storeChange");
  await expect(title(ana)).toHaveText("Your Store");
  await expect(ana.locator("#storeZip")).toHaveValue("28303");
  await ana.click("#dlgCancel");

  // Manage shows the sign-in and can end it; the tokens go with it.
  await ana.click("#tab-manage");
  await expect(ana.locator("#plusBox")).toContainText("Store account signed in");
  await ana.locator("#plusBox").scrollIntoViewIfNeeded();
  await ana.screenshot({ path: "test-results/screens/stores-manage-signed-in.png" });
  await ana.click("#storeSignOut");
  await expect(ana.locator("#storeSignOut")).toHaveCount(0);
  await expect.poll(() => stored(`households/${hid}/private/kroger`)).toBeNull();
  expect(await stored(`households/${hid}/store/kroger`)).toBeNull();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  noErrors(ana);
});

test("the sign-in lasts: an expired pass is renewed once however many phones send, and a withdrawn one asks the family to sign in again", async ({ browser }) => {
  const { ana, hid } = await atHarrisTeeter(browser);
  await (await signIn(ana)).close();
  await expect(ana.locator("#storeAdd")).toBeVisible();
  const upcs = await ana.evaluate(() => Array.from(document.querySelectorAll("img.store-img")).map((i) => i.src.split("/").pop()));
  expect(upcs).toHaveLength(3);

  // Half an hour on, the store no longer takes the pass it gave. Two sends
  // at the same moment renew it once between them: a renewal works only once.
  await knob({ expireAccess: true });
  const both = await Promise.all([call(ana, "storeSend", { hid, items: upcs }), call(ana, "storeSend", { hid, items: upcs.slice(0, 1) })]);
  expect(both).toEqual([{ added: 3 }, { added: 1 }]);
  let seen = await asked();
  expect(seen.refreshes).toBe(1);
  expect(seen.carts).toHaveLength(2);
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Harris Teeter cart.");
  expect((await asked()).refreshes).toBe(1);

  // Changing a product after a send makes it a new list to send.
  const onion = ana.locator('[data-storerow="onion"]');
  await onion.locator("[data-storechange]").click();
  await onion.locator(".store-skip").click();
  await expect(ana.locator("#storeAdd")).toHaveText("Add to Harris Teeter Cart");

  // Six months unused, or withdrawn by the shopper: the family is asked to
  // sign in again, and the dead tokens are thrown away.
  await knob({ revoke: true });
  await ana.click("#storeAdd");
  await expect(ana.locator("#dlgError")).toHaveText("Sign in to your store account again.");
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  expect(await stored(`households/${hid}/private/kroger`)).toBeNull();
  expect(await stored(`households/${hid}/store/kroger`)).toBeNull();
  await (await signIn(ana)).close();
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("2 items are in your Harris Teeter cart.");
  noErrors(ana);
});

test("only the family's own phones can use its store account, and only with Easy Mode, real products and a daily limit", async ({ browser }) => {
  const { ana, hid } = await atHarrisTeeter(browser);
  await (await signIn(ana)).close();
  await expect(ana.locator("#storeAdd")).toBeVisible();
  const upc = "0001111091682";

  // A phone from another family cannot act for this one.
  const eve = await phone(browser);
  await startFamily(eve, "The Eves", "Eve");
  for (const [name, data] of [["storeSend", { hid, items: [upc] }], ["storeSignIn", { hid }], ["storeSignOut", { hid }], ["storeMatch", { hid, items: ["Onion"] }]]) {
    expect(await call(eve, name, data), name).toBe("permission-denied");
  }
  // Nor use the stores for its own family without Easy Mode.
  const eveHid = await eve.evaluate(() => localStorage.getItem("dinner.householdId"));
  expect(await call(eve, "storeSignIn", { hid: eveHid })).toBe("failed-precondition");
  expect(await call(eve, "storeSend", { hid: eveHid, items: [upc] })).toBe("failed-precondition");
  expect((await stored(`households/${hid}/store/kroger`)).fields.linked.booleanValue).toBe(true);

  // Only real product ids, and not an endless list of them.
  expect(await call(ana, "storeSend", { hid, items: [] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, items: ["123"] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, items: [upc, "<script>"] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, items: Array.from({ length: 61 }, (_, i) => String(1000000000000 + i)) })).toBe("invalid-argument");
  expect((await asked()).carts).toEqual([]);

  // A made-up or reused answer from "the store" connects nothing.
  const back = "http://127.0.0.1:5001/demo-dinner-decisions/us-central1/storeCallback";
  for (const q of ["", "?code=stolen&state=" + "a".repeat(32), "?code=stolen&state=short", "?error=access_denied"]) {
    const r = await fetch(back + q);
    expect(r.status, q).toBe(400);
    expect(await r.text()).toMatch(/Sign-in was not finished|That sign-in link has expired/);
  }
  expect((await fetch(back, { method: "POST" })).status).toBe(405);

  // A sign-in started but not finished within ten minutes is refused.
  await ana.click("#dlgCancel");
  await ana.click("#tab-manage");
  await ana.click("#storeSignOut");
  await expect(ana.locator("#storeSignOut")).toHaveCount(0);
  const started = await call(ana, "storeSignIn", { hid });
  const state = new URL(started.url).searchParams.get("state");
  await put(`storeSignin/${state}`, { hid: { stringValue: hid }, uid: { stringValue: "whoever" }, verifier: { stringValue: "v" }, expiresAt: { integerValue: String(Date.now() - 1000) } });
  expect(await (await fetch(`${back}?code=late&state=${state}`)).text()).toContain("That sign-in link has expired");
  expect(await stored(`households/${hid}/store/kroger`)).toBeNull();

  // The family's own daily limit, and the whole app's, each stop with a plain reason.
  await put(`households/${hid}/private/usage`, { day: { stringValue: today() }, krogerProducts: { integerValue: "299" } });
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(ana.locator("#dlgError")).toHaveText("That is a lot of store lookups for one day. Try again tomorrow.");
  await ana.click("#dlgCancel");
  await remove(`households/${hid}/private/usage`);
  await put("config/krogerUsage", { day: { stringValue: today() }, products: { integerValue: "8999" } });
  await ana.click("#storeBuy");
  await expect(ana.locator("#dlgError")).toHaveText("Dinner Decisions has reached today's limit with this store. Try again tomorrow.");
  expect((await stored("config/krogerUsage")).fields.products.integerValue).toBe("8999");
  await ana.click("#dlgCancel");
  // Yesterday's count is not held against today.
  await put("config/krogerUsage", { day: { stringValue: "2020-01-01" }, products: { integerValue: "9000" } });
  await ana.click("#storeBuy");
  await expect(ana.locator(".store-item")).toHaveCount(3);
  expect((await stored("config/krogerUsage")).fields.products.integerValue).toBe("4");
  noErrors(ana, eve);
});

test("a family near a Kroger sees Kroger, by name, and its cart on kroger.com", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await ana.fill("#storeZip", "45140");
  await ana.click("#storeFind");
  await expect(ana.locator(".store-pick-name").first()).toHaveText("Kroger - Loveland");
  await ana.locator(".store-pick").first().click();
  await expect(title(ana)).toHaveText("Send to Kroger");
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Kroger");
  await ana.click("#storeSignIn");
  await expect(ana.locator("#storeSignInGo")).toHaveText("Continue to Kroger");
  const [tab] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  await tab.click("#allow");
  await expect(tab.locator("h1")).toHaveText("You're signed in");
  await tab.close();
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Kroger cart.");
  await expect(ana.locator("#storeOpenCart")).toHaveAttribute("href", "https://www.kroger.com/cart");

  // A store Kroger no longer has: the family is told, and can pick another.
  await ana.click("#dlgCancel");
  await put(`households/${hid}/store/choice`, { provider: { stringValue: "kroger" }, storeId: { stringValue: "09799999" }, updatedAt: { stringValue: "x" } });
  await ana.click("#storeBuy");
  await expect(ana.locator("#dlgError")).toHaveText("That store is not available any more. Pick another store.");
  await ana.click("#storeChange");
  await expect(title(ana)).toHaveText("Your Store");
  noErrors(ana);
});

test("only the chains on the list are offered: a Ralphs is never shown, and nothing can be matched at it or sent to it", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");

  // Where the only store nearby is a chain that is not offered: the same
  // plain message as anywhere else the app cannot send to, with Share and Print.
  await ana.fill("#storeZip", "90807");
  await ana.click("#storeFind");
  await expect(ana.locator("#storeNone")).toContainText("Dinner Decisions can’t send a list to a store near 90807 yet. You can still share or print your list.");
  await expect(ana.locator(".store-pick")).toHaveCount(0);
  await expect(ana.locator("#storeShare")).toBeVisible();
  await expect(ana.locator("#storePrint")).toBeVisible();

  // Where both are near: Food 4 Less is offered, by its own name; the Ralphs is not there.
  await ana.fill("#storeZip", "90221");
  await ana.click("#storeFind");
  await expect(ana.locator(".store-pick-name").first()).toHaveText("Food 4 Less - Gateway Plaza SC");
  await expect(ana.locator("#storeList")).not.toContainText("Ralphs");
  await ana.locator(".store-pick").first().click();
  await expect(title(ana)).toHaveText("Send to Food 4 Less");
  await expect(ana.locator(".store-item")).toHaveCount(3);
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Food 4 Less");
  await ana.click("#storeSignIn");
  await expect(ana.locator("#storeSignInGo")).toHaveText("Continue to Food 4 Less");
  const [tab] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  await tab.click("#allow");
  await expect(tab.locator("h1")).toHaveText("You're signed in");
  await tab.close();
  await expect(ana.locator("#storeAdd")).toHaveText("Add to Food 4 Less Cart");
  const upcs = await ana.evaluate(() => Array.from(document.querySelectorAll("img.store-img")).map((i) => i.src.split("/").pop()));
  await ana.click("#dlgCancel");

  // A phone can write any store id as its family's choice. The server looks
  // the store up before using it: at the Ralphs nothing is matched, and a
  // signed-in family's list cannot be sent, whatever the page asks.
  const before = await asked();
  await put(`households/${hid}/store/choice`, { provider: { stringValue: "kroger" }, storeId: { stringValue: "70300196" }, updatedAt: { stringValue: "x" } });
  expect(await call(ana, "storeMatch", { hid, items: ["Onion"] })).toBe("failed-precondition");
  expect(await call(ana, "storeSend", { hid, items: upcs })).toBe("failed-precondition");
  const after = await asked();
  expect(after.searches).toBe(before.searches);
  expect(after.carts).toEqual([]);
  await ana.click("#storeBuy");
  await expect(ana.locator("#dlgError")).toHaveText("That store is not available any more. Pick another store.");
  await expect(ana.locator(".store-item")).toHaveCount(0);
  await expect(ana.locator("#storeAdd")).toHaveCount(0);

  // Back at the Food 4 Less, the same list goes through.
  await ana.click("#storeChange");
  await ana.fill("#storeZip", "90221");
  await ana.click("#storeFind");
  await ana.locator(".store-pick").first().click();
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Food 4 Less cart.");
  await expect(ana.locator("#storeOpenCart")).toHaveAttribute("href", "https://www.food4less.com/cart");
  noErrors(ana);
});

test("leaving Easy Mode or deleting the family signs it out of its store account and leaves no token behind", async ({ browser }) => {
  const { ana, hid } = await atHarrisTeeter(browser);
  await (await signIn(ana)).close();
  await expect(ana.locator("#storeAdd")).toBeVisible();
  await ana.click("#dlgCancel");

  // Leaving keeps the store, and drops the sign-in.
  await ana.click("#tab-manage");
  await ana.click("#plusLeave");
  await expect(ana.locator("#dialog .menu-note")).toContainText("signed out of your store account");
  await ana.click("#plusLeaveGo");
  await expect(ana.locator("#plusJoin")).toBeVisible();
  expect(await stored(`households/${hid}/private/kroger`)).toBeNull();
  expect(await stored(`households/${hid}/store/kroger`)).toBeNull();
  expect((await stored(`households/${hid}/store/choice`)).fields.storeId.stringValue).toBe("09700025");

  // Back in, signed in again, with another sign-in started and left hanging.
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await (await signIn(ana)).close();
  await expect(ana.locator("#storeAdd")).toBeVisible();
  await ana.click("#dlgCancel");
  expect((await call(ana, "storeSignIn", { hid })).url).toContain("/v1/connect/oauth2/authorize?");
  const pending = async () => ((await stored("storeSignin")).documents || []).filter((d) => d.fields.hid.stringValue === hid).length;
  expect(await pending()).toBe(1);

  await ana.click("#tab-manage");
  await ana.click("#deleteFamily");
  await ana.fill("#deleteConfirm", "The Riveras");
  await ana.click("#deleteGo");
  await expect(ana.locator("#banner .notice")).toHaveText("The Riveras was deleted.");
  for (const p of ["billing/plan", "store/choice", "store/kroger"]) {
    expect(await stored(`households/${hid}/${p}`), p).toBeNull();
  }
  await expect.poll(() => stored(`households/${hid}/private/kroger`)).toBeNull();
  await expect.poll(() => stored(`households/${hid}/private/usage`)).toBeNull();
  await expect.poll(pending).toBe(0);
  noErrors(ana);
});

// The store screens, light and dark, at a small and a large phone width,
// for checking by eye. Written to test-results/screens/.
for (const colorScheme of ["light", "dark"]) {
  for (const width of [375, 430]) {
    test(`store screens ${colorScheme} ${width}`, async ({ browser }) => {
      const ana = await phone(browser, { colorScheme, width, height: 800 });
      const snap = (name, page = ana) => page.screenshot({ path: `test-results/screens/${colorScheme}-${width}-store-${name}.png` });
      await noInternet(ana);
      await startFamily(ana, "The Riveras", "Ana");
      await ana.click("#starterBtn");
      await expect(ana.locator(".tile")).toHaveCount(16);
      for (const n of ["Chili", "Tacos"]) await pick(ana, n);
      await ana.click("#tab-shop");
      await ana.click('[data-plan="chili"]');
      await ana.click('[data-plan="tacos"]');
      await ana.click("#tab-manage");
      for (const [id, list] of Object.entries({ chili: ["Ground beef", "Yellow onion", "Unobtainium", "Kidney beans, 15 oz can"], tacos: ["Tortillas", "Shredded cheddar cheese"] })) {
        await ana.click(`[data-addingr="${id}"]`);
        for (const g of list) {
          await ana.fill(`#ingInput-${id}`, g);
          await ana.click(`[data-addingrgo="${id}"]`);
        }
      }
      await ana.locator("#plusJoin").scrollIntoViewIfNeeded();
      await snap("01-manage-off");
      await ana.click("#plusJoin");
      await expect(ana.locator("#plusLeave")).toBeVisible();

      await ana.click("#tab-shop");
      await ana.evaluate(() => window.scrollTo(0, 0));
      await ana.click("#storeBuy");
      await ana.fill("#storeZip", "00000");
      await ana.click("#storeFind");
      await expect(ana.locator("#storeShare")).toBeVisible();
      await snap("02-no-store-near");
      await ana.fill("#storeZip", "28303");
      await ana.click("#storeFind");
      await expect(ana.locator(".store-pick")).toHaveCount(5);
      await snap("03-stores");
      await teeters(ana).first().click();
      await expect(ana.locator(".store-item")).toHaveCount(5);
      await snap("04-list-sign-in");
      await ana.locator('[data-storerow="yellow-onion"] [data-storechange]').click();
      await expect(ana.locator('[data-storerow="yellow-onion"] .store-option')).toHaveCount(4);
      await snap("05-change");
      await ana.locator('[data-storerow="yellow-onion"] .store-option').nth(1).click();
      await ana.click("#storeSignIn");
      await expect(ana.locator("#storeSignInGo")).toBeVisible();
      await snap("06-continue");
      const [tab] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
      await tab.click("#deny");
      await expect(tab.locator("h1")).toHaveText("Sign-in was not finished");
      await snap("07-page-not-finished", tab);
      await tab.close();
      const done = await signIn(ana);
      await expect(done.locator("h1")).toHaveText("You're signed in");
      await snap("08-page-signed-in", done);
      await done.close();
      await expect(ana.locator("#storeAdd")).toBeVisible();
      await snap("09-ready-to-add");
      await ana.click("#storeAdd");
      await expect(ana.locator(".store-done")).toBeVisible();
      await ana.locator(".store-missing").scrollIntoViewIfNeeded();
      await snap("10-added");
      await ana.click("#dlgCancel");
      await ana.click("#tab-manage");
      await ana.locator("#plusBox").scrollIntoViewIfNeeded();
      await snap("11-manage-signed-in");
    });
  }
}
