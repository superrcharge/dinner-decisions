// The page as it runs inside the store apps. A stand-in for Capacitor's
// native layer is put in place before the page loads: it says "native", and
// each plugin records every call (in localStorage, outside the page's own
// dinner.* keys, so it survives reloads and the delete wipe). The real
// plugins are exercised on a device (tests/android); this checks the page's
// side.

import { test, expect } from "@playwright/test";
import { phone, startFamily, joinWith, addMe, pick, seed, stored, acct, betaConfig, noInternet, addresses, sentTo, listValues, noErrors, billingOpen, billingCalls, playPurchase, planOf } from "./helpers.mjs";

const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

function fakeNative(o) {
  const log = (kind, arg) => {
    const all = JSON.parse(localStorage.getItem("test.ln") || "[]");
    all.push([kind, arg === undefined ? null : arg]);
    localStorage.setItem("test.ln", JSON.stringify(all));
  };
  const push = () => ({ permission: o.pushPermission || "granted", token: o.pushToken || "",
    ...JSON.parse(localStorage.getItem("test.push") || "{}") });
  const fakes = {
    LocalNotifications: {
      requestPermissions: async () => { log("permission", o.permission); return { display: o.permission }; },
      schedule: async (x) => { log("schedule", x); return { notifications: [] }; },
      cancel: async (x) => { log("cancel", x); }
    },
    Share: { share: async (x) => { log("share", x); return {}; } },
    Haptics: { impact: async (x) => { log("haptic", x); } },
    Filesystem: {
      writeFile: async (x) => {
        log("file", { path: x.path, directory: x.directory, head: atob(x.data).slice(0, 9) });
        return { uri: "file:///cache/" + encodeURIComponent(x.path) };
      }
    },
    App: {
      addListener: async (name, fn) => { window.fakeAppEvents = window.fakeAppEvents || {}; window.fakeAppEvents[name] = fn; return { remove() {} }; },
      getLaunchUrl: async () => (o.launchUrl ? { url: o.launchUrl } : undefined)
    },
    // The phone's own Cloud Messaging ("Everyone has voted"). test.push in
    // localStorage changes its answers mid-test, as a person changing the
    // phone's settings would.
    FirebaseMessaging: {
      checkPermissions: async () => ({ receive: push().permission }),
      requestPermissions: async () => { log("pushAsk"); return { receive: push().permission }; },
      createChannel: async (x) => {
        if (o.platform === "ios") throw new Error("Not available on iOS.");
        log("pushChannel", x);
      },
      getToken: async () => { log("pushToken"); return { token: push().token }; },
      deleteToken: async () => { log("pushDelete"); }
    },
    // The phone vouching for the app to Firebase (App Attest on an iPhone,
    // Play Integrity on Android), for Easy Mode's server.
    FirebaseAppCheck: {
      initialize: async (x) => { log("appCheckStart", x); },
      getToken: async (x) => { log("appCheckToken", x); return { token: o.appCheckToken || "pass-from-the-phone", expireTimeMillis: Date.now() + 3600000 }; }
    },
    // The browser sheet a store's sign-in page opens in. Here it opens as a
    // new tab, so the test can sign in on it.
    Browser: {
      open: async (x) => { log("browserOpen", x); window.open(x.url, "_blank"); },
      close: async () => { log("browserClose"); },
      addListener: async (name, fn) => { window.fakeBrowserEvents = window.fakeBrowserEvents || {}; window.fakeBrowserEvents[name] = fn; return { remove() {} }; }
    },
    AgeSignals: {
      requestAgeRange: async (x) => { log("ageAsk", x); return JSON.parse(localStorage.getItem("test.age") || '{"status":"NOT_SHARED"}'); },
      getRegulatoryRequirements: async () => { log("ageRules"); return { ageAssuranceRequired: !!o.ageRequired, regulatoryFeatures: [] }; }
    }
  };
  if (o.platform !== "ios") {
    fakes.Print = {
      print: async (x) => {
        log("print", { name: x.name, printing: document.body.classList.contains("printing"),
          items: [...document.querySelectorAll("#printSheet li span:first-child")].map((e) => e.textContent) });
      }
    };
  }
  // Google Play's purchase sheet (Android). It hands back the purchase
  // token a test has made out at the pretend Play (playPurchase), or is
  // closed without buying.
  if (o.platform !== "ios" && !o.noPurchases) {
    fakes.NativePurchases = {
      // Each base plan with and without the free week, as Play lists them.
      getProducts: async () => ({
        products: ["monthly", "yearly"].flatMap((plan) => [
          { identifier: plan, planIdentifier: "easy_mode", offerId: null, offerToken: "offer-" + plan },
          { identifier: plan, planIdentifier: "easy_mode", offerId: "free-trial", offerToken: "offer-" + plan + "-free-trial" }
        ])
      }),
      purchaseProduct: async (x) => {
        log("purchase", x);
        const token = localStorage.getItem("test.playToken");
        if (!token) { const e = new Error("User cancelled the purchase"); e.code = "USER_CANCELLED"; throw e; }
        return { transactionId: token, purchaseToken: token, productIdentifier: x.productIdentifier };
      }
    };
  }
  // An app built before the notification switch reached the apps.
  if (o.noPush) delete fakes.FirebaseMessaging;
  // An app built before Easy Mode reached the apps (version 1.0).
  if (o.noEasyMode) { delete fakes.FirebaseAppCheck; delete fakes.Browser; }
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => o.platform || "android",
    isPluginAvailable: (n) => n in fakes,
    registerPlugin: (n) => fakes[n]
  };
}

