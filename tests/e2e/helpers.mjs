import { expect } from "@playwright/test";

export const EMU = "http://127.0.0.1:8181/v1/projects/demo-dinner-decisions/databases/(default)/documents";
export const CODE_SHAPE = /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/;

// A fresh phone: its own storage, its own anonymous identity. Any script
// error on the page fails the test.
export async function phone(browser, opts = {}) {
  const ctx = await browser.newContext({
    baseURL: "http://127.0.0.1:5180",
    viewport: { width: opts.width || 390, height: opts.height || 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: opts.colorScheme || "light",
    ...(opts.userAgent ? { userAgent: opts.userAgent } : {})
  });
  // Headless Chromium on Windows has a real share sheet, which a test cannot
  // press. Taking it away exercises the copy fallback instead.
  await ctx.addInitScript(() => { try { delete Navigator.prototype.share; } catch (e) {} });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  // Anything the Content Security Policy blocks counts as an error too, so
  // every test also checks the policy lets the page do all it needs to.
  page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy/i.test(m.text())) page.errors.push(m.text()); });
  // Holds anonymous sign-in back until the test calls page.releaseSignIn(),
  // to act in the moment before a phone is signed in.
  if (opts.holdSignIn) {
    let release;
    const held = new Promise((r) => { release = r; });
    page.releaseSignIn = release;
    await page.route("**/accounts:signUp*", async (route) => { await held; await route.continue(); });
  }
  await page.goto(opts.url || "/index.html?emu=1");
  if (!opts.url && !opts.holdSignIn) await expect(page.locator("#barStatus")).toHaveText(/Not joined/i);
  return page;
}

// read: how to look in the database the page is using. The live check passes
// its own, which reads the real one.
export async function startFamily(page, family, name, read = stored) {
  await page.click("#welcomeStart");
  await page.fill("#startFamily", family);
  await page.fill("#startName", name);
  await page.click("#startGo");
  await expect(page.locator("#codeShow")).toHaveText(CODE_SHAPE);
  const code = await page.textContent("#codeShow");
  const link = await page.textContent("#codeLink");
  await page.click("#dlgCancel");
  await expect(page.locator("#whoName")).toHaveText(name);
  // The name is written without waiting for the server. Let it land, so a
  // test that reloads straight after does not take the pending write away
  // with the page.
  const hid = await page.evaluate(() => localStorage.getItem("dinner.householdId"));
  await expect.poll(async () => JSON.stringify(await read("households/" + hid + "/people"))).toContain(name);
  return { code, link };
}

export async function joinWith(page, typed) {
  await page.click("#welcomeJoin");
  await page.fill("#joinCode", typed);
  await page.click("#joinGo");
}

export async function addMe(page, name) {
  await expect(page.locator("#whoMenu")).toBeVisible();
  await page.click("#showAddName");
  await page.fill("#personInput", name);
  await page.click("#personAdd");
  await expect(page.locator("#whoName")).toHaveText(name);
}

export async function tile(page, name) {
  return page.locator(".tile", { has: page.locator(".tile-name", { hasText: new RegExp("^" + name + "$") }) });
}

