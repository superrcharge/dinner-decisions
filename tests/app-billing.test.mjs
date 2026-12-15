// Paying for Easy Mode inside the store apps. The Android app buys through
// Google Play with the NativePurchases plugin; the iPhone app pays on
// Stripe's page in Safari and carries no billing plugin at all. Nothing here
// builds an app; it reads the files a build uses.
//
//   node --test tests/app-billing.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(f, "utf8");
const page = read("index.html");
const pkg = JSON.parse(read("package.json"));
const config = JSON.parse(read("capacitor.config.json"));

// The Capacitor plugins the apps are built with: everything Capacitor-ish
// in package.json except the tools themselves.
const TOOLS = ["@capacitor/cli", "@capacitor/core", "@capacitor/android", "@capacitor/ios", "@capacitor/assets"];
const plugins = Object.keys(pkg.devDependencies).filter((n) => /^@(capacitor|capacitor-firebase|capawesome|capgo)\//.test(n) && !TOOLS.includes(n));

test("the Android app carries Google Play billing, and the page reaches it by name", () => {
  assert.match(read("android/capacitor.settings.gradle"), /include ':capgo-native-purchases'/);
  assert.match(read("android/app/capacitor.build.gradle"), /implementation project\(':capgo-native-purchases'\)/);
  assert.match(page, /nativePlugin\("NativePurchases"\)/);
  assert.ok(!config.android.includePlugins, "Android takes every plugin");
});

test("the iPhone app carries every plugin except Google Play billing", () => {
  // A new plugin must be added to this list to reach the iPhone app.
  assert.deepEqual([...config.ios.includePlugins].sort(), plugins.filter((n) => n !== "@capgo/native-purchases").sort());
  assert.doesNotMatch(read("ios/App/CapApp-SPM/Package.swift"), /NativePurchases/);
});

test("the purchase is made out to the family and left for the server to acknowledge", () => {
  assert.match(page, /appAccountToken: S\.hid/);
  assert.match(page, /autoAcknowledgePurchases: false/);
});