async function appPhone(browser, opts = {}) {
  const o = { permission: "granted", ...opts };
  const page = await phone(browser, { url: "about:blank", ...(o.platform === "ios" ? { userAgent: IPHONE_UA } : {}) });
  await page.context().addInitScript(fakeNative, o);
  await page.goto("/index.html?emu=1");
  await expect(page.locator("#barStatus")).toHaveText(/Not joined/i);
  return page;
}

const calls = (page, kind) => page.evaluate((k) =>
  JSON.parse(localStorage.getItem("test.ln") || "[]").filter((c) => c[0] === k).map((c) => c[1]), kind);

test("on the website there is no reminders switch and invites use the page's own address", async ({ browser }) => {
  const web = await phone(browser);
  const { link } = await startFamily(web, "The Riveras", "Ana");
  expect(link.startsWith("http://127.0.0.1:5180/index.html?emu=1#join=")).toBe(true);
  await web.click("#whoBtn");
  await expect(web.locator("#whoMenu")).toContainText("Delete My Data");
  await expect(web.locator("#remindToggle")).toHaveCount(0);
  await expect(web.locator("#whoMenu")).not.toContainText("Vote reminders");
  noErrors(web);
});

test("in the app, invites point at the website and vote reminders switch on and off", async ({ browser }) => {
  const ana = await appPhone(browser);
  const { code, link } = await startFamily(ana, "The Riveras", "Ana");
  // Another phone cannot open the app's own address, so the link is the site's.
  expect(link).toBe("https://dinnerdecisions.app/#join=" + code.replace("-", ""));

  await ana.click("#whoBtn");
  const toggle = ana.locator("#remindToggle");
  await expect(toggle).toHaveText("Turn On");
  await expect(ana.locator("#remindNote")).toHaveText("Sundays at 9 AM, on this phone.");

  await toggle.click();
  await expect(toggle).toHaveText("Turn Off");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(ana.locator("#remindNote")).toHaveText("Sundays at 9 AM, on this phone.");
  const scheduled = await calls(ana, "schedule");
  expect(scheduled).toHaveLength(1);
  const n = scheduled[0].notifications[0];
  expect(n.id).toBe(7001);
  expect(n.schedule.on).toEqual({ weekday: 1, hour: 9, minute: 0 });
  // No trip to Android's "Alarms & reminders" settings for a weekly nudge.
  expect(n.isExactNotification).toBe(false);
  expect(n.body).toContain("Pick the dinners");

  // Remembered across a restart.
  await ana.reload();
  await ana.click("#whoBtn");
  await expect(ana.locator("#remindToggle")).toHaveText("Turn Off");

  await ana.click("#remindToggle");
  await expect(ana.locator("#remindToggle")).toHaveText("Turn On");
  expect(await calls(ana, "cancel")).toEqual([{ notifications: [{ id: 7001 }] }]);
  expect(await ana.evaluate(() => localStorage.getItem("dinner.reminders"))).toBeNull();
  noErrors(ana);
});

test("in the app, a phone with notifications blocked says so and stays off", async ({ browser }) => {
  const ana = await appPhone(browser, { permission: "denied" });
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#whoBtn");
  await ana.click("#remindToggle");
  await expect(ana.locator("#remindNote")).toHaveText("Notifications are turned off for Dinner Decisions in this phone’s settings.");
  await expect(ana.locator("#remindToggle")).toHaveText("Turn On");
  expect(await calls(ana, "schedule")).toEqual([]);
  noErrors(ana);
});

test("in the app, leaving the family or deleting my data stops the reminders", async ({ browser }) => {
  const ana = await appPhone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");

  const ben = await appPhone(browser);
  await joinWith(ben, code);
  await ben.click('#whoMenu [data-person]:has-text("Ana")');
  await ben.click("#whoBtn");
  await ben.click("#remindToggle");
  await expect(ben.locator("#remindToggle")).toHaveText("Turn Off");
  await ben.click("#leaveFamily");
  await ben.click("#leaveGo");
  await expect(ben.locator(".welcome")).toBeVisible();
  // Coming back to the app notices (and so would the next start).
  await ben.evaluate(() => window.fakeAppEvents.resume());
  await expect.poll(() => calls(ben, "cancel")).toEqual([{ notifications: [{ id: 7001 }] }]);

  await ana.click("#whoBtn");
  await ana.click("#remindToggle");
  await expect(ana.locator("#remindToggle")).toHaveText("Turn Off");
  await ana.click("#deleteMine");
  await ana.click("#deleteMineGo");
  await expect(ana.locator("#banner .notice")).toHaveText("Your data was deleted from this phone.");
  expect(await calls(ana, "cancel")).toEqual([{ notifications: [{ id: 7001 }] }]);
  expect(await ana.evaluate(() => localStorage.getItem("dinner.reminders"))).toBeNull();
  noErrors(ana, ben);
});