// Picks a meal the way a person does. A tap before this week's votes have
// arrived is ignored on purpose ("Still loading"), so that the phone cannot
// overwrite picks it has not seen yet; like a person, tap again until the
// tile turns on.
export async function pick(page, name) {
  const t = await tile(page, name);
  await expect(async () => {
    if ((await t.getAttribute("aria-pressed")) !== "true") await t.click();
    await expect(t).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
}

// Reads the emulator directly, around the rules, to check what is really
// stored rather than what a page believes.
export async function stored(path) {
  const r = await fetch(EMU + "/" + path, { headers: { Authorization: "Bearer owner" } });
  if (r.status === 404) return null;
  const j = await r.json();
  return j;
}

// "Everyone has voted": the notification addresses a family's phones have
// left (no phone can list them), and what the emulator's server wrote down
// instead of sending (PUSH_SINK=log in functions/.env.local).
export const listValues = (list) => ((list && list.arrayValue && list.arrayValue.values) || []).map((v) => v.stringValue);
export const addresses = async (hid) => ((await stored(`households/${hid}/notify`)) || {}).documents || [];
export const sentTo = async (hid) => (((await stored("config/pushLog/sent")) || {}).documents || [])
  .filter((d) => d.fields.hid.stringValue === hid);

export async function storedCount(collectionPath) {
  const j = await stored(collectionPath);
  return j && j.documents ? j.documents.length : 0;
}

export async function seed(path, fields) {
  const body = { fields: {} };
  for (const [k, v] of Object.entries(fields)) body.fields[k] = { stringValue: v };
  const r = await fetch(EMU + "/" + path, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error("seed " + path + " " + r.status);
}

/* ---------------- Easy Mode ---------------- */

const PIXEL = '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><rect width="44" height="44" fill="#e8eef5"/></svg>';

// Product photos and cart pages are on the stores' real sites; the tests
// never leave this computer.
export async function noInternet(page) {
  const ctx = page.context();
  await ctx.route("https://i5.walmartimages.com/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: PIXEL }));
  await ctx.route("https://www.walmart.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>Walmart cart</title>cart" }));
  await ctx.route("https://www.kroger.com/product/images/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: PIXEL }));
  for (const site of ["harristeeter.com", "kroger.com"]) {
    await ctx.route(`https://www.${site}/cart`, (r) => r.fulfill({ contentType: "text/html", body: `<title>${site} cart</title>cart` }));
  }
}

// The beta's size and who is in it (config/plusBeta), set around the rules.
export async function betaConfig(fields) {
  const body = { fields: {} };
  for (const [k, v] of Object.entries(fields)) {
    body.fields[k] = Array.isArray(v)
      ? { arrayValue: { values: v.map((x) => ({ stringValue: x })) } }
      : { integerValue: String(v) };
  }
  const r = await fetch(EMU + "/config/plusBeta", {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error("config " + r.status);
}

// A family with Chili and Tacos planned and their ingredients listed.
export async function plannedFamily(browser, opts = {}) {
  const ana = await phone(browser, opts);
  await noInternet(ana);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  for (const n of ["Chili", "Tacos"]) await pick(ana, n);
  await ana.click("#tab-shop");
  await ana.click('[data-plan="chili"]');
  await ana.click('[data-plan="tacos"]');
  await ana.click("#tab-manage");
  const ing = opts.ingredients || { chili: ["Ground beef", "Onion", "Unobtainium"], tacos: ["Tortillas", "onion"] };
  for (const [id, list] of Object.entries(ing)) {
    await ana.click(`[data-addingr="${id}"]`);
    for (const g of list) {
      await ana.fill(`#ingInput-${id}`, g);
      await ana.click(`[data-addingrgo="${id}"]`);
    }
  }
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  return { ana, hid };
}

/* ---- Store Accounts ---- */

// One store's row in Store Accounts, by the short name its chain is filed
// under: "hart" is Harris Teeter.
export const acct = (page, chain) => page.locator(`.acct[data-acct="${chain}"]`);

// Opens Store Accounts from the name menu, as whoever runs Manage does.
export async function openAccounts(page) {
  await page.click("#whoBtn");
  await page.click("#whoMenu [data-accounts]");
  await expect(page.locator("#dialog .dialog-title")).toHaveText("Store Accounts");
  await expect(page.locator(".acct").first()).toBeVisible();
}

// From Store Accounts: Connect (or Change Store), a ZIP code, the store by name.
export async function pickStore(page, chain, zip, name) {
  await acct(page, chain).locator("[data-acctconnect]").click();
  await page.fill("#storeZip", zip);
  await page.click("#storeFind");
  await page.locator(".store-pick", { hasText: name }).first().click();
}

// The store's own sign-in page opens in a new tab; `answer` is what the
// shopper taps there. Returns that tab, on the page the store sent it to.
export async function storeSignIn(page, chainName, answer = "#allow") {
  await page.click("#storeSignIn");
  await expect(page.locator("#storeSignInGo")).toHaveText("Continue to " + chainName);
  const [tab] = await Promise.all([page.context().waitForEvent("page"), page.click("#storeSignInGo")]);
  await expect(tab.locator("h1")).toHaveText("Pretend store sign-in");
  await tab.click(answer);
  await tab.waitForURL(/storeCallback/);
  return tab;
}

// Connects one Kroger-family store account from start to finish, and closes
// Store Accounts again.
export async function connectAccount(page, chain, chainName, zip, storeName) {
  await openAccounts(page);
  await pickStore(page, chain, zip, storeName);
  await expect(page.locator("#dialog .dialog-title")).toHaveText("Connect " + chainName);
  await (await storeSignIn(page, chainName)).close();
  await expect(acct(page, chain).locator(".acct-on")).toHaveText("Connected");
  await page.click("#dlgCancel");
}

export function noErrors(...pages) {
  for (const p of pages) expect(p.errors, "script errors on the page").toEqual([]);
}

/* ---- paying for Easy Mode ---- */

// Subscribing opens with config/billing; until then Manage offers the beta.
// null takes the switch away again.
export async function billingOpen(open) {
  const r = await fetch(EMU + "/config/billing", {
    method: open === null ? "DELETE" : "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: open === null ? undefined : JSON.stringify({ fields: { open: { booleanValue: open } } })
  });
  if (!r.ok) throw new Error("billing config " + r.status);
}

// Marks a family as a test family, which may subscribe before subscribing
// opens (admin/billing.mjs does this for real).
export async function billingTester(hid, on = true) {
  const r = await fetch(`${EMU}/households/${hid}/billing/tester`, {
    method: on ? "PATCH" : "DELETE",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: on ? JSON.stringify({ fields: { on: { booleanValue: true } } }) : undefined
  });
  if (!r.ok) throw new Error("billing tester " + r.status);
}

// The pretend Stripe and Google Play (tests/fake-billing.mjs).
export const BILLING = "http://127.0.0.1:5196";
export const billingCalls = async () => (await fetch(BILLING + "/_calls")).json();
// A Google Play purchase the pretend Play will vouch for, made out to a family.
export const playPurchase = (token, hid, basePlan = "monthly", offerId = "") =>
  fetch(BILLING + "/_play", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, hid, basePlan, offerId }) });
export async function planOf(hid) {
  const d = await stored(`households/${hid}/billing/plan`);
  if (!d) return null;
  const f = d.fields;
  if (f.status.stringValue === "beta") return { status: "beta" };
  return { status: f.status.stringValue, source: f.source.stringValue, interval: f.interval.stringValue, renews: f.renews.booleanValue };
}
