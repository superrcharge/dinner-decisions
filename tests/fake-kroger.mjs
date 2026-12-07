// A pretend Kroger for the browser tests, so they never touch the real one
// or a real shopper's cart. It behaves as the real API was seen to on
// Nov 25, 2026: the app signs in with its id and secret, a shopper signs in
// on a page of Kroger's own and comes back with a one-time code checked
// against a proof key (PKCE), a refresh token works once, and a cart add
// needs that shopper's token.
//
//   node tests/fake-kroger.mjs [port]
//
// GET  /_calls   what it has been asked: counts, and every cart add
// POST /_calls   {"reset":true}         forget everything
//                {"expireAccess":true}  shoppers' access tokens stop working (as after 30 minutes)
//                {"revoke":true}        refresh tokens stop working too (as after 6 months)
//                {"gateway":true}       the gateway in front of Kroger turns every lookup away with its
//                                       own 403 page, as seen from the live server on Dec 7, 2026

import { createServer } from "node:http";
import crypto from "node:crypto";

const port = Number(process.argv[2] || 5198);
// The same made-up pair scripts/test-keys.mjs gives the Functions emulator.
const BASIC = "Basic " + Buffer.from("test-kroger-app:test-kroger-secret").toString("base64");

const grocery = { delivery: true, instore: true, curbside: true, shiptohome: true };
const none = { delivery: false, instore: false, curbside: false, shiptohome: false };
const CHAINS = [
  { name: "HART", domain: "harristeeter.com", friendlyBannerName: "Harris Teeter", defaultTitle: "Harris Teeter", modalityCapabilities: grocery },
  { name: "KROGER", domain: "kroger.com", friendlyBannerName: "Kroger", defaultTitle: "Kroger", modalityCapabilities: grocery },
  { name: "FOOD4LESS", domain: "food4less.com", friendlyBannerName: "Food4Less", defaultTitle: "Food 4 Less", modalityCapabilities: grocery },
  // Real grocery chains that take orders, which Dinner Decisions does not offer.
  { name: "RALPHS", domain: "ralphs.com", friendlyBannerName: "Ralphs", defaultTitle: "Ralphs", modalityCapabilities: grocery },
  { name: "HARRIS TEETER FUEL CENTER", divisionNumbers: ["097"], representativeLocationId: "" },
  { name: "SHELL COMPANY", divisionNumbers: ["011"], representativeLocationId: "" },
  { name: "JEWELRY", domain: "fredmeyerjewelers.com", defaultTitle: "Fred Meyer Jewelers", modalityCapabilities: none },
  { name: "THE LITTLE CLINIC", domain: "thelittleclinic.com", modalityCapabilities: none }
];

const AISLES = [{ departmentId: "94", name: "Pickup" }, { departmentId: "02", name: "Deli" }, { departmentId: "50", name: "Gas Station" }];
const store = (locationId, chain, name, addressLine1, city, state, zipCode, departments = AISLES) =>
  ({ locationId, chain, name, address: { addressLine1, city, state, zipCode }, phone: "9105550100", departments });
const STORES = [
  store("09700025", "HART", "Harris Teeter - Highland Centre", "2800 Raeford Rd", "FAYETTEVILLE", "NC", "28303"),
  store("09700999", "HARRIS TEETER FUEL CENTER", "Harris Teeter Fuel Center", "2810 Raeford Rd", "FAYETTEVILLE", "NC", "28303"),
  store("09700393", "HART", "Harris Teeter - Traemoor Village", "3050 Traemoor Village Dr", "FAYETTEVILLE", "NC", "28306"),
  store("01480265", "SHELL COMPANY", "Shell Company", "100 Skibo Rd", "FAYETTEVILLE", "NC", "28303"),
  store("85100017", "THE LITTLE CLINIC", "The Little Clinic", "2800 Raeford Rd", "FAYETTEVILLE", "NC", "28303")
];
const ralphs = store("70300196", "RALPHS", "Ralphs - Cherry Carson", "2250 E Carson St", "Long Beach", "CA", "90807");
const ELSEWHERE = {
  // As the real Kroger answers near Loveland, Ohio: stores, and under the
  // same "KROGER" code a fuel center and a delivery warehouse.
  "45140": [
    store("01400413", "KROGER", "Kroger - Loveland", "800 Loveland Madeira Rd", "LOVELAND", "OH", "45140"),
    store("01400901", "KROGER", "Kroger Fuel - Harpers Point Fuel", "12080 Montgomery Rd", "Cincinnati", "OH", "45249", [{ departmentId: "1", name: "Tobacco" }, { departmentId: "2", name: "Gas Station" }]),
    store("01400902", "KROGER", "Kroger - - Cincinnati East Spoke", "1 Warehouse Way", "Cincinnati", "OH", "45245", []),
    store("01400431", "KROGER", "Kroger - Miami Township", "6388 Branch Hill Guinea Pike", "Loveland", "OH", "45140")
  ],
  // A Ralphs nearer than the Food 4 Less: only the second is a chain on offer.
  "90221": [ralphs, store("70400379", "FOOD4LESS", "Food 4 Less - Gateway Plaza SC", "1900 W Rosecrans Ave", "Compton", "CA", "90220")],
  // Nothing but a chain that is not offered.
  "90807": [ralphs]
};
const ALL = [...STORES, ...Object.values(ELSEWHERE).flat()];