test("in the app, Share opens the phone's share sheet instead of copying", async ({ browser }) => {
  const ana = await appPhone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#tab-manage");
  await ana.click("#manageInvite");
  await ana.click("#shareInvite");
  await expect.poll(() => calls(ana, "share")).toEqual([{
    title: "Dinner Decisions",
    text: "Join The Riveras on Dinner Decisions to vote on this week’s dinners. Code: " + code,
    url: "https://dinnerdecisions.app/#join=" + code.replace("-", "")
  }]);
  // Nothing went to the clipboard fallback: the button never says Copied.
  await expect(ana.locator("#shareInvite")).toHaveText("Share invite");
  noErrors(ana);
});

// A planned dinner with ingredients, so the shopping list has something.
async function plannedList(page) {
  await page.click("#starterBtn");
  await expect(page.locator(".tile")).toHaveCount(16);
  const hid = await page.evaluate(() => localStorage.getItem("dinner.householdId"));
  await page.evaluate((hid) => firebase.firestore().doc("households/" + hid + "/meals/chili")
    .update({ ingredients: ["Ground beef", "Onion"] }), hid);
  await pick(page, "Chili");
  await page.click("#tab-shop");
  await page.click('[data-plan="chili"]');
  await expect(page.locator(".buy-item")).toHaveCount(2);
}

test("in the Android app, the plan shares and Print goes to Android's print screen", async ({ browser }) => {
  const ana = await appPhone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await plannedList(ana);
  await ana.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; }; });

  await ana.click("#sharePlan");
  await expect.poll(async () => (await calls(ana, "share")).map((c) => c.text))
    .toEqual([expect.stringMatching(/^Dinners for the week of .*:\n1\. Chili$/)]);

  await ana.click("#printBuy");
  const week = await ana.evaluate(() => document.getElementById("weekLine").textContent);
  await expect.poll(() => calls(ana, "print"))
    .toEqual([{ name: "Shopping list - " + week, printing: true, items: ["Ground beef", "Onion"] }]);
  expect(await ana.evaluate(() => window.printed)).toBe(0);
  // The list is laid out for paper only when printing; the screen is as it was.
  await expect(ana.locator(".buy-item")).toHaveCount(2);
  await expect(ana.locator("#printSheet")).toBeHidden();
  noErrors(ana);
});

test("in the iPhone app, Print hands the share sheet the list as a PDF file", async ({ browser }) => {
  const ana = await appPhone(browser, { platform: "ios" });
  await startFamily(ana, "The Riveras", "Ana");
  await plannedList(ana);
  await ana.click("#printBuy");
  const week = await ana.evaluate(() => document.getElementById("weekLine").textContent.replace(/^Week of /i, ""));
  const name = "Shopping list " + week + ".pdf";
  await expect.poll(() => calls(ana, "share")).toEqual([{ files: ["file:///cache/" + encodeURIComponent(name)] }]);
  expect(await calls(ana, "file")).toEqual([{ path: name, directory: "CACHE", head: "%PDF-1.4\n" }]);
  noErrors(ana);
});

test("in the app, picking a dinner taps lightly under the finger", async ({ browser }) => {
  const ana = await appPhone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  await pick(ana, "Chili");
  await expect.poll(async () => (await calls(ana, "haptic")).length).toBeGreaterThan(0);
  expect((await calls(ana, "haptic"))[0]).toEqual({ style: "LIGHT" });
  noErrors(ana);
});

test("an invite link that opens the app offers to join, once", async ({ browser }) => {
  const ana = await phone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  const link = "https://dinnerdecisions.app/#join=" + code.replace("-", "");

  // Cold start: Android hands the link over as the launch URL.
  const ben = await appPhone(browser, { launchUrl: link });
  await expect(ben.locator("#joinCode")).toHaveValue(code);
  await ben.click("#joinGo");
  await expect(ben.locator("#whoMenu")).toContainText("Ana");
  // A reload in the same run (Delete My Data reloads) does not offer it again.
  await ben.reload();
  await expect(ben.locator("#barStatus")).not.toHaveText(/Connecting/i);
  await expect(ben.locator("#joinCode")).toHaveCount(0);

  // Warm: the link arrives as an event; the same tap reported twice opens once.
  const cy = await appPhone(browser);
  await cy.evaluate((url) => { window.fakeAppEvents.appUrlOpen({ url }); }, link);
  await expect(cy.locator("#joinCode")).toHaveValue(code);
  await cy.click("#dlgCancel");
  await cy.evaluate((url) => { window.fakeAppEvents.appUrlOpen({ url }); }, link);
  await expect(cy.locator("#joinCode")).toHaveCount(0);
  // A link without an invite just opens the app.
  await cy.evaluate(() => { window.fakeAppEvents.appUrlOpen({ url: "https://dinnerdecisions.app/" }); });
  await expect(cy.locator("#dialog")).toHaveCount(0);
  noErrors(ana, ben, cy);
});

