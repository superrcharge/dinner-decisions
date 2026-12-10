import fs from "node:fs";
import { test, expect } from "@playwright/test";
import {
  phone, startFamily, joinWith, addMe, tile, pick, stored, storedCount, seed, noErrors, CODE_SHAPE
} from "./helpers.mjs";

test("start a family, invite by link and by typed code, vote, see the tally", async ({ browser }) => {
  const ana = await phone(browser);
  const { code, link } = await startFamily(ana, "The Riveras", "Ana");
  expect(link).toContain("#join=" + code.replace("-", ""));

  // The creator holds Manage straight away and sees the starter offer.
  await expect(ana.locator("#tab-manage")).toBeVisible();
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);

  // Second phone arrives by tapping the link.
  const ben = await phone(browser, { url: link });
  await expect(ben.locator("#joinCode")).toHaveValue(code);
  expect(new URL(ben.url()).hash, "code is cleared from the address bar").toBe("");
  await ben.click("#joinGo");
  await expect(ben.locator("#whoMenu")).toContainText("The Riveras");
  await expect(ben.locator("#whoMenu [data-person]")).toHaveText(["Ana"]);
  await addMe(ben, "Ben");
  await expect(ben.locator(".tile")).toHaveCount(16);
  await expect(ben.locator("#tab-manage")).toBeHidden();

  // Third phone types it, sloppily: lower case, a space instead of the dash.
  const cal = await phone(browser);
  await joinWith(cal, " " + code.toLowerCase().replace("-", " ") + " ");
  await addMe(cal, "Cal");

  await pick(ben, "Tacos");
  await pick(ana, "Tacos");
  await pick(ana, "Pizza");
  await expect(await tile(ana, "Tacos")).toHaveAttribute("aria-pressed", "true");

  await ana.click("#tab-shop");
  const top = ana.locator(".tally-row").first();
  await expect(top.locator(".tally-name")).toHaveText("Tacos");
  await expect(top.locator(".tally-count")).toHaveText("2");
  await expect(top.locator(".tally-who")).toHaveText("Ana, Ben");
  await expect(ana.locator("#waitingLine")).toHaveText("Still waiting on Cal.");

  // Opening your own family's link again is harmless.
  const again = await ana.context().newPage();
  again.errors = [];
  again.on("pageerror", (e) => again.errors.push(e.message));
  await again.goto(link);
  await again.click("#joinGo");
  await expect(again.locator("#dialog")).toHaveCount(0);
  await expect(again.locator("#whoName")).toHaveText("Ana");

  noErrors(ana, ben, cal, again);
});

test("a tap made before sign-in finishes waits for it instead of failing", async ({ browser }) => {
  const ana = await phone(browser, { holdSignIn: true });
  await ana.click("#welcomeStart");
  await ana.fill("#startFamily", "The Riveras");
  await ana.fill("#startName", "Ana");
  await ana.click("#startGo");
  await expect(ana.locator("#startGo")).toHaveText("Connecting…");
  await expect(ana.locator("#startGo")).toBeDisabled();
  await expect(ana.locator("#dlgError")).toBeEmpty();

  ana.releaseSignIn();
  await expect(ana.locator("#codeShow")).toHaveText(CODE_SHAPE);
  const code = await ana.textContent("#codeShow");
  await ana.click("#dlgCancel");
  await expect(ana.locator("#whoName")).toHaveText("Ana");

  // The same for a join typed before sign-in.
  const ben = await phone(browser, { holdSignIn: true });
  await joinWith(ben, code);
  await expect(ben.locator("#joinGo")).toHaveText("Connecting…");
  ben.releaseSignIn();
  await addMe(ben, "Ben");

  noErrors(ana, ben);
});

