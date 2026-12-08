import { test } from "node:test";
import assert from "node:assert/strict";
import { shoppingList, productList, MAX_ITEMS, ListError } from "../lists.js";

test("a shopping list is trimmed, de-duplicated and held to the item limit", () => {
  assert.deepEqual(shoppingList(["  Yellow   onion ", "yellow onion", "", null, "Milk"]).map((i) => i.name), ["Yellow onion", "Milk"]);
  assert.throws(() => shoppingList([]), ListError);
  assert.throws(() => shoppingList("milk"), ListError);
  assert.throws(() => shoppingList(Array.from({ length: MAX_ITEMS + 1 }, (_, i) => "item " + i)), /Up to 60 items/);
  assert.equal(shoppingList(Array.from({ length: MAX_ITEMS }, (_, i) => "item " + i)).length, MAX_ITEMS);
});

test("a huge list is turned away before any of it is worked through", () => {
  let touched = 0;
  const huge = new Proxy(Array.from({ length: 100000 }, () => "milk"), {
    get(t, k) { if (/^\d+$/.test(String(k))) touched++; return Reflect.get(t, k); }
  });
  assert.throws(() => shoppingList(huge), /Up to 60 items/);
  assert.throws(() => productList(huge), /Up to 60 items/);
  assert.equal(touched, 0);
});

test("products for a cart are 13-digit codes, one of each, at most the item limit", () => {
  assert.deepEqual(productList(["0001111091682", "0001111091682", "0000000004011"]), ["0001111091682", "0000000004011"]);
  assert.throws(() => productList([]), /Nothing to add/);
  assert.throws(() => productList(["12345"]), /cannot be added/);
  assert.throws(() => productList(Array.from({ length: MAX_ITEMS + 1 }, (_, i) => String(i).padStart(13, "0"))), /Up to 60 items/);
});
