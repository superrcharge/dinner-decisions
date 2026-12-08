import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { everyoneVoted, currentWeek, newWeek, tokenOk, allVotedMessage, pushMessage, deadToken, MAX_PEOPLE } from "../notify.js";

const people = [{ id: "ana" }, { id: "ben" }, { id: "cal" }];
const vote = (personId, mealIds) => ({ personId, mealIds });

test("everyone has voted only when every name has picked at least one meal", () => {
  assert.equal(everyoneVoted(people, [vote("ana", ["tacos"]), vote("ben", ["chili"])]), false);
  assert.equal(everyoneVoted(people, [vote("ana", ["tacos"]), vote("ben", ["chili"]), vote("cal", [])]), false);
  assert.equal(everyoneVoted(people, [vote("ana", ["tacos"]), vote("ben", ["chili"]), vote("cal", ["pizza"])]), true);
  // A vote from someone no longer in the house does not stand in for one who is.
  assert.equal(everyoneVoted(people, [vote("ana", ["tacos"]), vote("ben", ["chili"]), vote("dee", ["pizza"])]), false);
  // Nothing odd in a vote can count as a pick.
  assert.equal(everyoneVoted(people, [vote("ana", "tacos"), vote("ben", ["chili"]), vote("cal", ["pizza"]), null]), false);
});

test("a family of one, or of none, is never told", () => {
  assert.equal(everyoneVoted([{ id: "ana" }], [vote("ana", ["tacos"])]), false);
  assert.equal(everyoneVoted([], []), false);
  assert.equal(everyoneVoted(null, null), false);
});

test("a family far bigger than any real one is never counted, so one vote cannot cost thousands of reads", () => {
  const crowd = Array.from({ length: MAX_PEOPLE + 1 }, (_, i) => ({ id: "p" + i }));
  const all = crowd.map((p) => vote(p.id, ["tacos"]));
  assert.equal(everyoneVoted(crowd, all), false);
  assert.equal(everyoneVoted(crowd.slice(0, MAX_PEOPLE), all), true);
});

test("each week is announced once: going back to an earlier week, or switching to and fro, tells nobody again", () => {
  assert.equal(newWeek(undefined, "2026-12-06"), true);
  assert.equal(newWeek("", "2026-12-06"), true);
  assert.equal(newWeek("2026-11-29", "2026-12-06"), true);
  assert.equal(newWeek("2026-12-06", "2026-12-06"), false);
  // Votes saved for last week after this week was announced, then this
  // week's again: one message, not one per switch.
  assert.equal(newWeek("2026-12-06", "2026-11-29"), false);
  assert.equal(newWeek("2026-12-06", "2026-12-05"), false);
  for (const bad of ["", "soon", null, undefined]) assert.equal(newWeek("2026-11-29", bad), false);
});

test("only this week's votes can finish a week", () => {
  const sunday = Date.parse("2026-12-06T00:00:00Z");
  const hour = 60 * 60 * 1000;
  assert.equal(currentWeek("2026-12-06", sunday), true);
  assert.equal(currentWeek("2026-12-06", sunday + 6 * 24 * hour), true);
  // A family west of the server is still in its Saturday night; one east of
  // it began its Sunday early.
  assert.equal(currentWeek("2026-12-06", sunday - 14 * hour), true);
  assert.equal(currentWeek("2026-12-06", sunday + 7 * 24 * hour + 10 * hour), true);
  assert.equal(currentWeek("2026-12-06", sunday + 9 * 24 * hour), false);
  assert.equal(currentWeek("2026-11-29", sunday + 3 * 24 * hour), false);
  assert.equal(currentWeek("2026-12-20", sunday), false);
  for (const bad of ["", "soon", "2026-12-6", "2026-13-40x", null, undefined]) assert.equal(currentWeek(bad, sunday), false);
});

test("a notification address is checked before it is used", () => {
  assert.equal(tokenOk("fGx1_abc-DEF:APA91b" + "Z".repeat(140)), true);
  assert.equal(tokenOk("short"), false);
  assert.equal(tokenOk("has spaces in it and is long enough"), false);
  assert.equal(tokenOk("x".repeat(4097)), false);
  assert.equal(tokenOk(12345678901234567890), false);
  assert.equal(tokenOk(null), false);
});