// Products per search, with ids fixed by the words searched for. The last
// one is sold on the shelf only, which the app must leave out.
function catalog(term) {
  if (/unobtainium/i.test(term)) return [];
  const base = 1000000000000 + parseInt(crypto.createHash("sha256").update(term.toLowerCase()).digest("hex").slice(0, 9), 16);
  const title = term.replace(/\b\w/g, (c) => c.toUpperCase());
  const product = (n, description, price, size, fulfillment, soldBy = "UNIT") => {
    const upc = String(base + n).padStart(13, "0");
    return {
      productId: upc, upc, description, brand: "Pretend",
      items: [{ itemId: upc, price, size, soldBy, fulfillment }],
      images: [{ perspective: "front", featured: true, sizes: ["xlarge", "small", "thumbnail"].map((s) => ({ size: s, url: `https://www.kroger.com/product/images/${s}/front/${upc}` })) }]
    };
  };
  const orderable = { curbside: true, delivery: true, inStore: true, shipToHome: false };
  return [
    product(0, `Harris Teeter™ ${title}`, { regular: 2.49 }, "16 oz", orderable),
    product(1, `Simple Truth Organic® ${title}, Family Size, in a Resealable Bag for Keeping It Fresh All Week`, { regular: 5.99, promo: 4.99 }, "2 lb", orderable),
    // Sold by weight: $6.12 is the price of a pound, not of the pack.
    product(2, `Private Selection ${title}`, { regular: 6.12 }, "1 lb", orderable, "WEIGHT"),
    product(3, `${title}, Shelf Only`, { regular: 1.0 }, "1 ct", { curbside: false, delivery: false, inStore: true, shipToHome: false })
  ];
}

let state;
function reset() {
  state = { n: 0, appTokens: new Set(), access: new Map(), refresh: new Set(), codes: new Map(), carts: [], searches: 0, storeLookups: 0, chainLookups: 0, appSignIns: 0, refreshes: 0, signIns: 0 };
}
reset();
const next = (kind) => `${kind}-${++state.n}-${crypto.randomBytes(6).toString("hex")}`;

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => resolve(raw));
  });
}

