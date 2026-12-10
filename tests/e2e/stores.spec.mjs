import { test, expect } from "@playwright/test";
import {
  phone, startFamily, pick, stored, EMU, noErrors, noInternet, betaConfig, plannedFamily,
  acct, openAccounts, pickStore, storeSignIn, connectAccount
} from "./helpers.mjs";

// Easy Mode with the Kroger family of stores on offer: Kroger, Harris Teeter
// and Food 4 Less, each under its own name. A family connects each store it
// shops at once, in Store Accounts: it picks its store by ZIP code and signs
// in on the store's own page. After that the cart button needs no sign-in:
// one connected store takes the list straight away, several ask which.
// The server talks to the pretend Kroger (tests/fake-kroger.mjs), which
// checks the app's keys, the sign-in's proof key and the shopper's token as
// the real one does.
//
// Kroger's rules are part of what is tested: names, prices and photos as
// Kroger gives them, no shopper's ZIP code or chosen products kept, only the
// cart asked for at sign-in, and nothing added without a tap.

const KROGER = "http://127.0.0.1:5198/_calls";
const asked = async () => (await fetch(KROGER)).json();
const knob = (body) => fetch(KROGER, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const title = (page) => page.locator("#dialog .dialog-title");
const today = () => new Date().toISOString().slice(0, 10);
const HT = "Harris Teeter - Highland Centre";

async function put(path, fields) {
  const r = await fetch(EMU + "/" + path, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields })
  });
  if (!r.ok) throw new Error("put " + path + " " + r.status);
}
const remove = (path) => fetch(EMU + "/" + path, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
const krogerStore = (id) => ({ provider: { stringValue: "kroger" }, storeId: { stringValue: id }, updatedAt: { stringValue: "x" } });

const call = (page, name, data) => page.evaluate(([n, d]) =>
  firebase.functions().httpsCallable(n)(d).then((r) => r.data, (e) => String(e.code).replace(/^functions\//, "")), [name, data]);

// Easy Mode on, in a family with a planned list.
async function easyFamily(browser, opts) {
  const { ana, hid } = await plannedFamily(browser, opts);
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  return { ana, hid };
}

// And its Harris Teeter account connected, the matched list showing.
async function atHarrisTeeter(browser, opts) {
  const { ana, hid } = await easyFamily(browser, opts);
  await connectAccount(ana, "hart", "Harris Teeter", "28303", HT);
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await expect(ana.locator(".store-item").first()).toBeVisible();
  return { ana, hid };
}

const upcsShown = (page) => page.evaluate(() => Array.from(document.querySelectorAll("img.store-img")).map((i) => i.src.split("/").pop()));

test.beforeEach(async () => {
  await betaConfig({ cap: 10, hids: [] });
  await knob({ reset: true });
  await remove("config/krogerUsage");
});

test("connect Harris Teeter once in Store Accounts; after that the cart button sends the list with no sign-in, and nothing about it is kept", async ({ browser }) => {
  const { ana, hid } = await plannedFamily(browser);

  // Store Accounts is for whoever runs Manage, in a family with Easy Mode.
  await ana.click("#whoBtn");
  await expect(ana.locator("#whoMenu")).toBeVisible();
  await expect(ana.locator("#whoMenu [data-accounts]")).toHaveCount(0);
  await ana.click("#sheetBackdrop");
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await expect(ana.locator("#plusBox")).toContainText("Store accounts none connected");

  // With nothing connected the cart button leads to Store Accounts.
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Store Accounts");
  await expect(ana.locator("#dialog .menu-note").first()).toHaveText("Connect a store account first. After that, your list goes straight to its cart.");
  // Every store on offer, by its own name; none of the chains left out.
  await expect(ana.locator(".acct-name")).toHaveText(["Kroger", "Harris Teeter", "Food 4 Less", "Walmart"]);
  await expect(ana.locator(".acct-sub")).toHaveText(["Not connected", "Not connected", "Not connected", "Not connected"]);
  await expect(ana.locator("#acctList")).not.toContainText(/Ralphs|Fuel|Clinic|Jewel/);
  // Names only, no store's logo (Mike's call, Dec 6, 2026), and a + to
  // connect each one.
  await expect(ana.locator("#dialog img")).toHaveCount(0);
  await expect(acct(ana, "hart").locator("[data-acctconnect]")).toHaveAttribute("aria-label", "Connect Harris Teeter");
  await expect(acct(ana, "hart").locator("[data-acctconnect] svg")).toHaveCount(1);
  await ana.click("#dlgCancel");

  // The same sheet from the name menu.
  await ana.click("#whoBtn");
  await expect(ana.locator("#whoMenu [data-accounts]")).toHaveText("Connect Store Accounts");
  await ana.click("#whoMenu [data-accounts]");
  await expect(title(ana)).toHaveText("Store Accounts");

  // Step one: which Harris Teeter. Nowhere near: it says so plainly and
  // offers what always works.
  await acct(ana, "hart").locator("[data-acctconnect]").click();
  await expect(title(ana)).toHaveText("Your Harris Teeter");
  await ana.fill("#storeZip", "123");
  await ana.click("#storeFind");
  await expect(ana.locator("#dlgError")).toHaveText("Type a 5-digit ZIP code.");
  await ana.fill("#storeZip", "00000");
  await ana.click("#storeFind");
  await expect(ana.locator("#storeNone")).toContainText("Dinner Decisions can’t send a list to a Harris Teeter near 00000 yet. You can still share or print your list.");
  await expect(ana.locator(".store-pick")).toHaveCount(0);
  await expect(ana.locator("#dlgError")).toHaveText("");
  await ana.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await ana.click("#storeShare");
  await expect(ana.locator("#storeShare")).toHaveText("Copied");
  expect(await ana.evaluate(() => navigator.clipboard.readText())).toContain("• Ground beef");
  await expect(ana.locator("#storePrint")).toHaveText("Print List");

  // Harris Teeters only, by Kroger's own names; the fuel center, the gas
  // station and the clinic Kroger also lists near this ZIP code, and other
  // stores' shops, are not here.
  await ana.fill("#storeZip", "28303");
  await ana.press("#storeZip", "Enter");
  await expect(ana.locator("#storeNone")).toBeHidden();
  await expect(ana.locator(".store-pick-name")).toHaveText([HT, "Harris Teeter - Traemoor Village"]);
  await expect(ana.locator(".store-pick-addr").first()).toHaveText("2800 Raeford Rd, FAYETTEVILLE, NC 28303");
  await ana.locator(".store-pick").first().click();

  // Only the store's id is kept: no ZIP code, name or address.
  await expect(title(ana)).toHaveText("Connect Harris Teeter");
  const kept = (await stored(`households/${hid}/stores/hart`)).fields;
  expect(Object.keys(kept).sort()).toEqual(["provider", "storeId", "updatedAt"]);
  expect(kept.provider.stringValue).toBe("kroger");
  expect(kept.storeId.stringValue).toBe("09700025");

  // Step two: the store's own sign-in page, asking for the cart and nothing else.
  await expect(ana.locator(".store-where-name")).toHaveText(HT);
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  await expect(ana.locator(".store-fine").last()).toHaveText("Dinner Decisions is not affiliated with Harris Teeter.");
  await ana.click("#storeSignIn");
  const link = new URL(await ana.locator("#storeSignInGo").getAttribute("href"));
  expect(link.origin + link.pathname).toBe("http://127.0.0.1:5198/v1/connect/oauth2/authorize");
  expect(link.searchParams.get("scope")).toBe("cart.basic:write");
  expect(link.searchParams.get("code_challenge_method")).toBe("S256");
  await expect(ana.locator("#storeSignInGo")).toHaveAttribute("target", "_blank");
  await expect(ana.locator(".store-fine").first()).toContainText("The sign-in page says Kroger, which Harris Teeter is part of.");

  // Cancelled on the store's page: nothing is connected, and it can be tried again.
  const [cancelled] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  await cancelled.click("#deny");
  await expect(cancelled.locator("h1")).toHaveText("Sign-in was not finished");
  await cancelled.close();
  await expect(ana.locator("#storeSignIn")).toHaveText("Sign In to Harris Teeter");
  expect(await stored(`households/${hid}/links/hart`)).toBeNull();
  expect(await stored(`households/${hid}/private/store-hart`)).toBeNull();

  // Signed in: the store's page hands back to Dinner Decisions, and the app
  // is back at Store Accounts by itself, showing the account connected.
  const tab = await storeSignIn(ana, "Harris Teeter");
  await expect(tab.locator("h1")).toHaveText("Your store account is connected");
  // It says which family: a shopper sent someone else's sign-in link would
  // see a family that is not theirs.
  await expect(tab.locator("p")).toContainText("to The Riveras in Dinner Decisions");
  await expect(tab.locator("a")).toHaveAttribute("href", "http://127.0.0.1:5180/index.html?emu=1#accounts");
  const callback = tab.url();
  await tab.screenshot({ path: "test-results/screens/stores-connected-page.png" });
  await tab.close();
  await expect(title(ana)).toHaveText("Store Accounts");
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await expect(acct(ana, "hart").locator(".acct-sub")).toHaveText([HT, "2800 Raeford Rd, FAYETTEVILLE, NC 28303"]);
  await expect(acct(ana, "kroger").locator(".acct-sub")).toHaveText("Not connected");

  // The same link from the store a second time is refused.
  expect(await (await fetch(callback)).text()).toContain("That sign-in link has expired");

  // Phones see only that the account is signed in. The tokens are in a
  // record no phone can read, and locked: they are not there in plain sight.
  expect((await stored(`households/${hid}/links/hart`)).fields.linked.booleanValue).toBe(true);
  const box = (await stored(`households/${hid}/private/store-hart`)).fields.box.stringValue;
  expect(box).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
  expect(box).not.toMatch(/refresh-|access-/);
  await ana.click("#dlgCancel");

  // The cart button now goes straight to the list at that store: no ZIP
  // code, no sign-in.
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await expect(ana.locator(".store-where-name")).toHaveText(HT);
  await expect(ana.locator(".store-where-addr")).toHaveText("2800 Raeford Rd, FAYETTEVILLE, NC 28303");
  await expect(ana.locator(".store-item")).toHaveCount(3);
  await expect(ana.locator(".store-for")).toHaveText(["For Ground beef", "For Onion", "For Tortillas"]);
  await expect(ana.locator(".store-missing")).toContainText("Unobtainium");
  await expect(ana.locator("#storeSignIn")).toHaveCount(0);
  const beef = ana.locator('[data-storerow="ground-beef"]');
  await expect(beef.locator(".store-row .store-name")).toHaveText("Harris Teeter™ Ground Beef");
  await expect(beef.locator(".store-row .store-price")).toHaveText("$2.49 · 16 oz");
  await expect(beef.locator("img.store-img")).toHaveAttribute("src", /^https:\/\/www\.kroger\.com\/product\/images\/small\/front\/\d{13}$/);

  // Other choices: the store's own names in full, the sale price while there
  // is one, a by-the-pound price said as one, and nothing sold on the shelf only.
  const onion = ana.locator('[data-storerow="onion"]');
  await onion.locator("[data-storechange]").click();
  await expect(onion.locator(".store-option")).toHaveCount(4);
  await expect(onion.locator(".store-options")).not.toContainText("Shelf Only");
  await expect(onion.locator(".store-option").nth(2).locator(".store-price")).toHaveText("$6.12 / 1 lb");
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

  await expect(ana.locator("#storeAdd")).toHaveText("Add to Harris Teeter Cart");
  await expect(ana.locator(".store-fine").first()).toContainText("2 items go into your Harris Teeter cart, one of each.");
  await expect(ana.locator(".store-fine").last()).toHaveText("Dinner Decisions is not affiliated with Harris Teeter.");
  expect((await asked()).carts).toEqual([]); // nothing is added until the button is tapped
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

  // Kroger does not allow keeping what a shopper chose: nothing is remembered,
  // and next time the list is searched afresh, with the first choices again.
  expect(await stored(`households/${hid}/matches/onion`)).toBeNull();
  expect(await stored(`households/${hid}/matches/ground-beef`)).toBeNull();
  await ana.click("#dlgCancel");
  const before = (await asked()).searches;
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await expect(onion.locator(".store-row .store-name")).toHaveText("Harris Teeter™ Onion");
  await expect(ana.locator("#storeAdd")).toBeVisible();
  expect((await asked()).searches - before).toBe(4); // Ground beef, Onion, Tortillas, Unobtainium
  await ana.click("#dlgCancel");
  await ana.click("#tab-manage");
  await expect(ana.locator("#plusBox")).toContainText("Store accounts 1 connected");
  noErrors(ana);
});

test("several accounts at once: the cart button asks which store, and each can be changed or disconnected on its own", async ({ browser }) => {
  const { ana, hid } = await easyFamily(browser);
  await connectAccount(ana, "hart", "Harris Teeter", "28303", HT);

  // A second account, at Kroger. Near Loveland, Ohio the real Kroger also
  // answers with a fuel center and a delivery warehouse under the Kroger
  // name: neither is a store to pick.
  await openAccounts(ana);
  await acct(ana, "kroger").locator("[data-acctconnect]").click();
  await expect(title(ana)).toHaveText("Your Kroger");
  await ana.fill("#storeZip", "45140");
  await ana.click("#storeFind");
  await expect(ana.locator(".store-pick-name")).toHaveText(["Kroger - Loveland", "Kroger - Miami Township"]);
  await expect(ana.locator("#storeList")).not.toContainText(/Fuel|Spoke/);
  await ana.locator(".store-pick").first().click();
  await expect(title(ana)).toHaveText("Connect Kroger");
  await ana.click("#storeSignIn");
  await expect(ana.locator(".store-fine").first()).toHaveText("Kroger’s own sign-in page opens. Sign in there, then come back here.");
  await ana.click("#dlgClose");
  // Picked but not signed in: the row says so, and the list cannot go there yet.
  await openAccounts(ana);
  await expect(acct(ana, "kroger").locator(".acct-sub").first()).toHaveText("Kroger - Loveland · not signed in");
  await acct(ana, "kroger").locator("[data-acctsignin]").click();
  await expect(title(ana)).toHaveText("Connect Kroger");
  await (await storeSignIn(ana, "Kroger")).close();
  await expect(acct(ana, "kroger").locator(".acct-on")).toHaveText("Connected");
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await ana.screenshot({ path: "test-results/screens/stores-two-accounts.png" });
  await ana.click("#dlgCancel");
  expect((await asked()).signIns).toBe(2);

  // Two stores connected: the cart button asks which one, and that is all it asks.
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send To");
  await expect(ana.locator(".store-pick-name")).toHaveText(["Kroger - Loveland", HT]);
  await ana.screenshot({ path: "test-results/screens/stores-send-to.png" });
  await ana.locator(".store-pick", { hasText: "Kroger - Loveland" }).click();
  await expect(title(ana)).toHaveText("Send to Kroger");
  await expect(ana.locator(".store-item")).toHaveCount(3);
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Kroger cart.");
  await expect(ana.locator("#storeOpenCart")).toHaveAttribute("href", "https://www.kroger.com/cart");
  await ana.click("#dlgCancel");
  await ana.click("#storeBuy");
  await ana.locator(".store-pick", { hasText: HT }).click();
  await expect(title(ana)).toHaveText("Send to Harris Teeter");
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Harris Teeter cart.");
  expect((await asked()).carts).toHaveLength(2);

  // From the list, Store Accounts is one tap away.
  await ana.locator("#storeWhere [data-accounts]").click();
  await expect(title(ana)).toHaveText("Store Accounts");

  // Change Store keeps the sign-in: a different Harris Teeter, no signing in again.
  await pickStore(ana, "hart", "28303", "Harris Teeter - Traemoor Village");
  await expect(title(ana)).toHaveText("Store Accounts");
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await expect(acct(ana, "hart").locator(".acct-sub").first()).toHaveText("Harris Teeter - Traemoor Village");
  expect((await stored(`households/${hid}/stores/hart`)).fields.storeId.stringValue).toBe("09700393");
  expect((await asked()).signIns).toBe(2);

  // Disconnect one: its tokens and its store go, the other is untouched.
  await acct(ana, "hart").locator("[data-acctdrop]").click();
  await expect(acct(ana, "hart").locator(".acct-sub").first()).toHaveText("Not connected");
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveCount(0);
  await expect(acct(ana, "kroger").locator(".acct-on")).toHaveText("Connected");
  for (const p of ["private/store-hart", "links/hart", "stores/hart"]) {
    expect(await stored(`households/${hid}/${p}`), p).toBeNull();
  }
  expect((await stored(`households/${hid}/links/kroger`)).fields.linked.booleanValue).toBe(true);
  expect(await stored(`households/${hid}/private/store-kroger`)).not.toBeNull();
  await ana.click("#dlgCancel");

  // One store again: straight to its list.
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Kroger");
  await ana.click("#dlgCancel");
  await ana.click("#tab-manage");
  await expect(ana.locator("#plusBox")).toContainText("Store accounts 1 connected");
  await ana.locator("#plusBox [data-accounts]").click();
  await expect(title(ana)).toHaveText("Store Accounts");
  noErrors(ana);
});

test("coming back from the store's sign-in page lands on Store Accounts, even in the same tab", async ({ browser }) => {
  const { ana } = await easyFamily(browser);
  await connectAccount(ana, "hart", "Harris Teeter", "28303", HT);
  // The link on the store's "connected" page, followed where the app was.
  await ana.goto("/index.html?emu=1#accounts");
  await ana.reload();
  await expect(title(ana)).toHaveText("Store Accounts");
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  expect(new URL(ana.url()).hash).toBe("");
  // A phone without Manage is not taken there.
  const bo = await phone(browser, { url: "/index.html?emu=1#accounts" });
  await expect(bo.locator("#barStatus")).toHaveText(/Not joined/i);
  await expect(bo.locator("#dialog")).toHaveCount(0);
  noErrors(ana, bo);
});

test("the sign-in lasts: an expired pass is renewed once however many phones send, and a withdrawn one asks the family to connect again", async ({ browser }) => {
  const { ana, hid } = await atHarrisTeeter(browser);
  const upcs = await upcsShown(ana);
  expect(upcs).toHaveLength(3);

  // Half an hour on, the store no longer takes the pass it gave. Two sends
  // at the same moment renew it once between them: a renewal works only once.
  await knob({ expireAccess: true });
  const both = await Promise.all([
    call(ana, "storeSend", { hid, chain: "hart", items: upcs }),
    call(ana, "storeSend", { hid, chain: "hart", items: upcs.slice(0, 1) })
  ]);
  expect(both).toEqual([{ added: 3 }, { added: 1 }]);
  const seen = await asked();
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

  // Six months unused, or withdrawn by the shopper: the dead tokens are
  // thrown away, and the family is sent to Store Accounts to connect again.
  await knob({ revoke: true });
  await ana.click("#storeAdd");
  await expect(ana.locator("#dlgError")).toHaveText("Connect this store account again in Store Accounts.");
  await expect(ana.locator("#storeAdd")).toHaveCount(0);
  await expect(ana.locator("#storeFoot [data-accounts]")).toHaveText("Connect Harris Teeter");
  expect(await stored(`households/${hid}/private/store-hart`)).toBeNull();
  expect(await stored(`households/${hid}/links/hart`)).toBeNull();
  await ana.locator("#storeFoot [data-accounts]").click();
  await expect(acct(ana, "hart").locator(".acct-sub").first()).toHaveText(HT + " · not signed in");
  await acct(ana, "hart").locator("[data-acctsignin]").click();
  await (await storeSignIn(ana, "Harris Teeter")).close();
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");
  await ana.click("#storeBuy");
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Harris Teeter cart.");
  noErrors(ana);
});

test("only the family's own phones can use its store accounts, and only with Easy Mode, real products and a daily limit", async ({ browser }) => {
  const { ana, hid } = await atHarrisTeeter(browser);
  const upc = "0001111091682";
  await ana.click("#dlgCancel");

  // A phone from another family cannot act for this one.
  const eve = await phone(browser);
  await startFamily(eve, "The Eves", "Eve");
  for (const [name, data] of [
    ["storeSend", { hid, chain: "hart", items: [upc] }], ["storeSignIn", { hid, chain: "hart" }], ["storeSignOut", { hid, chain: "hart" }],
    ["storeMatch", { hid, chain: "hart", items: ["Onion"] }], ["storeAccounts", { hid }], ["storeFind", { hid, zip: "28303" }]
  ]) {
    expect(await call(eve, name, data), name).toBe("permission-denied");
  }
  // Nor use the stores for its own family without Easy Mode.
  const eveHid = await eve.evaluate(() => localStorage.getItem("dinner.householdId"));
  for (const [name, data] of [["storeAccounts", { hid: eveHid }], ["storeSignIn", { hid: eveHid, chain: "hart" }], ["storeSend", { hid: eveHid, chain: "hart", items: [upc] }]]) {
    expect(await call(eve, name, data), name).toBe("failed-precondition");
  }
  expect((await stored(`households/${hid}/links/hart`)).fields.linked.booleanValue).toBe(true);

  // Only real product ids, a real store name, and not an endless list.
  expect(await call(ana, "storeSend", { hid, chain: "hart", items: [] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, chain: "hart", items: ["123"] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, chain: "hart", items: [upc, "<script>"] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, chain: "hart", items: Array.from({ length: 61 }, (_, i) => String(1000000000000 + i)) })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, chain: "../private", items: [upc] })).toBe("invalid-argument");
  expect(await call(ana, "storeSend", { hid, items: [upc] })).toBe("invalid-argument");
  // An account that was never connected has no cart to add to.
  expect(await call(ana, "storeSend", { hid, chain: "kroger", items: [upc] })).toBe("failed-precondition");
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
  expect(await call(ana, "storeSignOut", { hid, chain: "hart" })).toEqual({ linked: false });
  const started = await call(ana, "storeSignIn", { hid, chain: "hart" });
  const state = new URL(started.url).searchParams.get("state");
  await put(`storeSignin/${state}`, { hid: { stringValue: hid }, chain: { stringValue: "hart" }, uid: { stringValue: "whoever" }, verifier: { stringValue: "v" }, expiresAt: { integerValue: String(Date.now() - 1000) } });
  expect(await (await fetch(`${back}?code=late&state=${state}`)).text()).toContain("That sign-in link has expired");
  expect(await stored(`households/${hid}/links/hart`)).toBeNull();
  await openAccounts(ana);
  await acct(ana, "hart").locator("[data-acctsignin]").click();
  await (await storeSignIn(ana, "Harris Teeter")).close();
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");

  // Records for chains that are not on offer cost nothing: a phone that files
  // 130 made-up Kroger stores does not use up the family's lookups for the day.
  // What is counted is the chain list (1) and the one real store (2).
  await ana.evaluate(([h, id]) => {
    const b = firebase.firestore().batch();
    const stores = firebase.firestore().collection("households").doc(h).collection("stores");
    for (let i = 0; i < 130; i++) b.set(stores.doc("junk" + i), { provider: "kroger", storeId: id, updatedAt: "x" });
    return b.commit();
  }, [hid, "09700025"]);
  await remove(`households/${hid}/private/usage`);
  const listed = await call(ana, "storeAccounts", { hid });
  expect(listed.accounts.map((a) => a.chain)).toContain("hart");
  expect((await stored(`households/${hid}/private/usage`)).fields.krogerStores.integerValue).toBe("3");

  // The day's counts start over each day; the running totals and last day do not.
  await put(`households/${hid}/private/usage`, {
    day: { stringValue: "2026-01-01" }, krogerStores: { integerValue: "100" },
    totals: { mapValue: { fields: { krogerStores: { integerValue: "500" }, walmart: { integerValue: "7" } } } },
    last: { mapValue: { fields: { walmart: { stringValue: "2026-01-01" } } } }
  });
  await call(ana, "storeAccounts", { hid });
  const use = (await stored(`households/${hid}/private/usage`)).fields;
  expect(use.day.stringValue).toBe(today());
  expect(use.krogerStores.integerValue).toBe("3");
  expect(use.totals.mapValue.fields.krogerStores.integerValue).toBe("503");
  expect(use.totals.mapValue.fields.walmart.integerValue).toBe("7");
  expect(use.last.mapValue.fields.krogerStores.stringValue).toBe(today());
  expect(use.last.mapValue.fields.walmart.stringValue).toBe("2026-01-01");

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

test("only the chains on the list are offered: a Ralphs is never shown, and nothing can be matched at it or sent to it", async ({ browser }) => {
  const { ana, hid } = await easyFamily(browser);
  await openAccounts(ana);
  await expect(ana.locator(".acct-name")).toHaveText(["Kroger", "Harris Teeter", "Food 4 Less", "Walmart"]);

  // Where the only store nearby is a chain that is not offered: the same
  // plain message as anywhere the app cannot send to, with Share and Print.
  await acct(ana, "food4less").locator("[data-acctconnect]").click();
  await expect(title(ana)).toHaveText("Your Food 4 Less");
  await ana.fill("#storeZip", "90807");
  await ana.click("#storeFind");
  await expect(ana.locator("#storeNone")).toContainText("Dinner Decisions can’t send a list to a Food 4 Less near 90807 yet. You can still share or print your list.");
  await expect(ana.locator(".store-pick")).toHaveCount(0);
  await expect(ana.locator("#storeShare")).toBeVisible();
  await expect(ana.locator("#storePrint")).toBeVisible();

  // Where both are near: the Food 4 Less, by its own name; the Ralphs is not there.
  await ana.fill("#storeZip", "90221");
  await ana.click("#storeFind");
  await expect(ana.locator(".store-pick-name")).toHaveText(["Food 4 Less - Gateway Plaza SC"]);
  await ana.locator(".store-pick").first().click();
  await expect(title(ana)).toHaveText("Connect Food 4 Less");
  await (await storeSignIn(ana, "Food 4 Less")).close();
  await expect(acct(ana, "food4less").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(title(ana)).toHaveText("Send to Food 4 Less");
  await expect(ana.locator("#storeAdd")).toHaveText("Add to Food 4 Less Cart");
  const upcs = await upcsShown(ana);
  await ana.click("#dlgCancel");

  // A phone can write any store id as its family's store. The server looks
  // the store up before using it: at the Ralphs nothing is matched, and a
  // signed-in family's list cannot be sent, whatever the page asks.
  const before = await asked();
  await put(`households/${hid}/stores/food4less`, krogerStore("70300196"));
  expect(await call(ana, "storeMatch", { hid, chain: "food4less", items: ["Onion"] })).toBe("failed-precondition");
  expect(await call(ana, "storeSend", { hid, chain: "food4less", items: upcs })).toBe("failed-precondition");
  // Nor a store filed under another chain's name: a Harris Teeter as "Food 4
  // Less" would send a list to the wrong account's cart.
  await put(`households/${hid}/stores/food4less`, krogerStore("09700025"));
  expect(await call(ana, "storeMatch", { hid, chain: "food4less", items: ["Onion"] })).toBe("failed-precondition");
  expect(await call(ana, "storeSend", { hid, chain: "food4less", items: upcs })).toBe("failed-precondition");
  // Nor a chain that is not on the list at all, or a fuel center.
  await put(`households/${hid}/stores/ralphs`, krogerStore("70300196"));
  expect(await call(ana, "storeMatch", { hid, chain: "ralphs", items: ["Onion"] })).toBe("failed-precondition");
  expect(await call(ana, "storeSignIn", { hid, chain: "ralphs" })).toBe("failed-precondition");
  await put(`households/${hid}/stores/kroger`, krogerStore("01400901"));
  expect(await call(ana, "storeMatch", { hid, chain: "kroger", items: ["Onion"] })).toBe("failed-precondition");
  const after = await asked();
  expect(after.searches).toBe(before.searches);
  expect(after.carts).toEqual([]);

  // The family sees it plainly, and can pick another store.
  await put(`households/${hid}/stores/food4less`, krogerStore("70300196"));
  await remove(`households/${hid}/stores/ralphs`);
  await remove(`households/${hid}/stores/kroger`);
  await ana.click("#storeBuy");
  await expect(ana.locator("#dlgError")).toHaveText("That store is not available any more. Pick another store.");
  await expect(ana.locator(".store-item")).toHaveCount(0);
  await ana.locator("#storeWhere [data-accounts]").click();
  await expect(acct(ana, "food4less").locator(".acct-sub")).toHaveText("The store you picked is no longer available");
  await pickStore(ana, "food4less", "90221", "Food 4 Less");
  await expect(acct(ana, "food4less").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");
  await ana.click("#storeBuy");
  await ana.click("#storeAdd");
  await expect(ana.locator(".store-done")).toHaveText("3 items are in your Food 4 Less cart.");
  await expect(ana.locator("#storeOpenCart")).toHaveAttribute("href", "https://www.food4less.com/cart");
  noErrors(ana);
});

test("leaving Easy Mode or deleting the family disconnects every store account and leaves no token behind", async ({ browser }) => {
  const { ana, hid } = await easyFamily(browser);
  await connectAccount(ana, "hart", "Harris Teeter", "28303", HT);
  await connectAccount(ana, "kroger", "Kroger", "45140", "Kroger - Loveland");

  // Leaving keeps the stores, and drops the sign-ins.
  await ana.click("#tab-manage");
  await ana.click("#plusLeave");
  await expect(ana.locator("#dialog .menu-note")).toContainText("your store accounts are disconnected");
  await ana.click("#plusLeaveGo");
  await expect(ana.locator("#plusJoin")).toBeVisible();
  for (const chain of ["hart", "kroger"]) {
    expect(await stored(`households/${hid}/private/store-${chain}`), chain).toBeNull();
    expect(await stored(`households/${hid}/links/${chain}`), chain).toBeNull();
  }
  expect((await stored(`households/${hid}/stores/hart`)).fields.storeId.stringValue).toBe("09700025");

  // Back in: the stores are still picked, and need signing in again.
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await openAccounts(ana);
  await expect(acct(ana, "hart").locator(".acct-sub").first()).toHaveText(HT + " · not signed in");
  await acct(ana, "hart").locator("[data-acctsignin]").click();
  await (await storeSignIn(ana, "Harris Teeter")).close();
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");
  // Another sign-in started and left hanging.
  expect((await call(ana, "storeSignIn", { hid, chain: "kroger" })).url).toContain("/v1/connect/oauth2/authorize?");
  const pending = async () => ((await stored("storeSignin")).documents || []).filter((d) => d.fields.hid.stringValue === hid).length;
  expect(await pending()).toBe(1);

  await ana.click("#tab-manage");
  await ana.click("#deleteFamily");
  await ana.fill("#deleteConfirm", "The Riveras");
  await ana.click("#deleteGo");
  await expect(ana.locator("#banner .notice")).toHaveText("The Riveras was deleted.");
  for (const p of ["billing/plan", "stores/hart", "stores/kroger", "links/hart"]) {
    expect(await stored(`households/${hid}/${p}`), p).toBeNull();
  }
  await expect.poll(() => stored(`households/${hid}/private/store-hart`)).toBeNull();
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
      await ana.locator("#plusBox").scrollIntoViewIfNeeded();
      await snap("02-manage-on");

      await ana.evaluate(() => window.scrollTo(0, 0));
      await ana.click("#whoBtn");
      await expect(ana.locator("#whoMenu [data-accounts]")).toBeVisible();
      await snap("03-name-menu");
      await ana.click("#whoMenu [data-accounts]");
      await expect(ana.locator(".acct")).toHaveCount(4);
      await snap("04-accounts-none");
      await acct(ana, "hart").locator("[data-acctconnect]").click();
      await ana.fill("#storeZip", "00000");
      await ana.click("#storeFind");
      await expect(ana.locator("#storeShare")).toBeVisible();
      await snap("05-no-store-near");
      await ana.fill("#storeZip", "28303");
      await ana.click("#storeFind");
      await expect(ana.locator(".store-pick")).toHaveCount(2);
      await snap("06-pick-store");
      await ana.locator(".store-pick").first().click();
      await expect(ana.locator("#storeSignIn")).toBeVisible();
      await snap("07-sign-in");
      await ana.click("#storeSignIn");
      await expect(ana.locator("#storeSignInGo")).toBeVisible();
      await snap("08-continue");
      const [tab] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
      await tab.click("#deny");
      await expect(tab.locator("h1")).toHaveText("Sign-in was not finished");
      await snap("09-page-not-finished", tab);
      await tab.close();
      const done = await storeSignIn(ana, "Harris Teeter");
      await expect(done.locator("h1")).toHaveText("Your store account is connected");
      await snap("10-page-connected", done);
      await done.close();
      await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
      await snap("11-accounts-one");
      await ana.click("#dlgCancel");

      await ana.click("#tab-shop");
      await ana.evaluate(() => window.scrollTo(0, 0));
      await ana.click("#storeBuy");
      await expect(ana.locator(".store-item")).toHaveCount(5);
      await snap("12-list");
      await ana.locator('[data-storerow="yellow-onion"] [data-storechange]').click();
      await expect(ana.locator('[data-storerow="yellow-onion"] .store-option')).toHaveCount(4);
      await snap("13-change");
      await ana.locator('[data-storerow="yellow-onion"] .store-option').nth(2).click();
      await ana.click("#storeAdd");
      await expect(ana.locator(".store-done")).toBeVisible();
      await ana.locator(".store-missing").scrollIntoViewIfNeeded();
      await snap("14-added");
      await ana.click("#dlgCancel");
      await ana.click("#tab-manage");
      await ana.locator("#plusBox").scrollIntoViewIfNeeded();
      await snap("15-manage-connected");
    });
  }
}

test("when the gateway in front of Kroger turns the app away, Store Accounts still offers Walmart and says which stores are not answering", async ({ browser }) => {
  const { ana } = await easyFamily(browser);
  await knob({ gateway: true });

  await openAccounts(ana);
  await expect(acct(ana, "walmart")).toBeVisible();
  await expect(ana.locator(".acct")).toHaveCount(1);
  await expect(ana.locator("#acctNote")).toHaveText("Kroger, Harris Teeter and Food 4 Less are not answering right now. Try again later.");
  await expect(ana.locator("#dlgError")).toBeHidden();

  // Walmart connects as usual.
  await acct(ana, "walmart").locator("[data-acctconnect]").click();
  await ana.fill("#storeZip", "28303");
  await ana.click("#storeFind");
  await ana.locator(".store-pick", { hasText: "Walmart" }).first().click();
  await expect(acct(ana, "walmart").locator(".acct-on")).toHaveText("Connected");
  await expect(ana.locator("#acctNote")).toBeVisible();

  // Once Kroger answers again its stores are back and the line is gone.
  await knob({ reset: true });
  await ana.click("#dlgCancel");
  await openAccounts(ana);
  await expect(ana.locator(".acct")).toHaveCount(4);
  await expect(ana.locator("#acctNote")).toHaveCount(0);
  noErrors(ana);
});
