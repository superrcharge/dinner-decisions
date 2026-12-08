import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  krogerClient, parseChains, parseStores, parseStoreDetails, parseProducts, productImage, safeImage,
  searchTerm, cartUrl, cartBody, pkce, authorizeUrl, KrogerError, CART_SCOPE, CHAINS_OFFERED, chainSlug, isGroceryStore
} from "../kroger.js";
import { seal, open } from "../tokenbox.js";

// Shaped like Kroger's real answers (read on Nov 25, 2026).
const CHAINS = { data: [
  { name: "HART", domain: "harristeeter.com", friendlyBannerName: "Harris Teeter", modalityCapabilities: { delivery: true, instore: true, curbside: true, shiptohome: true } },
  { name: "KROGER", domain: "kroger.com", friendlyBannerName: "Kroger", defaultTitle: "Kroger", modalityCapabilities: { delivery: true, instore: true, curbside: true, shiptohome: true } },
  { name: "FOOD4LESS", domain: "food4less.com", friendlyBannerName: "Food4Less", defaultTitle: "Food 4 Less", modalityCapabilities: { delivery: true, instore: true, curbside: false, shiptohome: true } },
  // Grocery chains that take orders, and are not on the list of chains offered.
  { name: "RALPHS", domain: "ralphs.com", friendlyBannerName: "Ralphs", defaultTitle: "Ralphs", modalityCapabilities: { delivery: true, instore: true, curbside: true, shiptohome: true } },
  { name: "KINGSOOPERS", domain: "kingsoopers.com", friendlyBannerName: "King Soopers", defaultTitle: "King Soopers", modalityCapabilities: { delivery: true, instore: true, curbside: true, shiptohome: true } },
  { name: "HARRIS TEETER FUEL", divisionNumbers: ["097"], representativeLocationId: "" },
  { name: "SHELL COMPANY", divisionNumbers: ["011"], representativeLocationId: "" },
  { name: "JEWELRY", domain: "fredmeyerjewelers.com", defaultTitle: "Fred Meyer Jewelers", modalityCapabilities: { delivery: false, instore: false, curbside: false, shiptohome: false } },
  { name: "THE LITTLE CLINIC", domain: "thelittleclinic.com", modalityCapabilities: { delivery: false, instore: false, curbside: false, shiptohome: false } },
  { name: "COPPS", domain: "copps.com", friendlyBannerName: "Copps", modalityCapabilities: { delivery: false, instore: false, curbside: false, shiptohome: false } },
  { name: "SNEAKY", domain: "evil.example.com/path", friendlyBannerName: "Sneaky", modalityCapabilities: { delivery: true } },
  null
] };

const GROCERY = [{ departmentId: "94", name: "Pickup" }, { departmentId: "02", name: "Deli" }, { departmentId: "50", name: "Gas Station" }];

const STORE = {
  locationId: "09700025", chain: "HART", name: "Harris Teeter - Highland Centre",
  address: { addressLine1: "2800 Raeford Rd", city: "FAYETTEVILLE", state: "NC", zipCode: "28303", county: "CUMBERLAND COUNTY" },
  phone: "9105551234", departments: [{ departmentId: "94", name: "Pickup" }]
};

test("only the chains on the list are offered: Kroger, Harris Teeter and Food 4 Less, each under its own name", () => {
  assert.deepEqual(CHAINS_OFFERED, ["KROGER", "HART", "FOOD4LESS"]);
  const chains = parseChains(CHAINS);
  assert.deepEqual([...chains.keys()], ["KROGER", "HART", "FOOD4LESS"]); // the list's own order
  assert.deepEqual(chains.get("HART"), { code: "HART", slug: "hart", name: "Harris Teeter", domain: "harristeeter.com" });
  assert.equal(chainSlug("PICK N SAVE"), "picknsave");
  // The name its own stores carry, not Kroger's short form "Food4Less".
  assert.deepEqual(chains.get("FOOD4LESS"), { code: "FOOD4LESS", slug: "food4less", name: "Food 4 Less", domain: "food4less.com" });
  // Ralphs and King Soopers take orders too, and are left out all the same.
  assert.equal(chains.has("RALPHS"), false);
  assert.equal(chains.has("KINGSOOPERS"), false);
  assert.equal(parseChains(null).size, 0);
  assert.equal(parseChains({ data: "nope" }).size, 0);
});

