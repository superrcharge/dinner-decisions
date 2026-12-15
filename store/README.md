# Store apps: status and paperwork

Dinner Decisions for Android and iPhone is the website wrapped with Capacitor, bundled inside the app.
This folder holds the drafts the two stores ask for.
Both store accounts exist since Dec 5, 2026 (see "Store accounts" below).
The Android app is on Google Play's internal test track since the same day, and its first production release, for the United States, was sent to Google for review that day too (see "Google Play Console state").
The iPhone app's version 1.0 (build 1, uploaded from the MacBook) was sent to Apple for review by Mike on Dec 6, 2026 and approved the same day; it is on the App Store at https://apps.apple.com/us/app/dinner-decisions-family-vote/id6843452272 (see "App Store Connect state").

| File | What it is |
|---|---|
| [listing.md](listing.md) | Name, subtitle, descriptions, keywords, URLs, screenshots to make |
| [apple-privacy.md](apple-privacy.md) | App Store Connect privacy answers, privacy manifest, account deletion, export compliance |
| [google-data-safety.md](google-data-safety.md) | Play Console Data safety form and the other App content declarations |
| [content-rating.md](content-rating.md) | Target audience (18+ on Play), IARC and Apple age rating answers |
| [reviewer-notes.md](reviewer-notes.md) | What to tell the reviewers, and what answers Apple's 4.2 rule |
| [app-links.md](app-links.md) | Invite links that open the app, and the two values they still need |

## What is built

- `android/` and `ios/`: Capacitor 8 projects, app id `app.dinnerdecisions`, Android target API 36, iPhone only.
- The app carries the website's own files (`www/`, made by `scripts/build-app.mjs` from `dist/`), with the Firebase SDK inside the app rather than loaded from Google.
- Delete My Data, vote reminders (local notifications, Sundays at 9 AM, off by default), icon, splash and notification icon.
- From version 1.1: "Notify me when everyone has voted" in Manage, the same switch as the website, sent by the server through Firebase Cloud Messaging (see "Everyone-has-voted notification in the apps").
- The phone's own share sheet for Share, Android's print screen for Print (a PDF to the share sheet on iPhone), a haptic tap on a vote, invite links that open the app, and the stores' age signals for the state app-store laws.
- `mise run android-debug` builds a debug APK on Windows.
- `mise run android-release` builds the signed release bundle Google Play takes (`build/DinnerDecisions-release.aab`); see "Release signing".

## Store accounts (Dec 5, 2026)

| Store | Account | State |
|---|---|---|
| Google Play | Organization account "Dinner Decisions" for Dinner Decisions LLC, owned by Mike's Google account | Fully verified (website, identity, trader status, phone numbers); the app exists and is on the internal test track |
| Apple | Apple Developer Program under Mike's Apple account, Team ID `WS7948G939` | Active, but enrolled as Individual; Apple's "Individual to Organization Membership Update" was requested the same day and the Team ID stays the same |

An Individual account can already use TestFlight and submit; until Apple converts it the seller shows Mike's own name.
Do not set up tax or banking in App Store Connect before the conversion, or it has to be redone for the LLC.
The App ID `app.dinnerdecisions` already exists on the Apple team (Xcode made it during the Nov 20 device build).
Mike accepted the App Store Connect Terms of Service on Dec 5, 2026, and the app record was made the same day.

## Google Play Console state (Dec 5, 2026)

The app "Dinner Decisions" (package `app.dinnerdecisions`, App, Free) was created in the organization account.