test("in the Android app, a parent's no from Google Play holds the app until they approve", async ({ browser }) => {
  const ana = await appPhone(browser);
  // Asked once at start; no answer (or not a minor) changes nothing.
  await expect.poll(async () => (await calls(ana, "ageAsk")).length).toBe(1);
  await expect(ana.locator("#dialog")).toHaveCount(0);

  await ana.evaluate(() => localStorage.setItem("test.age", JSON.stringify({
    status: "SHARED", ageRange: { lowerBound: 13, upperBound: 15, ageRangeSource: "TIER_B" },
    significantChange: { status: "DECLINED" }
  })));
  // Coming back to the app asks again.
  await ana.evaluate(() => window.fakeAppEvents.resume());
  await expect(ana.locator("#dialog")).toContainText("Google Play says a parent or guardian hasn’t approved the latest version of Dinner Decisions");
  await ana.keyboard.press("Escape");
  await ana.locator("#sheetBackdrop").click({ position: { x: 5, y: 5 } });
  await expect(ana.locator("#ageHoldNote")).toBeVisible();
  // An invite link cannot open over it either.
  await ana.evaluate(() => { window.fakeAppEvents.appUrlOpen({ url: "https://dinnerdecisions.app/#join=ABCDE23456" }); });
  await expect(ana.locator("#ageHoldNote")).toBeVisible();

  await ana.evaluate(() => localStorage.setItem("test.age", JSON.stringify({
    status: "SHARED", ageRange: { lowerBound: 13, upperBound: 15 }, significantChange: { status: "APPROVED" }
  })));
  await ana.evaluate(() => window.fakeAppEvents.resume());
  await expect(ana.locator("#dialog")).toHaveCount(0);
  // Nothing about age is kept on the phone.
  expect(await ana.evaluate(() => Object.keys(localStorage).filter((k) => /^dinner\./.test(k) && /age/i.test(k)))).toEqual([]);
  noErrors(ana);
});

test("in the iPhone app, Apple is asked for an age range only where the law requires it", async ({ browser }) => {
  const free = await appPhone(browser, { platform: "ios" });
  await expect.poll(async () => (await calls(free, "ageRules")).length).toBe(1);
  expect(await calls(free, "ageAsk")).toEqual([]);

  const gated = await appPhone(browser, { platform: "ios", ageRequired: true });
  await expect.poll(() => calls(gated, "ageAsk")).toEqual([{ ageGates: [13, 16, 18] }]);
  await expect(gated.locator("#dialog")).toHaveCount(0);
  noErrors(free, gated);
});

/* ---------------- Easy Mode, in the apps ---------------- */

// The app's own family with Chili and Tacos planned and their ingredients
// listed, as plannedFamily (helpers.mjs) makes on the website.
async function appPlannedFamily(browser, opts = {}) {
  const ana = await appPhone(browser, opts);
  await noInternet(ana);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  for (const n of ["Chili", "Tacos"]) await pick(ana, n);
  await ana.click("#tab-shop");
  await ana.click('[data-plan="chili"]');
  await ana.click('[data-plan="tacos"]');
  await ana.click("#tab-manage");
  for (const [id, list] of Object.entries({ chili: ["Ground beef", "Onion"], tacos: ["Tortillas"] })) {
    await ana.click(`[data-addingr="${id}"]`);
    for (const g of list) {
      await ana.fill(`#ingInput-${id}`, g);
      await ana.click(`[data-addingrgo="${id}"]`);
    }
  }
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  return { ana, hid, code };
}

// Every request the page makes to the Easy Mode server, with the App Check
// pass it carried.
function serverCalls(page) {
  const seen = [];
  page.on("request", (r) => {
    const m = r.url().match(/:5001\/[^/]+\/us-central1\/(\w+)/);
    if (m && r.method() === "POST") seen.push({ name: m[1], pass: r.headers()["x-firebase-appcheck"] || "" });
  });
  return seen;
}

test("in the Android app, Easy Mode works as on the website, and every server call carries the phone's App Check pass", async ({ browser }) => {
  await betaConfig({ cap: 10, hids: [] });
  const { ana, hid } = await appPlannedFamily(browser, { appCheckToken: "pass-from-play-integrity" });
  const sent = serverCalls(ana);
  // The phone was asked to start App Check once, keeping its pass fresh.
  expect(await calls(ana, "appCheckStart")).toEqual([{ isTokenAutoRefreshEnabled: true }]);

  // Manage offers the beta, as on the website.
  await expect(ana.locator("#plusHead")).toBeVisible();
  await expect(ana.locator("#plusJoin")).toHaveText("Try Easy Mode");
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusBox .row-name").first()).toHaveText(/Easy Mode\s*on/);
  expect((await stored(`households/${hid}/billing/plan`)).fields.status.stringValue).toBe("beta");

  // A Walmart by ZIP code, and the list matched to its products.
  await ana.click("#tab-shop");
  await ana.click("#storeBuy");
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Store Accounts");
  await acct(ana, "walmart").locator("[data-acctconnect]").click();
  await ana.fill("#storeZip", "28303");
  await ana.press("#storeZip", "Enter");
  await ana.locator(".store-pick", { hasText: "Walmart" }).first().click();
  await expect(acct(ana, "walmart").locator(".acct-on")).toHaveText("Connected");
  await ana.click("#dlgCancel");
  await ana.click("#storeBuy");
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Send to Walmart");
  await expect(ana.locator(".store-for")).toHaveText(["For Ground beef", "For Onion", "For Tortillas"]);
  const cart = new URL(await ana.locator("#storeCart").getAttribute("href"));
  expect(cart.origin + cart.pathname).toBe("https://www.walmart.com/sc/cart/addToCart");
  expect(cart.searchParams.get("items").split(",")).toHaveLength(3);
  // A real link out: the phone hands it to Walmart's app or the browser.
  await expect(ana.locator("#storeCart")).toHaveAttribute("target", "_blank");

  // Each server call carried the phone's pass, which is what lets the live
  // server, which takes nothing without one, answer the app.
  expect(sent.map((c) => c.name)).toEqual(expect.arrayContaining(["joinPlusBeta", "storeAccounts", "storeFind", "storeMatch"]));
  for (const c of sent) expect(c.pass, c.name).toBe("pass-from-play-integrity");
  noErrors(ana);
});

