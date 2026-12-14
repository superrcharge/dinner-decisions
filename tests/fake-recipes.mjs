// A pretend recipe website for the browser tests, so Import a recipe never
// reads a real one. The Functions emulator is allowed to read it
// (RECIPE_LOCAL=1 in functions/.env.local); the live server refuses any
// address on 127.0.0.1.
//
//   node tests/fake-recipes.mjs [port]
//
// /tacos    a page with a schema.org Recipe in JSON-LD, inside @graph, the
//           way most recipe sites write it
// /soup     an older page with microdata only
// /blog     a page with no recipe on it
// /moved    a redirect to /tacos
// /loop     a redirect to itself
// /big      a page that never stops

import { createServer } from "node:http";

const port = Number(process.argv[2] || 5197);

const TACOS = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebPage", name: "Street Tacos Recipe - Pretend Kitchen" },
    {
      "@type": ["Recipe"],
      name: "Street Tacos &amp; Lime Crema",
      recipeIngredient: [
        "1 lb skirt steak, trimmed",
        "2 tablespoons olive oil",
        "1 &frac12; teaspoons ground cumin",
        "12 small corn tortillas",
        "1/2 cup finely chopped white onion",
        "Fresh cilantro, for serving",
        "1 (8 oz) container sour cream",
        "Juice of 2 limes",
        "2 Tablespoons Olive Oil",
        "4 (6- to 8-oz.) boneless, skinless chicken breasts",
        "2 and 1/4 cups (281g) all-purpose flour (spooned & leveled)",
        "4 tablespoons plus 1/3 cup extra virgin olive oil"
      ],
      recipeInstructions: [{ "@type": "HowToStep", text: "Cook it." }]
    }
  ]
};

const pages = {
  "/tacos": `<!doctype html><html><head><title>Street Tacos Recipe - Pretend Kitchen</title>
<script type="application/ld+json">${JSON.stringify(TACOS)}</script></head>
<body><h1>Street Tacos</h1><p>A long story about the recipe.</p></body></html>`,
  "/soup": `<!doctype html><html><head><title>Grandma's Chicken Soup | Old Blog</title></head>
<body itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Grandma's Chicken Soup</h1>
<ul><li itemprop="recipeIngredient">1 whole chicken (about 4 lbs)</li>
<li itemprop="recipeIngredient">3 large carrots, sliced</li>
<li itemprop="recipeIngredient">2 stalks celery</li>
<li itemprop="recipeIngredient">Salt and pepper to taste</li></ul></body></html>`,
  "/blog": `<!doctype html><html><head><title>Ten Thoughts About Dinner</title></head><body><p>No recipe here.</p></body></html>`
};

createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/moved") { res.writeHead(301, { location: "/tacos" }); return res.end(); }
  if (path === "/loop") { res.writeHead(302, { location: "/loop" }); return res.end(); }
  if (path === "/big") {
    res.writeHead(200, { "content-type": "text/html" });
    const chunk = "<p>" + "x".repeat(65536) + "</p>";
    const t = setInterval(() => { if (!res.write(chunk)) {} }, 5);
    res.on("close", () => clearInterval(t));
    return;
  }
  if (path === "/_calls") { res.writeHead(200, { "content-type": "application/json" }); return res.end("{}"); }
  const html = pages[path];
  if (!html) { res.writeHead(404, { "content-type": "text/html" }); return res.end("<p>Not found</p>"); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
}).listen(port, "127.0.0.1", () => console.log(`fake recipes on ${port}`));
