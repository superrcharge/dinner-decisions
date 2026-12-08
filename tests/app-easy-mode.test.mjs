// Easy Mode inside the store apps. Its server takes only requests with an
// App Check pass, which in the apps comes from the phone (the
// FirebaseAppCheck plugin: App Attest on an iPhone, Play Integrity on
// Android), and a store's sign-in opens in a browser sheet over the app (the
// Browser plugin). Both only work when the files in android/ and ios/ agree
// with the page. Nothing here builds an app; it reads the files a build uses.
//
//   node --test tests/app-easy-mode.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(f, "utf8");
const page = read("index.html");

test("both apps carry App Check and the browser sheet, and the page reaches them by name", () => {
  for (const [pkg, gradle] of [["@capacitor-firebase/app-check", "capacitor-firebase-app-check"], ["@capacitor/browser", "capacitor-browser"]]) {
    assert.match(read("android/capacitor.settings.gradle"), new RegExp(pkg.replace("/", "\\/") + "\\/android"));
    assert.match(read("android/app/capacitor.build.gradle"), new RegExp("project\\(':" + gradle + "'\\)"));
  }
  const spm = read("ios/App/CapApp-SPM/Package.swift");
  assert.match(spm, /\.product\(name: "CapacitorFirebaseAppCheck", package: "CapacitorFirebaseAppCheck"\)/);
  assert.match(spm, /\.product\(name: "CapacitorBrowser", package: "CapacitorBrowser"\)/);
  assert.match(page, /nativePlugin\("FirebaseAppCheck"\)/);
  assert.match(page, /nativePlugin\("Browser"\)/);
});

test("the iPhone app's App Check package is reached through the symlink its plugin asks for", () => {
  // Firebase's own SDK has a package with the same identity; the symlink
  // keeps Swift Package Manager from mixing them up. cap sync makes the
  // link on the Mac (it cannot on Windows), so the folder is not in git.
  const options = JSON.parse(read("capacitor.config.json")).experimental.ios.spm.packageOptions;
  assert.deepEqual(options["@capacitor-firebase/app-check"], { symlink: true });
  assert.match(read("ios/App/CapApp-SPM/Package.swift"), /\.package\(name: "CapacitorFirebaseAppCheck", path: "symlinks\/CapacitorFirebaseAppCheck"\)/);
  assert.match(read("ios/.gitignore"), /^App\/CapApp-SPM\/symlinks$/m);
});

test("the iPhone app may use App Attest, against Apple's production service", () => {
  assert.match(read("ios/App/App/App.entitlements"),
    /<key>com\.apple\.developer\.devicecheck\.appattest-environment<\/key>\s*<string>production<\/string>/);
});

test("the website keeps reCAPTCHA, and the apps hand the phone's pass to the page's Firebase", () => {
  assert.match(page, /new firebase\.appCheck\.ReCaptchaEnterpriseProvider\(APP_CHECK_SITE_KEY\)/);
  assert.match(page, /new firebase\.appCheck\.CustomProvider\(/);
  // The bundled App Check script has the custom provider the apps use.
  assert.match(read("node_modules/firebase-web-compat/firebase-app-check-compat.js"), /CustomProvider/);
});
