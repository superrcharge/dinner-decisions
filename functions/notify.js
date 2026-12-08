// "Everyone has voted": the one notification Dinner Decisions sends from the
// server. Whoever runs Manage turns it on per phone; when the last person in
// the family votes for the week, those phones are told, once.
//
// These are the decisions, kept apart from Firestore and from the sender so
// they can be tested on their own. index.js (votesChanged) does the reading
// and the sending.

// A week is named by the date it starts on, as the page writes it.
const WEEK_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 24 * 60 * 60 * 1000;
// More names than any family has. Past this the server does not count votes
// at all, so a vote cannot be made to cost thousands of reads.
export const MAX_PEOPLE = 50;

// The same question the Shopping tab asks before it says "Everyone has
// voted": every name in the house has picked at least one meal this week.
// A family of one is never told about its own vote.
export function everyoneVoted(people, votes) {
  if (!Array.isArray(people) || people.length < 2 || people.length > MAX_PEOPLE) return false;
  const voted = new Set((votes || [])
    .filter((v) => v && Array.isArray(v.mealIds) && v.mealIds.length > 0)
    .map((v) => String(v.personId || "")));
  return people.every((p) => voted.has(String(p.id)));
}

// Only this week's votes can finish a week. The week starts on the family's
// own Sunday in its own time zone, which the server does not know, so a day
// either side is allowed. A vote edited in a week long gone tells nobody.
export function currentWeek(weekId, now = Date.now()) {
  if (!WEEK_SHAPE.test(String(weekId || ""))) return false;
  const start = Date.parse(weekId + "T00:00:00Z");
  return Number.isFinite(start) && now >= start - DAY && now < start + 8 * DAY;
}

// A week is announced once, and only while it is the newest one announced.
// Remembering just the last week is not enough on its own: votes saved for
// last week, then this week, then last week again would otherwise announce
// each switch. Week ids are dates, so they compare as text.
export function newWeek(lastAnnounced, weekId) {
  if (!WEEK_SHAPE.test(String(weekId || ""))) return false;
  const last = String(lastAnnounced || "");
  return !WEEK_SHAPE.test(last) || weekId > last;
}

// A phone's notification address, as Firebase Cloud Messaging hands it out.
export function tokenOk(token) {
  return typeof token === "string" && /^[A-Za-z0-9_:.\-]{20,4096}$/.test(token);
}

export function allVotedMessage(appUrl) {
  return {
    title: "Dinner Decisions",
    body: "Everyone has voted. This week’s dinners are ready to plan.",
    link: appUrl,
    icon: new URL("icons/icon-192.png", appUrl).href
  };
}

// What is handed to Cloud Messaging: one message for every phone that asked,
// whichever kind it is. The title and words are the same everywhere; each
// kind of phone then reads only its own part.
//   - A browser (the website): the icon, and the address a tap opens.
//   - The Android and iPhone apps: a tap opens the app without being told
//     to. The Android app's own icon, color and channel are in its manifest.
// TAG makes a second message replace the first instead of stacking, on all
// three.
const TAG = "all-voted";

export function pushMessage(tokens, msg) {
  return {
    tokens,
    notification: { title: msg.title, body: msg.body },
    webpush: { notification: { icon: msg.icon, tag: TAG }, fcmOptions: { link: msg.link } },
    android: { collapseKey: TAG, notification: { tag: TAG } },
    // An iPhone plays no sound for a notification unless the message asks.
    apns: { headers: { "apns-collapse-id": TAG }, payload: { aps: { sound: "default" } } }
  };
}

// What Cloud Messaging says when an address will never work again: the app
// was removed, the browser's data was cleared, or it was never real. Those
// are forgotten; anything else (a busy server, say) is left for next week.
//
// "Invalid argument" is its answer both to an address that was never real
// and to a message it will not take, so that one counts only when its words
// are about the address. Otherwise one bad message would forget every phone.
// An iPhone whose project has no Apple key yet is a different answer again
// (third-party-auth-error) and is kept.
export function deadToken(code, message) {
  if (code === "messaging/invalid-argument") return /registration token/i.test(String(message || ""));
  return code === "messaging/registration-token-not-registered"
    || code === "messaging/invalid-registration-token";
}