test("the list of chains is the one place to change: a chain added to it is offered, and being on it is not enough for a fuel center", () => {
  assert.deepEqual([...parseChains(CHAINS, ["RALPHS", "HART"]).keys()], ["RALPHS", "HART"]);
  assert.equal(parseChains(CHAINS, []).size, 0);
  // Still has to have a website and take pickup or delivery orders.
  assert.equal(parseChains(CHAINS, ["SHELL COMPANY", "JEWELRY", "COPPS", "SNEAKY"]).size, 0);
});

test("a store of a chain that is not offered is never listed, and cannot be opened by its id", () => {
  const chains = parseChains(CHAINS);
  const ralphs = { locationId: "70300196", chain: "RALPHS", name: "Ralphs - Cherry Carson", address: { addressLine1: "2250 E Carson St", city: "Long Beach", state: "CA", zipCode: "90807" }, departments: GROCERY };
  const f4l = { locationId: "70400379", chain: "FOOD4LESS", name: "Food 4 Less - Gateway Plaza SC", address: { addressLine1: "1900 W Rosecrans Ave", city: "Compton", state: "CA", zipCode: "90220" }, departments: GROCERY };
  assert.deepEqual(parseStores({ data: [ralphs, f4l] }, chains).map((s) => s.name), ["Food 4 Less - Gateway Plaza SC"]);
  assert.deepEqual(parseStores({ data: [ralphs] }, chains), []);
  assert.equal(parseStoreDetails({ data: ralphs }, chains), null);
  assert.equal(parseStoreDetails({ data: f4l }, chains).chainName, "Food 4 Less");
  assert.equal(parseStoreDetails({ data: f4l }, chains).chain, "food4less");
});

test("a fuel center or a delivery warehouse is not a store, whatever chain's name it carries", () => {
  assert.equal(isGroceryStore({ departments: GROCERY }), true); // a store with a gas station is still a store
  assert.equal(isGroceryStore({ departments: [{ name: "Gas Station" }, { name: "Tobacco" }] }), false);
  assert.equal(isGroceryStore({ departments: [{ name: "Fuel Center" }] }), false);
  assert.equal(isGroceryStore({ departments: [] }), false);
  assert.equal(isGroceryStore({}), false);
  assert.equal(isGroceryStore(null), false);
  const chains = parseChains(CHAINS);
  const fuel = { locationId: "01400901", chain: "KROGER", name: "Kroger - Reed Hartman Fuel", departments: [{ name: "Gas Station" }, { name: "Tobacco" }] };
  assert.deepEqual(parseStores({ data: [fuel] }, chains), []);
  assert.equal(parseStoreDetails({ data: fuel }, chains), null); // nor can one be opened by its id
});