test("in the iPhone app, a store's sign-in opens in a sheet over the app, which closes once the account is connected", async ({ browser }) => {
  await betaConfig({ cap: 10, hids: [] });
  await fetch("http://127.0.0.1:5198/_calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) });
  const { ana, hid } = await appPlannedFamily(browser, { platform: "ios" });
  await ana.click("#plusJoin");
  await expect(ana.locator("#plusLeave")).toBeVisible();
  await ana.click("#whoBtn");
  await ana.click("#whoMenu [data-accounts]");
  await acct(ana, "hart").locator("[data-acctconnect]").click();
  await ana.fill("#storeZip", "28303");
  await ana.click("#storeFind");
  await ana.locator(".store-pick", { hasText: "Harris Teeter - Highland Centre" }).click();
  await ana.click("#storeSignIn");
  await expect(ana.locator("#storeSignInGo")).toHaveText("Continue to Harris Teeter");

  // The tap opens the store's page through the phone's browser sheet, once,
  // and the app itself stays where it is.
  const [sheet] = await Promise.all([ana.context().waitForEvent("page"), ana.click("#storeSignInGo")]);
  const opened = await calls(ana, "browserOpen");
  expect(opened).toHaveLength(1);
  expect(new URL(opened[0].url).pathname).toBe("/v1/connect/oauth2/authorize");
  expect(ana.context().pages()).toHaveLength(2);
  expect(ana.url()).toMatch(/\/index\.html\?emu=1$/);

  // Signed in: the last page says to close the sheet, with no link that
  // would open the website inside it.
  await expect(sheet.locator("h1")).toHaveText("Pretend store sign-in");
  await sheet.click("#allow");
  await sheet.waitForURL(/storeCallback/);
  await expect(sheet.locator("h1")).toHaveText("Your store account is connected");
  await expect(sheet.locator("p")).toHaveText("This store account is now connected to The Riveras in Dinner Decisions. Your list can go straight to this store's cart from now on. Close this page to go back to Dinner Decisions.");
  await expect(sheet.locator("a")).toHaveCount(0);

  // The app has moved on by itself and closed the sheet.
  await expect(acct(ana, "hart").locator(".acct-on")).toHaveText("Connected");
  await expect.poll(async () => (await calls(ana, "browserClose")).length).toBe(1);
  expect(await stored(`households/${hid}/links/hart`)).not.toBeNull();
  await sheet.close();
  noErrors(ana);
});

test("an app built before Easy Mode reached the apps shows no trace of it, even in a family that has it", async ({ browser }) => {
  const app = await appPhone(browser, { noEasyMode: true });
  const { code } = await startFamily(app, "The Riveras", "Ana");
  await app.click("#starterBtn");
  await expect(app.locator(".tile")).toHaveCount(16);
  await pick(app, "Chili");
  await app.click("#tab-shop");
  await app.click('[data-plan="chili"]');
  await app.click("#tab-manage");
  await app.click('[data-addingr="chili"]');
  await app.fill("#ingInput-chili", "Ground beef");
  await app.click('[data-addingrgo="chili"]');
  // Before the family has Easy Mode the app does not offer it either.
  await expect(app.locator("#plusHead")).toBeHidden();
  await expect(app.locator("#plusJoin")).toHaveCount(0);

  // The family turns Easy Mode on from the website (written here as the
  // server does). A second phone, on the website, sees all of it.
  const hid = await app.evaluate(() => localStorage.getItem("dinner.householdId"));
  await seed(`households/${hid}/billing/plan`, { status: "beta", since: "2026-12-05T00:00:00.000Z" });
  const web = await phone(browser);
  await joinWith(web, code);
  await addMe(web, "Ben");
  await web.click("#managerBtn");
  await web.fill("#managePin", "chef");
  await web.click("#managePinGo");
  await web.click("#tab-manage");
  await expect(web.locator("#plusHead")).toBeVisible();
  await expect(web.locator("#plusBox .row-name").first()).toHaveText(/Easy Mode\s*on/);
  await web.click("#tab-shop");
  await expect(web.locator("#storeBuy")).toBeVisible();
  await web.click("#whoBtn");
  await expect(web.locator("#whoMenu [data-accounts]")).toHaveText("Connect Store Accounts");

  // The old app, opened afresh with the same family: it cannot get the pass
  // the server asks for, so none of it shows. Print, Share and the rest of
  // Manage are as they were.
  await app.reload();
  await expect(app.locator("#whoName")).toHaveText("Ana");
  await app.click("#tab-manage");
  await expect(app.locator("#manageCodeShow")).toBeVisible();
  await expect(app.locator("#plusHead")).toBeHidden();
  await expect(app.locator("#plusBox")).toBeHidden();
  await app.click("#tab-shop");
  await expect(app.locator("#printBuy")).toBeVisible();
  await expect(app.locator("#shareBuy")).toBeVisible();
  await expect(app.locator("#storeBuy")).toHaveCount(0);
  await app.click("#whoBtn");
  await expect(app.locator("#whoMenu")).toContainText("Delete My Data");
  await expect(app.locator("#whoMenu [data-accounts]")).toHaveCount(0);
  noErrors(app, web);
});

/* ---------------- "Notify me when everyone has voted", in the apps ---------------- */

// The same switch as on the website (notify.spec.mjs), with the phone's own
// Cloud Messaging handing out the address instead of the browser. No real
// phone is reached: the stand-in above answers for the plugin, and the
// emulator's server writes down what it would have sent.

const APP_TOKEN = "dQw4_app-ADDRESS:APA91b" + "Y".repeat(130);
const NOTIFY_ON = "This phone gets one notification a week, when the last person votes.";

test("in the Android app, the switch in Manage keeps the phone's own address, and the last vote of the week reaches it", async ({ browser }) => {
  const ana = await appPhone(browser, { pushToken: APP_TOKEN });
  // The browser's way (its messaging script and its worker) is never used.
  const webWay = [];
  ana.on("request", (r) => { if (/firebase-messaging/.test(r.url())) webWay.push(r.url()); });
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));

  // The same row, words and button as on the website. Off until turned on,
  // and the phone is asked nothing before then.
  await ana.click("#tab-manage");
  const toggle = ana.locator("#notifyToggle");
  await expect(ana.locator("#notifyRow")).toBeVisible();
  await expect(ana.locator("#notifyRow .row-name")).toHaveText("Notify me when everyone has voted");
  await expect(toggle).toHaveText("Turn On");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(ana.locator("#notifyNote")).toBeHidden();
  expect(await calls(ana, "pushAsk")).toEqual([]);
  expect(await calls(ana, "pushToken")).toEqual([]);
  expect(await addresses(hid)).toHaveLength(0);

  await toggle.click();
  await expect(toggle).toHaveText("Turn Off");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(ana.locator("#notifyNote")).toHaveText(NOTIFY_ON);
  await expect.poll(async () => (await addresses(hid)).map((d) => d.fields.token.stringValue)).toEqual([APP_TOKEN]);
  // Kept exactly as the website keeps it, so the rules and the server need
  // not tell the two apart.
  expect(Object.keys((await addresses(hid))[0].fields).sort()).toEqual(["allVoted", "token", "updatedAt"]);
  expect(await calls(ana, "pushAsk")).toHaveLength(1);
  // Android files the notification under its own channel, made first.
  expect(await calls(ana, "pushChannel")).toEqual([{
    id: "all-voted",
    name: "Everyone has voted",
    description: "One notification a week, when the last person in the family votes.",
    importance: 3
  }]);

  // Still on after the app is opened again, and the address is put back
  // without asking the person anything.
  await ana.reload();
  await ana.click("#tab-manage");
  await expect(toggle).toHaveText("Turn Off");
  await expect.poll(async () => (await calls(ana, "pushToken")).length).toBe(2);
  expect(await calls(ana, "pushAsk")).toHaveLength(1);

  // Ben, on the website, casts the last vote: one message, to Ana's phone.
  await ana.click("#tab-pick");
  await pick(ana, "Tacos");
  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  await expect(ben.locator(".tile")).toHaveCount(16);
  expect(await sentTo(hid)).toHaveLength(0);
  await pick(ben, "Chili");
  await expect.poll(async () => (await sentTo(hid)).length, { timeout: 20000 }).toBe(1);
  const [sent] = await sentTo(hid);
  expect(listValues(sent.fields.tokens)).toEqual([APP_TOKEN]);
  expect(sent.fields.body.stringValue).toMatch(/^Everyone has voted\./);

  // Turning it off forgets the address, in the family and on the phone.
  await ana.click("#tab-manage");
  await toggle.click();
  await expect(toggle).toHaveText("Turn On");
  await expect(ana.locator("#notifyNote")).toBeHidden();
  await expect.poll(async () => (await addresses(hid)).length).toBe(0);
  expect(await calls(ana, "pushDelete")).toHaveLength(1);

  // Leaving the family takes the address with it.
  await toggle.click();
  await expect(toggle).toHaveText("Turn Off");
  await expect.poll(async () => (await addresses(hid)).length).toBe(1);
  await ana.click("#whoBtn");
  await ana.click("#leaveFamily");
  await ana.click("#leaveGo");
  await expect(ana.locator("#welcomeStart")).toBeVisible();
  await expect.poll(async () => (await addresses(hid)).length).toBe(0);
  expect(await ana.evaluate(() => localStorage.getItem("dinner.notifyAllVoted"))).toBeNull();

  expect(webWay).toEqual([]);
  expect(await ana.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  noErrors(ana, ben);
});

