// What a phone may send to be looked up or put in a cart: checked here, on
// the server, whatever the page did first.
//
// A list is turned away by its length before any of it is worked through, so
// a request carrying a huge list costs nothing but the refusal.

import { itemKey } from "./walmart.js";

export const MAX_ITEMS = 60;
// Room for repeats the page has not merged (the same thing typed twice).
const MAX_SENT = MAX_ITEMS * 2;

export class ListError extends Error {}

function sent(raw) {
  if (!Array.isArray(raw)) return [];
  if (raw.length > MAX_SENT) throw new ListError(`Up to ${MAX_ITEMS} items at a time.`);
  return raw;
}

// A shopping list to match: names, tidied and one of each.
export function shoppingList(raw) {
  const seen = new Set();
  const items = [];
  for (const v of sent(raw)) {
    const name = String(v || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const key = itemKey(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    items.push({ name, key });
  }
  if (!items.length) throw new ListError("The list is empty.");
  if (items.length > MAX_ITEMS) throw new ListError(`Up to ${MAX_ITEMS} items at a time.`);
  return items;
}

// Products for a cart: 13-digit codes, one of each.
export function productList(raw) {
  const upcs = [...new Set(sent(raw).map((v) => String(v || "")))];
  if (!upcs.length) throw new ListError("Nothing to add.");
  if (upcs.length > MAX_ITEMS) throw new ListError(`Up to ${MAX_ITEMS} items at a time.`);
  if (!upcs.every((u) => /^\d{13}$/.test(u))) throw new ListError("One of those products cannot be added.");
  return upcs;
}