test("the ? explains the app, before and after joining a family", async ({ browser }) => {
  const ana = await phone(browser);
  await ana.click("#helpBtn");
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("How it works");
  await expect(ana.locator(".help-head").first()).toHaveText("Get started");
  await ana.click("#dlgCancel");
  await expect(ana.locator("#dialog")).toHaveCount(0);

  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#helpBtn");
  await expect(ana.locator(".help-head").first()).toHaveText("Add your family");
  await expect(ana.locator(".help-head")).toHaveCount(7);
  // The website's last item points at the store apps, both links in it.
  await expect(ana.locator(".help-head").last()).toHaveText("Get the app");
  await expect(ana.locator(".help-item").last().locator("a")).toHaveCount(2);
  await ana.click("#dlgClose");
  await expect(ana.locator("#dialog")).toHaveCount(0);

  // On a short screen only the middle scrolls: the X and Done stay in view.
  await ana.setViewportSize({ width: 440, height: 600 });
  await ana.click("#helpBtn");
  await expect(ana.locator("#dlgClose")).toBeInViewport({ ratio: 1 });
  await expect(ana.locator("#dlgCancel")).toBeInViewport({ ratio: 1 });
  await ana.click("#sheetBackdrop", { position: { x: 5, y: 590 } });
  await expect(ana.locator("#dialog")).toHaveCount(0);
  noErrors(ana);
});

test("every tile is two lines tall; a longer name is cut short and kept in full elsewhere", async ({ browser }) => {
  const ana = await phone(browser, { width: 375 });
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await ana.click("#tab-manage");
  const long = "Sheet Pan Lemon Herb Chicken with Potatoes";
  for (const name of ["Gnocchi and Italian Sausage Soup", long]) {
    await ana.fill("#manageAddInput", name);
    await ana.click("#manageAddBtn");
  }
  await ana.click("#tab-pick");
  await expect(ana.locator(".tile")).toHaveCount(18);

  const heights = async () => new Set(await ana.locator(".tile").evaluateAll((ts) => ts.map((t) => Math.round(t.getBoundingClientRect().height))));
  expect(await heights()).toEqual(new Set([125]));

  // On a phone only the name that needs a third line is cut, and only it
  // carries a tooltip.
  const titled = () => ana.locator(".tile[title]").evaluateAll((ts) => ts.map((t) => t.title));
  expect(await titled()).toEqual([long]);

  // Picking it shows the whole name in Your picks.
  await pick(ana, long);
  await expect(ana.locator(".mypick-name")).toHaveText(long);

  // A wider window has narrower tiles, so more names are cut.
  await ana.setViewportSize({ width: 1100, height: 900 });
  await expect.poll(titled).toEqual(["Gnocchi and Italian Sausage Soup", long]);
  expect(await heights()).toEqual(new Set([125]));
  noErrors(ana);
});