test("inside the app, How it works has no item about installing it", async ({ browser }) => {
  const ana = await appPhone(browser, { platform: "ios" });
  await ana.click("#helpBtn");
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("How it works");
  await expect(ana.locator(".help-head")).toHaveCount(6);
  await expect(ana.locator(".help-head", { hasText: "Get the app" })).toHaveCount(0);
  await ana.click("#dlgCancel");
  noErrors(ana);
});

test("in the iPhone app, the same switch works, and there is no channel to make", async ({ browser }) => {
  const ana = await appPhone(browser, { platform: "ios", pushToken: APP_TOKEN });
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  // Not the website's line for Safari on an iPhone: the app needs no Home Screen step.
  await expect(ana.locator("#notifyRow .row-name")).toHaveText("Notify me when everyone has voted");
  await expect(ana.locator("#notifyNote")).toBeHidden();
  await ana.click("#notifyToggle");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn Off");
  await expect(ana.locator("#notifyNote")).toHaveText(NOTIFY_ON);
  await expect.poll(async () => (await addresses(hid)).map((d) => d.fields.token.stringValue)).toEqual([APP_TOKEN]);
  expect(await calls(ana, "pushChannel")).toEqual([]);
  noErrors(ana);
});

test("in the app, a phone that says no to notifications is told why and stays off", async ({ browser }) => {
  const ana = await appPhone(browser, { pushPermission: "denied", pushToken: APP_TOKEN });
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  await ana.click("#notifyToggle");
  await expect(ana.locator("#notifyNote")).toHaveText("Notifications are turned off for Dinner Decisions in this phone’s settings.");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn On");
  // No address is asked for on a phone that would show nothing.
  expect(await calls(ana, "pushToken")).toEqual([]);
  expect(await addresses(hid)).toHaveLength(0);
  noErrors(ana);
});

