// Before the browser tests: throwaway keys for the pretend stores, written
// where the Functions emulator reads secrets (functions/.secret.local).
// None is ever used outside the tests, and the file is git-ignored.
//
// Walmart: a fresh key pair, so the server signs its requests for real and
// the pretend Walmart checks them for real; the public half goes to it.
// Kroger: the made-up app id and secret the pretend Kroger expects
// (tests/fake-kroger.mjs), and a fresh key for locking families' store tokens.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" }
});

fs.writeFileSync("functions/.secret.local",
  "WALMART_CONSUMER_ID=test-consumer\n" +
  // One line, with the key's line breaks written as \n, which the server
  // puts back (pem() in functions/walmart.js).
  'WALMART_PRIVATE_KEY="' + privateKey.trim().replace(/\n/g, "\\n") + '"\n' +
  "KROGER_CLIENT_ID=test-kroger-app\n" +
  "KROGER_CLIENT_SECRET=test-kroger-secret\n" +
  "KROGER_TOKEN_KEY=" + crypto.randomBytes(32).toString("base64") + "\n" +
  // The pretend Stripe (tests/fake-billing.mjs) expects this key and signs
  // its webhooks with this secret.
  "STRIPE_SECRET_KEY=sk_test_fake_billing\n" +
  "STRIPE_WEBHOOK_SECRET=whsec_test_fake_billing\n");
// Not under test-results/, which Playwright empties when it starts.
fs.writeFileSync(path.join(os.tmpdir(), "dinner-decisions-fake-walmart.pem"), publicKey);