test("the week's plan and the shopping list share as text, and the list prints on its own", async ({ browser }) => {
  const ana = await phone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  // All the starters first: a tap while they are still arriving can land
  // on a tile that is being redrawn, and the vote is lost.
  await expect(ana.locator(".tile")).toHaveCount(16);
  for (const n of ["Chili", "Tacos"]) await pick(ana, n);
  await expect(ana.locator("#barCount")).toHaveText("2 picked");

  // Nothing planned yet: no share button.
  await ana.click("#tab-shop");
  await expect(ana.locator("#sharePlan")).toBeHidden();
  await expect(ana.locator("#shareBuy")).toHaveCount(0);

  await ana.click('[data-plan="chili"]');
  await ana.click('[data-plan="tacos"]');
  await expect(ana.locator("#sharePlan")).toBeVisible();
  // Planned meals with no ingredients yet: still nothing to share or print.
  await expect(ana.locator("#shareBuy")).toHaveCount(0);

  await ana.click("#tab-manage");
  const ing = { chili: ["Ground beef", "Onion"], tacos: ["Tortillas", "onion"] };
  for (const [id, list] of Object.entries(ing)) {
    await ana.click(`[data-addingr="${id}"]`);
    for (const g of list) {
      await ana.fill(`#ingInput-${id}`, g);
      await ana.click(`[data-addingrgo="${id}"]`);
    }
  }

  // An update from elsewhere in the family redraws the list but keeps what
  // is half typed, and the cursor with it.
  await ana.fill("#ingInput-tacos", "Sal");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await seed(`households/${hid}/meals/soup`, { name: "Soup", createdAt: new Date().toISOString() });
  await expect(ana.locator('button[data-expand="soup"]')).toBeVisible();
  await expect(ana.locator("#ingInput-tacos")).toHaveValue("Sal");
  await expect(ana.locator("#ingInput-tacos")).toBeFocused();
  await ana.fill("#ingInput-tacos", "");

  await ana.click("#tab-shop");
  await expect(ana.locator(".buy-item")).toHaveCount(3);

  // The phone's share sheet gets plain text.
  await ana.evaluate(() => {
    window.shared = [];
    navigator.share = (d) => { window.shared.push(d); return Promise.resolve(); };
  });
  await ana.click("#sharePlan");
  await ana.click("#shareBuy");
  const shared = await ana.evaluate(() => window.shared);
  const week = await ana.evaluate(() => document.getElementById("weekLine").textContent.replace(/^Week of /i, ""));
  expect(shared.map((s) => s.text)).toEqual([
    "Dinners for the week of " + week + ":\n1. Chili\n2. Tacos",
    "Shopping list for the week of " + week + ":\n• Ground beef\n• Onion\n• Tortillas"
  ]);

  // Without a share sheet the text is copied and the button shows a tick.
  await ana.evaluate(() => { delete navigator.share; });
  await ana.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await ana.click("#sharePlan");
  await expect(ana.locator("#sharePlan")).toHaveClass(/is-done/);
  // (The Windows clipboard hands line breaks back as \r\n.)
  expect((await ana.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(shared[0].text);
  await expect(ana.locator("#sharePlan")).not.toHaveClass(/is-done/);

  // Print shows only the list, and puts the page back afterwards.
  await ana.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  const title = await ana.title();
  await ana.click("#printBuy");
  expect(await ana.evaluate(() => window.printed)).toBe(1);
  await ana.emulateMedia({ media: "print" });
  await expect(ana.locator("#printSheet")).toBeVisible();
  await expect(ana.locator(".wrap")).toBeHidden();
  await expect(ana.locator("#printSheet li")).toHaveText(["Ground beef", "OnionChili, Tacos", "Tortillas"]);
  await expect(ana.locator("#printSheet .print-sub")).toHaveText("The Riveras · Week of " + week + " · Chili, Tacos");
  // Its own date and name stand in for the browser's headers and footers.
  await expect(ana.locator("#printSheet .print-date")).toHaveText(/^\d{1,2}\/\d{1,2}\/\d{2}, \d{1,2}:\d{2}\s[AP]M$/);
  await expect(ana.locator("#printSheet .print-foot")).toHaveText("Dinner Decisions");
  await ana.screenshot({ path: "test-results/screens/print-shopping-list.png" });
  // What Chrome's print dialog makes of it, its own headers and footers on.
  await ana.pdf({ path: "test-results/screens/print-shopping-list.pdf", displayHeaderFooter: true, preferCSSPageSize: true });
  await ana.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(ana.locator(".wrap")).toBeVisible();
  expect(await ana.title()).toBe(title);
  await ana.emulateMedia({ media: "screen" });
  await expect(ana.locator("#printSheet")).toBeHidden();
  noErrors(ana);
});

// Takes a vote back the way a person does: tap the tile until it turns off.
async function unpick(page, name) {
  const t = await tile(page, name);
  await expect(async () => {
    if ((await t.getAttribute("aria-pressed")) !== "false") await t.click();
    await expect(t).toHaveAttribute("aria-pressed", "false", { timeout: 1000 });
  }).toPass();
}

test("a planned meal nobody is voting for any more leaves the plan and the shopping list", async ({ browser }) => {
  const ana = await phone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.evaluate((hid) => Promise.all([
    firebase.firestore().doc("households/" + hid + "/meals/chili").update({ ingredients: ["Ground beef"] }),
    firebase.firestore().doc("households/" + hid + "/meals/tacos").update({ ingredients: ["Tortillas"] })
  ]), hid);
  for (const n of ["Chili", "Tacos"]) await pick(ana, n);

  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  await pick(ben, "Tacos");

  await ana.click("#tab-shop");
  await ana.click('[data-plan="chili"]');
  await ana.click('[data-plan="tacos"]');
  const plan = (page) => page.locator("#planBox .plan-list li");
  await expect(plan(ana)).toHaveText([/Chili$/, /Tacos$/]);
  await expect(ana.locator(".buy-name")).toHaveText(["Ground beef", "Tortillas"]);

  // Chili loses its only vote: it is out of the plan and off the list, on
  // the shopper's phone and on everyone else's.
  await ana.click("#tab-pick");
  await unpick(ana, "Chili");
  await ana.click("#tab-shop");
  await expect(plan(ana)).toHaveText([/Tacos$/]);
  await expect(ana.locator(".buy-name")).toHaveText(["Tortillas"]);
  await ben.click("#tab-shop");
  await expect(plan(ben)).toHaveText([/Tacos$/]);
  await ana.evaluate(() => {
    window.shared = [];
    navigator.share = (d) => { window.shared.push(d); return Promise.resolve(); };
  });
  await ana.click("#sharePlan");
  expect((await ana.evaluate(() => window.shared))[0].text).toMatch(/:\n1\. Tacos$/);

  // Tacos loses one vote of two and stays.
  await ana.click("#tab-pick");
  await unpick(ana, "Tacos");
  await ana.click("#tab-shop");
  await expect(plan(ana)).toHaveText([/Tacos$/]);

  // A vote taken back by accident can be put back: the shopper had planned
  // Chili and has not changed the plan since, so it returns with the vote.
  await ana.click("#tab-pick");
  await pick(ana, "Chili");
  await ana.click("#tab-shop");
  await expect(plan(ana)).toHaveText([/Chili$/, /Tacos$/]);

  // Once the shopper changes the plan without it, it is gone for good: a
  // later vote lists it under Add again, not back in the plan.
  await ana.click("#tab-pick");
  await unpick(ana, "Chili");
  await ben.click("#tab-pick");
  await pick(ben, "Pizza");
  await ana.click("#tab-shop");
  await ana.click('[data-plan="pizza"]');
  await expect(plan(ana)).toHaveText([/Tacos$/, /Pizza$/]);
  await expect.poll(async () => {
    const weeks = await stored("households/" + hid + "/weeks");
    return weeks.documents[0].fields.chosen.arrayValue.values.map((v) => v.stringValue);
  }).toEqual(["tacos", "pizza"]);
  await ana.click("#tab-pick");
  await pick(ana, "Chili");
  await ana.click("#tab-shop");
  await expect(plan(ana)).toHaveText([/Tacos$/, /Pizza$/]);
  await expect(ana.locator('[data-plan="chili"]')).toHaveText("Add");

  // With nobody voting for anything planned, the plan is empty again.
  await ana.click("#tab-pick");
  await unpick(ben, "Tacos");
  await unpick(ben, "Pizza");
  await ana.click("#tab-shop");
  await expect(ana.locator("#planBox .plan-empty")).toBeVisible();
  await expect(ana.locator("#sharePlan")).toBeHidden();
  await expect(ana.locator(".buy-item")).toHaveCount(0);
  noErrors(ana, ben);
});

test("the pantry: matches while typing, and the family's whole list one tap away", async ({ browser }) => {
  const ana = await phone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  await ana.click("#tab-manage");

  // A family with no ingredients yet has an empty pantry: no button, no matches.
  await ana.click('[data-addingr="chili"]');
  await expect(ana.locator('[data-savedfor="chili"]')).toHaveCount(0);
  for (const g of ["Ground beef", "Onion", "Shredded cheddar"]) {
    await ana.fill("#ingInput-chili", g);
    await ana.click('[data-addingrgo="chili"]');
  }
  await expect(ana.locator('[data-savedfor="chili"]')).toHaveText("+ From Pantry");

  // Opening another meal closes the one that was open: one ingredient box
  // on screen at a time.
  await ana.click('[data-addingr="tacos"]');
  await expect(ana.locator("[data-ingfor]")).toHaveCount(1);
  await expect(ana.locator("#ingInput-tacos")).toBeFocused();
  await expect(ana.locator('button[data-expand="chili"]')).toHaveAttribute("aria-expanded", "false");

  // An empty box shows nothing under it, however much is in the pantry.
  const tacos = ana.locator("#ingSuggest-tacos .ing-pick");
  await expect(ana.locator("#ingSuggest-tacos")).toBeHidden();

  // Typing shows only what matches, whatever the capitals.
  await ana.fill("#ingInput-tacos", "CHED");
  await expect(tacos).toHaveText(["Shredded cheddar"]);
  await ana.fill("#ingInput-tacos", "zzz");
  await expect(ana.locator("#ingSuggest-tacos")).toBeHidden();

  // One tap adds it spelled as it already is, clears what was typed, and
  // leaves the keyboard where it was.
  await ana.fill("#ingInput-tacos", "ched");
  await tacos.first().click();
  await expect(ana.locator("#ingInput-tacos")).toHaveValue("");
  await expect(ana.locator("#ingInput-tacos")).not.toBeFocused();
  await expect(ana.locator("#ingSuggest-tacos")).toBeHidden();
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  const saved = async (id) => {
    const meal = await stored(`households/${hid}/meals/${id}`);
    const list = meal && meal.fields && meal.fields.ingredients && meal.fields.ingredients.arrayValue.values;
    return (list || []).map((v) => v.stringValue);
  };
  await expect.poll(() => saved("tacos")).toEqual(["Shredded cheddar"]);

  // A meal is never offered what it already has.
  await ana.fill("#ingInput-tacos", "d");
  await expect(tacos).toHaveText(["Ground beef"]);

  // The ones on the most meals come first.
  await ana.click('[data-addingr="pizza"]');
  await expect(ana.locator("[data-ingfor]")).toHaveCount(1);
  await ana.fill("#ingInput-pizza", "d");
  await expect(ana.locator("#ingSuggest-pizza .ing-pick")).toHaveText(["Shredded cheddar", "Ground beef"]);
  await ana.fill("#ingInput-pizza", "");

  // + From Pantry opens the family's whole list, A to Z, with a tick on
  // what this meal already has.
  await ana.click('[data-savedfor="pizza"]');
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Pantry");
  await expect(ana.locator("#dialog .menu-note")).toContainText("Pizza");
  const rows = ana.locator("#savedList .saved-row");
  await expect(rows.locator(".saved-name")).toHaveText(["Ground beef", "Onion", "Shredded cheddar"]);
  await expect(ana.locator('#savedList .saved-row[aria-pressed="true"]')).toHaveCount(0);

  // A tap adds one, a second tap takes it off again, and the list stays put.
  await rows.nth(1).click();
  await rows.nth(2).click();
  await expect(ana.locator('#savedList .saved-row[aria-pressed="true"] .saved-name')).toHaveText(["Onion", "Shredded cheddar"]);
  await expect.poll(() => saved("pizza")).toEqual(["Onion", "Shredded cheddar"]);
  await rows.nth(1).click();
  await expect(ana.locator('#savedList .saved-row[aria-pressed="true"] .saved-name')).toHaveText(["Shredded cheddar"]);
  await expect.poll(() => saved("pizza")).toEqual(["Shredded cheddar"]);

  // Finding one narrows the list; nothing matching says so.
  await ana.fill("#savedFind", "BEEF");
  await expect(rows.locator(".saved-name")).toHaveText(["Ground beef"]);
  await ana.fill("#savedFind", "zzz");
  await expect(ana.locator("#savedList")).toHaveText("Nothing in your pantry matches that.");
  await ana.click("#dlgCancel");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator('[aria-label="Remove Shredded cheddar"][data-rmingr="pizza"]')).toBeVisible();

  // An ingredient no meal uses any more leaves the pantry.
  await ana.click('[data-addingr="chili"]');
  await ana.click('[aria-label="Remove Onion"]');
  await ana.click('[data-savedfor="chili"]');
  await expect(rows.locator(".saved-name")).toHaveText(["Ground beef", "Shredded cheddar"]);

  noErrors(ana);
});

test("on an iPhone, Print hands the share sheet a PDF of the list", async ({ browser }) => {
  // A home-screen app on iPhone ignores window.print(), so there Print has
  // to go through the share sheet instead.
  const ana = await phone(browser, {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1"
  });
  await startFamily(ana, "The (Big) Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));

  // Enough for a second page, with a shared item, a very long name, and
  // characters the PDF must escape or leave out.
  const lists = {
    chili: ["Ground beef", "Onion", "Kidney beans (2 cans)", "Back\\slash", "Chili powder 🌶️"],
    tacos: ["Tortillas", "onion", "Extra-large family size bag of shredded Mexican-style four cheese blend", "Jalapeños"]
  };
  for (let i = 0; i < 20; i++) lists.chili.length < 20 ? lists.chili.push("Chili thing " + i) : 0;
  for (let i = 0; i < 20; i++) lists.tacos.length < 20 ? lists.tacos.push("Taco thing " + i) : 0;
  lists.burgers = Array.from({ length: 20 }, (_, i) => "Burger thing " + i);
  await ana.evaluate(async ({ hid, lists }) => {
    for (const [id, ingredients] of Object.entries(lists)) {
      await firebase.firestore().doc("households/" + hid + "/meals/" + id).update({ ingredients });
    }
  }, { hid, lists });

  for (const n of ["Chili", "Tacos", "Burgers"]) await pick(ana, n);
  await ana.click("#tab-shop");
  for (const id of ["chili", "tacos", "burgers"]) await ana.click(`[data-plan="${id}"]`);
  await expect(ana.locator(".buy-item")).toHaveCount(59);

  await ana.evaluate(() => {
    window.printed = 0;
    window.print = () => { window.printed++; };
    navigator.canShare = (d) => !!(d.files && d.files.length);
    navigator.share = async (d) => {
      const f = d.files[0];
      const bytes = new Uint8Array(await f.arrayBuffer());
      window.sharedPdf = { name: f.name, type: f.type, text: d.text, bytes: Array.from(bytes) };
    };
  });
  await ana.click("#printBuy");
  await expect.poll(() => ana.evaluate(() => !!window.sharedPdf)).toBe(true);
  const pdf = await ana.evaluate(() => window.sharedPdf);
  expect(await ana.evaluate(() => window.printed)).toBe(0);
  const week = await ana.evaluate(() => document.getElementById("weekLine").textContent.replace(/^Week of /i, ""));
  expect(pdf.name).toBe("Shopping list " + week + ".pdf");
  expect(pdf.type).toBe("application/pdf");
  expect(pdf.text).toBeUndefined();

  const bytes = Buffer.from(pdf.bytes);
  fs.mkdirSync("test-results/screens", { recursive: true });
  fs.writeFileSync("test-results/screens/shopping-list.pdf", bytes);
  const raw = bytes.toString("latin1");
  expect(raw.startsWith("%PDF-1.4\n")).toBe(true);
  expect(raw.endsWith("%%EOF\n")).toBe(true);

  // Every object sits exactly where the cross-reference table says.
  const xrefAt = Number(raw.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  expect(raw.slice(xrefAt, xrefAt + 5)).toBe("xref\n");
  const [, count] = raw.slice(xrefAt).match(/^xref\n0 (\d+)\n/);
  const entries = raw.slice(xrefAt).split("\n").slice(3, 2 + Number(count));
  entries.forEach((e, i) => expect(raw.slice(Number(e.slice(0, 10))).startsWith((i + 1) + " 0 obj\n")).toBe(true));
  // Each stream's stated length is its real length.
  for (const m of raw.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = m.index + m[0].length;
    expect(raw.slice(start + Number(m[1]), start + Number(m[1]) + 9)).toBe("endstream");
  }

  expect(raw).toContain("/Count 2");
  expect(raw).toContain("(Shopping list) Tj");
  expect(raw).toContain("(The \\(Big\\) Riveras \xB7 Week of " + week + " \xB7 Chili, Tacos, Burgers) Tj");
  expect(raw).toContain("(Kidney beans \\(2 cans\\)) Tj");
  expect(raw).toContain("(Back\\\\slash) Tj");
  expect(raw).toContain("(Chili powder) Tj");
  expect(raw).toContain("(Jalape\xF1os) Tj");
  expect(raw).toContain("(Chili, Tacos) Tj");
  expect(raw).toMatch(/\(Extra-large family size bag of [^)]*\x85\) Tj/);
  expect(raw).toContain("(Burger thing 19) Tj");
  // Every page carries the date top right and the app's name bottom left.
  expect(raw.match(/\(Dinner Decisions\) Tj/g)).toHaveLength(2);
  expect(raw.match(/\(\d{1,2}\/\d{1,2}\/\d{2}, \d{1,2}:\d{2} [AP]M\) Tj/g)).toHaveLength(2);

  // Where there is no share sheet for files, the same long list prints as a
  // page, over two sheets of paper.
  await ana.evaluate(() => { navigator.canShare = () => false; });
  await ana.click("#printBuy");
  expect(await ana.evaluate(() => window.printed)).toBe(1);
  await ana.pdf({ path: "test-results/screens/print-shopping-list-long.pdf", displayHeaderFooter: true, preferCSSPageSize: true });
  await ana.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  noErrors(ana);
});

test("bad, unknown and replaced codes each say what went wrong", async ({ browser }) => {
  const ana = await phone(browser);
  const first = (await startFamily(ana, "The Riveras", "Ana")).code;

  const ben = await phone(browser);
  await joinWith(ben, "abc");
  await expect(ben.locator("#dlgError")).toContainText("10 letters and numbers");
  await ben.fill("#joinCode", "ABCDE-FGHJK");
  await ben.click("#joinGo");
  await expect(ben.locator("#dlgError")).toContainText("No family uses that code");

  // A new code from Manage: the old one stops working at once.
  await ana.click("#tab-manage");
  await ana.click("#manageNewCode");
  await ana.click("#newCodeGo");
  await expect(ana.locator("#codeShow")).toHaveText(CODE_SHAPE);
  const second = await ana.textContent("#codeShow");
  expect(second).not.toBe(first);
  expect(await stored("invites/" + first.replace("-", ""))).toBeNull();

  await ben.fill("#joinCode", first);
  await ben.click("#joinGo");
  await expect(ben.locator("#dlgError")).toContainText("No family uses that code");
  await ben.fill("#joinCode", second);
  await ben.click("#joinGo");
  await addMe(ben, "Ben");

  noErrors(ana, ben);
});

test("families cannot see each other", async ({ browser }) => {
  const ana = await phone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  const anaHid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));

  const eve = await phone(browser);
  await startFamily(eve, "Eve's House", "Eve");
  await expect(eve.locator(".tile")).toHaveCount(0);

  // What someone could type into the browser console.
  const tries = await eve.evaluate(async (hid) => {
    const db = firebase.firestore();
    const out = {};
    const attempt = async (k, f) => { try { await f(); out[k] = "allowed"; } catch (e) { out[k] = e.code; } };
    await attempt("readMeals", () => db.collection("households/" + hid + "/meals").get({ source: "server" }));
    await attempt("readCode", () => db.doc("households/" + hid + "/private/join").get({ source: "server" }));
    await attempt("listFamilies", () => db.collection("households").get({ source: "server" }));
    await attempt("listInvites", () => db.collection("invites").get({ source: "server" }));
    await attempt("writeMeal", () => db.doc("households/" + hid + "/meals/x").set({ name: "X" }));
    await attempt("deleteFamily", () => db.doc("households/" + hid).delete());
    return out;
  }, anaHid);
  expect(tries).toEqual({
    readMeals: "permission-denied",
    readCode: "permission-denied",
    listFamilies: "permission-denied",
    listInvites: "permission-denied",
    writeMeal: "permission-denied",
    deleteFamily: "permission-denied"
  });

  noErrors(ana, eve);
});