test("stores keep Kroger's own name and address, and fuel centers and jewelers are left out", () => {
  const chains = parseChains(CHAINS);
  const stores = parseStores({ data: [
    STORE,
    { locationId: "09700999", chain: "HARRIS TEETER FUEL", name: "Harris Teeter Fuel Center", address: { addressLine1: "1 Gas Rd" } },
    { locationId: "01480265", chain: "SHELL COMPANY", name: "Shell Company" },
    { locationId: "70200001", chain: "JEWELRY", name: "Fred Meyer Jewelers" },
    { locationId: "<script>", chain: "HART", name: "bad id" },
    { locationId: "01400413", chain: "KROGER", name: "Kroger - Loveland", address: { addressLine1: "800 Loveland-Madeira Rd", city: "Loveland", state: "OH", zipCode: "45140" }, departments: GROCERY },
    { locationId: "01400414", chain: "KROGER", name: "", departments: GROCERY },
    // Carrying a grocery chain's code is not enough: Kroger files its fuel
    // centers and delivery warehouses under "KROGER" too.
    { locationId: "01400901", chain: "KROGER", name: "Kroger Fuel - Harpers Point Fuel", address: { addressLine1: "12080 Montgomery Rd" }, departments: [{ departmentId: "1", name: "Tobacco" }, { departmentId: "2", name: "Gas Station" }] },
    { locationId: "01400902", chain: "KROGER", name: "Kroger - - Atlanta Shed", address: {}, departments: [] },
    { locationId: "01400903", chain: "KROGER", name: "Kroger - No Departments Listed", address: {} }
  ] }, chains);
  assert.deepEqual(stores, [
    { id: "09700025", name: "Harris Teeter - Highland Centre", address: "2800 Raeford Rd, FAYETTEVILLE, NC 28303", chain: "hart", chainName: "Harris Teeter", domain: "harristeeter.com" },
    { id: "01400413", name: "Kroger - Loveland", address: "800 Loveland-Madeira Rd, Loveland, OH 45140", chain: "kroger", chainName: "Kroger", domain: "kroger.com" }
  ]);
  assert.deepEqual(parseStores({ data: [] }, chains), []);
  assert.deepEqual(parseStores(null, chains), []);
  assert.equal(parseStores({ data: Array.from({ length: 20 }, (_, i) => ({ ...STORE, locationId: String(10000000 + i) })) }, chains).length, 8);
  assert.equal(parseStoreDetails({ data: STORE }, chains).name, "Harris Teeter - Highland Centre");
  assert.equal(parseStoreDetails({ data: { ...STORE, chain: "SHELL COMPANY" } }, chains), null);
  assert.equal(parseStoreDetails(null, chains), null);
});

const product = (over) => ({
  productId: "0001111091682", upc: "0001111091682", description: "Yellow Onions In 3lb Bag",
  items: [{ itemId: "0001111091682", price: { regular: 3.99, promo: 3 }, size: "3 lb", soldBy: "UNIT", fulfillment: { curbside: true, delivery: true, inStore: true, shipToHome: false } }],
  images: [
    { perspective: "left", sizes: [{ size: "small", url: "https://www.kroger.com/product/images/small/left/0001111091682" }] },
    { perspective: "front", featured: true, sizes: [
      { size: "xlarge", url: "https://www.kroger.com/product/images/xlarge/front/0001111091682" },
      { size: "small", url: "https://www.kroger.com/product/images/small/front/0001111091682" },
      { size: "thumbnail", url: "https://www.kroger.com/product/images/thumbnail/front/0001111091682" }
    ] }
  ],
  ...over
});

test("products are passed on as Kroger names them, with today's price, and only ones that can be ordered", () => {
  const out = parseProducts({ data: [
    product(),
    product({ upc: "0000000004093", description: "Simple Truth Organic®  Yellow Onion", items: [{ price: { regular: 1.99 }, size: "1 lb", soldBy: "WEIGHT", fulfillment: { curbside: true, delivery: false } }], images: [] }),
    product({ upc: "0000000000001", description: "Shelf only", items: [{ price: { regular: 2 }, fulfillment: { curbside: false, delivery: false, inStore: true } }] }),
    product({ upc: "0000000000002", description: "No price yet", items: [{ size: "each" }] }),
    product({ upc: "12", description: "Short id" }),
    product({ upc: "0000000000003", description: "" }),
    null
  ] });
  assert.deepEqual(out, [
    { id: "0001111091682", name: "Yellow Onions In 3lb Bag", size: "3 lb", price: 3, byWeight: false, image: "https://www.kroger.com/product/images/small/front/0001111091682" },
    // Sold by weight: $1.99 is for 1 lb, not for the onion.
    { id: "0000000004093", name: "Simple Truth Organic® Yellow Onion", size: "1 lb", price: 1.99, byWeight: true, image: "" },
    { id: "0000000000002", name: "No price yet", size: "each", price: null, byWeight: false, image: "https://www.kroger.com/product/images/small/front/0001111091682" }
  ]);
  assert.deepEqual(parseProducts(null), []);
  assert.equal(parseProducts({ data: Array.from({ length: 9 }, (_, i) => product({ upc: String(1000000000000 + i) })) }, 5).length, 5);
});

