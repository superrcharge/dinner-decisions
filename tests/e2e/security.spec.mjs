// The website's security headers at work (firebase.json, served the same
// way by tests/serve.mjs): another site cannot frame the page, and script
// slipped into the page does not run.

import { test, expect } from "@playwright/test";
import { phone, startFamily, noErrors } from "./helpers.mjs";

test("another site cannot show Dinner Decisions inside its own page", async ({ page }) => {
  // A page on another origin (the test's own blank page) frames the app.
  await page.setContent('<iframe id="f" src="http://127.0.0.1:5180/index.html?emu=1" width="400" height="600"></iframe>');
  await page.waitForTimeout(2500);
  const framed = page.frames().find((f) => f !== page.mainFrame());
  expect(framed, "the frame exists").toBeTruthy();
  // Refused: the browser shows its own error page, not the app.
  expect(await framed.locator("#barStatus").count()).toBe(0);
  expect(framed.url()).not.toContain("index.html");
});

test("script slipped into the page does not run", async ({ browser }) => {
  const ana = await phone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<img src="data:," onerror="window.pwned = 1"><a id="jsLink" href="javascript:window.pwned=2">x</a>');
    const s = document.createElement("script");
    s.textContent = "window.pwned = 3";
    document.body.appendChild(s);
  });
  await ana.click("#jsLink");
  await ana.waitForTimeout(500);
  expect(await ana.evaluate(() => window.pwned)).toBeUndefined();
  // Each attempt was refused by the policy, and nothing else was.
  expect(ana.errors.length).toBeGreaterThanOrEqual(3);
  expect(ana.errors.every((e) => /Content Security Policy/.test(e))).toBe(true);
  ana.errors = [];
  noErrors(ana);
});

test("the pages carry the security headers", async () => {
  for (const path of ["/index.html", "/privacy.html", "/firebase-messaging-sw.js"]) {
    const r = await fetch("http://127.0.0.1:5180" + path);
    expect(r.headers.get("x-frame-options"), path).toBe("DENY");
    expect(r.headers.get("content-security-policy"), path).toMatch(/frame-ancestors 'none'/);
    expect(r.headers.get("content-security-policy"), path).toMatch(/script-src 'self' https:\/\/www\.gstatic\.com/);
    expect(r.headers.get("permissions-policy"), path).toMatch(/camera=\(\)/);
    expect(r.headers.get("x-content-type-options"), path).toBe("nosniff");
  }
});
