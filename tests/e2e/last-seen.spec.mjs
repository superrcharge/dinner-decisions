import { test, expect } from "@playwright/test";
import { phone, startFamily, joinWith, addMe, stored, noErrors } from "./helpers.mjs";

// Each phone tells its family it is still in use, at most once a day, so the
// phones that are gone can be told apart from the ones a family really uses.

const hidOf = (page) => page.evaluate(() => localStorage.getItem("dinner.householdId"));

async function lastSeen(hid, uid) {
  const d = await stored(`households/${hid}/members/${uid}`);
  return d?.fields?.lastSeen?.timestampValue || null;
}

async function memberUids(hid) {
  const d = await stored(`households/${hid}/members`);
  return d.documents.map((m) => m.name.split("/").pop());
}

test("each phone stamps its last seen when it opens, once a day", async ({ browser }) => {
  const ana = await phone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  const hid = await hidOf(ana);
  const [anaUid] = await memberUids(hid);
  await expect.poll(() => lastSeen(hid, anaUid)).not.toBeNull();

  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  const benUid = (await memberUids(hid)).find((u) => u !== anaUid);
  await expect.poll(() => lastSeen(hid, benUid)).not.toBeNull();

  // Opening again the same day does not write again.
  const first = await lastSeen(hid, benUid);
  await ben.reload();
  await expect(ben.locator("#whoName")).toHaveText("Ben");
  await ben.waitForTimeout(1500);
  expect(await lastSeen(hid, benUid)).toBe(first);

  // The next day it does.
  await ben.evaluate((h) => localStorage.setItem(`dinner.${h}.seen`, "a day ago"), hid);
  await ben.reload();
  await expect(ben.locator("#whoName")).toHaveText("Ben");
  await expect.poll(() => lastSeen(hid, benUid)).not.toBe(first);
  expect(Date.parse(await lastSeen(hid, benUid))).toBeGreaterThan(Date.parse(first));

  // Stamping never touched what the phone was admitted with.
  const rec = await stored(`households/${hid}/members/${benUid}`);
  expect(Object.keys(rec.fields).sort()).toEqual(["code", "joinedAt", "lastSeen"]);
  noErrors(ana, ben);
});