test("only https photos from Kroger's image server are passed on, the front one first", () => {
  assert.equal(safeImage("https://www.kroger.com/product/images/small/front/0001"), "https://www.kroger.com/product/images/small/front/0001");
  assert.equal(safeImage("http://www.kroger.com/product/images/small/front/0001"), "");
  assert.equal(safeImage("https://www.kroger.com.evil.net/product/images/a"), "");
  assert.equal(safeImage("https://www.kroger.com/somewhere/else.png"), "");
  assert.equal(safeImage("javascript:alert(1)"), "");
  assert.equal(safeImage(undefined), "");
  assert.equal(productImage([{ perspective: "front", sizes: [{ size: "medium", url: "https://www.kroger.com/product/images/medium/front/1" }] }]),
    "https://www.kroger.com/product/images/medium/front/1");
  assert.equal(productImage([{ featured: true, sizes: [{ size: "small", url: "https://evil.example.com/x.png" }] }]), "");
  assert.equal(productImage("nope"), "");
});

test("a list item becomes a search Kroger accepts: 3 to 127 characters, at most 8 words", () => {
  assert.equal(searchTerm("  Yellow   onion "), "Yellow onion");
  assert.equal(searchTerm("Kidney beans, 15 oz can"), "Kidney beans, 15 oz can");
  assert.equal(searchTerm("a very long search term with more than eight words in it"), "a very long search term with more than");
  assert.equal(searchTerm("ox"), "");
  assert.equal(searchTerm(""), "");
  assert.ok(searchTerm("x".repeat(300)).length <= 127);
});

test("the cart is opened on the shopper's own chain, and a cart add is one of each product", () => {
  assert.equal(cartUrl("harristeeter.com"), "https://www.harristeeter.com/cart");
  assert.deepEqual(cartBody(["0001111091682", "0000000004093"]), { items: [{ upc: "0001111091682", quantity: 1 }, { upc: "0000000004093", quantity: 1 }] });
});

test("the sign-in link asks only for the cart, and carries a proof key Kroger can check later", () => {
  const { verifier, challenge } = pkce();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(challenge, crypto.createHash("sha256").update(verifier).digest("base64url"));
  assert.notEqual(pkce().verifier, verifier);
  const u = new URL(authorizeUrl({ base: "https://example.test/", clientId: "app", redirectUri: "https://dinnerdecisions.app/store/kroger/callback", state: "s1", challenge }));
  assert.equal(u.origin + u.pathname, "https://example.test/v1/connect/oauth2/authorize");
  assert.equal(u.searchParams.get("scope"), CART_SCOPE);
  assert.equal(CART_SCOPE, "cart.basic:write"); // never the shopper's profile
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.equal(u.searchParams.get("client_id"), "app");
  assert.equal(u.searchParams.get("redirect_uri"), "https://dinnerdecisions.app/store/kroger/callback");
  assert.equal(u.searchParams.get("code_challenge"), challenge);
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("state"), "s1");
});

// A pretend Kroger for the client: records every request it is sent.
function pretend(answers = {}) {
  const calls = [];
  let tokens = 0;
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ method: init.method || "GET", path: u.pathname, query: Object.fromEntries(u.searchParams), headers: init.headers || {}, body: init.body });
    const json = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status });
    if (answers[u.pathname]) return answers[u.pathname](init, calls);
    if (u.pathname === "/v1/connect/oauth2/token") {
      const form = new URLSearchParams(init.body);
      tokens++;
      if (form.get("grant_type") === "client_credentials") return json(200, { access_token: "app-" + tokens, expires_in: 1800, token_type: "bearer" });
      return json(200, { access_token: "shopper-" + tokens, refresh_token: "refresh-" + tokens, expires_in: 1800, token_type: "bearer" });
    }
    if (u.pathname === "/v1/chains") return json(200, CHAINS);
    if (u.pathname === "/v1/locations") return json(200, { data: [STORE] });
    if (u.pathname === "/v1/locations/09700025") return json(200, { data: STORE });
    if (u.pathname.startsWith("/v1/locations/")) return json(404, { errors: { code: "LOCATION-404", reason: "not found" } });
    if (u.pathname === "/v1/products") return json(200, { data: [product()] });
    if (u.pathname === "/v1/cart/add") return json(204);
    return json(404, {});
  };
  return { calls, fetchImpl };
}

