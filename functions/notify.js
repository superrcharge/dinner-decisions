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

// The same question the Shopping tab asks before it says "Everyone has
// voted": every name in the house has picked at least one meal this week.
// A family of one is never told about its own vote.
export function everyoneVoted(people, votes) {
  if (!Array.isArray(people) || people.length < 2) return false;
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

// What Cloud Messaging says when an address will never work again: the app
// was removed, the browser's data was cleared, or it was never real. Those
// are forgotten; anything else (a busy server, say) is left for next week.
export function deadToken(code) {
  return code === "messaging/registration-token-not-registered"
    || code === "messaging/invalid-registration-token"
    || code === "messaging/invalid-argument";
}