test("a phone that has just joined says Loading until the family's names and meals arrive", async ({ browser }) => {
  const ana = await phone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);

  for (const scheme of ["light", "dark"]) {
    const ben = await phone(browser, { colorScheme: scheme });
    await expect(ben.locator("#barStatus")).toHaveText(/Not joined/i);
    // Watches for the empty-family card showing at any moment.
    await ben.evaluate(() => {
      window.sawNoMeals = false;
      new MutationObserver(() => {
        const card = document.querySelector("#mealGrid .starter");
        if (card && card.getClientRects().length) window.sawNoMeals = true;
      })
        .observe(document.body, { childList: true, subtree: true });
    });
    // A slow connection, so the names come in well after the menu opens.
    const cdp = await ben.context().newCDPSession(ben);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 1500, downloadThroughput: -1, uploadThroughput: -1 });
    await joinWith(ben, code);

    const menu = ben.locator("#whoMenu");
    await expect(menu.locator(".menu-loading")).toHaveText("Loading…", { timeout: 20000 });
    await expect(menu.locator("#showAddName")).toHaveCount(0);
    await ben.screenshot({ path: `test-results/screens/${scheme}-who-loading.png` });

    await expect(menu.locator('[data-person]')).toHaveText(["Ana"], { timeout: 20000 });
    await expect(menu.locator(".menu-loading")).toHaveCount(0);
    await expect(menu.locator("#showAddName")).toBeVisible();
    await expect(ben.locator(".tile")).toHaveCount(16);
    // Placeholders until the meals came, never "No meals yet" with a button
    // that would add the starters on top of the family's own list.
    expect(await ben.evaluate(() => window.sawNoMeals)).toBe(false);
    noErrors(ben);
  }
  noErrors(ana);
});

