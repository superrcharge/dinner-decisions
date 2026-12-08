// "Notify me when everyone has voted": the switch in Manage, the address it
// keeps, and the one message a week the server sends.
//
// No real phone is reached. The page's Cloud Messaging script is swapped for
// one that hands out a fixed address, and the emulator's server writes down
// what it would have sent (PUSH_SINK=log in functions/.env.local).

import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { phone, startFamily, joinWith, addMe, tile, pick, addresses, sentTo, stored, listValues as values, noErrors } from "./helpers.mjs";

const TOKEN = "fGx1_test-ADDRESS:APA91b" + "Z".repeat(120);

async function pretendMessaging(page, token = TOKEN) {
  await page.context().route("**/firebase-messaging-compat.js", (r) => r.fulfill({
    contentType: "text/javascript",
    // test.pushBlocked stands for the permission being taken away later, in
    // the browser's settings: Cloud Messaging then refuses in these words.
    body: "firebase.messaging = function () { return {" +
      "getToken: function () { return localStorage.getItem('test.pushBlocked')" +
      " ? Promise.reject({ code: 'messaging/permission-blocked' }) : Promise.resolve(" + JSON.stringify(token) + "); }," +
      "deleteToken: function () { self.pushDeleted = true; return Promise.resolve(true); } }; };"
  }));
}

test("the switch in Manage keeps this phone's address, and the last vote of the week sends one message", async ({ browser }) => {
  const ana = await phone(browser);
  await ana.context().grantPermissions(["notifications"]);
  await pretendMessaging(ana);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));

  // Off until turned on.
  await ana.click("#tab-manage");
  const toggle = ana.locator("#notifyToggle");
  await expect(ana.locator("#notifyRow")).toContainText("Notify me when everyone has voted");
  await expect(toggle).toHaveText("Turn On");
  await expect(ana.locator("#notifyNote")).toBeHidden();
  expect(await addresses(hid)).toHaveLength(0);

  await toggle.click();
  await expect(toggle).toHaveText("Turn Off");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(ana.locator("#notifyNote")).toHaveText("This phone gets one notification a week, when the last person votes.");
  await expect.poll(async () => (await addresses(hid)).map((d) => d.fields.token.stringValue)).toEqual([TOKEN]);

  // Still on after the app is opened again, and the address is put back.
  await ana.reload();
  await ana.click("#tab-manage");
  await expect(toggle).toHaveText("Turn Off");

  // A family of one is never told about its own vote.
  await ana.click("#tab-pick");
  await pick(ana, "Tacos");
  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  await expect(ben.locator(".tile")).toHaveCount(16);
  expect(await sentTo(hid)).toHaveLength(0);

  // Ben's vote is the last one: one message, to Ana's phone.
  await pick(ben, "Chili");
  await expect.poll(async () => (await sentTo(hid)).length, { timeout: 20000 }).toBe(1);
  const [sent] = await sentTo(hid);
  expect(values(sent.fields.tokens)).toEqual([TOKEN]);
  expect(sent.fields.title.stringValue).toBe("Dinner Decisions");
  expect(sent.fields.body.stringValue).toMatch(/^Everyone has voted\./);

  // Once a week: a vote changed, or taken back and put back, sends nothing more.
  await pick(ben, "Pizza");
  await (await tile(ben, "Chili")).click();
  await expect(await tile(ben, "Chili")).toHaveAttribute("aria-pressed", "false");
  await (await tile(ben, "Pizza")).click();
  await expect(await tile(ben, "Pizza")).toHaveAttribute("aria-pressed", "false");
  await pick(ben, "Chili");
  await ben.waitForTimeout(4000);
  expect(await sentTo(hid)).toHaveLength(1);

  // Turning it off forgets the address.
  await ana.click("#tab-manage");
  await toggle.click();
  await expect(toggle).toHaveText("Turn On");
  await expect.poll(async () => (await addresses(hid)).length).toBe(0);
  expect(await ana.evaluate(() => self.pushDeleted)).toBe(true);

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

  noErrors(ana, ben);
});