test("the client signs in as the app once, then asks for stores and products with that token", async () => {
  const k = pretend();
  let clock = 1000;
  const c = krogerClient({ base: "https://example.test/", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl, now: () => clock });

  const stores = await c.stores("28306");
  assert.equal(stores[0].name, "Harris Teeter - Highland Centre");
  const first = k.calls[0];
  assert.equal(first.path, "/v1/connect/oauth2/token");
  assert.equal(first.headers.Authorization, "Basic " + Buffer.from("app:shh").toString("base64"));
  assert.equal(new URLSearchParams(first.body).get("grant_type"), "client_credentials");
  const near = k.calls.find((x) => x.path === "/v1/locations");
  assert.equal(near.query["filter.zipCode.near"], "28306");
  assert.equal(near.headers.Authorization, "Bearer app-1");

  assert.equal((await c.store("09700025")).chainName, "Harris Teeter");
  assert.equal(await c.store("09799999"), null);

  const found = await c.search("  yellow   onion ", "09700025", 5);
  assert.equal(found[0].id, "0001111091682");
  const search = k.calls.find((x) => x.path === "/v1/products");
  assert.deepEqual(search.query, { "filter.term": "yellow onion", "filter.locationId": "09700025", "filter.limit": "10" });
  assert.equal(k.calls.filter((x) => x.path === "/v1/connect/oauth2/token").length, 1);

  // Too short to search for: no request at all.
  const before = k.calls.length;
  assert.deepEqual(await c.search("ox", "09700025"), []);
  assert.equal(k.calls.length, before);

  // Half an hour on, the app's token has run out and a new one is fetched.
  clock += 1800 * 1000;
  await c.stores("28306");
  assert.equal(k.calls.filter((x) => x.path === "/v1/connect/oauth2/token").length, 2);
});

test("an app token withdrawn early is replaced once and the request tried again", async () => {
  let refused = false;
  const k = pretend({
    "/v1/chains": (init) => {
      if (!refused) { refused = true; return new Response(JSON.stringify({ error: "invalid_token", error_description: "expired" }), { status: 401 }); }
      return new Response(JSON.stringify(CHAINS), { status: 200 });
    }
  });
  const c = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl });
  assert.equal((await c.chains()).size, 3);
  assert.equal(k.calls.filter((x) => x.path === "/v1/connect/oauth2/token").length, 2);
});

test("the shopper's code is exchanged with the proof key, refreshed, and their cart filled with their token", async () => {
  const k = pretend();
  const c = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl, now: () => 5000 });

  const t = await c.exchange({ code: "the-code", verifier: "the-verifier", redirectUri: "https://dinnerdecisions.app/store/kroger/callback" });
  assert.deepEqual(t, { access: "shopper-1", refresh: "refresh-1", accessUntil: 5000 + 1800 * 1000 });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(k.calls[0].body)), {
    grant_type: "authorization_code", code: "the-code", redirect_uri: "https://dinnerdecisions.app/store/kroger/callback", code_verifier: "the-verifier"
  });

  const next = await c.refresh("refresh-1");
  assert.equal(next.refresh, "refresh-2");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(k.calls[1].body)), { grant_type: "refresh_token", refresh_token: "refresh-1" });

  await c.cartAdd("shopper-2", ["0001111091682"]);
  const add = k.calls[2];
  assert.equal(add.method, "PUT");
  assert.equal(add.path, "/v1/cart/add");
  assert.equal(add.headers.Authorization, "Bearer shopper-2");
  assert.deepEqual(JSON.parse(add.body), { items: [{ upc: "0001111091682", quantity: 1 }] });
});

