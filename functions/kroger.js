// The Kroger family of stores. One developer app covers every chain Kroger
// owns; Dinner Decisions offers the ones on CHAINS_OFFERED below (Kroger,
// Harris Teeter and Food 4 Less), and a family sees its own chain by name.
//
// Three kinds of request:
//   - with the app's own token: chains, stores near a ZIP, product search;
//   - the shopper's sign-in (authorization code with PKCE), which ends with
//     a refresh token for that shopper;
//   - with the shopper's token: adding products to their cart.
//
// Kroger's rules shape what happens to the answers (developer.kroger.com,
// Acceptable Use and Terms): names, prices and photos are passed on exactly
// as returned, only trimmed of fields the app does not show; nothing Kroger
// returns is kept, so nothing here caches a response; and the shopper's
// profile is never asked for.

import crypto from "node:crypto";

export const DEFAULT_BASE = "https://api.kroger.com";
// All the shopper is asked to allow: adding to their cart.
export const CART_SCOPE = "cart.basic:write";
const APP_SCOPE = "product.compact";
const IMAGE_SIZES = ["small", "thumbnail", "medium"];

const AGENT = "DinnerDecisions/1.0 (+https://dinnerdecisions.app)";

export class KrogerError extends Error {
  constructor(status, code, detail) {
    super(`Kroger answered ${status}${code ? " " + code : ""}${detail ? ": " + detail : ""}`);
    this.status = status;
    this.code = code || "";
  }
}

/* ---------------- what the app shows, checked and bounded ---------------- */

function text(v, max) {
  return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
}

// THE chains Dinner Decisions offers, by the code Kroger gives each one
// (GET /v1/chains). One line per chain: add or remove a line to change the
// list, and nothing else needs touching. Everything goes through it: a
// chain that is not here never appears in the store list, its stores cannot
// be matched against, and nothing can be sent to them.
//
// Mike's list, Nov 25, 2026: the chains found in more than one state. The
// rest of the Kroger family (Ralphs, King Soopers, Fry's, Fred Meyer, QFC,
// Smith's, Dillons, Mariano's and the others) is left out.
export const CHAINS_OFFERED = [
  "KROGER",     // Kroger
  "HART",       // Harris Teeter
  "FOOD4LESS"   // Food 4 Less
];
// The same list in words, for a line shown when Kroger does not answer.
export const KROGER_FAMILY = "Kroger, Harris Teeter and Food 4 Less";

// The offered chains as Kroger describes them today. A chain must also have
// a website of its own and take pickup or delivery orders, which is what
// keeps out the fuel centers, jewelers, clinics and convenience stores that
// Kroger's list holds too. Keyed by the code a store carries ("HART"), with
// the chain's own name ("Harris Teeter").
export function parseChains(body, offered = CHAINS_OFFERED) {
  const found = new Map();
  for (const c of (body && Array.isArray(body.data) ? body.data : [])) {
    const chain = parseChain(c);
    if (chain) found.set(chain.code, chain);
  }
  // In the list's own order, which is the order families see them in.
  const out = new Map();
  for (const code of offered) if (found.has(code)) out.set(code, found.get(code));
  return out;
}

export function parseChain(c) {
  if (!c || typeof c !== "object") return null;
  const code = text(c.name, 40);
  // The name the chain's own stores carry: "Food 4 Less" (defaultTitle),
  // which Kroger's short form writes "Food4Less".
  const name = text(c.defaultTitle, 60) || text(c.friendlyBannerName, 60);
  const domain = String(c.domain || "").toLowerCase();
  const can = c.modalityCapabilities || {};
  if (!code || !name || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) || domain.length > 80) return null;
  if (can.curbside !== true && can.delivery !== true) return null;
  return { code, slug: chainSlug(code), name, domain };
}