test("leave, come back, then delete the family for everyone", async ({ browser }) => {
  const ana = await phone(browser);
  const { code } = await startFamily(ana, "The Riveras", "Ana");
  await ana.click("#starterBtn");
  await expect(ana.locator(".tile")).toHaveCount(16);
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));

  const ben = await phone(browser);
  await joinWith(ben, code);
  await addMe(ben, "Ben");
  await pick(ben, "Chili");

  // Leave on this phone only.
  await ben.click("#whoBtn");
  await ben.click("#leaveFamily");
  await ben.click("#leaveGo");
  await expect(ben.locator(".welcome")).toBeVisible();
  await expect(ben.locator("#banner .notice")).toHaveText("You left The Riveras on this phone.");
  // Only what belongs to the phone itself stays: Manage, and which policy it has seen.
  expect(await ben.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf("dinner.") === 0 && k !== "dinner.manager" && k !== "dinner.policySeen"))).toEqual([]);
  await expect(ana.locator(".tile")).toHaveCount(16);

  // And back again with the same code.
  await joinWith(ben, code);
  await expect(ben.locator("#whoMenu [data-person]")).toHaveText(["Ana", "Ben"]);
  await ben.click('#whoMenu [data-person]:has-text("Ben")');

  // Delete: armed only by typing the family's name.
  await ana.click("#tab-manage");
  await ana.click("#deleteFamily");
  await expect(ana.locator("#deleteGo")).toBeDisabled();
  await ana.fill("#deleteConfirm", "The Rivers");
  await expect(ana.locator("#deleteGo")).toBeDisabled();
  await ana.fill("#deleteConfirm", "the riveras");
  await expect(ana.locator("#deleteGo")).toBeEnabled();
  await ana.click("#deleteGo");

  await expect(ana.locator("#banner .notice")).toHaveText("The Riveras was deleted.");
  await expect(ben.locator("#banner .notice")).toHaveText(
    "This phone is no longer part of The Riveras. Ask for an invite code to join again.");

  // Nothing is left behind.
  expect(await stored("households/" + hid)).toBeNull();
  expect(await stored("invites/" + code.replace("-", ""))).toBeNull();
  for (const c of ["meals", "people", "votes", "weeks", "suggestions", "members", "private"]) {
    expect(await storedCount("households/" + hid + "/" + c), c).toBe(0);
  }

  noErrors(ana, ben);
});