test("a phone that says no, or cannot show notifications, is told why and stays off", async ({ browser }) => {
  // Says no: the browser's answer here is "denied".
  const ana = await phone(browser);
  await pretendMessaging(ana);
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  await ana.click("#notifyToggle");
  await expect(ana.locator("#notifyNote")).toHaveText("Notifications are turned off for Dinner Decisions in this browser’s settings.");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn On");
  expect(await addresses(hid)).toHaveLength(0);

  // Cannot: no button, and a plain line instead.
  const old = await phone(browser);
  await old.addInitScript(() => { delete window.PushManager; });
  await old.reload();
  await startFamily(old, "The Olds", "Ola");
  await old.click("#tab-manage");
  await expect(old.locator("#notifyRow")).toBeVisible();
  await expect(old.locator("#notifyToggle")).toBeHidden();
  await expect(old.locator("#notifyNote")).toHaveText("This browser cannot show notifications.");

  noErrors(ana, old);
});

test("votes switched to and fro between two weeks send one message a week, not one per switch", async ({ browser }) => {
  const ana = await phone(browser);
  await ana.context().grantPermissions(["notifications"]);
  await pretendMessaging(ana);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  await ana.click("#tab-manage");
  await ana.click("#notifyToggle");
  await expect.poll(async () => (await addresses(hid)).length).toBe(1);

  // Two week ids the server takes as current, neither the page's own week.
  const people = ((await stored(`households/${hid}/people`)).documents || []).map((d) => d.name.split("/").pop());
  expect(people).toHaveLength(2);
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const [early, late] = [day(-3), day(-2), day(-1), day(0)].filter((d) => new Date(d + "T00:00:00Z").getUTCDay() !== 0).slice(0, 2);

  // A member who wants to annoy the family writes everyone's votes itself.
  const allVote = (weekId) => ana.evaluate(([h, w, ids]) => {
    const votes = firebase.firestore().collection("households").doc(h).collection("votes");
    return Promise.all(ids.map((p) => votes.doc("x-" + w + "-" + p).set({ weekId: w, personId: p, mealIds: ["tacos"], updatedAt: new Date().toISOString() })));
  }, [hid, weekId, people]);

  await allVote(early);
  await expect.poll(async () => (await sentTo(hid)).length, { timeout: 20000 }).toBe(1);
  await allVote(late);
  await expect.poll(async () => (await sentTo(hid)).length, { timeout: 20000 }).toBe(2);
  for (const w of [early, late, early, late]) {
    await allVote(w);
    await ana.waitForTimeout(1500);
  }
  await ana.waitForTimeout(4000);
  expect(await sentTo(hid)).toHaveLength(2);
  noErrors(ana, ben);
});

test("a phone whose permission is taken away later is switched off, and its address leaves the family", async ({ browser }) => {
  const ana = await phone(browser);
  await ana.context().grantPermissions(["notifications"]);
  await pretendMessaging(ana);
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  await ana.click("#notifyToggle");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn Off");
  await expect.poll(async () => (await addresses(hid)).length).toBe(1);

  // Notifications are blocked in the browser's settings; the next time the
  // app opens it notices, and the server has nothing left to send to.
  await ana.evaluate(() => localStorage.setItem("test.pushBlocked", "1"));
  await ana.reload();
  await expect.poll(async () => (await addresses(hid)).length).toBe(0);
  await ana.click("#tab-manage");
  await expect(ana.locator("#notifyToggle")).toHaveText("Turn On");
  expect(await ana.evaluate(() => localStorage.getItem("dinner.notifyAllVoted"))).toBeNull();
  noErrors(ana);
});

test("the notification worker names the same project as the page", () => {
  const page = fs.readFileSync("index.html", "utf8");
  const worker = fs.readFileSync("firebase-messaging-sw.js", "utf8");
  for (const key of ["apiKey", "projectId", "messagingSenderId", "appId"]) {
    const inPage = page.match(new RegExp(key + ': "([^"]+)"'));
    const inWorker = worker.match(new RegExp(key + ': "([^"]+)"'));
    expect(inPage && inPage[1], key + " in index.html").toBeTruthy();
    expect(inWorker && inWorker[1], key + " in the worker").toBe(inPage[1]);
  }
  // Both load Firebase at the same version.
  const version = (s) => [...new Set([...s.matchAll(/firebasejs\/([\d.]+)\//g)].map((m) => m[1]))];
  expect(version(worker)).toEqual(version(page));
});
