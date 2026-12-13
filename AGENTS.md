# Working on Dinner Decisions

Rules for anyone, person or agent, changing this repo.
CI enforces the ones marked (CI); the rest are on you.

## Every change

1. Start a branch from `main`; `main` takes changes only through a pull request whose `test` check passed (branch protection).
2. For a bug, reproduce it first in a browser test against the local emulators (`mise run e2e`), the way a family would hit it.
3. Write the failing test, then the fix.
4. Run every suite before pushing: `mise run functions-test`, `mise run rules-test`, `npm run test:app`, `mise run e2e`.
5. Add what a family would notice to `CHANGELOG.md` under "## Next" (CI: release check).
6. If `index.html`'s inline script changed, run `node scripts/csp.mjs` so the Content Security Policy names it (CI: `tests/site-headers.test.mjs`; the site build also refuses a stale one).
7. For a change touching sign-in, family membership, the database rules, the server functions or anything shown from outside input, run a security review of the branch (`/security-review`) and fix what it finds before merging.
8. Keep personal details (emails, phone numbers, names of real families) and secrets out of every committed file: the repo is public.

## Every release

A change is not done until all three versions have it: the website, the iPhone app and the Android app.

1. Website and server: `mise run site-deploy`, and `mise run functions-deploy` when `functions/` changed; then `mise run live-check`.
2. Both apps move to the same version together (CI: release check): `versionName` and `versionCode` in `android/app/build.gradle`, `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`.
3. Move the "## Next" entries in `CHANGELOG.md` under the new version's heading (CI: the version must have a section).
4. Write that version's store notes in `store/listing.md`, the same words for both stores.
5. Android: `mise run android-release`, upload `build/DinnerDecisions-release.aab` to the Production track with those notes. iPhone: on the Mac, `mise run ios-release`.
6. In each store, make the new version page with those notes, attach the build, and send it for review.

Nothing a live family would see is published without the owner's go.
Since Dec 12, 2026 that go is one word: when the owner says to release, the agent does every step above itself, the deploys, both builds, both store pages and both "send for review" clicks included, and stops only for a sign-in, a code sent to a phone, a payment or a new terms screen.
What the agent cannot reach it hands back with the exact commands: today that is the iPhone build when the owner is on the PC, since an iPhone app only builds on a Mac (store/README.md, "1.3 release").

## What runs automatically

| When | What |
|---|---|
| Every pull request and push | All test suites, the release check, a dependency audit (`.github/workflows/test.yml`) |
| Every pull request, push to `main`, and weekly | CodeQL code scanning (`.github/workflows/codeql.yml`) |
| Weekly, and on any new advisory | Dependabot pull requests (`.github/dependabot.yml`) and alerts |
| Every push | GitHub secret scanning with push protection |

## Where things are

- `store/README.md`: the store apps, accounts, and what is left to do.
- `store/listing.md`: store listing text and each version's notes.
- `CHANGELOG.md`: what changed, by version.
- `firestore.rules` and `tests/rules.test.mjs`: who can read and write what.
- `scripts/csp.mjs`: the website's Content Security Policy hash.