// The short name a chain's records are kept under: "HART" is "hart".
export function chainSlug(code) {
  return String(code || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
}

// A place a family shops at, rather than one that only carries the chain's
// name. Kroger lists its fuel centers ("Kroger Fuel - Harpers Point Fuel":
// Gas Station, Tobacco) and its delivery warehouses ("Kroger - - Atlanta
// Shed": no departments at all) under the same chain code as its stores.
const FUEL_ONLY = /gas station|fuel|tobacco|car wash|propane|diesel|kerosene/i;
export function isGroceryStore(s) {
  const names = Array.isArray(s && s.departments) ? s.departments.map((d) => String((d && d.name) || "")) : [];
  return names.length > 0 && !names.every((n) => FUEL_ONLY.test(n));
}

function parseStore(s, chains) {
  if (!s || typeof s !== "object") return null;
  const chain = chains.get(text(s.chain, 40));
  const id = String(s.locationId || "");
  const name = text(s.name, 120);
  if (!chain || !/^[0-9A-Za-z]{8}$/.test(id) || !name || !isGroceryStore(s)) return null;
  const a = s.address || {};
  const cityLine = [text(a.city, 60), [text(a.state, 20), text(a.zipCode, 10)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return {
    id,
    name,
    address: [text(a.addressLine1, 100), cityLine].filter(Boolean).join(", ").slice(0, 200),
    chain: chain.slug,
    chainName: chain.name,
    domain: chain.domain
  };
}

// Stores near a ZIP, in the order Kroger gives them, grocery chains only.
export function parseStores(body, chains, max = 8) {
  const list = body && Array.isArray(body.data) ? body.data : [];
  return list.map((s) => parseStore(s, chains)).filter(Boolean).slice(0, max);
}

// One store, from the store-details answer.
export function parseStoreDetails(body, chains) {
  return parseStore(body && body.data, chains);
}

// Product photos come from Kroger's own image server, over https, or not at
// all. The front (featured) photo, in a small size.
export function productImage(images) {
  const list = Array.isArray(images) ? images : [];
  const shot = list.find((i) => i && i.featured) || list.find((i) => i && i.perspective === "front") || list[0];
  const sizes = shot && Array.isArray(shot.sizes) ? shot.sizes : [];
  for (const want of IMAGE_SIZES) {
    const hit = sizes.find((s) => s && s.size === want);
    const url = hit && safeImage(hit.url);
    if (url) return url;
  }
  return "";
}

export function safeImage(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" && u.hostname === "www.kroger.com" && u.pathname.startsWith("/product/images/") && u.href.length <= 500 ? u.href : "";
  } catch (e) {
    return "";
  }
}

// The price a shopper pays today: the sale price while there is one.
function price(item) {
  const p = (item && item.price) || {};
  const pick = typeof p.promo === "number" && p.promo > 0 ? p.promo : p.regular;
  return typeof pick === "number" && isFinite(pick) && pick > 0 ? Math.round(pick * 100) / 100 : null;
}

// Products that can be ordered for pickup or delivery from the store. A
// product sold only on the shelf would be refused at checkout.
export function parseProducts(body, max = 5) {
  const list = body && Array.isArray(body.data) ? body.data : [];
  return list.map((p) => {
    const item = (p && Array.isArray(p.items) && p.items[0]) || {};
    const f = item.fulfillment;
    return {
      id: String((p && p.upc) || ""),
      name: text(p && p.description, 200),
      size: text(item.size, 40),
      price: price(item),
      // Sold by weight: the price is for the size shown ("$7.99 for 1 lb"),
      // not for the pack, which the store weighs and prices at checkout.
      byWeight: item.soldBy === "WEIGHT",
      image: productImage(p && p.images),
      orderable: !f || f.curbside === true || f.delivery === true
    };
  }).filter((p) => /^\d{13}$/.test(p.id) && p.name && p.orderable)
    .slice(0, max)
    .map(({ orderable, ...p }) => p);
}

// Kroger's search takes 3 to 127 characters and at most 8 words. A list item
// too short to search for is not searched; a long one is cut at 8 words.
export function searchTerm(name) {
  const term = String(name || "").replace(/\s+/g, " ").trim().split(" ").slice(0, 8).join(" ").slice(0, 127).trim();
  return term.length >= 3 ? term : "";
}

// Where the shopper sees their cart: on their own chain's website.
export function cartUrl(domain) {
  return `https://www.${domain}/cart`;
}

/* ---------------- the shopper's sign-in ---------------- */

// A fresh proof key for one sign-in. The challenge goes to Kroger with the
// shopper; the verifier stays on the server and is shown only when the code
// that comes back is exchanged, so a code read off the wire is useless.
export function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
}

export function authorizeUrl({ base = DEFAULT_BASE, clientId, redirectUri, state, challenge }) {
  return base.replace(/\/+$/, "") + "/v1/connect/oauth2/authorize?" + new URLSearchParams({
    scope: CART_SCOPE,
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state
  });
}

// What goes to Kroger to fill a cart: one of each product.
export function cartBody(upcs) {
  return { items: upcs.map((upc) => ({ upc, quantity: 1 })) };
}

/* ---------------- the client ---------------- */

export const CHAINS_KEEP_MS = 60 * 60 * 1000;

export function krogerClient({ base = DEFAULT_BASE, clientId, clientSecret, fetchImpl = fetch, now = Date.now }) {
  const root = base.replace(/\/+$/, "");
  const basic = "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  let app = null; // the app's own token, kept until shortly before it runs out

  async function send(path, options) {
    // Named plainly: Kroger's gateway turns away requests from a data
    // centre that only say "node".
    const headers = { "User-Agent": AGENT, "Accept-Language": "en-US", ...(options && options.headers) };
    const r = await fetchImpl(root + path, { ...options, headers, signal: AbortSignal.timeout(10000) });
    const raw = await r.text();
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch (e) { body = null; }
    if (!r.ok) {
      // Kroger answers {error, error_description} for sign-in trouble and
      // {errors: {code, reason}} (or the same without the wrapper) otherwise.
      const err = (body && (body.errors || body)) || {};
      // An answer that is not Kroger's own JSON (a gateway's refusal page,
      // say) is kept in short, with which call it was, so the log can tell
      // the two apart.
      const said = text(err.reason || err.error_description, 200) || text(String(raw).replace(/<[^>]*>/g, " "), 160);
      throw new KrogerError(r.status, text(err.code || err.error, 60), `${said} [${path.split("?")[0]}]`);
    }
    return body;
  }

  async function token(form) {
    const t = await send("/v1/connect/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: basic, Accept: "application/json" },
      body: new URLSearchParams(form).toString()
    });
    if (!t || typeof t.access_token !== "string" || !t.access_token) throw new KrogerError(502, "no-token", "token answer had no access token");
    const life = Number(t.expires_in) > 0 ? Number(t.expires_in) : 1800;
    return { access: t.access_token, refresh: typeof t.refresh_token === "string" ? t.refresh_token : "", accessUntil: now() + life * 1000 };
  }

  // Requests that start together share one sign-in rather than each making
  // their own.
  let signingIn = null;
  async function appToken() {
    if (app && app.accessUntil - 60000 > now()) return app.access;
    if (!signingIn) {
      signingIn = token({ grant_type: "client_credentials", scope: APP_SCOPE })
        .then((t) => { app = t; return t.access; })
        .finally(() => { signingIn = null; });
    }
    return signingIn;
  }

  async function get(path, params) {
    const q = params ? "?" + new URLSearchParams(params) : "";
    const ask = async () => send(path + q, { headers: { Accept: "application/json", Authorization: `Bearer ${await appToken()}` } });
    try {
      return await ask();
    } catch (e) {
      if (e.status !== 401) throw e;
      app = null; // the token was withdrawn early: one fresh one, one more try
      return ask();
    }
  }

  // The chains on offer change perhaps once a year, and Kroger counts a call
  // for them against the same small daily allowance as store lookups. So
  // the answer is kept for an hour rather than asked for with every lookup;
  // a failed answer is not kept. It names chains, never a shopper or where
  // one is.
  let chainsKept = null;
  const chains = async () => {
    if (chainsKept && now() - chainsKept.at < CHAINS_KEEP_MS) return chainsKept.value;
    const at = now();
    const p = get("/v1/chains").then(parseChains);
    chainsKept = { at, value: p };
    p.catch(() => { if (chainsKept && chainsKept.value === p) chainsKept = null; });
    return p;
  };

  return {
    chains,

    // Nearest first, as Kroger gives them. With `only`, one chain's stores.
    async stores(zip, only) {
      const [found, known] = await Promise.all([
        get("/v1/locations", { "filter.zipCode.near": zip, "filter.radiusInMiles": "20", "filter.limit": "40" }),
        chains()
      ]);
      const mine = only ? new Map([...known].filter(([, c]) => c.slug === only)) : known;
      return parseStores(found, mine);
    },

    // null when Kroger no longer has the store, or its chain is not offered.
    async store(id) {
      try {
        const [found, known] = await Promise.all([get(`/v1/locations/${encodeURIComponent(id)}`), chains()]);
        return parseStoreDetails(found, known);
      } catch (e) {
        if (e.status === 404 || e.status === 400) return null;
        throw e;
      }
    },

    async search(name, locationId, count = 5) {
      const term = searchTerm(name);
      if (!term) return [];
      // A few more than are shown, because ones that cannot be ordered are dropped.
      return parseProducts(await get("/v1/products", { "filter.term": term, "filter.locationId": locationId, "filter.limit": String(count + 5) }), count);
    },

    authorizeUrl({ redirectUri, state, challenge }) {
      return authorizeUrl({ base: root, clientId, redirectUri, state, challenge });
    },

    // The code Kroger sent back with the shopper, for their tokens.
    async exchange({ code, verifier, redirectUri }) {
      const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier });
      if (!t.refresh) throw new KrogerError(502, "no-refresh-token", "sign-in answer had no refresh token");
      return t;
    },

    // A refresh token works once: the answer carries the next one.
    async refresh(refreshToken) {
      const t = await token({ grant_type: "refresh_token", refresh_token: refreshToken });
      if (!t.refresh) throw new KrogerError(502, "no-refresh-token", "refresh answer had no refresh token");
      return t;
    },

    async cartAdd(access, upcs) {
      await send("/v1/cart/add", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify(cartBody(upcs))
      });
    }
  };
}
