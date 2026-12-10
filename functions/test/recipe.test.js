import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUrl, privateAddress, fetchPage, parseRecipe, plain, RecipeError, MAX_BYTES } from "../recipe.js";

const refuses = (fn, code) => assert.throws(fn, (e) => e instanceof RecipeError && e.code === code);

test("only an https link to a public website is read", () => {
  assert.equal(checkUrl("https://www.example.com/recipes/tacos?x=1#ingredients").href, "https://www.example.com/recipes/tacos?x=1");
  refuses(() => checkUrl("http://www.example.com/tacos"), "invalid-argument");
  refuses(() => checkUrl("ftp://example.com/x"), "invalid-argument");
  refuses(() => checkUrl("tacos with lime"), "invalid-argument");
  refuses(() => checkUrl(""), "invalid-argument");
  refuses(() => checkUrl("https://user:pw@example.com/"), "invalid-argument");
  refuses(() => checkUrl("https://169.254.169.254/computeMetadata/v1/"), "invalid-argument");
  refuses(() => checkUrl("https://[::1]/"), "invalid-argument");
  refuses(() => checkUrl("https://localhost/"), "invalid-argument");
  refuses(() => checkUrl("https://printer.local/"), "invalid-argument");
  refuses(() => checkUrl("https://" + "a".repeat(2000) + ".com/"), "invalid-argument");
});

test("the tests' pretend site on 127.0.0.1 is read only when the emulator says so", () => {
  refuses(() => checkUrl("http://127.0.0.1:5197/tacos"), "invalid-argument");
  assert.equal(checkUrl("http://127.0.0.1:5197/tacos", { allowLocal: true }).href, "http://127.0.0.1:5197/tacos");
  refuses(() => checkUrl("http://169.254.169.254/", { allowLocal: true }), "invalid-argument");
  refuses(() => checkUrl("http://10.0.0.5/", { allowLocal: true }), "invalid-argument");
});

test("addresses inside the network are never a recipe site", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "::", "fd12::1", "fe80::1", "::ffff:10.0.0.1", "224.0.0.1"]) {
    assert.equal(privateAddress(ip), true, ip);
  }
  for (const ip of ["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:2800:220:1:248:1893:25c8:1946"]) {
    assert.equal(privateAddress(ip), false, ip);
  }
});

const page = (body, init = {}) => new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, ...init });
const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];

test("a host that answers from a private address is refused before anything is fetched", async () => {
  let fetched = 0;
  await assert.rejects(
    fetchPage("https://evil.example.com/", { lookup: async () => [{ address: "169.254.169.254", family: 4 }], fetchImpl: async () => { fetched++; return page("x"); } }),
    (e) => e.code === "invalid-argument"
  );
  assert.equal(fetched, 0);
  await assert.rejects(
    fetchPage("https://nowhere.example.com/", { lookup: async () => { throw new Error("ENOTFOUND"); }, fetchImpl: async () => page("x") }),
    (e) => e.code === "unavailable"
  );
});

test("redirects are followed a few times, each one checked like the first", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url === "https://short.example.com/x") return new Response("", { status: 301, headers: { location: "https://www.example.com/tacos" } });
    return page("<title>Tacos</title>");
  };
  const got = await fetchPage("https://short.example.com/x", { fetchImpl, lookup: publicLookup });
  assert.deepEqual(calls, ["https://short.example.com/x", "https://www.example.com/tacos"]);
  assert.equal(got.url.href, "https://www.example.com/tacos");

  // A redirect to the inside of the network stops there.
  await assert.rejects(
    fetchPage("https://short.example.com/x", { lookup: publicLookup, fetchImpl: async () => new Response("", { status: 302, headers: { location: "http://169.254.169.254/" } }) }),
    (e) => e.code === "invalid-argument"
  );
  // A redirect that never lands.
  await assert.rejects(
    fetchPage("https://loop.example.com/", { lookup: publicLookup, fetchImpl: async () => new Response("", { status: 302, headers: { location: "https://loop.example.com/" } }) }),
    (e) => e.code === "unavailable"
  );
});

