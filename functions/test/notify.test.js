import { test } from "node:test";
import assert from "node:assert/strict";
import { everyoneVoted, currentWeek, tokenOk, allVotedMessage, deadToken } from "../notify.js";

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

test("an address is forgotten only when it can never work again", () => {
  assert.equal(deadToken("messaging/registration-token-not-registered"), true);
  assert.equal(deadToken("messaging/invalid-registration-token"), true);
  assert.equal(deadToken("messaging/invalid-argument"), true);
  assert.equal(deadToken("messaging/server-unavailable"), false);
  assert.equal(deadToken("messaging/internal-error"), false);
  assert.equal(deadToken(undefined), false);
});