test("in the app, a phone whose permission is taken away later is switched off, and its address leaves the family", async ({ browser }) => {
  const ana = await appPhone(browser, { pushToken: APP_TOKEN });
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  await ana.click("#notifyToggle");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn Off");
  await expect.poll(async () => (await addresses(hid)).length).toBe(1);

  // Notifications are turned off for the app in the phone's settings. A
  // phone still hands out an address then, so the app asks about the
  // permission itself the next time it opens.
  await ana.evaluate(() => localStorage.setItem("test.push", JSON.stringify({ permission: "denied" })));
  await ana.reload();
  await expect.poll(async () => (await addresses(hid)).length).toBe(0);
  await ana.click("#tab-manage");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn On");
  expect(await ana.evaluate(() => localStorage.getItem("dinner.notifyAllVoted"))).toBeNull();
  noErrors(ana);
});

test("an app built without the phone's notifications shows no switch", async ({ browser }) => {
  const old = await appPhone(browser, { noPush: true });
  await startFamily(old, "The Olds", "Ola");
  await old.click("#tab-manage");
  await expect(old.locator("#manageCodeShow")).toBeVisible();
  await expect(old.locator("#notifyRow")).toBeHidden();
  await expect(old.locator("#notifyNote")).toBeHidden();
  noErrors(old);
});

/* ---------------- paying for Easy Mode in the apps ---------------- */

// The record the server keeps once a family has had its free week.
async function usedFreeWeek(hid) {
  const r = await fetch(`http://127.0.0.1:8181/v1/projects/demo-dinner-decisions/databases/(default)/documents/households/${hid}/billing/trial`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { used: { booleanValue: true }, source: { stringValue: "stripe" } } })
  });
  if (!r.ok) throw new Error("trial " + r.status);
}

// A plan as the server writes it once a payment is confirmed.
async function paidAs(hid, source) {
  const until = new Date(Date.now() + 20 * 86400000).toISOString();
  const r = await fetch(`http://127.0.0.1:8181/v1/projects/demo-dinner-decisions/databases/(default)/documents/households/${hid}/billing/plan`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: {
      status: { stringValue: "active" }, source: { stringValue: source }, interval: { stringValue: "month" }, until: { stringValue: until },
      renews: { booleanValue: true }, pastDue: { booleanValue: false }, trialUntil: { stringValue: "" }
    } })
  });
  if (!r.ok) throw new Error("plan " + r.status);
}

// A family started in the app, with subscribing open.
async function payingFamily(browser, opts) {
  await billingOpen(true);
  const ana = await appPhone(browser, opts);
  await noInternet(ana);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#tab-manage");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  return { ana, hid };
}

