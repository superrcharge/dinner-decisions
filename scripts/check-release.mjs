// The release check every pull request runs in CI (.github/workflows/test.yml):
//   - a change families would notice is written in CHANGELOG.md;
//   - the iPhone and Android apps carry the same version number;
//   - that version has its own section in CHANGELOG.md.
//
//   node scripts/check-release.mjs [base]    base defaults to origin/main

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// What families run: the pages, the server, the database rules, the hosting
// headers and the two apps' own code and settings. Tests, docs, tooling and
// lock files are not on the list.
const APP_FILES = [
  /^[a-z-]+\.html$/,
  /^firebase-messaging-sw\.js$/,
  /^site\.webmanifest$/,
  /^firebase\.json$/,
  /^firestore\.rules$/,
  /^capacitor\.config\.json$/,
  /^functions\/(?!test\/)[^/]+\.js$/,
  /^android\/app\/src\//,
  /^ios\/App\/App\//
];

export function needsChangelog(files) {
  return files.some((f) => APP_FILES.some((re) => re.test(f)));
}

export function appVersions(gradle, pbxproj) {
  return {
    android: (String(gradle).match(/versionName\s+"([^"]+)"/) || [])[1] || "",
    ios: [...String(pbxproj).matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1].trim())
  };
}

export function problems({ files, gradle, pbxproj, changelog }) {
  const out = [];
  if (needsChangelog(files) && !files.includes("CHANGELOG.md")) {
    out.push("App code changed but CHANGELOG.md did not: add the change under \"## Next\" (or under the version being released).");
  }
  const v = appVersions(gradle, pbxproj);
  if (!v.android || !v.ios.length || v.ios.some((i) => i !== v.android)) {
    out.push(`The iPhone and Android apps must carry the same version: Android ${v.android || "?"}, iPhone ${v.ios.join(", ") || "?"}.`);
  } else if (!String(changelog).split(/\r?\n/).some((l) => l === "## " + v.android || l.startsWith("## " + v.android + " "))) {
    out.push(`The apps are version ${v.android} but CHANGELOG.md has no "## ${v.android}" section.`);
  }
  return out;
}

function main() {
  const base = process.argv[2] || "origin/main";
  const files = execFileSync("git", ["diff", "--name-only", base + "...HEAD"], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  const found = problems({
    files,
    gradle: readFileSync("android/app/build.gradle", "utf8"),
    pbxproj: readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8"),
    changelog: readFileSync("CHANGELOG.md", "utf8")
  });
  for (const p of found) console.error("✖ " + p);
  if (found.length) process.exit(1);
  console.log("Release check: changelog and app versions in order (" + files.length + " files changed since " + base + ")");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