test("a page that is not HTML, or does not answer, is refused; a huge page is cut short", async () => {
  await assert.rejects(
    fetchPage("https://www.example.com/a.pdf", { lookup: publicLookup, fetchImpl: async () => new Response("%PDF", { status: 200, headers: { "content-type": "application/pdf" } }) }),
    (e) => e.code === "invalid-argument"
  );
  await assert.rejects(
    fetchPage("https://www.example.com/gone", { lookup: publicLookup, fetchImpl: async () => page("", { status: 404 }) }),
    (e) => e.code === "unavailable"
  );
  await assert.rejects(
    fetchPage("https://www.example.com/down", { lookup: publicLookup, fetchImpl: async () => { throw new Error("ECONNRESET"); } }),
    (e) => e.code === "unavailable"
  );
  const big = "<p>" + "x".repeat(MAX_BYTES * 2) + "</p>";
  const got = await fetchPage("https://www.example.com/big", { lookup: publicLookup, fetchImpl: async () => page(big) });
  assert.ok(got.html.length <= MAX_BYTES);
});

test("the recipe comes out of the page's JSON-LD, however the site nests it", () => {
  const graph = `<html><head><script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [{ "@type": "WebPage", name: "Site" }, { "@type": ["Recipe", "Thing"], name: "Street Tacos &amp; Crema", recipeIngredient: ["1 lb steak", "12 tortillas", "1 LB Steak", { "@type": "Thing", name: "2 limes" }] }]
  })}</script></head></html>`;
  assert.deepEqual(parseRecipe(graph), { name: "Street Tacos & Crema", ingredients: ["1 lb steak", "12 tortillas", "2 limes"] });

  const plainOne = `<script type="application/ld+json">{"@type":"Recipe","name":"Soup","recipeIngredient":"1 chicken"}</script>`;
  assert.deepEqual(parseRecipe(plainOne), { name: "Soup", ingredients: ["1 chicken"] });

  const inArticle = `<script type='application/ld+json'>[{"@type":"Article","mainEntity":{"@type":"Recipe","name":"Pie","recipeIngredient":["apples"]}}]</script>`;
  assert.deepEqual(parseRecipe(inArticle), { name: "Pie", ingredients: ["apples"] });

  // A broken block is skipped, and the next one read.
  const broken = `<script type="application/ld+json">{not json</script>` + plainOne;
  assert.equal(parseRecipe(broken).name, "Soup");
});

test("an older page's microdata is the second try, and a page with neither has no recipe", () => {
  const micro = `<html><head><title>Grandma's Soup | Blog</title></head><body itemscope itemtype="https://schema.org/Recipe">
    <h1 itemprop="name">Grandma's <em>Chicken</em> Soup</h1>
    <li itemprop="recipeIngredient">1 whole chicken</li><li itemprop="ingredients">3 carrots</li></body></html>`;
  assert.deepEqual(parseRecipe(micro), { name: "Grandma's Chicken Soup", ingredients: ["1 whole chicken", "3 carrots"] });
  const titled = `<html><head><title>Only a title</title></head><body><li itemprop="recipeIngredient">salt</li></body></html>`;
  assert.deepEqual(parseRecipe(titled), { name: "Only a title", ingredients: ["salt"] });
  assert.equal(parseRecipe("<html><body><p>No recipe here</p></body></html>"), null);
  assert.equal(parseRecipe(`<script type="application/ld+json">{"@type":"Recipe","name":"Empty","recipeIngredient":[]}</script>`), null);
});

test("ingredient lines are plain text, bounded and no more than 40", () => {
  assert.equal(plain("1 &frac12; <b>cups</b>&nbsp;flour &#189; &#x2153;"), "1 ½ cups flour ½ ⅓");
  const many = Array.from({ length: 60 }, (_, i) => `item ${i}`);
  const r = parseRecipe(`<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "x".repeat(80), recipeIngredient: many })}</script>`);
  assert.equal(r.ingredients.length, 40);
  assert.equal(r.name.length, 60);
  const long = parseRecipe(`<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "L", recipeIngredient: ["y".repeat(500)] })}</script>`);
  assert.equal(long.ingredients[0].length, 120);
});
