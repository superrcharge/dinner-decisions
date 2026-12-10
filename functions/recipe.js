// A recipe read from a web page, for Import a recipe in Manage.
//
// Nearly every recipe site carries a schema.org Recipe for the search
// engines, in a <script type="application/ld+json"> block: the name and the
// ingredient lines, already clean. That is what is read first. Older pages
// mark the same things up as microdata (itemprop="recipeIngredient"), which
// is the second try. A page with neither is reported as having no recipe,
// and the person pastes the text instead.
//
// The page is fetched by the server, never the phone, so the address is
// checked hard before anything is asked for: https only, a public host, and
// every redirect checked the same way, because the server sits inside
// Google's network and must not be turned into a way to read from it.

import dns from "node:dns/promises";
import net from "node:net";

export const MAX_INGREDIENTS = 40; // the page keeps up to 20; the extras are shown to untick
export const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10000;

export class RecipeError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

// Addresses that are never a recipe site: loopback, link-local (where the
// cloud metadata server lives), private ranges, and IPv6 equivalents.
export function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

// The address as typed, or a refusal with words for the person.
export function checkUrl(raw, { allowLocal = false } = {}) {
  const text = String(raw || "").trim();
  if (!text || text.length > 2000) throw new RecipeError("invalid-argument", "That does not look like a link.");
  let url;
  try { url = new URL(text); } catch { throw new RecipeError("invalid-argument", "That does not look like a link."); }
  const local = allowLocal && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new RecipeError("invalid-argument", "Only https links can be read.");
  }
  if (url.username || url.password) throw new RecipeError("invalid-argument", "That does not look like a link.");
  if (!local && (net.isIP(url.hostname) || !url.hostname.includes(".") || url.hostname.endsWith(".local"))) {
    throw new RecipeError("invalid-argument", "That link does not go to a website.");
  }
  url.hash = "";
  return url;
}

// Looks the host up and refuses one that answers from a private address.
async function publicHost(url, { allowLocal, lookup = (h) => dns.lookup(h, { all: true }) }) {
  if (allowLocal && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) return;
  let found;
  try { found = await lookup(url.hostname); } catch { throw new RecipeError("unavailable", "That website could not be found."); }
  if (!found.length || found.some((a) => privateAddress(a.address))) {
    throw new RecipeError("invalid-argument", "That link does not go to a website.");
  }
}

// The page's HTML, at most MAX_BYTES of it, after at most MAX_REDIRECTS hops,
// each hop checked like the first.
export async function fetchPage(raw, opts = {}) {
  const { fetchImpl = fetch, allowLocal = false, lookup } = opts;
  let url = checkUrl(raw, { allowLocal });
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await publicHost(url, { allowLocal, lookup });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetchImpl(url.href, {
        redirect: "manual",
        signal: ctl.signal,
        headers: { "user-agent": "DinnerDecisions/1.0 (+https://dinnerdecisions.app)", accept: "text/html" }
      });
    } catch {
      clearTimeout(timer);
      throw new RecipeError("unavailable", "That website did not answer.");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      clearTimeout(timer);
      url = checkUrl(new URL(res.headers.get("location"), url).href, { allowLocal });
      continue;
    }
    if (!res.ok) { clearTimeout(timer); throw new RecipeError("unavailable", "That website did not answer."); }
    const type = String(res.headers.get("content-type") || "");
    if (!/text\/html|application\/xhtml/i.test(type)) { clearTimeout(timer); throw new RecipeError("invalid-argument", "That link is not a web page."); }
    try {
      return { html: await readCapped(res, MAX_BYTES), url };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new RecipeError("unavailable", "That link goes round in circles.");
}

async function readCapped(res, max) {
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    chunks.push(value);
    if (size >= max) { reader.cancel().catch(() => {}); break; }
  }
  return Buffer.concat(chunks).toString("utf8").slice(0, max);
}

// ---------------- reading the recipe out of the HTML ----------------

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾" };

export function plain(html) {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

function recipeNodes(node, out) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) { node.forEach((n) => recipeNodes(n, out)); return out; }
  const type = [].concat(node["@type"] || []).map((t) => String(t).toLowerCase());
  if (type.includes("recipe")) out.push(node);
  if (node["@graph"]) recipeNodes(node["@graph"], out);
  if (node.mainEntity) recipeNodes(node.mainEntity, out);
  return out;
}

function lines(list) {
  const seen = new Set();
  const out = [];
  for (const raw of [].concat(list || [])) {
    const text = plain(typeof raw === "string" ? raw : raw && raw.name).slice(0, 120);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length === MAX_INGREDIENTS) break;
  }
  return out;
}

// The recipe on the page: { name, ingredients }, or null when there is none.
export function parseRecipe(html) {
  const text = String(html || "");
  // 1. schema.org JSON-LD
  const blocks = [...text.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, body] of blocks) {
    let data;
    try { data = JSON.parse(body.trim()); } catch { continue; }
    for (const r of recipeNodes(data, [])) {
      const ingredients = lines(r.recipeIngredient || r.ingredients);
      const name = plain(r.name).slice(0, 60);
      if (ingredients.length) return { name, ingredients };
    }
  }
  // 2. microdata
  // An element's whole content, up to its own closing tag, so an <em> inside
  // a heading does not cut the name short.
  const micro = [...text.matchAll(/<(\w+)[^>]+itemprop\s*=\s*["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  if (micro.length) {
    const named = text.match(/<(\w+)[^>]+itemprop\s*=\s*["']name["'][^>]*>([\s\S]*?)<\/\1>/i);
    const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return { name: plain(named ? named[2] : title ? title[1] : "").slice(0, 60), ingredients: lines(micro) };
  }
  return null;
}
