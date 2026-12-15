# Changelog

What changed in Dinner Decisions, by app version.
The website always runs the newest page; the iPhone and Android apps carry the same version number and get the same changes (store/README.md).
Each version's store notes are in store/listing.md.

This file is kept by hand: add to "Next" with every change a family would notice, and move it under a version when that version goes to the stores.

## Next

## 1.4 - December 15, 2026

Start this week over, a sturdier Import a recipe, and paying for Easy Mode built in but switched off, for the website and both apps.

### Added
- Paying for Easy Mode, built but switched off until subscribing opens: $2.99 a month or $24.99 a year for the whole family, the first 7 days free. On the website and in the iPhone app it opens Stripe's checkout page; in the Android app, Google Play's. Manage Subscription changes or cancels it, and deleting the family cancels it too. The free week is once per family, whichever way it subscribes. Until it opens, Manage offers the free beta as before; when it opens, the beta ends, and beta families get the same free week when they subscribe.

### Changed
- Manage: the "Start over" heading now reads "Start this week over", beside Clear this week's votes.
- Website only: the Content Security Policy is now enforced rather than only reported, so the page runs only its own script and loads only from the addresses it uses.
- Each phone notes the last day it opened the app, at most once a day, so old phones (a reinstall, a cleared browser) can be told apart from the ones a family really uses. The Privacy Policy says so under Dates and times and How long we keep it.

### Fixed

- Import a recipe keeps the whole ingredient for lines like "boneless, skinless chicken breasts", "2 and 1/4 cups flour" and "4 tablespoons plus 1/3 cup olive oil".
- iPhone app: Easy Mode's store screens get the app's App Attest pass from the first launch. The fix shipped in 1.2 build 2 but never reached the main code, so an iPhone build made from it could say "Something went wrong" on every store screen.

## 1.3 - December 12, 2026

Import a recipe and share a meal, for the website and both apps.

### Added
- Import a recipe: in Manage, above Add a meal. Paste a link or the whole recipe, check the name and the ingredients, and the meal is added with them.
- Import a recipe reads amounts given in two units ("175g/6 oz") and notes in brackets inside brackets, so those lines come out as plain ingredients.
- Share a meal: the share icon on a meal's row in Manage sends the meal and its ingredients as a link. Opened on another phone, it shows the meal to check and add to that family's list. On a phone with the app, the link opens the app (iPhone needs the website published with this version).

### Changed
- How it works: the "Make it feel like an app" item is gone. On the website it is now "Get the app", with the App Store and Google Play links; inside the apps there is nothing to install.
- Manage: the meal row's Icon button is now called Emoji, Rename is a pencil, Remove is a red X that asks before the meal goes, and a Share icon sits beside them.
- Manage: the small print after Invite code, Manage code, Easy Mode and Store accounts sits a little apart from the name, and a plain note is in the page's own font.
- Easy Mode: the server keeps a running count of each family's store lookups and cart screens, so the owner can tell whether the feature gets used. Nothing new is collected about what is in a list or a cart.

## 1.2 - December 7, 2026

The first update in both stores: Android 1.1 went only to internal testing, and iPhone 1.1 was never built, so 1.2 carries everything since 1.0.

### Added
- The Pantry: the saved ingredient list, with + From Pantry beside + Ingredient.
- Notify me when everyone has voted: a switch in Manage, one notification a week when the last person votes.
- Easy Mode (beta): send the shopping list to a Walmart cart or a Kroger, Harris Teeter or Food 4 Less account.

### Fixed
- A meal nobody voted for drops out of the plan.

### Security
- A family link sent by someone else asks "Join <family>?" before it adds the phone, instead of joining on its own.
- "Everyone has voted" is sent once a week and cannot be set off again by switching votes between weeks.
- The page connected after a store sign-in names the family the store account went to.
- The server refuses oversized requests early, caps how much one vote or one store screen can cost, and keeps Kroger store lookups inside Kroger's daily allowance.
- Stored store sign-ins require the full-length encryption check.
- Website only: other sites cannot show the page inside their own, and a Content Security Policy goes out in report-only mode first.

## 1.0 - December 6, 2026

Sent to both stores for review: the family votes on the week's dinners, and the shopper sees what won and what to buy.