test("a family from before invites moves to a strong code the first time it invites", async ({ browser }) => {
  const hid = "legacy" + Date.now();
  await seed("households/" + hid, { name: "Charge" });
  await seed("households/" + hid + "/private/join", { code: "pizza" });
  await seed("households/" + hid + "/meals/tacos", { name: "Tacos", createdAt: "2026-09-01T00:00:00.000Z" });

  // A phone that joined the old way: the old page wrote this member record
  // and remembered the family in localStorage.
  const dad = await phone(browser);
  await dad.evaluate(async (hid) => {
    const uid = firebase.auth().currentUser.uid;
    await firebase.firestore().doc("households/" + hid + "/members/" + uid)
      .set({ code: "pizza", joinedAt: new Date().toISOString() });
    localStorage.setItem("dinner.householdId", hid);
    localStorage.setItem("dinner.householdName", "Charge");
  }, hid);
  await dad.reload();
  await expect(dad.locator(".tile")).toHaveCount(1);
  await dad.click("#whoBtn");
  await dad.click("#showAddName");
  await dad.fill("#personInput", "Dad");
  await dad.click("#personAdd");

  await dad.click("#whoBtn");
  await dad.click("#inviteBtn");
  await expect(dad.locator("#codeShow")).toHaveText(CODE_SHAPE);
  const code = (await dad.textContent("#codeShow")).replace("-", "");
  const join = await stored("households/" + hid + "/private/join");
  expect(join.fields.code.stringValue).toBe(code);
  expect((await stored("invites/" + code)).fields.hid.stringValue).toBe(hid);

  // Dad is still in, and a new phone can now join with the new code.
  await dad.click("#dlgCancel");
  await expect(dad.locator(".tile")).toHaveCount(1);
  const kid = await phone(browser);
  await joinWith(kid, code);
  await addMe(kid, "Kid");
  await expect(kid.locator(".tile")).toHaveCount(1);

  noErrors(dad, kid);
});
