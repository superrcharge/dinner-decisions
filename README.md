# Dinner Decisions

A one-page dinner picker for families.
Everyone in the house opens it on their own phone, taps the meals they'd be happy to eat this week, and whoever does the shopping sees a live tally.

**→ [dinnerdecisions.app](https://dinnerdecisions.app/)**

It used to live at superrcharge.github.io/dinner-decisions.
That address now only hands each phone over to the new one, in the same family and as the same person (see [Moving from GitHub Pages](#moving-from-github-pages)).

No accounts to create, nothing to install, no email. Any phone, any browser. Free.

Anyone can start a family from the welcome screen.
Starting one hands back an invite code and link to send to the rest of the house.
A phone joins once, by opening the link or typing the code, and is remembered from then on.
A stranger who finds the URL can start a family of their own, and can see nothing of anyone else's.

## How it works

- **Pick meals** - tap tiles to vote. Everything you've chosen is gathered into a **Your picks** strip at the top, so you can read your own selections back without hunting for green tiles. Type anything that isn't on the list and it joins that week's options straight away.
- **Shopping** - meals ranked by votes, with who picked each one and who hasn't voted yet. Build the week's plan by tapping *Add*. A planned meal that nobody is voting for any more leaves the plan and the shopping list (it comes back with the vote, until the plan is next changed).
- **Manage** - hidden behind its own separate code, not the family one. Edit the master meal list, keep or dismiss what the family suggested, set a meal's icon, list what a meal needs, clear the week.

The tab strip sticks to the top of the screen, so the three views stay reachable however far down the list you've scrolled.

The week rolls over on its own every Sunday. Nobody has to reset anything.

## Starting and joining

**Starting a family:** tap **Start a family**, give the family a name and yourself a first name, and tap **Create**.
The phone that starts a family has Manage unlocked, and is shown the invite straight away.
A new family's meal list is empty, so the Pick tab offers **Add starter meals**: sixteen common dinners, written exactly as if they had been typed into Manage, to rename or remove at will.

**Inviting:** the invite is a 10-character code such as `X3UHC-636A8`, and a link that carries it.
**Share invite** opens the phone's own share sheet where there is one and copies the message otherwise.
The invite is reachable afterwards from the name menu (**Invite someone**) and from **Manage → Your family**.
Codes never use `0`, `O`, `1`, `I` or `L`, so one read aloud cannot be mistyped into another.

**Joining:** open the link, or tap **I have a code** and type it.
Case, spaces and the dash do not matter, and pasting the whole link into the box works too.
The phone then asks who is picking, as it always has.

On an iPhone, a link opened from a message lands in Safari, which keeps its storage apart from a copy installed on the home screen.
A home-screen copy therefore needs the code typed into it once, which is why the code is shown in a form that is easy to type.

**Changing the code:** **Manage → Your family → New code**.
The old code stops working at once; phones already in the family stay in.

**Leaving:** the name menu's **Leave** link takes this phone out of the family and clears what it had cached.
Everyone else keeps everything, and coming back needs the invite code.

**Deleting one phone's data:** **Delete My Data**, in the name menu and in **Manage → Delete**.
It does what Leave does, and also removes the name this phone picks as, every vote made under that name, Firestore's offline copy on the phone, and the phone's anonymous sign-in, then starts the page again on the welcome screen.
The family's meals stay for everyone else.
This is what both app stores mean by deleting an account; [delete.html](delete.html) describes it for families.

**Removing a name:** **Manage → Who's in the house → Remove**, confirmed once.
It deletes the name and every vote made under it, this week's and earlier ones, on every phone.

**Deleting:** **Manage → Delete this family**, confirmed by typing the family's name.
It removes every meal, vote, name, ingredient and invite for everyone.
Other phones notice within a second or two and return to the welcome screen with a line saying why.

A phone whose family has gone, or that has been removed from it, says so and returns to the welcome screen rather than sitting on an empty list.

## Grocery list

Meals can carry a list of ingredients, and the week's plan turns them into one list to shop from.

**Adding them** - in **Manage**, tap anywhere on a meal's row to open it, and tap again to close. **+ Ingredient** does the same but puts the cursor straight in the box. Only one meal is open at a time: opening another closes the one that was open, so there is one ingredient box on screen. The small number beside a meal's name is how many it already has, so you can read the list without opening anything. Nothing is shown until you tap, so the tab stays as quiet as it was before.

**The pantry** - the ingredients already on the family's meals are its pantry, so nobody types the same one twice.
The box is free typing, and an empty box shows nothing extra.
While something is typed, up to 5 pantry ingredients that match it appear under the box, the ones on the most meals first.
**+ From Pantry**, beside **+ Ingredient** on every meal once the pantry has something in it, opens the whole list, A to Z, with a box to find one: a tap puts an ingredient on the meal and a second tap takes it off.
Either way it is added spelled exactly as it already is, which is what lets the shopping list merge it and a store remember its product.
Nothing extra is stored: the pantry is read from the family's meals, so every phone has it, and an ingredient no meal uses any more drops out.

A meal holds up to 20 ingredients. That is roughly double a long recipe - it is a guardrail, not a target.

**Import a recipe** - the button above **Add a meal** in Manage takes a link to a recipe, or the whole recipe pasted as text, and shows the name and the ingredients to check before **Add to the meal list** saves the meal with them.
From a link, the server reads the page (`recipeFetch` in `functions/`, the reading itself in `functions/recipe.js`): nearly every recipe site carries a schema.org Recipe for the search engines, which has the name and the ingredient lines, and older pages mark them up as microdata, which is the second try.
A page with neither says so, and the recipe can be pasted instead.
Only https links to public websites are read, every redirect is checked the same way, a page is read for at most 10 seconds and 1.5 MB, and a family can read 40 pages a day; the page is not kept.

**Share a meal** - the share icon on a meal's row in Manage sends the meal, its ingredients listed, with a link that carries them after the `#`, so they never reach a server.
Opened on another phone, the link shows the meal on the same check screen as an import ("Add this meal?") once that phone's family and its meals are here; someone without a family joins or starts one first and then sees it.
Inside the apps the link points at the website, as invites do, and a phone with the app opens it there.
A link that is not one of ours, or one that someone made up, can only put words in the boxes: the name and each ingredient are cut to what the rules allow and shown escaped like everything else.

The other two row buttons are icons too: the pencil renames the meal and the red X removes it, each with a spoken label for a screen reader. **Emoji** stays a word.
From pasted text, the phone does the reading: the first line is the name unless it is a heading or an ingredient, and the ingredients are the lines under an "Ingredients" heading up to the directions, or failing a heading, the lines that start with an amount or a bullet.
Either way the amount, the unit, the prep words and anything after a comma come off each line ("2 cups finely chopped white onion, divided" becomes "White onion"), so the same ingredient on two meals merges on the grocery list; the boxes are there because the guess is sometimes wrong.
Importing a recipe that is already on the list adds what is new to that meal rather than making a twin.
In the apps, reading a link needs the phone's App Check pass like Easy Mode does, so an app built without it (version 1.0) says to paste the text instead.

**Shopping from it** - the **Shopping** tab shows a **To buy** list under the week's plan, built from whatever is locked in. It only appears for someone who has entered the Manage code, because they are the one doing the shopping. Everyone else sees the plan exactly as before.

Ingredients needed by more than one meal are merged and the list says which meals they are for. Items only one meal needs are left unannotated, so the list stays short.

**What the merge does and does not do.** Two ingredients merge when their text matches exactly, ignoring case and surrounding spaces - so `Onion` and `onion` become one line. It is plain text matching, so `onion` and `onions` stay separate, and so do `chicken` and `2 lbs chicken`. Being consistent in how you type them is what keeps the list tidy; the app will not guess.

Planned meals with nothing listed yet are named beneath the list, so a short list explains itself.

**Sending and printing it** - the round share button beside **This week's plan**, and the one beside **To buy**, open the phone's own share sheet (Messages, other apps, Copy) with the plan or the list as plain text.
Where there is no share sheet the text is copied instead, and the button shows a tick.
The print button beside **To buy** prints just the list, black on white, in two columns with a box to tick beside each item; on a computer it also saves as a PDF.
Each page carries only the time it was printed, top right, and "Dinner Decisions", bottom left: the page leaves no margin for the browser's own header and footer (date, page title, web address), so Chrome and Edge leave them out.
On iPhone and iPad it opens the share sheet with that list as a PDF instead, because a home-screen web app there ignores the page's print command; the sheet's own **Print** prints it, and Save to Files or Messages work too.

**Not built: ticking things off as you shop.** Deliberately left out for now rather than overlooked. It needs somewhere to keep per-week checked state that every phone can see, which means new Firestore documents and a rules change - worth doing only once the list has been shopped with a few times and it is clear what is actually wanted.

## Dinner Decisions: Easy Mode (beta)

Easy Mode sends the week's **To buy** list straight into the family's grocery store cart, for pickup or delivery.
It is in a free beta for the families already using the app, with a limited number of spots.
The beta went live on December 7, 2026.
**Only Walmart is offered on the live site for now**: the Kroger family is hidden (`STORE_PROVIDERS=walmart` in `functions/.env`) until Kroger allows the server (see "Kroger turns the live server away" below).
In the code and the database it is still called `plus` (`billing/plan`, `joinPlusBeta`, `plus.spec.mjs`); Easy Mode is only the name families see.

It is on the website only; the store apps do not show it yet ([Store apps](#store-apps-android-and-iphone)).

**Turning it on** - in **Manage**, under **Dinner Decisions: Easy Mode**, tap **Try Easy Mode**.
The server decides whether there is a spot and records it; a phone cannot give itself Easy Mode.
**Leave Easy Mode** gives the spot back, disconnects the family's store accounts, and keeps the stores it picked in case it returns.

**Connecting stores, once** - **Store Accounts** lists every store on offer (Kroger, Harris Teeter, Food 4 Less), each with a **+** to connect it, and a family connects each one it shops at.
The list is the same for every family: it comes from the server's list of chains, not from anything a phone has saved.
It is in the name drop-down (**Connect Store Accounts**) and in Manage, on phones with Manage unlocked.
Manage works here as it does everywhere else (Mike's call, Nov 26, 2026): the Manage code keeps these screens off the other phones in the house, and the server lets any phone in the family use the family's store accounts.
Connecting is two steps: type a ZIP code and pick the store, then sign in on the store's own page.
Several stores can be connected at the same time, each with its own **Change Store** and **Disconnect**.

**Sending the list** - a cart button joins Print and Share beside **To buy**, and never asks for a sign-in.
With one store connected it goes straight to that store; with several it asks which.
Each item on the list is matched to a product there, with its photo and price; **Change** offers other matches or leaves the item off the cart, and anything the store has nothing for is listed to add by hand.
**Add to Harris Teeter Cart** (or whichever store) adds one of each chosen product, and **Open Harris Teeter Cart** opens the cart on that chain's own site.
With nothing connected yet, the cart button opens Store Accounts.
Where no store can be reached near a ZIP code, the pop-up says so and offers Share and Print instead.

### Stores

A store comes from a **provider** on the server.
Each provider answers the same three questions (which stores are near a ZIP code, which products match a list item there, and how the list reaches the cart) and keeps its own rules, so adding a retailer is a new provider in `functions/` and the page's pop-ups do not change.
`STORE_PROVIDERS` says which are switched on.

| Provider | Stores | How the list reaches the cart | Remembers chosen products | On |
|---|---|---|---|---|
| `kroger` | from the Kroger family: Kroger, Harris Teeter and Food 4 Less (one list, below) | the family signs in to its store account once, and the server adds the products to that cart | no | yes |
| `walmart` | Walmart | a cart link opens on walmart.com with the products in it; no sign-in | yes | yes (`functions/.env`, since Dec 6, 2026) |

Prices are only ever shown for the one store a list is being sent to, never side by side across retailers.

### The Kroger family of stores

One Kroger developer app ("Dinner Decisions", Production) covers every chain Kroger owns.

**Which chains are offered** is one list, `CHAINS_OFFERED` at the top of `functions/kroger.js`, one line per chain:

| Chain | Kroger's code | Filed under | About |
|---|---|---|---|
| Kroger | `KROGER` | `kroger` | about 1,275 stores across 15 states |
| Harris Teeter | `HART` | `hart` | about 272 stores across 7 states and DC |
| Food 4 Less | `FOOD4LESS` | `food4less` | 99 stores in California, Illinois and Indiana |

That is Mike's list of Nov 25, 2026: the chains found in more than one state (store counts measured that day).
The rest of the family (Ralphs, King Soopers, Fry's, Fred Meyer, QFC, Smith's, Dillons, Mariano's, Pick 'n Save, Metro Market, Pay Less, City Market, Baker's, Gerbes, Jay C, Foods Co, Ruler Foods) is left out.
Adding or removing a chain is adding or removing its line; nothing else changes.
The server enforces the list everywhere: a chain that is not on it never appears in Store Accounts, and its stores cannot be connected, matched against or sent to even if a phone names one.
A store must also be filed under its own chain, so a list can never go to the wrong account's cart.
A family with only left-out chains nearby gets the same "can't send a list to a store near you yet" message as anywhere else, with Share and Print.

Carrying a chain's code is not enough to be a store.
Kroger files its fuel centers ("Kroger Fuel - Harpers Point Fuel") and its delivery warehouses ("Kroger - - Atlanta Shed") under `KROGER` too, so a location is offered only when it has departments beyond a gas station's.
A chain must also have a website of its own and take pickup or delivery orders.

**Signing in** - in Store Accounts, **Sign In to Harris Teeter** prepares a link to the store's own sign-in page, where the shopper signs in and allows Dinner Decisions to add to their cart; that is all it asks for (`cart.basic:write`), never the shopper's profile.
The page says Kroger for every chain, which the app says beside the button.
The store sends the shopper back to `https://dinnerdecisions.app/store/kroger/callback`, which Firebase Hosting hands to the `storeCallback` function.
It finds the family and the account from a one-time code made when the sign-in started, good for ten minutes, so it works even when an iPhone home-screen app opens the sign-in in Safari.
The page it shows links back to the app at `#accounts`, which opens Store Accounts with the store now connected; a phone that stayed on the app moves there by itself.

**What is kept, and what is not** - Kroger's developer rules (Acceptable Use and Terms on developer.kroger.com) shape this, and the tests check it:

- Names, prices and photos are shown exactly as Kroger returns them: names in full, photos uncropped. Something sold by weight shows its price for the size Kroger gives ("$7.99 / 1 lb"), because the store prices the pack at checkout.
- Nothing Kroger returns is stored or cached. A family's store is kept as its id alone (no ZIP code, name or address), and the server asks Kroger for its name each time it is shown.
- Chosen products are not remembered; every week's list is searched afresh.
- Nothing is added to a cart except on a tap of the button that names the cart.
- Chain names appear as plain text only. The app shows no store's logo (Mike's call, Dec 6, 2026): Kroger allows its logos only in an app that makes no money.
- Each pop-up says Dinner Decisions is not affiliated with the store.

**The shopper's tokens** - a sign-in ends with a refresh token, which is what lets the server add to the cart later.
Each account's is kept in `households/<hid>/private/store-<chain>`, which no phone can read, and is encrypted there with a key that lives only in Secret Manager (`functions/tokenbox.js`), so a copy of the database holds nothing usable; the nightly backup is such a copy.
A refresh token works once and lasts six months, so the server replaces it at each use, one refresh at a time per account.
Disconnecting the account, leaving Easy Mode or deleting the family deletes it.

**Limits** - Kroger allows the whole app 10,000 product calls, 1,600 store calls and 5,000 cart calls a day, shared by every family.
A 20-item list is about 20 product calls, so that is roughly 400 lists a day.
Each family is capped per day (300 product searches, 120 store lookups, 20 lists sent, 15 sign-ins started), and the app stops a little short of Kroger's own limits with a plain "try again tomorrow" (`config/krogerUsage`).

**Who uses it** - the same document that counts the day (`households/<hid>/private/usage`) keeps running totals that never reset: `totals.walmart` (Walmart lookups: stores by ZIP code and products), `totals.walmartLists` (cart screens opened for Walmart, one per list), the Kroger kinds likewise, and `last.<kind>` (the day each last happened).
The morning count reads them for every family in `config/plusBeta` and prints a Walmart line: lists, lookups and the last day, so a family that uses the feature stands apart from one that only joined.
Whether the family went on to buy is not known to the app: the cart link opens on walmart.com, and only the affiliate account (Impact) reports orders.
The most recent `updatedAt` among the family's `matches` is when it last opened a cart.

### Server functions

Every lookup needs keys the page must not hold, so they all run in Cloud Functions (`functions/`), never on the phone:

| Function | Does |
|---|---|
| `joinPlusBeta`, `leavePlusBeta` | takes or gives back a beta spot; writes `billing/plan` |
| `storeAccounts` | the stores on offer, the family's store at each by name, and which are signed in |
| `storeFind` | ZIP code to nearby stores, of one chain or of every provider that is on |
| `storeMatch` | the list's items to products at one of the family's stores |
| `storeSignIn` | starts a sign-in for one store account and returns the link to the store's own sign-in page |
| `storeCallback` | where the store sends the shopper back; records the sign-in (a plain web address, not a callable) |
| `storeSend` | adds the chosen products to the cart of one connected account |
| `storeSignOut` | disconnects one account: deletes its tokens |
| `recipeFetch` | reads the recipe out of a web page for Import a recipe (any member, no Easy Mode needed; 40 a day per family) |
| `familyDeleted` | when a family is deleted, gives its spot back and removes its server-only records, store tokens and notification addresses included |
| `votesChanged` | runs on every vote; when one completes the week, sends the [everyone-has-voted notification](#everyone-has-voted-notification). Not part of Easy Mode |

Each callable checks that the calling phone is a member of the family it names and that the family has Easy Mode, and requires the App Check pass.
`storeCallback` is reached by a browser coming back from the store, so it trusts only the one-time code from `storeSignIn`.

Secrets are in Secret Manager: `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`, `KROGER_TOKEN_KEY` (32 random bytes in base64, which locks the store tokens), and for Walmart `WALMART_CONSUMER_ID` and `WALMART_PRIVATE_KEY` (the key version is `WALMART_KEY_VERSION`, default 1).
All five must exist for a deploy, whichever providers are on.
The beta's size is `config/plusBeta` (`cap`, default 10, and the families in it), which only the server and `admin/plus.mjs` can change.

```bash
mise run functions-test     # parsing, signing, sign-in, the token lock and the notification rules, no network
mise run functions-deploy   # publish the functions (Blaze, secrets set first)
```

**Launched December 7, 2026**, on Mike's go, in the order below.
What the first publish taught, for the next project or a rebuild:

- A deploy with nobody at the keyboard stops for any setting it is not given, default or not, so `functions/.env` spells every one out.
- The first deploy of 2nd gen functions fails part way while Google finishes its own set-up ("retry in a few minutes"). A function whose first create failed that way is left closed to the public: the browser sees a CORS error and the app says "Something went wrong". Updating it does not fix that. Delete those functions (`firebase functions:delete <names> --region us-central1`) and deploy again.
- `firebase functions:artifacts:setpolicy --location us-central1 --days 1` was set, so old build images do not pile up into a bill.
- Check each callable answers a browser after a deploy: an `OPTIONS` request with `Origin: https://dinnerdecisions.app` should answer 204, not 403.

**Kroger turns the live server away.** Seen December 7, 2026 and not fixed.
The app's sign-in to Kroger's API works from Cloud Functions (us-central1), but every lookup after it (`/v1/chains` first) is answered 403 "Access Denied" by the gateway in front of api.kroger.com, not by Kroger's API itself.
The same code and keys work from a home connection, so the gateway is refusing where the request comes from.
On Mike's word the same night, the Kroger family was hidden: `functions/.env` has `STORE_PROVIDERS=walmart`, so Store Accounts offers Walmart alone and says nothing about Kroger.
To bring them back, set it to `kroger,walmart` and run `mise run functions-deploy`.
If Kroger stops answering while it is on, Store Accounts still leaves the Kroger family out with a line saying so, and Walmart keeps working.
Asked through Kroger's developer Technical Support form (developer.kroger.com, Support, Contact Us, Issues Using Our APIs).
Nothing was done to get around the refusal, and nothing should be: the fix is Kroger allowing the app's server (ask Kroger developer support, giving the app's client id and the Reference number from the log), or a fixed outgoing address Kroger agrees to.
The server log line `store call failed` carries what the gateway said.

**The launch steps** (in this order, only with Mike's go):

1. On the Kroger developer app, add the redirect address `https://dinnerdecisions.app/store/kroger/callback`, and fill in the homepage, Terms and Privacy links shown on Kroger's consent screen.
2. Put the secrets into Secret Manager, run by Mike himself so no key passes through a chat: `npx firebase functions:secrets:set KROGER_CLIENT_ID`, `... KROGER_CLIENT_SECRET`, `... KROGER_TOKEN_KEY` (a fresh `openssl rand -base64 32`), `... WALMART_CONSUMER_ID` and `... WALMART_PRIVATE_KEY --data-file <path to private_key.pem>`.
3. `mise run rules-deploy`, then `mise run functions-deploy`.
4. Set the effective date on `terms.html` and `privacy.html` (they describe Easy Mode and what goes to each store), and `currentPolicy()` in `index.html` to the same date, so every family sees the "updated" line.
5. `mise run site-deploy` from this branch (it contains the legal pages from `main`, and the Hosting route to `storeCallback`, which needs the function deployed first), then push it to `main` so GitHub matches.
6. `mise run live-check`, and one real list sent to a real store cart on a phone.

## Everyone-has-voted notification

Whoever runs **Manage** can turn on **Notify me when everyone has voted**, per phone.
When the last person in the family votes for the week, each phone that asked gets one notification: "Everyone has voted. This week's dinners are ready to plan."
It is free for every family, not part of Easy Mode.

- **Once a week.** A vote that is changed, or taken back and put back, sends nothing more that week.
- **A family of one is never told** about its own vote.
- **How it reaches a closed app.** The phone asks Firebase Cloud Messaging for a notification address and keeps it in `notify/<its own id>`. The server function `votesChanged` runs on every vote, asks the same question the Shopping tab asks before it says "Everyone has voted" (`functions/notify.js`), and sends one message to those addresses, whichever kind of phone each belongs to (`pushMessage`). `firebase-messaging-sw.js`, at the top of the site, is the small worker a browser needs to show a notification while the page is closed.
- **Where it works.** The website in Chrome, Edge and Firefox, on Android and on a computer. On an iPhone's browser, only once Dinner Decisions is on the Home Screen (iOS 16.4 or later); in Safari's own tab the row says so. In the Android and iPhone store apps from version 1.1, with the same row and the same buttons.
- **In the store apps.** They cannot use a browser's notifications, so the page asks the phone's own Cloud Messaging for the address instead (`@capacitor-firebase/messaging`, reached as the `FirebaseMessaging` plugin; `nativePush()` in `index.html`). It is the same kind of address, kept in the same `notify/<id>` document, so the rules and the server do not tell a browser from an app. A phone that has never tapped Turn On is not registered with Cloud Messaging at all. A tap on the notification opens the app. What each app needs for this, and what is still Mike's to do before it works on a real iPhone, is in [store/README.md](store/README.md#everyone-has-voted-notification-in-the-apps-dec-7-2026).
- **Quiet while the app is on screen.** The notification is for a closed or backgrounded app. With Dinner Decisions open in front, neither the website nor either app shows a banner; the Shopping tab already says "Everyone has voted".
- **Turning it off**, leaving the family, *Delete My Data* or deleting the family removes the address. So does taking the permission away in the phone's or the browser's settings, the next time the app opens. A phone the server finds is no longer in the family, or whose address no longer works, is forgotten. An answer from Cloud Messaging that is about the message rather than the address (`deadToken` in `functions/notify.js`) forgets nobody.
- **It needs the server.** Nothing is sent until the functions are deployed. The rules go out first (`mise run rules-deploy`): *Delete My Data* removes `notify/<id>`, which the older rules refuse.
- **Not yet proven on the live project.** The tests swap in a pretend messaging script (and, for the apps, a stand-in for the plugin), and the emulator's server writes what it would send to `config/pushLog` (`PUSH_SINK=log`) instead of reaching a phone. After the first deploy, turn it on on a real phone and have the family vote, with the app closed.
- **One setting first.** Read in Google Cloud on Dec 7, 2026: the browser key allows five APIs (Cloud Firestore, Firebase App Check, Firebase Installations, Identity Toolkit, Token Service) and not the **FCM Registration API**, which hands a phone its notification address. Until that API is added to the key (APIs & Services, Credentials, the browser key, API restrictions), Turn On answers "That did not work." on the live site. The FCM Registration API and the Firebase Cloud Messaging API are both already enabled on the project. The key's website list has no `127.0.0.1`, so a real address cannot be handed out on a local demo either.

## Installing it on a phone

Safari: share menu → *Add to Home Screen*. Chrome: ⋮ → *Add to Home screen*.

It installs as **Dinner Decisions** with a pot icon and opens without browser chrome, so it behaves like an app rather than a bookmark.

That has one consequence worth knowing: a page running standalone has **no address bar and no pull-to-refresh**. That's why the bottom bar carries a **Reload** button, and why a green *"A newer version is ready"* strip appears on its own when new code has shipped. Without those, the only way to update would be to force-quit the app.

The version check deliberately asks for the same copy a reload would get, rather than going straight to the origin. Querying the origin would let it announce a version that a reload can't actually fetch yet - so it would prompt, you'd reload, nothing would change, and it would prompt again.

## Store apps (Android and iPhone)

The same page also ships as an app for Google Play and the App Store, wrapped with [Capacitor](https://capacitorjs.com/) (`android/`, `ios/`, `capacitor.config.json`, app id `app.dinnerdecisions`).
Nothing is in either store yet; [store/](store/README.md) has the listing, privacy and rating drafts and what is left before submitting.

- **Bundled, not loaded.** `scripts/build-app.mjs` builds `www/` from exactly what the website serves (`dist/`), with the Firebase scripts copied in from npm (`firebase-web-compat`, the same version as gstatic), Capacitor's runtime added, and the website's notification worker (`firebase-messaging-sw.js`) left out, because the apps get their notification address from the phone instead. The app opens with no signal, and both stores want an app that is more than the website in a frame.
- **One page.** `index.html` feature-detects the native layer (`isNativeApp()`); on the website none of it shows. Inside the app, invite links point at dinnerdecisions.app, because the app's own address (`https://localhost` on Android, `capacitor://localhost` on iPhone) means nothing to another phone.
- **Native share, print, haptics, links.** Share opens the phone's share sheet (`@capacitor/share`); Print opens Android's print screen (`android/.../PrintPlugin.java`, the app's own small plugin) or, on iPhone, shares the list as a PDF; a vote gives a light haptic tap; invite links open the app ([store/app-links.md](store/app-links.md)). Android's WebView sends no `visibilitychange` when the app is switched away and back, so the apps use Capacitor's `resume` event.
- **Easy Mode in the apps, from version 1.1.** Its server functions require the App Check pass, which in the apps comes from the phone itself (`@capacitor-firebase/app-check`: Play Integrity on Android, App Attest on an iPhone; see [App Check](#app-check)). A store's sign-in page opens in a browser sheet over the app (`@capacitor/browser`) and its last page says to close it. An app built without App Check (version 1.0) shows none of Easy Mode (`easyModeHere()`). What is left before it works on real phones is in [store/README.md](store/README.md#easy-mode-in-the-apps-dec-7-2026).
- **Age signals.** For the state app-store laws the apps ask Google Play or Apple for the store's age signal and hold only if a parent has declined; see [store/content-rating.md](store/content-rating.md#age-assurance-laws-before-public-release).
- **Sign-in.** The app's copy of Firebase Auth has its popup sign-in helper removed (it loads a Google iframe that stalls sign-in inside iPhone apps); the website keeps the stock file.
- **Vote reminders.** Inside the app only, the name menu has *Vote reminders*: one repeating local notification on Sundays at 9 AM, scheduled on the phone, off until turned on. Leaving the family or *Delete My Data* turns it off.
- **Everyone-has-voted notification.** The same Manage row as the website, with the address coming from the phone's own Cloud Messaging; see [Everyone-has-voted notification](#everyone-has-voted-notification). It is the one part of the apps that needs Firebase's native settings files (`android/app/google-services.json`, `ios/App/App/GoogleService-Info.plist`), which hold public settings like `FIREBASE_CONFIG` and are in git.
- **Icon and splash** come from `icons/icon.typ`, the website's own icon (`mise run app-icons`).
- **The API key.** Firebase's browser key is restricted to the website's addresses, so it refuses the apps' two addresses until they are added in Google Cloud; [store/README.md](store/README.md#the-firebase-api-key-and-the-apps-addresses) has the exact entries.

```bash
mise run app-sync        # rebuild www/ and copy it into android/ and ios/
mise run app-test        # check www/ is the website plus only the intended changes, and the apps' notification settings
mise run android-debug   # debug APK at build/DinnerDecisions-debug.apk (needs the Android SDK)
mise run android-test    # the app on a running Android emulator, against the Firebase emulators
mise run ios-sim         # the iPhone app in the iOS Simulator (Mac only; --emulators for the Firebase emulators)
mise run ios-test        # the iPhone app installed fresh in the simulator: starts and signs in, against the emulators
mise run ios-release     # the App Store build, archived and uploaded to App Store Connect (Mac only)
```

The Android SDK is the command-line tools in `%LOCALAPPDATA%\Android\Sdk` (platform 36, build-tools 36, platform-tools; the emulator and an Android 16 image for `android-test`), with Java 21 from mise.
iPhone builds need a Mac with Xcode 26 or later and its iOS platform; `scripts/ios-sim.sh` builds and runs the app in the simulator, and `mise run ios-release` archives the App Store build and uploads it to App Store Connect from the Mac.
On iPhone the page runs under the status bar, so `index.html` pads the top by the safe-area inset and `ios/App/App/ViewController.swift` paints the web view's own background in the page's ground color for light and dark, which iOS 26 fades in under the status bar.

## How a meal gets its icon

Icons aren't stored and aren't looked up - they're worked out in the browser from the meal's name every time a tile renders.

1. A keyword table maps names to glyphs, most specific first, so *Chicken Alfredo* matches `alfredo` (🍝) before it reaches `chicken` (🍗).
2. Anything unmatched falls back to a neutral 🍴.
3. **Manage → Emoji** overrides it: paste any emoji and it's written to that meal's `icon` field, which wins over the matcher and reaches every phone in about a second.

The override is the normal way to fix a glyph - it needs no code change and no deploy. Editing the keyword table only makes sense for a whole category that keeps recurring.

The Emoji button appears on meals in the master list, not on pending suggestions, so *Keep* one first and then set its icon.

## Legal pages, deletion requests and search

`privacy.html`, `terms.html`, `delete.html` and `accessibility.html` are linked under the welcome card (the homepage link to the privacy policy that California's CalOPPA expects) and from the help screen.
Their HTML comments are notes for the lawyer and for later work; `scripts/build-site.mjs` strips them from what is served.

**Announcing a change.** The policy and terms promise a notice in the app before a change that matters takes effect.
Publish the new pages with an effective date about two weeks ahead, then change `currentPolicy()` in `index.html` to the new version and date.
Every phone in a family then shows one line saying the policy was updated, with links, until someone taps **OK** on it.

**Deletion requests by email.** Someone who has lost access to their family can ask hello@dinnerdecisions.app to delete it.
The private `admin/delete-family.mjs` finds the family by name or invite code, lists what it would delete, and deletes it with `--apply`; its header is the runbook, including how to check the request really comes from that family.

**Devices that are gone.** A reinstall, a cleared browser, Safari next to the home-screen app, or the move from the old address each leave a device behind in the family's `members`, so the device count only ever grows.
Each phone stamps its own `lastSeen` at most once a day, and the private `admin/devices.mjs` lists every family's devices with that date; `prune` lists the ones not seen in 30 days and removes them with `--apply`.
It waits until the stamps have been live for the whole 30 days, and it never empties a family.

**Search.** `robots.txt` lets every crawler in and points at `sitemap.xml`, which lists every public page.
`index.html` carries the page title and description shown in search results, a canonical link to `dinnerdecisions.app`, structured data describing the app, and the link preview card (Open Graph tags and `icons/og-image.png`) shown when a link is texted or posted.
Google Search Console, verified by a DNS record at Cloudflare, shows which searches find the site without adding any tracking to it.

## The whole system on one page

One page, `index.html`, is the whole app: the website, the Android app and the iPhone app all run it.
Firebase does the rest. Firestore holds each family's data and pushes every vote to every phone live.
The security rules are the real gate, because the site is public and nobody makes an account.
Cloud Functions are the only place secrets live: store carts (Easy Mode) and the everyone-has-voted notification.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./diagrams/systems-dark.svg">
  <img src="./diagrams/systems-light.svg" alt="The whole system in five columns. How it gets there: Firebase Hosting serves the website, and the App Store and Google Play install the apps, which bundle the same page. On each phone: the website, the Android app and the iPhone app all run index.html, which keeps which family and who is picking in the phone's own storage. Firebase: anonymous Auth, App Check proving it is the real app, the security rules that gate every live read and write, and Firestore behind them. Cloud Functions: Easy Mode, called from the page with App Check required, reads its keys from Secret Manager and talks to Walmart and Kroger; Everyone voted? watches each vote and pushes through Cloud Messaging; Clean-up removes a deleted family's store tokens and push addresses." width="100%">
</picture>

Questions this design gets, and where the answer lives:

| Question | Answer | Where to look |
|---|---|---|
| Why no backend server of your own? | The page talks straight to Firestore and the security rules do the job an API layer would. Fewer parts, $0 at this size. A server runs only where a secret must be kept. | `firestore.rules`, `functions/` |
| No accounts, so what stops a stranger? | Anonymous sign-in admits a phone to nothing. It joins only by writing the invite code, which the rules check against a copy it can't read. Families and codes can't be listed, and both are unguessable. | [Who gets in](#who-gets-in) |
| Is the Manage code security? | No. It keeps the Manage tab off the kids' phones. The rules treat every member alike on purpose: it's a household. | `MANAGE_PIN` in `index.html` |
| What stops a copied app or a script? | App Check: reCAPTCHA on the web, App Attest on iPhone, Play Integrity on Android. Easy Mode requires it now; Firestore only watches until few phones are on 1.0. | [App Check](#app-check) |
| Two people vote at the same time? | One document per person per week, so two phones never write the same document and no vote is lost. | `votes/<week>__<person>` |
| Where do store keys and sign-ins live? | Never on a phone. Keys are in Secret Manager; store tokens are encrypted under `private/`, which no phone can read. | `functions/tokenbox.js` |
| Why one page for web and both apps? | One codebase, three places. Capacitor bundles the same `index.html`, so the apps open offline and a fix lands everywhere. Native parts (push, App Check, share) switch on only inside the apps. | `scripts/build-app.mjs` |
| What does it cost if it grows? | Inside the free tier today ($0). Opening the app is about a hundred reads. Budget alerts from $5 to $25 a month. | [Cost](#cost) |
| What if data is lost? | Google backs up daily (kept 7 days), a nightly copy goes to a second machine (30 days), and the database has delete protection. | [Backups](#backups) |
| Known weak spots? | Kroger's gateway blocks the server (Walmart works). Firestore doesn't enforce App Check yet. iPhone push needs the Apple key in Firebase. | `store/README.md` |

## How it's put together

Two moving parts that never talk to each other: Firebase Hosting serves the code, Firestore holds the data, and the page in the browser is the only thing that touches both.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./diagrams/runtime-dark.svg">
  <img src="./diagrams/runtime-light.svg" alt="Signal flow: Firebase Hosting serves index.html to the browser and answers its periodic check for a newer build. The page fetches the Firebase SDK and fonts from gstatic and signs in anonymously with Firebase Auth, but signing in is not enough - the security rules reject any device not admitted to the household it is asking about. Everything in Firestore sits under households/&lt;hid&gt;/. localStorage holds which household this phone joined, who it is picking as, and a cached copy of that household&apos;s lists. Other phones hold their own live connections to the same Firestore." width="100%">
</picture>

Deploying a change is `mise run site-deploy`.
It copies only the files the site serves (`index.html`, the legal pages, the manifest and icons) into `dist/` with `scripts/build-site.mjs`, and releases them to Firebase Hosting.
A page is published only once it is listed in that script, and the review notes the legal pages carry as HTML comments are stripped on the way out.
Every response is `Cache-Control: no-cache`, so the app's update check and a reload always see the newest release.
`www.dinnerdecisions.app` is a Firebase Hosting redirect to `dinnerdecisions.app` (added Nov 18, 2026): a `www` CNAME to `dinner-decisions-6af97.web.app` at Cloudflare, DNS only, like the main domain's record.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./diagrams/hosting-dark.svg">
  <img src="./diagrams/hosting-light.svg" alt="Deploy path: this machine runs site-deploy, which copies only the served files into dist/, which Firebase Hosting releases to its edge, which serves the file to a family phone." width="100%">
</picture>

### Moving from GitHub Pages

The app lived on GitHub Pages until November 2026, and GitHub's rules do not allow Pages to host a paid service, so it moved to Firebase Hosting on its own domain.
A new address is a new origin, which means a phone's saved family, name and anonymous sign-in do not carry over by themselves.

So the same `index.html` behaves differently on the old address (`OLD_HOST`): instead of connecting, it reads the phone's family, the person it picks as, whether Manage is unlocked, and the family's invite code, which members can read, and sends them to `dinnerdecisions.app` after a `#move=`.
The fragment never reaches a server.
The new address joins that family with the code, picks the same person, deletes the old address's member record so the device count stays honest, and clears the fragment.
A phone that is already in a family ignores a `#move=` link, so a crafted link cannot pull it out of its family.
An invite link sent before the move still works: the old address forwards its code.

An iPhone gives a home-screen app storage of its own, separate from Safari, so the old icon cannot hand over to a new icon directly.
There the old icon waits for a tap that opens Safari, which joins as above and shows the family's code to type once in the new icon.

The legacy GitHub Pages build still publishes from `main`, so a push updates the hand-over page.
`tests/e2e/move.spec.mjs` covers all of it, with `localhost` as the old address and `127.0.0.1` as the new one.

## Firebase

Project **`dinner-decisions-6af97`**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./diagrams/firebase-dark.svg">
  <img src="./diagrams/firebase-light.svg" alt="Firebase: Anonymous Auth issues a token to the security rules, which gate every read and write into Cloud Firestore. Everything nests under a households collection whose ids cannot be listed, beside a top-level invites collection that maps a code to its household and cannot be listed either. Inside one household sit five data collections - meals, suggestions, people, votes and weeks - plus two gate collections drawn in the rules' own colour: members, one document per admitted device, and private/join, holding the invite code that only members may read." width="100%">
</picture>

Four products are switched on and the rest are deliberately off:

| Product | State | Why |
|---|---|---|
| Cloud Firestore | on | the shared data, with realtime listeners |
| Anonymous Authentication | on | gives every visitor an identity without an account |
| Firebase Hosting | on | serves the app at dinnerdecisions.app |
| Cloud Functions | on | Easy Mode: the beta sign-up, the store lookups, and the store sign-in and cart |

**Anonymous auth** means nobody signs up and nobody has a password. On first load the SDK silently mints an identity for that browser and hands back a token. It exists so the rules have something to check - it is not a login, and it does not identify a *person*. Which family member a phone is picking as is a separate thing entirely, chosen from the roster and remembered in that device's `localStorage`.

An anonymous identity on its own buys nothing, though. See below.

### Who gets in

The site is public and always will be - anyone can open the address, and making the repo private would only hide the source, not the URL.
So the gate is in the data, not in the hosting.

Three things do the work:

- The **household id** is 20 random characters, so it cannot be guessed and two families with the same surname never meet.
- The **invite code** is what admits a device. It lives in `households/<hid>/private/join`, readable only by devices already in that family.
- **`invites/<code>`** is a lookup from a code to the household it opens, and nothing more. It can be fetched by id but never listed, so holding a code is the whole of the permission.

The sequence on a cold phone joining:

1. Firebase mints an anonymous uid.
2. The typed code is normalised, and the app reads `invites/<code>`. Missing means *"No family uses that code"* - a real error rather than a silent empty list.
3. The code goes up with a write to `households/<hid>/members/<uid>`. The page never checks it; the rules compare it against `private/join`, which the phone cannot read until that write has succeeded. Rejected means the code was replaced since the invite was found.
4. It matches, the member document is created, and the app connects. It never asks again on that phone.

Every data collection is gated on that member document existing, not on the code.
So a new code changes nothing for phones already in, because their membership is the document.

Starting a family is one batched write of four documents: the household, `private/join`, the invite, and the creator's own membership.
The rules refuse the household unless all four arrive together, so no family can exist half made, with nobody in it, or with no way to invite anyone.
The code must be 10 characters from the code alphabet; the rules check that too, because they cannot count attempts and so the code has to be unguessable instead.

The rules do not distinguish between members.
Anyone in a family can edit its meals, change its code, remove a phone, or delete it - the intended shape for a household.
`MANAGE_PIN` in `index.html` is still only a UI gate: it keeps the Manage tab off the other family members' phones and defends nothing, and it is the same for every family.

The uid lives in the browser's IndexedDB, so clearing site data means joining with the code once more.

### What a write may carry

Strangers now hold valid tokens, so every data collection names the fields a document may have (`keys().hasOnly`) and bounds each one.
Lists are checked to be lists of strings, bounded in count and in total length.
That stops anyone padding a document to a megabyte under a field nobody reads, or storing a value that would break the page for the rest of their family.

A meal's `icon` is the one field drawn as a glyph rather than as text, and it once went into the page unescaped, which let anyone in a family run script on everyone else's phone by setting an icon to markup.
The page now escapes it like everything else, and the rules refuse `<`, `>`, `&` and `"` in it as a second lock.

### The family from before invites

`charge` predates all of this: its id is a surname slug, and its code was short with no `invites` document.
Nothing treats it specially.
Its phones are members like any other, and the first time one of them opens an invite, the app replaces the short code with a strong one and creates its invite.
Until that happens, a new phone has no code it can join `charge` with.

### Leftovers from the migration

> **One-time. Delete this section once it is done.**

Before the household gate, everything lived in top-level `meals`, `suggestions`, `people`, `votes` and `weeks` collections. The migration copied all 62 documents into `households/charge/` and left the originals in place deliberately, as a fallback while phones were still joining. Nothing reads them now.

Once every phone has joined and is working, remove them: **Firestore → Data**, then for each of those five collections, open it and use **Delete collection**.

Leave `households` alone - that is the live data.

### Deploying the rules

```bash
mise run rules-test     # every rule, against the local emulator
mise run rules-deploy   # publish firestore.rules to the live project
```

Pushing to GitHub does not change the rules; `rules-deploy` does.
It needs `firebase login` once on the machine, and nothing else - no service account key is stored anywhere.
Publish rules before the page that depends on them; the rules here are written to stay compatible with the page that is live while they go out.

`create`/`update` and `delete` are written as separate clauses on purpose: a delete carries no `request.resource`, so a single combined rule with a field check silently blocks every delete - removing a meal, dismissing a suggestion, clearing a week.

### App Check

The page gets an App Check pass from Google with an invisible reCAPTCHA Enterprise key, so nobody ever sees a checkbox, a puzzle or a badge.
The pass renews every hour and rides along with every Firestore request, so the project can tell the real page on its own addresses from a script that copied the public config.
The reCAPTCHA key allows dinnerdecisions.app, www.dinnerdecisions.app, the two Firebase Hosting addresses and superrcharge.github.io (the old address still reads a family's code during the hand-off).
Firestore runs it watch-only since Nov 18, 2026: the console counts requests with and without a pass and refuses none.
Once nearly all requests pass, turn on enforcement for Cloud Firestore under App Check in the Firebase console.
The store apps run the same page at `https://localhost` and `capacitor://localhost`, where reCAPTCHA cannot pass; allowing localhost on the reCAPTCHA key would let any copy of the page pass.
From version 1.1 the apps get the pass from the phone instead (`nativeAppCheckProvider()`: Play Integrity on Android, App Attest on an iPhone) and send it the same way; version 1.0 sends none.
Every Easy Mode server function requires the pass from its first day live (`enforceAppCheck`), so Easy Mode shows only where a pass can be had: the website, and apps from 1.1.
Turn on Firestore enforcement only once phones still on 1.0 are few, since they send no pass.
Under the emulators the website skips App Check (there is no reCAPTCHA) while the apps keep it, so the tests run the apps' real path; the emulated server takes any pass.

### Cost

The project is on the pay-as-you-go Blaze plan, which Cloud Functions needs, with the same free allowances as before: 1 GiB of storage, 50,000 reads and 20,000 writes a day, and 2 million function calls a month.
Opening the app costs roughly one read per meal, person and vote, so on the order of a hundred; at the current size the bill is $0.
A monthly budget of $25 emails alerts at $5, $12.50, $22.50 and $25, and when Google forecasts the month will pass $25.

### Backups

Google backs the database up every day and keeps each backup for 7 days (a Firestore backup schedule).
A second copy is made every morning onto the home NAS by the private `admin/backup.mjs`, kept 30 days, and `admin/restore.mjs` puts one family or everything back from it.
Delete protection is on, so the database itself cannot be deleted by accident.
The privacy policy and the deletion page say how long backups keep data; change them together if either retention changes.

### Recreating it from scratch

1. Create a Firebase project (skip Analytics).
2. **Firestore Database → Create database**, production mode, any US region.
3. **Authentication → Sign-in method → Anonymous → Enable.**
4. **Project settings → Your apps → `</>`** and copy the config into `FIREBASE_CONFIG` in `index.html`.
5. Put the project id in `.firebaserc`, then `firebase login` and `mise run rules-deploy`.
6. Restrict the web API key: **Google Cloud Console → APIs & Services → Credentials**. Application restrictions → Websites → `dinnerdecisions.app/*`, the two Firebase Hosting defaults (`dinner-decisions-6af97.web.app/*`, `dinner-decisions-6af97.firebaseapp.com/*`) and, while it still hands phones over, `superrcharge.github.io/*`; for the store apps also `https://localhost/*` (Android) and `capacitor://localhost/*` (iPhone). API restrictions → only Identity Toolkit, Token Service, Cloud Firestore, Firebase Installations and Firebase App Check.
   The live key matches this as of Nov 18, 2026: until then its API list was Firebase's default of 25 services. After narrowing it, each of the four answered as before, Remote Config was refused, and the live check passed. Firebase App Check was added the same night, when App Check went on.
7. App Check: create a reCAPTCHA Enterprise score key (website, the addresses above without the store apps' localhost), register it under **App Check → Apps** with a 1 hour token, and put its site key in `APP_CHECK_SITE_KEY`.

No household needs creating by hand; the first one is started from the app.

## Firestore data model

Everything hangs off a household, so the app touches only two top-level collections:

| Path | Document id | Holds |
|---|---|---|
| `invites` | the invite code | `hid`, `createdAt`. `get` for any signed-in device; **`list` is denied**. Created only alongside the household's real code, and replaced whenever the code is |
| `households` | 20 random characters (`charge` is a surname slug from before) | `name`, `createdBy`, `createdAt`. `get` is allowed so a joining phone can show the family's name; **`list` is denied**, so the ids cannot be enumerated |
| `households/<hid>/private` | `join` | one field, `code`. Readable by members only; written only with its invite. Any other document under `private/` is closed to every client |
| `households/<hid>/members` | anonymous uid | `code`, `joinedAt`, `lastSeen`. One per admitted device. Only the device itself may change it, and only `lastSeen`, to the server's time: the app stamps it at most once a day when it opens or comes back to the front, so the devices that are gone (a reinstall, a cleared browser, the old address) can be found and removed. Deleted to leave, or by another member to remove a phone |
| `households/<hid>/meals` | slug of the name | the master list. Optional `icon` field overrides the matched emoji; optional `ingredients` array of up to 20 strings feeds the grocery list |
| `households/<hid>/suggestions` | slug of the name | typed-in meals awaiting keep or dismiss |
| `households/<hid>/people` | slug plus a random suffix | the household roster |
| `households/<hid>/votes` | `<weekId>__<personId>` | one document per person per week, holding an array of meal ids |
| `households/<hid>/weeks` | `<weekId>` | the meals locked into that week's plan |
| `households/<hid>/billing` | `plan` | `status` (`beta`, later `active`) and `since`, while the family has Easy Mode. Members read it; **only the server writes it** |
| `households/<hid>/stores` | the chain's short name (`hart`, `kroger`, `food4less`, `walmart`) | the store the family picked at that chain: `provider` and `storeId`. A Kroger-family store is kept as its id alone; a Walmart store also keeps `name`, `address`, `zip` |
| `households/<hid>/links` | the chain's short name | `linked` and `since`, while the family is signed in to that store account. Members read them; **only the server writes them** |
| `households/<hid>/private` | `store-<chain>` | that account's store tokens, encrypted (`box`). **Server only**: `private/` is closed to every phone |
| `households/<hid>/private` | `usage` | the day's count of store calls, plus `totals` (each kind over all time) and `last` (the day each kind last happened). Server only |
| `households/<hid>/notify` | the phone's anonymous id | `token` (the phone's notification address) and `allVoted: true`. Only that phone can read or write its own; nobody can list them |
| `households/<hid>/private` | `notify` | `allVotedWeek`, the week already announced, so each week is announced once. Server only |
| `households/<hid>/matches` | item key from the server | the Walmart product chosen for a list item: `itemId`, `name`, `price`, `image` (https from Walmart's image servers only). Never written for a Kroger-family store |
| `config` | `plusBeta` | the beta's `cap` and its families. Server only |
| `config` | `krogerUsage` | the day's count of Kroger calls across every family. Server only |
| `storeSignin` | one-time code | a store sign-in in progress: the family, which of its store accounts, the phone that started it, the proof key and when it expires. Server only, deleted when used |

`allow list: if false` on `households` and on `invites` are the most load-bearing lines in `firestore.rules`.
Without the first, one query returns every household id in the project; without the second, every code.

`weekId` is the Sunday of the week, as `YYYY-MM-DD`.

A suggestion is given the same id its meal will have, so approving one is a copy across collections and existing votes keep pointing at the right thing.

One document per voter per week means two phones never contend on the same write, which matters because Firestore is last-writer-wins with no transactions.

## Layout

The app is a single static file, `index.html`, with no build step - open it and it works.
`package.json` holds the test and deploy tooling only; nothing in it ships to a phone.

```
index.html            the whole app
privacy.html, terms.html, delete.html, accessibility.html
                      the legal pages, linked from the welcome and help screens
robots.txt, sitemap.xml  for search engines; add new public pages to the sitemap
site.webmanifest      home-screen name and icons
firebase-messaging-sw.js  the worker that shows the everyone-has-voted notification
                      when the page is closed
firestore.rules       the security rules; mise run rules-deploy publishes them
functions/            Cloud Functions for Easy Mode: the beta, the stores (kroger.js,
                      walmart.js), the lock on store tokens (tokenbox.js) and the
                      everyone-has-voted notification (notify.js)
firebase.json         emulator ports, the rules file, Hosting headers and the route
                      to the store sign-in's return address
scripts/build-site.mjs  copies the served files into dist/ for Hosting
tests/rules.test.mjs  every rule against the emulator, negative cases first
tests/e2e/            two- and three-phone browser tests, and screenshots
tests/app-build.test.mjs, tests/app-links.test.mjs, tests/app-notify.test.mjs
                      the store apps: their bundle, their invite links, and the
                      settings their everyone-has-voted notification needs
tests/live/           a smoke test of the deployed site; mise run live-check
tests/serve.mjs       a static server with an ETag, like the real host
tests/fake-walmart.mjs  a pretend Walmart API for the browser tests
tests/fake-kroger.mjs   a pretend Kroger: stores, products, sign-in and carts
scripts/test-keys.mjs   throwaway keys for the pretend stores, made for each test run
icons/                home-screen and favicon PNGs, generated from icon.typ,
                      and og-image.png, the link preview card, from og.html
diagrams/             Typst sources and rendered SVGs
  design/             palette and tokens shared by every diagram
```

## Testing

```bash
npm install                    # once
npx playwright install chromium # once
mise run rules-test            # security rules against the Firestore emulator
mise run functions-test        # the server functions' unit tests
mise run e2e                   # phones in a browser against the emulators
```

`npm install` in `functions/` once as well; the browser tests run the server functions in the Functions emulator.
They talk to a pretend Walmart (`tests/fake-walmart.mjs`) that checks every request's signature against a key pair made fresh for each run, and a pretend Kroger (`tests/fake-kroger.mjs`) with its own sign-in page, one-time codes and carts, so the real stores, the real keys and real shoppers' carts are never involved.

`mise run store-demo -- --keys "<path to kroger.env>"` runs the same local app against the real Kroger family of stores instead of the pretend one, for a real sign-in and a real cart add before anything is deployed.
Adding `--walmart "<folder with the Walmart key>"` turns the real Walmart on beside it, which needs no shopper sign-in.
Families stay throwaway; only the store is real.
The script's header says which two settings files it swaps while it runs and puts back when it stops.

`mise` installs the Java the emulator needs, locally to this project.
Both suites run against the Firebase emulators under the throwaway project id `demo-dinner-decisions`, so no test ever touches a real family.
The page joins the emulators only when served from `localhost` with `?emu=1`; the live site cannot take that path.
The browser tests write screenshots of every screen, light and dark, at two phone widths, to `test-results/screens/`.
GitHub Actions runs both suites on every push.

The emulators use ports 8181 and 9199 rather than the defaults, which other local projects tend to hold.

After a deploy, `mise run live-check` runs one test against the real site and the real database.
Two phones start a throwaway family, join it by its link, vote and see the tally, then delete it, and the test reads Firestore as the project owner to confirm nothing was left behind.
It needs `firebase login` on the machine, so it is not part of CI, and it never opens or touches an existing family.

## Configuration

Three things in `index.html`:

- `FIREBASE_CONFIG` - the web app config from the Firebase console. The `apiKey` is not a secret; it identifies the project, and it ships to every browser that loads the page whatever the repo's visibility. It is restricted in Google Cloud to the site's own addresses and to the five services the page uses (sign-in and its tokens, Firestore, Firebase Installations and App Check), and access to the data is controlled by the security rules. GitHub's secret scanner flags it anyway, because it cannot tell a Firebase browser key from a server-side Google key.
- `APP_CHECK_SITE_KEY` - the reCAPTCHA Enterprise site key App Check uses (see [App Check](#app-check)). Like the `apiKey`, it is public by design.
- `MANAGE_PIN` - the code that reveals the Manage tab, the same for every family and shown inside Manage so a second parent can unlock it. It hides Manage from the other phones in the house. It is **not** security: it sits in the page source of a public repo, so anyone who opens dev tools can read it.

And two things that are deliberately **not** here:

- **Invite codes** live in Firestore, never in the source, and are generated on the phone with the browser's cryptographic random generator.
- The **household** a phone belongs to is chosen in the app and kept in that device's `localStorage`, so the same `index.html` serves every family without knowing about any of them.

## Regenerating

```bash
mise run render   # diagrams → dual-theme SVGs
mise run icons    # home-screen and favicon PNGs, and the link preview card
```

Diagrams need `typst` and the **CaskaydiaMono NFP** font. Each source compiles once per theme, and the fixed pt dimensions are stripped so the SVGs scale to the README's width. Icons draw `icons/pot.svg`, Microsoft's Fluent Emoji "Pot of food" under the MIT License (`icons/pot-LICENSE.txt`), so they need no emoji font; they compile at 72 ppi so the page size in points equals the pixel size exactly.

The first `mise` run in a fresh clone needs `mise trust`.