| Part | State |
|---|---|
| Internal testing | Version 1 (1.0) is live for the tester list "Dinner Decisions testers" (Mike's two Google accounts). Testers join at `https://play.google.com/apps/internaltest/4700847275916623105`. Until Google reviews the app, testers see the temporary name "app.dinnerdecisions (unreviewed)". |
| App signing | Play App Signing is on; both certificate fingerprints are in `store/app-links.json`. |
| Store listing | Name, both descriptions, icon, feature graphic and the 6 phone screenshots from `listing.md`; AI asset declaration "Don't label assets" (the pictures are captures of the app and the pot emoji, not generated images). Saved, ready to send for review. Tablet screenshots are not attached (optional). |
| Store settings | Category Food & Drink; contact email `hello@dinnerdecisions.app`; website `https://dinnerdecisions.app/`; no phone number. |
| App content | Saved from `google-data-safety.md` and `content-rating.md`: privacy policy, ads (none), sign-in details (nothing restricted), target audience (18 and over), Data safety, advertising ID (no), government apps (no), financial features (none), health (none), trader status (applies) with the Terms page URL. |
| Content ratings | Done on Mike's yes to IARC's Terms of Use: category "All Other App Types", contact `hello@dinnerdecisions.app`, answers from `content-rating.md`. Result: ESRB Everyone, PEGI 3, USK all ages, IARC 3+, each with "Users Interact". |
| Production | Countries: United States only. Release 1 (1.0) is prepared with the same bundle as the internal test and the note "First release of Dinner Decisions."; its one warning (no deobfuscation file) is expected, because the build does not shrink its code. |
| Sent for review | Sent Dec 5, 2026 on Mike's go: all 11 changes (the production release, the country, the listing, the declarations and the category). Google's dialog says reviews are typically completed within 7 days. |

The content rating's follow-up questions are not in `content-rating.md`; they were answered from how the app works.
Shared user content is not the primary source of content (it is a household's own list, not a place to read other people's posts); no public sharing; no block, report or chat moderation features; interactions are limited to invited people; no online content from outside the app; no age-restricted products, location sharing, digital purchases or rewards.
Revisit the online content and digital purchases answers when Easy Mode or Plus reaches the apps.

The website was published from this branch the same day, just before the review was sent (see "Website publish" below).
Managed publishing is off, so the app goes public in the United States as soon as Google approves it.
Watch the owner account's inbox and Play Console's Publishing overview for the result.
Play also notes that catalog access preferences were never set, so the app is included in catalog access exports by default.

## App Store Connect state (Dec 6, 2026)

The app record was created under Mike's Apple account: Apple ID `6843452272`, bundle ID `app.dinnerdecisions`, SKU `dinnerdecisions-ios`, primary language English (U.S.), iOS version 1.0, "Prepare for Submission".

The App Store name is **Dinner Decisions - Family Vote**.
Apple refused the plain "Dinner Decisions" as already in use by another developer's app record, and names are unique across the whole App Store.
The name under the icon on the phone is still "Dinner Decisions" (`CFBundleDisplayName`), and Google Play keeps the plain name.

| Part | State |
|---|---|
| Build | Version 1.0 build 1, uploaded from the MacBook on Dec 6, 2026 with `mise run ios-release` (see "On the MacBook"). It carries both entitlements (`applinks:dinnerdecisions.app`, `com.apple.developer.declared-age-range`), signed with the team's cloud-managed Apple Distribution certificate. |
| Version 1.0 text | Promotional text, description, keywords, Support URL and Marketing URL (`https://dinnerdecisions.app/`), copyright "2026 Dinner Decisions LLC", all from `listing.md`. Saved. |
| Screenshots | 6 in the required 6.3" slot (`store/screenshots/apple-iphone-6.3in/`) and 6 in the optional 6.9" slot (`store/screenshots/apple-iphone-6.9in/`). |
| App Information | Subtitle; categories Food & Drink and Lifestyle; content rights: no third-party content. |
| Age rating | Answered from `content-rating.md`: user-generated content yes, everything else no or none, not Made for Kids. Result: 4+. |
| App Privacy | Privacy policy URL, the delete page as the User Privacy Choices URL, and the three data types from `apple-privacy.md` (Name, Other User Content, User ID: app functionality, linked to the user, no tracking). Published Dec 5, 2026 on Mike's yes; publishing states that the answers are accurate and will be kept up to date, so update them here first whenever what the app collects changes. |
| Pricing and availability | Free. United States only. Not offered on Apple Silicon Macs or Apple Vision Pro (never tried there). Distribution: public. |
| App Review information | Sign-in required is off. Dec 6, 2026: the reviewer family's invite code is in the note in place of the placeholder, and the contact is Mike Charge, the LLC phone number and `hello@dinnerdecisions.app`. |
| Version release | Left at Apple's default, "Automatically release this version" after approval. |
| App Compliance | Nothing answered: the two China mainland items do not apply to a United States only app, and the Digital Services Act set-up is only needed to sell in the EU. |

Approved on Dec 6, 2026, a few hours after Mike clicked "Add for Review" himself after the phone checks.
Apple's "approved for distribution" mail arrived in the mikecharge10 inbox, App Store Connect shows "1.0 Ready for Distribution", and the public page was up the same evening: https://apps.apple.com/us/app/dinner-decisions-family-vote/id6843452272 (Free, 4+, Food & Drink, 3.6 MB, developer shown as Michael Charge until the LLC conversion).
Earlier the same day: build 1 was processed by Apple within minutes of the upload ("Ready to Submit", no export compliance question asked), selected on the version page and saved; the review note and contact were filled in and saved.
Version release was Apple's default, automatic, so nothing had to be clicked after approval.
The Millers stay as the standing reviewer family (see "The reviewer family").
The next version goes the same way: `mise run ios-release` (a second upload of the same version needs `DD_BUILD_NUMBER=2`), select the build on a new version page, send it for review.

### TestFlight

An internal group "Dinner Decisions testers" was made on Dec 6, 2026 with automatic distribution on, so every build uploaded from Xcode reaches it without another step.
Mike (the account holder) is its one tester and installed build 1 on his iPhone from the TestFlight app the same day; he ran the checks listed under "Known gaps" and reported them done.
A build in TestFlight lasts 90 days.

### The reviewer family

A sample family, "The Millers", was started on the live site on Dec 5, 2026 for the reviewers: 16 starter meals, two people (Sam and Alex) and a few votes.
A family lives in the live database, not in a build, so one started on the website is the same family the store build joins.
Its invite code and the browser profile that started it are kept outside this repo, in `~/.dinner-decisions/reviewer-family/` on Mike's PC (`family.json` and `profile/`).
It is kept as the standing reviewer family (decided Dec 14, 2026): App Store Connect's App Review Information, invite code included, carries over to every new version, so each later version goes to review with this code.
Deleting it would leave a dead code in that note. Before each submission, open it from that profile to check it still loads; if it is ever deleted, start a new one there and put its code in the note.
It shows up in the daily family count as one family.

### On the MacBook

No way to reach the MacBook from the PC is set up, so the build starts there.

1. Xcode, Settings, Accounts: the Apple account that owns team `WS7948G939` is signed in.
2. In the repo: `git pull`, `npm ci`, then `mise run ios-release`.
   It archives the app with automatic signing and uploads it to App Store Connect.
   The fallback is Xcode itself: open `ios/App/App.xcodeproj`, pick the team under Signing & Capabilities, then Product, Archive, Distribute App, App Store Connect.
3. A few minutes later the build shows under TestFlight; install it on the iPhone from the TestFlight app and try reminders and an invite link (the two things left from the Nov 20 device test).
4. On the version page, pick the build under "Build".

Done on Dec 6, 2026 (Xcode 27.2, macOS Tahoe): `mise run ios-release` ran unchanged on its first try, and steps 3 and 4 followed the same day (see "TestFlight").
The dry run (`bash scripts/ios-release.sh --no-upload`) archived and exported first; the real run then uploaded version 1.0 build 1 in about three minutes end to end.
Xcode's cached team record still called `WS7948G939` a "Personal Team" from the Nov 20 run, which did not matter: `-allowProvisioningUpdates` refreshed it, made the App Store provisioning profile and used a cloud-managed Apple Distribution certificate (no certificate is kept in the Mac's keychain).
The archive's entitlements were checked with `codesign -d --entitlements -` before the upload: both are in, and the exported app has `get-task-allow` off and `beta-reports-active` on.
A second upload of version 1.0 needs `DD_BUILD_NUMBER=2 mise run ios-release`.

