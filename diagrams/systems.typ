#import "@preview/fletcher:0.5.8" as fletcher: diagram, node, edge
#import "design/tokens.typ": tokens
#import "design/theme.typ": palette

#set page(width: auto, height: auto, margin: 14pt, fill: palette.surface)
#set text(font: tokens.font, fill: palette.ink, size: tokens.size-body)

// The whole system on one page, for a whiteboard defense: how the app gets to
// a phone, what runs on the phone, what Firebase does, what the server
// functions do and which outside services they reach. Blue is the app itself;
// orange is where trust is enforced. Columns are the five groups, left to
// right in the order a request travels.

#let card(title, desc, hue, w: 150pt) = block(
  width: w,
  stack(
    dir: ttb,
    spacing: tokens.gap-structured-text,
    block(width: 100%, align(center, text(
      size: tokens.size-body, weight: tokens.weight-bold, fill: hue.ink, title,
    ))),
    line(length: 100%, stroke: 0.6pt + hue.divider),
    block(width: 100%, align(left, text(size: tokens.size-caption, fill: hue.ink, desc))),
  ),
)

#let box(pos, title, desc, hue, name, weight: tokens.stroke-thin) = node(
  pos,
  card(title, desc, hue),
  shape: fletcher.shapes.rect,
  fill: hue.fill,
  stroke: weight + hue.stroke,
  corner-radius: tokens.radius-shape,
  inset: tokens.pad-inside-shape,
  name: name,
)

#let plain = (
  stroke: palette.border, fill: palette.surface-muted, ink: palette.ink,
  divider: palette.border-muted,
)

// Fletcher errors on shape: none, so an invisible rect carries each group's
// title and joins that group's enclose list.
#let heading(pos, label, name) = node(pos,
  text(size: tokens.size-title, weight: tokens.weight-bold, fill: palette.ink-muted, label),
  shape: fletcher.shapes.rect, fill: none, stroke: none, name: name)

#let group(..names) = node(
  enclose: names.pos(),
  inset: tokens.pad-inside-container,
  stroke: tokens.stroke-thin + palette.border,
  fill: none,
  corner-radius: tokens.radius-container,
  snap: -1,
)

#let say(from, to, label, hue: none, marks: "->", ..rest) = edge(
  from, to, marks: marks,
  stroke: tokens.stroke-default + if hue == none { palette.ink-muted } else { hue.stroke },
  label-fill: palette.surface,
  label-sep: tokens.label-sep,
  ..if label != none { (text(size: tokens.label-size, weight: tokens.weight-bold, fill: palette.ink, label),) } else { () },
  ..rest,
)

#align(center, text(size: tokens.size-heading, weight: tokens.weight-bold,
  "Dinner Decisions: how the system fits together"))

#v(tokens.gap-cell)

#diagram(
  spacing: (tokens.space-between-shapes * 3, tokens.space-between-ranks * 0.7),

  // ---- how it gets there ----
  heading((0, -0.8), "How it gets there", <h-ship>),
  box((0, 0), "Firebase Hosting", "dinnerdecisions.app. Served no-cache, so a reload always gets the newest page.", plain, <hosting>),
  box((0, 1.5), "App Store · Google Play", "The same page, bundled inside each app with Capacitor.", plain, <stores>),
  group(<h-ship>, <hosting>, <stores>),

  // ---- on each phone ----
  heading((1, -0.8), "On each phone", <h-phone>),
  box((1, 0), "Website", "Any browser, or added to the Home Screen.", plain, <web>),
  box((1, 1), "Android app", "Play Integrity proves it is the real app.", plain, <android>),
  box((1, 2), "iPhone app", "App Attest proves it is the real app.", plain, <iphone>),
  box((1, 3), "index.html", "The whole app: voting, shopping, Manage. The same code in all three.", palette.blue, <page>, weight: tokens.stroke-emphasis),
  box((1, 4.2), "Phone's own storage", "Which family, who is picking, cached lists.", plain, <storage>),
  group(<h-phone>, <web>, <android>, <iphone>, <page>, <storage>),

  // ---- Firebase ----
  heading((2, -0.8), "Firebase (run by Google)", <h-fb>),
  box((2, 0), "Auth", "Anonymous sign-in. No accounts, no email.", plain, <auth>),
  box((2, 1), "App Check", "Is it the real app? reCAPTCHA on the web, App Attest or Play Integrity in the apps.", palette.orange, <appcheck>),
  box((2, 3), "Security rules", "The gate. Only a family's own phones read or write its data; nothing can be listed.", palette.orange, <rules>, weight: tokens.stroke-emphasis),
  box((2, 4.2), "Firestore", "Each family's data, synced live to every phone.", plain, <firestore>),
  group(<h-fb>, <auth>, <appcheck>, <rules>, <firestore>),

  // ---- Cloud Functions ----
  heading((3, -0.8), "Cloud Functions", <h-fn>),
  box((3, 2), "Easy Mode", "Find a store, match items, sign in, send to the cart. Requires App Check.", plain, <easy>),
  box((3, 0.6), "Secret Manager", "Store keys and the lock on store tokens.", plain, <secrets>),
  box((3, 4.2), "Everyone voted?", "Checks each vote; tells the family once a week.", plain, <voted>),
  box((3, 5.3), "Clean-up", "A deleted family loses its store tokens and push addresses.", plain, <cleanup>),
  group(<h-fn>, <easy>, <secrets>, <voted>, <cleanup>),

  // ---- outside services ----
  heading((4, -0.8), "Outside services", <h-out>),
  box((4, 2), "Walmart · Kroger", "Products and carts. Kroger is hidden for now.", plain, <stores-api>),
  box((4, 4.2), "Cloud Messaging", "Sends the notification, through Apple push on iPhone.", plain, <fcm>),
  group(<h-out>, <stores-api>, <fcm>),

  say(<hosting>, <web>, "serves"),
  say(<stores>, <android>, "installs"),
  say(<stores>, <iphone>, none),
  say(<iphone>, <page>, none),
  say(<page>, <storage>, none, marks: "<->"),
  say(<page>, <rules>, "live sync", marks: "<->", hue: palette.orange),
  say(<rules>, <firestore>, "if allowed", hue: palette.orange),
  say(<firestore>, <voted>, "each vote"),
  edge(<page>, (1.5, 2), <easy>, marks: "->",
    stroke: tokens.stroke-default + palette.ink-muted,
    label-fill: palette.surface, label-sep: tokens.label-sep, label-pos: 0.7,
    text(size: tokens.label-size, weight: tokens.weight-bold, fill: palette.ink,
      "Easy Mode calls (App Check required)")),
  say(<easy>, <stores-api>, "server only"),
  say(<easy>, <secrets>, none),
  say(<voted>, <fcm>, "push"),
)

#v(tokens.gap-cell)

#align(center, block(width: 760pt, stack(
  dir: ttb,
  spacing: 7pt,
  text(size: tokens.size-caption, fill: palette.ink-muted, style: "italic",
    "Blue is the app itself; orange is where trust is enforced. Every request "
    + "carries the Auth token and the App Check pass. The page talks straight "
    + "to Firestore, and the security rules do the job an API layer would."),
  text(size: tokens.size-caption, fill: palette.ink-muted, style: "italic",
    "Cloud Functions run only where a secret must be kept: store carts, the "
    + "everyone-has-voted notification and the clean-up after a family is deleted."),
)))