const page = (title, body) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title>` +
  `<body style="font-family:system-ui,sans-serif;max-width:24rem;margin:3rem auto;padding:0 1rem">` +
  `<h1 style="font-size:1.25rem">${title}</h1>${body}</body>`;

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const json = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(body == null ? "" : JSON.stringify(body)); };
  const path = url.pathname;
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");

  if (path === "/_calls") {
    if (req.method === "POST") {
      const knob = JSON.parse((await readBody(req)) || "{}");
      if (knob.reset) reset();
      if (knob.gateway) state.gateway = true;
      if (knob.expireAccess || knob.revoke) state.access.clear();
      if (knob.revoke) state.refresh.clear();
    }
    return json(200, { searches: state.searches, storeLookups: state.storeLookups, chainLookups: state.chainLookups, appSignIns: state.appSignIns, signIns: state.signIns, refreshes: state.refreshes, carts: state.carts });
  }

  // The shopper's sign-in page, which only Kroger shows.
  if (path === "/v1/connect/oauth2/authorize" && req.method === "GET") {
    const q = url.searchParams;
    const redirect = q.get("redirect_uri") || "";
    const wrong = q.get("client_id") !== "test-kroger-app" ? "unknown app"
      : q.get("response_type") !== "code" ? "response_type must be code"
      : q.get("scope") !== "cart.basic:write" ? "this app may only ask for the cart"
      : q.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(q.get("code_challenge") || "") ? "a proof key is required"
      : !q.get("state") ? "state is required"
      : !/^http:\/\/127\.0\.0\.1:5001\//.test(redirect) ? "redirect_uri is not registered" : "";
    res.writeHead(wrong ? 400 : 200, { "Content-Type": "text/html; charset=utf-8" });
    if (wrong) return res.end(page("Sign-in refused", `<p id="refused">${wrong}</p>`));
    const code = next("code");
    state.codes.set(code, { challenge: q.get("code_challenge"), redirect });
    const back = (params) => redirect + "?" + new URLSearchParams({ ...params, state: q.get("state") });
    return res.end(page("Pretend store sign-in",
      `<p>Dinner Decisions would like to add items to your cart.</p>` +
      `<p><a id="allow" href="${back({ code })}">Sign In and Authorize</a></p>` +
      `<p><a id="deny" href="${back({ error: "access_denied" })}">Cancel</a></p>`));
  }

  if (path === "/v1/connect/oauth2/token" && req.method === "POST") {
    if (req.headers.authorization !== BASIC) return json(401, { error: "invalid_client", error_description: "bad app id or secret" });
    const form = new URLSearchParams(await readBody(req));
    const grant = form.get("grant_type");
    if (grant === "client_credentials") {
      state.appSignIns++;
      const t = next("app");
      state.appTokens.add(t);
      return json(200, { access_token: t, expires_in: 1800, token_type: "bearer" });
    }
    const shopper = () => {
      const access = next("access"), refresh = next("refresh");
      state.access.set(access, true);
      state.refresh.add(refresh);
      return json(200, { access_token: access, refresh_token: refresh, expires_in: 1800, token_type: "bearer" });
    };
    if (grant === "authorization_code") {
      const made = state.codes.get(form.get("code"));
      state.codes.delete(form.get("code")); // a code works once
      const proof = crypto.createHash("sha256").update(form.get("code_verifier") || "").digest("base64url");
      if (!made || made.redirect !== form.get("redirect_uri") || made.challenge !== proof) {
        return json(400, { error: "invalid_grant", error_description: "bad code, redirect or proof key" });
      }
      state.signIns++;
      return shopper();
    }
    if (grant === "refresh_token") {
      if (!state.refresh.delete(form.get("refresh_token"))) { // a refresh token works once
        return json(400, { error: "invalid_grant", error_description: "Missing/Invalid Refresh Token" });
      }
      state.refreshes++;
      return shopper();
    }
    return json(400, { error: "unsupported_grant_type" });
  }

  if (path === "/v1/cart/add" && req.method === "PUT") {
    if (!state.access.has(bearer)) return json(401, { error: "invalid_token", error_description: "The access token is invalid or has expired" });
    let items;
    try { items = JSON.parse(await readBody(req)).items; } catch (e) { items = null; }
    if (!Array.isArray(items) || !items.length || !items.every((i) => /^\d{13}$/.test(i.upc) && Number.isInteger(i.quantity) && i.quantity > 0)) {
      return json(400, { errors: { code: "CART-2216", reason: "Invalid.UPC" } });
    }
    state.carts.push(items.map((i) => `${i.upc}x${i.quantity}`));
    res.writeHead(204);
    return res.end();
  }

  if (state.gateway) {
    res.writeHead(403, { "Content-Type": "text/html" });
    return res.end("<HTML><HEAD><TITLE>Access Denied</TITLE></HEAD><BODY><H1>Access Denied</H1>You don't have permission to access this on this server.<P>Reference&#32;&#35;18&#46;0</BODY></HTML>");
  }

  // Everything else is asked with the app's own token.
  if (!state.appTokens.has(bearer)) return json(401, { error: "invalid_token", error_description: "The access token is invalid or has expired" });

  if (path === "/v1/chains") {
    state.chainLookups++;
    return json(200, { data: CHAINS });
  }
  if (path === "/v1/locations") {
    state.storeLookups++;
    const zip = url.searchParams.get("filter.zipCode.near") || "";
    const data = zip === "28303" || zip === "28306" ? STORES : (ELSEWHERE[zip] || []);
    return json(200, { data, meta: { pagination: { start: 0, limit: data.length, total: data.length } } });
  }
  if (path.startsWith("/v1/locations/")) {
    state.storeLookups++;
    const found = ALL.find((s) => s.locationId === decodeURIComponent(path.slice("/v1/locations/".length)));
    return found ? json(200, { data: found }) : json(404, { errors: { code: "LOCATION-2107", reason: "location not found" } });
  }
  if (path === "/v1/products") {
    const term = url.searchParams.get("filter.term") || "";
    if (term.length < 3 || term.length > 127) return json(400, { errors: { code: "PRODUCT-2017", reason: "Field 'term' must have three or more characters and less than 128 characters" } });
    if (term.split(" ").length > 8) return json(400, { errors: { code: "PRODUCT-2019", reason: "Field 'term' allows for a maximum of 8 individual terms per search" } });
    if (!ALL.some((s) => s.locationId === url.searchParams.get("filter.locationId"))) return json(400, { errors: { code: "PRODUCT-2011", reason: "Field 'locationId' must have a length of 8 characters" } });
    state.searches++;
    const data = catalog(term).slice(0, Number(url.searchParams.get("filter.limit") || 10));
    return json(200, { data, meta: { pagination: { start: 0, limit: data.length, total: data.length } } });
  }
  json(404, { errors: { code: "404", reason: "not found" } });
}).listen(port, "127.0.0.1");
