// The website's Content Security Policy names the pages' own inline script
// by its hash, so that no other inline script (one slipped into the page by
// a bug) can run. The hash has to change whenever that script does. This
// keeps it right:
//
//   node scripts/csp.mjs           writes the current hashes into firebase.json
//   node scripts/csp.mjs --check   fails if firebase.json is out of date
//
// The site build runs the check (scripts/build-site.mjs), so a stale policy
// stops a deploy rather than stopping the live page. The browser tests serve
// every page under the policy, enforced (tests/serve.mjs).
//
// A page is hashed exactly as it is served: build-site.mjs writes the pages
// with plain line endings, whatever the checkout has.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The pages the website serves (build-site.mjs publishes exactly these).
export const PAGES = ["index.html", "privacy.html", "terms.html", "delete.html", "accessibility.html"];

// The full policy is enforced. It went out as Report-Only first and was
// switched on Dec 14, 2026, once the live site had run clean under it (every
// address the live page loads from is in it, and it has no inline event
// handlers). Until then a short policy (no framing, no plugins, no <base>)
// was the enforced one; the full policy carries those three directives too.
export const POLICY_HEADER = "Content-Security-Policy";

export function served(text) {
  return String(text).replace(/\r\n/g, "\n");
}

// Inline scripts the browser would run: not those with a src, and not data
// blocks such as the page's structured data (type="application/ld+json").
export function scriptHashes(html) {
  const out = [];
  for (const m of String(html).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (type && !/^(text\/javascript|module|application\/javascript)$/i.test(type)) continue;
    out.push("'sha256-" + createHash("sha256").update(m[2], "utf8").digest("base64") + "'");
  }
  return out;
}

// The headers firebase.json sends with every page ("source": "**").
export function siteHeaders(config) {
  const all = (config.hosting && config.hosting.headers) || [];
  const every = all.find((h) => h.source === "**");
  return Object.fromEntries(((every && every.headers) || []).map((h) => [h.key, h.value]));
}

function withHashes(policy, hashes) {
  return policy.split(";").map((d) => {
    const parts = d.trim().split(/\s+/);
    if (parts[0] !== "script-src") return d.trim();
    return [...parts.filter((p) => !p.startsWith("'sha256-")), ...hashes].join(" ");
  }).join("; ");
}

export function currentHashes(root = ".") {
  return [...new Set(PAGES.flatMap((p) => scriptHashes(served(readFileSync(root + "/" + p, "utf8")))))];
}

function main() {
  const check = process.argv.includes("--check");
  const text = readFileSync("firebase.json", "utf8");
  const config = JSON.parse(text);
  const policy = siteHeaders(config)[POLICY_HEADER];
  if (!policy) throw new Error("firebase.json has no " + POLICY_HEADER + " header for \"**\"");
  const next = withHashes(policy, currentHashes());
  if (next === policy) return console.log("Content Security Policy: script hashes up to date");
  if (check) {
    console.error("The Content Security Policy in firebase.json does not match the pages' inline scripts. Run: node scripts/csp.mjs");
    process.exit(1);
  }
  // Only the one value changes, so the rest of firebase.json keeps its layout.
  writeFileSync("firebase.json", text.replace(JSON.stringify(policy), JSON.stringify(next)));
  console.log("Content Security Policy: script hashes written to firebase.json");
}

// Run as a command, not when imported by a test or by build-site.mjs.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