test.describe("paying for Easy Mode in the apps", () => {
  test.afterEach(() => billingOpen(null));

  test("the Android app buys through Google Play: the purchase is made out to the family, checked by the server, and managed in Play", async ({ browser }) => {
    const { ana, hid } = await payingFamily(browser);
    await expect(ana.locator("#plusTerms")).toContainText("$2.99 a month or $24.99 a year");

    // Closing Play's sheet without buying: nothing happens, and no error.
    await ana.click("#plusYear");
    await expect(ana.locator("#plusYear")).toHaveText("Subscribe Yearly");
    await expect(ana.locator("#plusError")).toHaveText("");
    expect(await planOf(hid)).toBeNull();

    // The family has not had its free week, so Play is asked for the yearly
    // plan with it.
    await expect(ana.locator("#plusTerms")).toContainText("A family’s first 7 days are free.");
    const token = "play-token-" + hid;
    await playPurchase(token, hid, "yearly", "free-trial");
    await ana.evaluate((t) => localStorage.setItem("test.playToken", t), token);
    await ana.click("#plusYear");
    await expect(ana.locator("#plusPlan")).toHaveText(/^Free until \w+ \d+, then billed yearly\.$/);
    expect((await calls(ana, "purchase")).pop()).toEqual({
      productIdentifier: "easy_mode", planIdentifier: "yearly", offerToken: "offer-yearly-free-trial", productType: "subs", appAccountToken: hid, autoAcknowledgePurchases: false
    });
    expect(await stored(`households/${hid}/billing/trial`)).not.toBeNull();
    expect(await planOf(hid)).toEqual({ status: "active", source: "play", interval: "year", renews: true });
    // The server acknowledged it, or Play would refund it after three days.
    expect((await billingCalls()).acknowledged).toContain(token);

    // Managed in Google Play's own subscriptions page.
    await ana.context().route("https://play.google.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>Play</title>" }));
    await ana.click("#plusManage");
    await expect.poll(async () => (await calls(ana, "browserOpen")).pop()).toEqual({
      url: "https://play.google.com/store/account/subscriptions?sku=easy_mode&package=app.dinnerdecisions"
    });

    // The same purchase cannot be claimed by another family.
    const { ana: eve } = await payingFamily(browser);
    await eve.evaluate((t) => localStorage.setItem("test.playToken", t), token);
    await eve.click("#plusMonth");
    await expect(eve.locator("#plusError")).toHaveText("That purchase belongs to another family.");
    noErrors(ana, eve);
  });

  test("a family that has had its free week, here on the website, is not offered another in Google Play", async ({ browser }) => {
    const { ana, hid } = await payingFamily(browser);
    await usedFreeWeek(hid);
    await expect(ana.locator("#plusTerms")).not.toContainText("free");
    await expect(ana.locator("#plusTerms")).toContainText("$2.99 a month or $24.99 a year");
    const token = "play-token-" + hid;
    await playPurchase(token, hid);
    await ana.evaluate((t) => localStorage.setItem("test.playToken", t), token);
    await ana.click("#plusMonth");
    await expect(ana.locator("#plusPlan")).toHaveText(/^Renews monthly on /);
    expect((await calls(ana, "purchase")).pop().offerToken).toBe("offer-monthly");
    noErrors(ana);
  });

  test("a second free week bought around the page is refused and cancelled by the server", async ({ browser }) => {
    const { ana, hid } = await payingFamily(browser);
    await usedFreeWeek(hid);
    // As if the app had been changed to ask Play for the free week anyway.
    const token = "play-token-" + hid;
    await playPurchase(token, hid, "monthly", "free-trial");
    const refused = await ana.evaluate(async (a) => {
      try {
        await firebase.functions().httpsCallable("playVerify")(a);
        return "on";
      } catch (e) { return e.message; }
    }, { hid, token });
    expect(refused).toBe("This family has had its free week. Subscribe without it in Manage.");
    expect(await planOf(hid)).toBeNull();
    expect((await billingCalls()).playCancelled).toContain(token);
    noErrors(ana);
  });

  test("an Android app built before Google Play billing does not offer to subscribe", async ({ browser }) => {
    const { ana } = await payingFamily(browser, { noPurchases: true });
    await expect(ana.locator("#plusUpdate")).toHaveText("Update Dinner Decisions to subscribe in this app.");
    await expect(ana.locator("#plusMonth")).toHaveCount(0);
    noErrors(ana);
  });

  test("the iPhone app opens Stripe's checkout, laid out for a phone that came from an app", async ({ browser }) => {
    const { ana, hid } = await payingFamily(browser, { platform: "ios" });
    await ana.click("#plusMonth");
    await expect(ana.locator("#price")).toHaveText("$2.99 a month");
    const session = (await billingCalls()).sessions.filter((x) => x.params.client_reference_id === hid).pop();
    expect(session.params.origin_context).toBe("mobile_app");
    await ana.click("#pay");
    await expect(ana.locator("#plusPlan")).toHaveText(/^Free until /);
    await expect(ana.locator("#plusManage")).toBeVisible();
    noErrors(ana);
  });

  test("a subscription bought in one place says where to manage it in the others", async ({ browser }) => {
    // Bought on the website (Stripe), seen in the Android app.
    const { ana, hid } = await payingFamily(browser);
    await paidAs(hid, "stripe");
    await expect(ana.locator("#plusPlan")).toHaveText(/^Renews monthly on /);
    await expect(ana.locator("#plusManage")).toHaveCount(0);
    await expect(ana.locator("#plusElsewhere")).toHaveText("This subscription was bought on dinnerdecisions.app. Change or cancel it there, under Manage.");

    // Bought in the Android app (Google Play), seen on the website.
    const web = await phone(browser);
    await noInternet(web);
    await startFamily(web, "The Okafors", "Ada");
    await web.click("#tab-manage");
    const other = await web.evaluate(() => localStorage.getItem("dinner.householdId"));
    await paidAs(other, "play");
    await expect(web.locator("#plusManage")).toHaveCount(0);
    await expect(web.locator("#plusElsewhere")).toHaveText("This subscription was bought through Google Play. Change or cancel it in Google Play on the Android phone that bought it.");
    noErrors(ana, web);
  });
});