test("the message opens the app, with the app's own icon", () => {
  const m = allVotedMessage("https://dinnerdecisions.app/");
  assert.equal(m.title, "Dinner Decisions");
  assert.match(m.body, /^Everyone has voted\./);
  assert.equal(m.link, "https://dinnerdecisions.app/");
  assert.equal(m.icon, "https://dinnerdecisions.app/icons/icon-192.png");
  assert.equal(allVotedMessage("http://127.0.0.1:5180/index.html?emu=1").icon, "http://127.0.0.1:5180/icons/icon-192.png");
});

test("one message reaches a browser, an Android app and an iPhone app", () => {
  const web = "fGx1_web-ADDRESS:APA91b" + "Z".repeat(120);
  const android = "dQw4_android-ADDRESS:APA91b" + "Y".repeat(130);
  const iphone = "eXa9_iphone-ADDRESS:APA91b" + "X".repeat(130);
  const m = pushMessage([web, android, iphone], allVotedMessage("https://dinnerdecisions.app/"));
  assert.deepEqual(m.tokens, [web, android, iphone]);
  // The same title and words on every kind of phone.
  assert.deepEqual(m.notification, { title: "Dinner Decisions", body: "Everyone has voted. This week’s dinners are ready to plan." });
  // A browser needs the icon and the address a tap opens.
  assert.equal(m.webpush.fcmOptions.link, "https://dinnerdecisions.app/");
  assert.equal(m.webpush.notification.icon, "https://dinnerdecisions.app/icons/icon-192.png");
  // A second message replaces the first instead of stacking, on all three.
  assert.equal(m.webpush.notification.tag, "all-voted");
  assert.equal(m.android.notification.tag, "all-voted");
  assert.equal(m.android.collapseKey, "all-voted");
  assert.equal(m.apns.headers["apns-collapse-id"], "all-voted");
  assert.equal(m.apns.payload.aps.sound, "default");
  // A tap opens the app when the message names no screen of its own, so it
  // must not: a name the app does not know would open nothing.
  assert.equal(m.android.notification.clickAction, undefined);
  assert.equal(m.apns.payload.aps.category, undefined);
  // Nothing rides along that the app would have to handle while closed.
  assert.equal(m.data, undefined);
  assert.equal(m.apns.payload.aps.contentAvailable, undefined);
});

test("the Admin SDK takes the message for each phone as it is", () => {
  // The SDK's own check, run before anything is sent. It is not part of the
  // SDK's public face, so it is loaded by its place on disk; if a new SDK
  // moves it, this test says so rather than passing quietly.
  const require = createRequire(import.meta.url);
  const { validateMessage } = require(path.resolve("node_modules/firebase-admin/lib/messaging/messaging-internal.js"));
  const { tokens, ...rest } = pushMessage(["a".repeat(40), "b".repeat(40)], allVotedMessage("https://dinnerdecisions.app/"));
  for (const token of tokens) assert.doesNotThrow(() => validateMessage(structuredClone({ token, ...rest })));
  // The check is a real one: it refuses a message it should refuse.
  assert.throws(() => validateMessage({ token: "a".repeat(40), ...structuredClone(rest), apns: { headers: { "apns-collapse-id": 7 } } }));
});

test("an address is forgotten only when it can never work again", () => {
  assert.equal(deadToken("messaging/registration-token-not-registered"), true);
  assert.equal(deadToken("messaging/invalid-registration-token"), true);
  assert.equal(deadToken("messaging/invalid-argument", "The registration token is not a valid FCM registration token"), true);
  // The same code for a message Cloud Messaging will not take says nothing
  // about the phone, so nothing is forgotten.
  assert.equal(deadToken("messaging/invalid-argument", "Invalid JSON payload received. Unknown name \"sounds\" at 'message.apns.payload.aps'"), false);
  assert.equal(deadToken("messaging/invalid-argument"), false);
  // An iPhone before the project has its Apple key.
  assert.equal(deadToken("messaging/third-party-auth-error", "Auth error from APNS or Web Push Service"), false);
  assert.equal(deadToken("messaging/server-unavailable"), false);
  assert.equal(deadToken("messaging/internal-error"), false);
  assert.equal(deadToken(undefined), false);
});
