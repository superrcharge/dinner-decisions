// The release check every pull request runs (scripts/check-release.mjs):
// a change families would notice is written in CHANGELOG.md, and the two
// store apps carry the same version.
//
//   node --test tests/check-release.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { needsChangelog, appVersions, problems } from "../scripts/check-release.mjs";

test("a change to the app itself needs a changelog entry; tests, docs and tooling do not", () => {
  for (const f of ["index.html", "privacy.html", "functions/index.js", "functions/lists.js", "firestore.rules", "firebase-messaging-sw.js",
    "android/app/src/main/AndroidManifest.xml", "ios/App/App/Info.plist", "firebase.json", "capacitor.config.json"]) {
    assert.equal(needsChangelog([f]), true, f);
  }
  for (const f of ["tests/e2e/move.spec.mjs", "functions/test/notify.test.js", "README.md", "store/listing.md", "scripts/csp.mjs",
    ".github/workflows/test.yml", "package-lock.json", "functions/package-lock.json", "diagrams/flow.typ"]) {
    assert.equal(needsChangelog([f]), false, f);
  }
});

test("both apps' versions are read from their own project files", () => {
  const v = appVersions(readFileSync("android/app/build.gradle", "utf8"), readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8"));
  assert.match(v.android, /^\d+\.\d+(\.\d+)?$/);
  assert.deepEqual(v.ios, [v.android, v.android]);
});

const gradle = (v) => `defaultConfig {\n        versionCode 3\n        versionName "${v}"\n    }`;
const pbx = (a, b = a) => `MARKETING_VERSION = ${a};\nfoo\nMARKETING_VERSION = ${b};\n`;
const log = "# Changelog\n\n## Next\n\nNothing yet.\n\n## 1.2 - December 7, 2026\n";

test("the apps must match, and a version must be in the changelog", () => {
  assert.deepEqual(problems({ files: ["README.md"], gradle: gradle("1.2"), pbxproj: pbx("1.2"), changelog: log }), []);
  assert.match(problems({ files: [], gradle: gradle("1.3"), pbxproj: pbx("1.2"), changelog: log }).join(), /same version/);
  assert.match(problems({ files: [], gradle: gradle("1.2"), pbxproj: pbx("1.2", "1.3"), changelog: log }).join(), /same version/);
  assert.match(problems({ files: [], gradle: gradle("1.3"), pbxproj: pbx("1.3"), changelog: log }).join(), /no "## 1.3" section/);
});

test("the version is matched as plain text, not as a pattern", () => {
  const other = "# Changelog\n\n## 1.22 - December 9, 2026\n\n## 1.20\n";
  assert.match(problems({ files: [], gradle: gradle("1.2+"), pbxproj: pbx("1.2+"), changelog: other }).join(), /no "## 1\.2\+" section/);
  assert.match(problems({ files: [], gradle: gradle("1.2"), pbxproj: pbx("1.2"), changelog: other }).join(), /no "## 1\.2" section/);
  assert.deepEqual(problems({ files: [], gradle: gradle("1.2+"), pbxproj: pbx("1.2+"), changelog: "## 1.2+ - soon\n" }), []);
  assert.deepEqual(problems({ files: [], gradle: gradle("1.2"), pbxproj: pbx("1.2"), changelog: "## 1.2\r\n" }), []);
});

test("app code changed without the changelog is refused; with it, passes", () => {
  const base = { gradle: gradle("1.2"), pbxproj: pbx("1.2"), changelog: log };
  assert.match(problems({ ...base, files: ["index.html", "tests/e2e/app.spec.mjs"] }).join(), /CHANGELOG\.md/);
  assert.deepEqual(problems({ ...base, files: ["index.html", "CHANGELOG.md"] }), []);
});

test("the repo as it stands passes", () => {
  assert.deepEqual(problems({
    files: [],
    gradle: readFileSync("android/app/build.gradle", "utf8"),
    pbxproj: readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8"),
    changelog: readFileSync("CHANGELOG.md", "utf8")
  }), []);
});
