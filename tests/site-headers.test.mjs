// The website's security headers (firebase.json): the page cannot be framed
// by another site, and the Content Security Policy names exactly the
// scripts the pages carry. The browser tests run every page under the same
// headers (tests/serve.mjs), with the policy enforced.
//
//   node --test tests/site-headers.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PAGES, served, scriptHashes, siteHeaders, POLICY_HEADER } from "../scripts/csp.mjs";

const headers = siteHeaders(JSON.parse(readFileSync("firebase.json", "utf8")));
const policy = headers[POLICY_HEADER];
const directive = (name) => (policy.split(";").map((d) => d.trim()).find((d) => d.split(/\s+/)[0] === name) || "").split(/\s+/).slice(1);

test("no other site can show the page inside its own", () => {
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.match(headers["Content-Security-Policy"] || "", /frame-ancestors 'none'/);
  assert.match(headers["Content-Security-Policy"] || "", /object-src 'none'/);
  assert.match(headers["Content-Security-Policy"] || "", /base-uri 'none'/);
});

test("the page asks for no camera, microphone or location, and lets no frame ask either", () => {
  const p = headers["Permissions-Policy"] || "";
  for (const f of ["camera", "microphone", "geolocation", "payment", "usb"]) assert.match(p, new RegExp(f + "=\\(\\)"));
});

test("the script policy allows the pages' own inline scripts by hash, and nothing inline besides", () => {
  assert.ok(policy, "a full Content Security Policy");
  const scripts = directive("script-src");
  assert.ok(!scripts.includes("'unsafe-inline'") && !scripts.includes("'unsafe-eval'"));
  const want = new Set(PAGES.flatMap((p) => scriptHashes(served(readFileSync(p, "utf8")))));
  assert.ok(want.size >= 1);
  const have = new Set(scripts.filter((s) => s.startsWith("'sha256-")));
  assert.deepEqual([...have].sort(), [...want].sort(), "run: node scripts/csp.mjs");
  assert.deepEqual(directive("default-src"), ["'self'"]);
  assert.deepEqual(directive("object-src"), ["'none'"]);
  assert.deepEqual(directive("frame-ancestors"), ["'none'"]);
});

test("the check the site build runs agrees", () => {
  execFileSync(process.execPath, ["scripts/csp.mjs", "--check"], { stdio: "pipe" });
});

test("a script added inline without updating the policy is caught", () => {
  const changed = served(readFileSync("index.html", "utf8")).replace("<script>", "<script>var sneaky = 1;");
  const now = new Set(scriptHashes(changed));
  const listed = directive("script-src").filter((s) => s.startsWith("'sha256-"));
  assert.ok(listed.some((h) => !now.has(h)));
});

test("a data block is not a script: the page's structured data needs no hash", () => {
  const html = '<script type="application/ld+json">{"a":1}</script><script>run()</script><script src="x.js"></script>';
  assert.equal(scriptHashes(html).length, 1);
});