test("a Kroger error carries its status and Kroger's own code", async () => {
  const k = pretend({
    "/v1/cart/add": () => new Response(JSON.stringify({ errors: { code: "CART-2216", reason: "Invalid.UPC" } }), { status: 400 }),
    "/v1/connect/oauth2/token": () => new Response(JSON.stringify({ error: "invalid_grant", error_description: "Missing/Invalid Refresh Token" }), { status: 400 })
  });
  const c = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl });
  await assert.rejects(c.cartAdd("t", ["0000000000000"]), (e) => e instanceof KrogerError && e.status === 400 && e.code === "CART-2216");
  await assert.rejects(c.refresh("used"), (e) => e instanceof KrogerError && e.status === 400 && e.code === "invalid_grant");
  // A sign-in answer without a refresh token would leave the family signed out in half an hour: refused.
  const odd = pretend({ "/v1/connect/oauth2/token": () => new Response(JSON.stringify({ access_token: "a", expires_in: 1800 }), { status: 200 }) });
  const c2 = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: odd.fetchImpl });
  await assert.rejects(c2.exchange({ code: "c", verifier: "v", redirectUri: "r" }), (e) => e.code === "no-refresh-token");
});

test("the list of chains is asked for once an hour, not with every store lookup", async () => {
  const k = pretend();
  let clock = 1000;
  const c = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl, now: () => clock });
  const chainCalls = () => k.calls.filter((x) => x.path === "/v1/chains").length;
  await c.stores("28306");
  await c.store("09700025");
  await c.stores("28306", "hart");
  await c.chains();
  assert.equal(chainCalls(), 1);
  assert.equal(k.calls.filter((x) => x.path.startsWith("/v1/locations")).length, 3);
  clock += 60 * 60 * 1000;
  await c.store("09700025");
  assert.equal(chainCalls(), 2);
});

test("a failed chains answer is not kept: the next lookup asks again", async () => {
  let fail = true;
  const k = pretend({
    "/v1/chains": () => fail ? new Response(JSON.stringify({ errors: { code: "X", reason: "down" } }), { status: 503 }) : new Response(JSON.stringify(CHAINS), { status: 200 })
  });
  const c = krogerClient({ base: "https://example.test", clientId: "app", clientSecret: "shh", fetchImpl: k.fetchImpl });
  await assert.rejects(c.chains());
  fail = false;
  assert.equal((await c.chains()).size, 3);
});

test("a token box with a shortened seal does not open", () => {
  const key = crypto.randomBytes(32).toString("base64");
  const box = seal({ refresh: "r-1" }, key, "famA");
  const parts = box.split(".");
  // GCM accepts tags as short as 4 bytes unless told otherwise, which makes
  // a forged box far easier to guess.
  for (const n of [4, 8, 12, 15]) {
    const short = [...parts];
    short[2] = Buffer.from(parts[2], "base64url").subarray(0, n).toString("base64url");
    assert.throws(() => open(short.join("."), key, "famA"));
  }
});

test("the token box opens only with its key, for its own family, and unaltered", () => {
  const key = crypto.randomBytes(32).toString("base64");
  const other = crypto.randomBytes(32).toString("base64");
  const box = seal({ refresh: "r-123", access: "a-456", accessUntil: 99 }, key, "famA");
  assert.match(box, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(!box.includes("r-123") && !box.includes("a-456"));
  assert.deepEqual(open(box, key, "famA"), { refresh: "r-123", access: "a-456", accessUntil: 99 });
  assert.notEqual(seal({ refresh: "r-123" }, key, "famA"), seal({ refresh: "r-123" }, key, "famA")); // never the same box twice
  assert.throws(() => open(box, other, "famA"));
  assert.throws(() => open(box, key, "famB"));
  const parts = box.split(".");
  parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
  assert.throws(() => open(parts.join("."), key, "famA"));
  assert.throws(() => open("", key, "famA"));
  assert.throws(() => open("v2.a.b.c", key, "famA"));
  assert.throws(() => seal({}, "too-short", "famA"), /32 bytes/);
});