App Store Connect asks for a 6.3" iPhone set (1206 x 2622 or 1179 x 2556) as the required size; the 6.9" set is now the optional one.
The 6.3" set attached on Dec 5, 2026 is the Mac-made 6.9" set resampled on Windows, so it keeps Apple's emoji; `mise run store-screenshots` on the Mac now makes it directly.

## Website publish (Dec 5, 2026)

The website was published from this branch with `mise run site-deploy` on Mike's go, after the rules, browser and app suites passed (30, 41 and 12 tests) and before Google's review was sent.
`mise run live-check` passed straight after.

What families see that they did not before:

- The header: the week line sits under the "Picking as" chip, the two small labels are darker, the name chip and the help button are smaller, and a long name is cut with an ellipsis.
- The dash appears as an invite code is typed.
- Delete My Data, in the name menu and in Manage.
- The pot icon drawn from Microsoft's Fluent Emoji.
- Privacy Policy and Terms with the effective date December 5, 2026: the policy covers the apps, reminders, age signals and Delete My Data; the Terms credit the icon. The delete page has the new section.

No "policy updated" line was shown to families (`currentPolicy()` is unchanged): nothing changed in what is collected or who it goes to, which is what the policy promises a notice for.
The two link files are live at `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`, both served as `application/json`.

This branch was merged into `main` the same day (pull request 2), so `main` matches the live site.
A branch cut from `main` before that merge (`plus-beta`, `kroger-stores`) must take `main` in before any website deploy from it, or all of this comes back off the site, the link files included.
The uploaded version 1 app carries its own copy of the privacy page with the old date (November 17, 2026); the next build picks up the new one.

## Everyone-has-voted notification in the apps (Dec 7, 2026)

Built on Dec 7, 2026 for version 1.1 of both apps; nothing is deployed and nothing new is in either store.
The README's "Everyone-has-voted notification" section says what it does.
This section is what the apps need for it and what is left.

### What was built

| Part | Where | State |
|---|---|---|
| The switch in the apps | `index.html`: `nativePush()`, `pushToken()`, `setNotify()`, `syncNotify()` | Same row, wording and Turn On / Turn Off buttons as the website; the address goes into the same `notify/<id>` document |
| The plugin | `@capacitor-firebase/messaging` 8.7, in `android/` and `ios/` after `npx cap sync` | Chosen because it hands out a Firebase Cloud Messaging address on both phones; Capacitor's own push plugin gives an iPhone only Apple's address, which the server could not send to |
| The server's message | `functions/notify.js`, `pushMessage` | One message with a browser part, an Android part and an iPhone part; a tap opens the app |
| Android | `google-services.json`, and in `AndroidManifest.xml` the pot icon, the app's green and the channel "Everyone has voted" | Builds on the PC. On the Android emulator on Dec 7, 2026, Turn On in the real app got a real address from Cloud Messaging and saved it, and Android listed the channel (`mise run android-test`) |
| iPhone | `GoogleService-Info.plist` (listed in the Xcode project), the `aps-environment` entitlement, two methods in `AppDelegate.swift` | Written on the PC, where an iPhone app cannot be built; not built yet |
| Versions | 1.3 went to both stores for review on Dec 12, 2026: Android `versionCode 4`, `versionName "1.3"`; iPhone `MARKETING_VERSION = 1.3`, build 1. 1.2 shipped before it (App Store Dec 6, Google Play Dec 8, 2026) | The next version bumps all three |

The plugin's README asks for a Swift package "symlink" setting in `capacitor.config.json`.
It is only needed for the same author's App Check plugin, which came in for Easy Mode (see "Easy Mode in the apps"), and is set for that plugin alone.

A phone that has never turned it on is not registered with Cloud Messaging at all (`firebase_messaging_auto_init_enabled` is false in the Android manifest, `FirebaseMessagingAutoInitEnabled` is false in `Info.plist`).
Turn Off deletes the address from the family and asks Google to delete it, and we hold nothing after that.
One limit: the plugin switches Cloud Messaging's automatic registration on the first time it gets an address and has no call to switch it back, so a phone that turned the notification on and then off may be given a fresh address by Google the next time the app opens.
That address never leaves the phone; the app sends one to the family only while the switch is on.

### Firebase project state

Two apps were registered in the Firebase project `dinner-decisions-6af97` on Dec 7, 2026 with the Firebase command line, signed in as the project's owner.
Before that the project had only the website.

| App | Firebase app id | Settings file in git |
|---|---|---|
| Dinner Decisions (Android), package `app.dinnerdecisions` | `1:43719856083:android:7bea720f68723e64c3a926` | `android/app/google-services.json` |
| Dinner Decisions (iPhone), bundle `app.dinnerdecisions`, App Store id `6843452272` | `1:43719856083:ios:d7cde8379ed201c6c3a926` | `ios/App/App/GoogleService-Info.plist` |

