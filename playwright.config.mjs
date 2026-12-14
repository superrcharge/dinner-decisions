// Browser tests: two or three phones at once against the local emulators.
//
//   mise run e2e                       starts the emulators, runs, stops them
//   npx playwright test                when the emulators are already running

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90000,
  expect: { timeout: 15000 },
  // The phones in one test talk to each other through the emulator, and the
  // emulator is shared, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:5180"
  },
  webServer: [
    {
      command: "node tests/serve.mjs 5180",
      url: "http://127.0.0.1:5180/index.html",
      reuseExistingServer: true
    },
    {
      // The pretend Walmart the Functions emulator talks to (functions/.env.local).
      command: "node tests/fake-walmart.mjs 5199",
      url: "http://127.0.0.1:5199/_calls",
      reuseExistingServer: true
    },
    {
      // The pretend Kroger, for the Kroger family of stores (Harris Teeter
      // and the rest): store lookups, product search, sign-in and the cart.
      command: "node tests/fake-kroger.mjs 5198",
      url: "http://127.0.0.1:5198/_calls",
      reuseExistingServer: true
    },
    {
      // The pretend Stripe and Google Play, for paying for Easy Mode.
      command: "node tests/fake-billing.mjs 5196",
      url: "http://127.0.0.1:5196/_calls",
      reuseExistingServer: true
    },
    {
      // The pretend recipe website that Import a recipe reads.
      command: "node tests/fake-recipes.mjs 5197",
      url: "http://127.0.0.1:5197/_calls",
      reuseExistingServer: true
    }
  ]
});