Registering them made Google create, by itself, one API key for each app ("Android key" and "iOS key", auto created by Firebase) and the OAuth client ids named in the two files.
Like the website's key they name the project and are not secrets; every copy of the app carries them.
Nothing else in the project changed: no rules, functions, hosting or database.
To undo it: Firebase console, Project settings, Your apps, remove the two apps, and delete the two keys in Google Cloud, APIs & Services, Credentials.

### What only Mike can do

In this order.
Steps 1 to 3 can be done any time; nothing reaches a phone until the server functions are deployed (the README's "It needs the server").

| # | What | Where | Why |
|---|---|---|---|
| 1 | Make an Apple Push Notifications key: Keys, +, tick "Apple Push Notifications service (APNs)", download the `.p8` file once, and note its Key ID | developer.apple.com, Certificates, Identifiers & Profiles, Keys | Firebase needs it to hand a message to Apple; without it an iPhone gets an address but never a notification |
| 2 | Upload that `.p8` with its Key ID and the Team ID `WS7948G939`, under "APNs Authentication Key" for the iPhone app | Firebase console, Project settings, Cloud Messaging | One key serves both TestFlight and App Store builds |
| 3 | Lock the two new API keys to their apps: the Android key to package `app.dinnerdecisions` with the SHA-1 fingerprints of the upload key and the Play app signing key (Play Console, App integrity, App signing shows both), the iOS key to bundle id `app.dinnerdecisions` | Google Cloud, APIs & Services, Credentials | They are public, like the browser key, and this is the same tightening that key got. Add the PC's debug fingerprint too (`keytool -list -v -keystore ~/.android/debug.keystore -storepass android`), or `mise run android-test` can no longer get an address |
| 4 | Build and upload the iPhone app: `git pull`, `npm ci`, `mise run ios-release` | The MacBook (see "On the MacBook") | An iPhone app cannot be built on the PC |
| 5 | Update the App Privacy answers: add Identifiers, **Device ID** (App Functionality, linked to the user, not used for tracking), then Publish | App Store Connect, App Privacy | The notification address is new data the iPhone app collects; `apple-privacy.md` has the row |
| 6 | Build and upload the Android app: `mise run android-release`, then a new release with `build/DinnerDecisions-release.aab` | The PC, then Play Console | Google's Data safety answers do not change (`google-data-safety.md`) |
| 7 | Send both new versions for review | App Store Connect and Play Console | Final submissions are Mike's |

The first iPhone build may stop for one of these, all expected:

- Xcode adds the Push Notifications capability to the App ID by itself (automatic signing with `-allowProvisioningUpdates`), as it did for the other two entitlements.
- Xcode downloads the Firebase iOS SDK the first time and rewrites `ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved`; commit that file afterwards.
- A build signed with a free Apple ID cannot carry `aps-environment`, the same limit as the other entitlements.

### Proving it on real phones

Not done yet; the tests reach no real phone.
After the server functions are deployed and the builds are installed (TestFlight, Play internal testing):

1. In Manage, tap Turn On beside "Notify me when everyone has voted" and allow notifications. The row says "This phone gets one notification a week, when the last person votes."
2. Close the app. With the app open in front, no banner is shown on purpose.
3. On another phone in the same family, cast the week's last vote.
4. The first phone shows "Dinner Decisions: Everyone has voted. This week's dinners are ready to plan." within a few seconds; a tap opens the app.
5. On Android, long-press the notification: its channel is "Everyone has voted", and its icon is the pot outline in the app's green.

If an iPhone turns on but nothing arrives, look at the `votesChanged` log in the Firebase console.
`messaging/third-party-auth-error` means the Apple key in step 2 is missing or wrong; the phone's address is kept, so it works as soon as the key is right.

## Easy Mode in the apps (Dec 7, 2026)

Built on Dec 7, 2026 for version 1.1 of both apps, beside the notification above; nothing is deployed and nothing new is in either store.
Before this the apps showed no Easy Mode at all, because its server takes only requests with an App Check pass and the apps had no way to get one.

### What was built

| Part | Where | State |
|---|---|---|
| App Check from the phone | `@capacitor-firebase/app-check` 8.7; `nativeAppCheck()` and `nativeAppCheckProvider()` in `index.html` | The phone gets the pass (Play Integrity on Android, App Attest on an iPhone from iOS 14) and hands it to the page's own Firebase, which sends it with every request, as the website does with reCAPTCHA's |
| Easy Mode shown in the apps | `easyModeHere()` in `index.html` | On in an app that has the App Check plugin; an app built before it (1.0) still shows none of Easy Mode |
| A store's sign-in | `@capacitor/browser` 8; `signInOpened()` and `storeLinksChanged()` in `index.html`; `inApp` in `storeSignIn` and `storeCallback` (`functions/index.js`) | The store's sign-in page opens in a sheet over the app (Safari's on an iPhone, a Chrome tab on Android). Its last page says to close it, with no link back; on an iPhone it closes by itself once the account is connected. Only the Kroger family signs in, and it is hidden on the live site for now; Walmart needs no sign-in |
| iPhone | `com.apple.developer.devicecheck.appattest-environment` = `production` in `App.entitlements`; the symlink setting in `capacitor.config.json` | Written on the PC; not built yet |
| Tests | `tests/e2e/app.spec.mjs` (Easy Mode with Walmart in the Android app, every server call carrying the phone's pass; the Kroger sign-in sheet in the iPhone app; an old app showing none of it), `tests/app-easy-mode.test.mjs` | Pass. No real phone has asked Apple or Google for a pass yet |

The symlink: Firebase's own iOS SDK has a package with the same name as this plugin, and the setting keeps Swift Package Manager from mixing them up.
`npx cap sync` makes the link on the Mac (`ios/App/CapApp-SPM/symlinks/`, not in git, because it points into that machine's `node_modules`).
On Windows it cannot, prints an `EPERM` line for iOS and carries on; Android is unaffected, and `mise run ios-release` syncs iOS on the Mac before it builds.

### What only Mike can do

In this order, beside the notification's steps above.
Nothing here changes the website, which keeps reCAPTCHA.

| # | What | Where | Why |
|---|---|---|---|
| 1 | Done Dec 7, 2026: the Cloud project is linked to the app, with app licensing, application integrity and device integrity on. It took two things first: the Google account that owns Play Console became an Owner of the Firebase project (Project settings, Users and permissions), and the **Play Integrity API** was turned on in the Cloud project; until both, the Link project button stays greyed out | Play Console (the mcharge10 account, `/u/3/`), the app, Protected with Play, Play Integrity API settings | Play Integrity answers only for an app whose Cloud project is linked |
| 2 | Done Dec 7, 2026: the Android app is registered with **Play Integrity**, passes good for 1 hour. The app signing key SHA-256 fingerprints also have to be on the Android app in Project settings, General (App Check reads them from there; until then its Save did nothing). All three Play lists are there: the current classical `48:65:...:BE:89` and post-quantum `E4:E1:...:6B:FA` keys, and the previous `0C:AB:...:95:94` | Firebase console (account `/u/0/`), App Check, Apps, Dinner Decisions (Android) | Firebase checks the pass against the key Google signs the app with |
| 3 | Done Dec 7, 2026: the iPhone app is registered with **App Attest**, Team ID `WS7948G939`, passes good for 1 hour | Firebase console, App Check, Apps, Dinner Decisions (iPhone) | The same for Apple |
| 4 | When locking the two app keys (the notification's step 3), keep **Firebase App Check API** on each key's list | Google Cloud, APIs & Services, Credentials | Without it the phone cannot swap its proof for a pass |
| 5 | The App ID gets the App Attest capability by itself on the first build (automatic signing), as it did for the others | The MacBook | Nothing to click, unless Xcode stops and asks |

The privacy answers need no change beyond the notification's: what App Check sends is covered there (`apple-privacy.md`, `google-data-safety.md`).

A debug build from the PC or Xcode talks to the live project without a pass Apple or Google would give, so Easy Mode in it answers "That did not work."; the tests and the emulator build use the Firebase emulators, which take any pass.
Firestore stays watch-only: the apps now send a pass with every request too, so once the console shows nearly all requests passing, Firestore enforcement can be turned on (README, "App Check").

### Proving it on real phones

After the builds are installed from TestFlight and Play internal testing:

1. In Manage, Try Easy Mode, then Store Accounts, Walmart, a ZIP code and a store.
2. On the Shopping tab, the cart button matches the list to Walmart products; Open Walmart Cart opens Walmart's app or site.
3. If it answers "That did not work.", look at the Easy Mode function's log in the Firebase console: "Unauthenticated" means the phone's pass was refused, so check steps 1 to 4.

## Paying for Easy Mode (Dec 14, 2026)

Picked Dec 14, 2026: Stripe on the website, the iPhone app links out to the same Stripe page, Google Play billing in the Android app.
Built and tested against a pretend Stripe and Google Play (`tests/fake-billing.mjs`); nothing is switched on, and a deploy changes nothing a family sees until step 9 below.

### What was built

| Part | Where | State |
|---|---|---|
| Stripe checkout and portal | `billingCheckout`, `billingPortal` in `functions/index.js`; `functions/billing.js` | Subscription mode, one price per interval, 7 days free unless the family has had its free week, the family's id on the session and the subscription, Stripe Managed Payments on, `origin_context=mobile_app` from the iPhone app. A second checkout closes the first; a family that already pays is refused |
| Stripe webhook | `stripeWebhook` | Checks Stripe's signature (5-minute window), then fetches the subscription again rather than trusting the event, so events out of order are harmless. A second live subscription for the same family is cancelled and logged for a refund |
| Google Play | `playVerify`, `playNotify`; `@capgo/native-purchases` 8.11 (Android only: `ios.includePlugins` in `capacitor.config.json`) | The purchase is made out to the family (`obfuscatedExternalAccountId`), checked with Google Play by the server, acknowledged by the server, and claimed by one family only. Play's real-time notifications keep it current |
| The free week | `households/{hid}/billing/trial`, written by the server the first time a family subscribes by any route; every phone in the family reads it | One free week per family, ever: Stripe's checkout leaves it out, the Android app buys Play's plan without the `free-trial` offer, and the page stops promising it. Play's own "new customer" rule knows the Google account, not the family, so the page picks the offer |
| The plan | `households/{hid}/billing/plan` (every phone reads it); `private/billing`, `billingCustomers`, `playPurchases` (server only) | One plan per family, from whichever store it was bought in. A paid family cannot use Leave Easy Mode; deleting the family cancels the subscription |
| The page | `renderPlus()`, `subscribe()`, `buyOnPlay()`, `manageSubscription()` in `index.html` | The price, renewal and cancel terms right above Subscribe Monthly and Subscribe Yearly. Back from Stripe (`#plus=done`, `#plus=cancel`, `#plus=manage`), Manage opens; the Apple link file claims those so the iPhone app opens |
| The switch | `config/billing` `{open: true}` (written from the Firebase console) | Off: Manage offers the free beta as before, and checkout is refused while the prices are unset. Turning it on ends the beta (`billingOpened`): each beta family is signed out of its store accounts and its free Easy Mode ends, keeping the stores it picked, and `joinPlusBeta` refuses from then on |
| Terms and Privacy | `terms.html`, `privacy.html` | Drafted in comments marked "PAID TIER, DRAFT FOR THE ATTORNEY"; not shown until go-live |
| Tests | `tests/e2e/pay.spec.mjs`, the "paying for Easy Mode in the apps" block of `tests/e2e/app.spec.mjs`, `functions/test/billing.test.js`, `tests/app-billing.test.mjs`, `tests/rules.test.mjs` | Pass |

### Going live

In this order. Steps 1 to 3 are Mike's alone (accounts, bank details, terms screens).

| # | What | Where | Why |
|---|---|---|---|
| 1 | A business bank account for the LLC | The bank | Both Stripe and Google pay out to it |
| 2 | A Stripe account for Dinner Decisions LLC, then apply for **Managed Payments** (Settings, Managed Payments) | dashboard.stripe.com | Stripe as merchant of record collects and files sales tax in every state. Its fee is 3.5% on top of card processing and Billing's 0.7% |
| 3 | Google Play payments profile (Setup, Payments profile), with the bank account and the W-9 | Play Console | Play will not make a subscription product or pay out without it |
| 4 | Stripe product "Dinner Decisions: Easy Mode", tax code `txcd_10103000`, prices $2.99 monthly and $24.99 yearly | Stripe dashboard, live mode | The ids go in step 6 |
| 5 | Stripe webhook endpoint `https://us-central1-dinner-decisions-6af97.cloudfunctions.net/stripeWebhook`, events `checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`, `invoice.paid`, `invoice.payment_failed`; the customer portal turned on with cancel at period end | Stripe dashboard, done Dec 14, 2026: endpoint "Dinner Decisions server"; the portal cancels at period end, switches monthly and yearly (yearly to monthly at period end) and keeps a free week through a switch | The webhook is how a payment turns Easy Mode on |
| 6 | `firebase functions:secrets:set STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` (the restricted live key and the endpoint's signing secret). `STRIPE_PRICE_MONTH` and `STRIPE_PRICE_YEAR` are already in `functions/.env` (Dec 14, 2026) | This PC | **The functions deploy fails until both secrets exist**, so set them (or placeholders) before the next `mise run functions-deploy` after this change |
| 7 | Google Play: a build with the billing library on a track, then subscription `easy_mode` with base plans `monthly` ($2.99) and `yearly` ($24.99), and on each an offer `free-trial`: a 7-day free phase, eligibility "Developer determined" (the app offers it only to a family that has not had its free week) | Play Console, Monetize, Subscriptions | The ids are in `index.html` (`PLAY_PRODUCT`, `PLAY_PLANS`) |
| 8 | Play's server access: invite the Functions service account in Users and permissions with "View financial data" and "Manage orders and subscriptions"; make Pub/Sub topic `play-billing`, grant `google-play-developer-notifications@system.gserviceaccount.com` Publisher, and set it under Monetize, Monetization setup | Play Console, Google Cloud | `playVerify` reads and acknowledges purchases; the topic keeps renewals and cancels current |
| 9 | The attorney's review of the Terms and Privacy drafts; put them live with a new effective date; then `config/billing` `{open: true}` | The pages, Firestore | This is the day families can pay |
| 10 | Nothing to do for the beta families: decided Dec 14, 2026 that they get the same one free week as everyone, and opening ends the beta by itself | | Beta families have not used their free week, so their first subscription has it |

### Risks to watch

- Apple: in the US an app may link out to its own checkout with no entitlement and, for now, no commission. Guideline 3.1.1 may still ask that In-App Purchase be offered beside the link; if review says so, add it at 15% (small business rate). The Supreme Court hears Apple's appeal on Jan 11, 2027, and Apple has asked for a fee of up to 15% on linked purchases.
- Google: linking out from the Android app would need Google's program and costs 10% of a subscription, against 15% for Play billing with its fees; Play billing also needs no extra enrollment, so it stays.
- Not proven on a real iPhone: that `location.href` to Stripe's page leaves the app for Safari, and that `#plus=done` brings it back to the app.


Google Play signs the app people install with its own key (Play App Signing); we sign each upload with an **upload key**.

- The upload key was made on Dec 5, 2026: a PKCS12 keystore, alias `upload`, RSA 2048, valid to 2054, named for Dinner Decisions LLC.
- It is kept out of git in `~/.dinner-decisions/play-upload/` on Mike's PC (`upload-keystore.p12` and `keystore.properties`, which holds the path, alias and password), with a backup in the NAS folder `Dinner Decisions\App Signing`.
- `android/app/build.gradle` reads `keystore.properties` (or the file named by `DD_UPLOAD_KEY_PROPERTIES`); without it a release build is unsigned and `scripts/android-release.sh` stops.
- Its certificate SHA-256 is in `store/app-links.json`, so invite links verify for internal test builds; Play's **App signing key certificate** SHA-256 is beside it (read from Play Console, App signing, on Dec 5, 2026).
- Each upload needs a higher `versionCode` than the last (`android/app/build.gradle`).
- If the upload key is lost or leaked, Play support can replace it; the app is not lost.

iPhone signing is Xcode's automatic signing on the MacBook with the paid team; nothing is stored in this repo.
`mise run ios-release` archives and uploads (see "On the MacBook").

## What needs Mike's accounts or money

| Item | Cost | Needs |
|---|---|---|
| Google Play Console, as an organization | $25 once | Paid and verified Dec 5, 2026 |
| Apple Developer Program | $99 a year | Paid Dec 5, 2026 (renews Dec 5, 2027); conversion from Individual to the LLC requested |
| D-U-N-S number | Free | Issued Dec 1, 2026 |
| iPhone builds on Mike's MacBook | Free | Xcode 26 or later; a free Apple ID is enough for the simulator and his own iPhone |
| iPhone builds on GitHub Actions macOS runners | Free for a public repo | Only if the MacBook cannot run Xcode 26; Mike's yes before the workflow is pushed |

## Checked on the stores' own pages (Nov 20, 2026)

Read from developer.apple.com and support.google.com on Nov 20, 2026; check again before submitting.

Apple:

- The Apple Developer Program is 99 USD a year; the fee waiver is only for nonprofits, schools and government.
- An organization enrolls with a legal entity (no DBAs or trade names), a D-U-N-S number, a website on its own domain, a work email on that domain and someone with authority to sign.
  An individual enrolls with a legal name, which is then shown as the seller.
  Apple's enrollment page says to contact them to convert an individual account to an organization.
- A free Apple Account can run the app from Xcode on its own devices ("Personal Team"): up to 3 devices, and each build stops working after 7 days.
  It has no App Store Connect, so no TestFlight.
- Uploads to App Store Connect must be built with Xcode 26 or later and the iOS 26 SDK (since April 28, 2026).
  Xcode 26.0 to 26.3 run on macOS Sequoia 15.6 or later, Xcode 26.4 to 26.6 need macOS Tahoe 26.2, and Xcode 27.x needs macOS Tahoe 26.6.
- TestFlight: up to 100 internal testers with no review; up to 10,000 external testers after the first build passes beta review; a build lasts 90 days.
- Screenshots: 1 to 10 per size; 1320 x 2868 is accepted for the large iPhone size, which is what `store/screenshots/apple-iphone-6.9in/` holds.
  Seen in App Store Connect on Dec 5, 2026: the required iPhone size is now 6.3" (see "App Store Connect state").
- The App Privacy answers and a privacy policy URL are required to submit; an app that creates accounts must offer deletion inside the app.

Google Play:

- Registration is a one-time US$25, by card.
- An organization account needs a D-U-N-S number, an organization website, phone and email, a government ID and an official organization document.
  Google Play then shows the organization's legal name, D-U-N-S number, legal address, email and phone number on the store listing, so settle which address and phone the LLC uses before asking for the D-U-N-S number.
- A personal account shows the legal name, country and email, and the full address only if it monetizes; a new personal account must also run a closed test with at least 12 testers opted in for 14 days in a row before it can ask for production.
- New apps must target Android 16 (API level 36) or higher since August 31, 2026; this app targets 36.
- Listing assets: a 512 x 512 icon, a 1024 x 500 feature graphic and 2 to 8 phone screenshots are required; tablet screenshots are optional.
- Internal testing: up to 100 testers, available straight away; the Data safety form is needed for closed, open and production tracks.
- Before a first release: privacy policy URL, Data safety form, content rating questionnaire, target audience, ads declaration, and the deletion page URL because the app counts as having accounts.

## The Firebase API key and the app's addresses

The page talks to Firebase with the same API key as the website.
Inside the apps the page's address is not dinnerdecisions.app but the app's own:

| Platform | The page's origin inside the app |
|---|---|
| Android | `https://localhost` |
| iPhone | `capacitor://localhost` |

The key is restricted to the website's addresses in Google Cloud (APIs & Services, Credentials, the browser key for project `dinner-decisions-6af97`).
Checked on Nov 17, 2026 with a request that reads and writes nothing: Google answers "Requests from referer https://localhost/ are blocked" and the same for `capacitor://localhost/`.
Until these two were added to the key's website restrictions, the apps could not sign in to the live project:

```
https://localhost/*
capacitor://localhost/*
```

Added on Nov 18, 2026, with Mike's yes (Google Cloud, signed in as the project's owner account).
Checked the same way straight after: both app addresses now get through, and an unrelated site (`https://example.com/`) is still refused.
Adding them does not weaken anything that matters, because the data is protected by the Firestore security rules, not by the key.
When saving, Google warned the key has seen calls to its geocoding service, which is not on the key's list of allowed services, so those calls are refused; nothing in this repo calls it.
Later the same night the key's API list was narrowed from Firebase's default 25 services to the four the app uses (see the README's setup steps); the live check passed afterwards.
Firebase Authentication's own "Authorized domains" list (Authentication, Settings) already includes `localhost` by default; check it still does.

## Before the first submission

1. LLC approved, D-U-N-S number, then both developer accounts (above). Done Dec 5, 2026.
2. Fill `store/app-links.json` (Apple Team ID, Play signing fingerprints) and publish the website, so invite links open the app. See `app-links.md`. Done Dec 5, 2026: all three values are in and the website is published.
3. Release signing: an upload key for Play (kept out of git, with a backup). Done Dec 5, 2026, see "Release signing". Apple certificates in GitHub Actions secrets are needed only if iPhone builds move off the MacBook.
4. iPhone build and TestFlight from GitHub Actions; sign-in works in the iPhone app (checked in the simulator, see below).
5. Screenshots and the feature graphic are made (`mise run store-screenshots`, see `listing.md`); the iPhone set was redone on the Mac on Nov 20, 2026. Then Play internal testing and TestFlight, then review. Have a lawyer read the age-signal handling (`content-rating.md`).
6. Privacy policy: covers the apps, reminders and age signals. Published with the website on Dec 5, 2026, with that effective date.
7. Icon artwork: done. The pot is now `icons/pot.svg`, Microsoft's Fluent Emoji "Pot of food" under the MIT License, the same drawing the Windows emoji font showed, so the icon looks the same. The licence's copyright notice is kept in `icons/pot-LICENSE.txt` and on the Terms page.

## Known gaps

- **iPhone: built and tried on Nov 20, 2026** in the simulator (Xcode 27.2, iOS 27.2, `mise run ios-sim`) and on Mike's iPhone 17 Pro Max (iOS 27.2.1, free Apple ID, Developer Mode).
  Simulator: sign-in, starting a family, Share invite, Share plan, Share list, Print (a PDF to the share sheet, and its Print action), Vote reminders (the prompt, Turn On, Turn Off), Delete My Data, dark mode, the splash and the icon all work.
  Phone, on the live project in the demo family: sign-in, the haptic tap on a pick, Share invite, Share plan, Share list, Print and the reminder prompt (declined, and the note about the phone's settings showed) all work.
  The known iPhone sign-in problem is dealt with: Firebase Auth's compat SDK loads Google's popup sign-in helper (an iframe from `apis.google.com`) on phones, which is the known cause of slow or stuck sign-in inside iPhone apps.
  `scripts/build-app.mjs` removes that helper from the app's copy only (the change Firebase recommends for Capacitor); the Android device test and `mise run ios-test` check a fresh install signs in within seconds.
  A free team cannot carry the two entitlements in `App.entitlements`, so that device build used a local empty copy (never committed); the project file is unchanged.
- **Everyone-has-voted notification in the apps: never run on a real phone.** The page's side is tested in a browser with a stand-in for the plugin, the server's message is checked against the Admin SDK, the settings files are checked against each other (`mise run app-test`), and in the real Android app on the emulator Turn On gets a real address (`mise run android-test`, passed Dec 7, 2026). No message has been sent to that address, because the server functions are not deployed. The iPhone side (entitlement, `AppDelegate.swift`, the Xcode project entry) was written on Windows and has not been compiled. See "Everyone-has-voted notification in the apps".
- **iPhone: TestFlight build 1 on Dec 6, 2026**, the first signed store build, installed on Mike's iPhone from TestFlight.
  Mike ran the four checks left from Nov 20 (reminders Turn On with a test reminder, an invite link tapped in Messages opening the join screen, a fresh install signing in within seconds, and the notch, home bar, keyboard, dark mode, splash and icon) in his test family and reported them done; the details are not written down here, so ask him before relying on any one of them.
  The reviewer family (The Millers) was not joined from his phone.
- Google Play now lists Android 17 (API 37). Capacitor 8 targets API 36, which Play accepts for new apps until its next yearly deadline (normally August).

## 1.3 release (Dec 12, 2026)

Website and server functions deployed from this Mac on Dec 12, 2026 (`recipeFetch` is new); `mise run live-check` passed, and the Apple link file now claims `#meal=`.
iPhone 1.3 build 1 uploaded the same day with `mise run ios-release`; the 1.3 version page, notes and build were filled in by the agent through Mike's signed-in Chrome tab (Chrome's View, Developer, "Allow JavaScript from Apple Events" must be on), and Mike clicked Add for Review: "Waiting for Review" the same evening.
From now on the review clicks are the agent's too, on Mike's word (AGENTS.md, "Every release").
Android 1.3 (release "4 (1.3)") was built on this Mac too and sent for review from Play Console the same evening: the upload key is now in `~/.dinner-decisions/play-upload/` here as well (`storeFile` changed to the Mac path), the Android SDK is at `~/Library/Android/sdk` (command-line tools from Homebrew, platform 36, build tools 36.0.0, licenses accepted by Mike), and `android/gradlew` is executable in git.
Play Console's two warnings (no deobfuscation file, no native debug symbols) are the same as for 1.0 and 1.2: code shrinking is off and the native code is Google's own libraries. Turning R8 on is a 1.4 candidate, tested on the emulator first.
The one thing a browser will not let the agent do is pick the `.aab` from disk: Mike drags it onto the release page, and the agent does the rest.
The Firebase CLI on this Mac is signed in since that day, and since the 1.3 release the Android upload key is on the Mac as well, so every step but the iPhone build runs on either machine (the iPhone build needs a Mac).
`functions/.env` now spells out `RECIPE_LOCAL=0`, because a deploy with nobody at the keyboard stops to ask for any setting it is not given.

## 1.4 release (Dec 15, 2026)

The website and server functions with 1.4's changes went out from the PC on Dec 14, 2026 (the payment functions are deployed but switched off).
iPhone 1.4 build 1 was made on this Mac on Dec 15, 2026: `mise run ios-test` passed first, then `mise run ios-release` uploaded it.
The agent made the 1.4 version page through Mike's signed-in Chrome tab (What's New from `listing.md`, build 1 attached, release automatically after approval as for 1.3) and sent it for review: "Waiting for Review" the same morning.
Driving App Store Connect through Chrome's Apple Events: wrap each script in a function (a `const` left on the page by an earlier script makes the next one fail silently), and pass text with quotes or line breaks through `decodeURIComponent`.
Android 1.4 (release "5 (1.4)") had been made in Play Console from the PC, bundle and notes included, but not sent for review; the agent sent it from Publishing overview the same morning (one change, full rollout, managed publishing off): "Changes in review".
A bundle rebuilt on the Mac was not needed. That rebuild found that `scripts/android-release.sh` called a signed bundle unsigned once the bundle grew (1.4's billing plugin): under `pipefail`, `unzip -l | grep -q` cuts `unzip` off. Fixed by reading the listing first.

## Planned for 1.5: share a recipe page into the app

Decided Dec 12, 2026, to start once 1.3 is live in both stores.
A person reading a recipe on any website picks Dinner Decisions in the phone's share sheet, and the app opens Import a recipe with that link filled in.
Android: an intent filter that accepts shared text and links, and a few lines that hand the URL to the page.
iPhone: a Share Extension (a small native target inside the app, built on the Mac) that passes the URL through a shared app group.
Both apps ship it together under 1.5; nothing new to declare in either store.
