import { test, expect } from "@playwright/test";
import { phone, startFamily, stored, listValues, noErrors } from "./helpers.mjs";

// Import a recipe, in Manage: from a link (the server reads the page, here
// the pretend recipe site on 5197) or from pasted text (read on the phone).
// Either way the name and ingredients are shown to check before saving.

const SITE = "http://127.0.0.1:5197";
const rows = (page) => page.locator("#importList .imp-ing");
const values = async (page) => rows(page).evaluateAll((els) => els.map((e) => e.value));

async function managing(browser) {
  const ana = await phone(browser);
  await startFamily(ana, "The Riveras", "Ana");
  const hid = await ana.evaluate(() => localStorage.getItem("dinner.householdId"));
  await ana.click("#tab-manage");
  return { ana, hid };
}

async function importFrom(page, text) {
  await page.click("#importBtn");
  await expect(page.locator("#dialog .dialog-title")).toHaveText("Import a recipe");
  await page.fill("#importText", text);
  await page.click("#importGo");
}

test("a link: the server reads the page's recipe, the amounts come off the ingredients, and Save makes the meal", async ({ browser }) => {
  const { ana, hid } = await managing(browser);
  await importFrom(ana, `${SITE}/tacos`);
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Check the recipe");
  await expect(ana.locator("#importName")).toHaveValue("Street Tacos & Lime Crema");
  // 12 lines on the page; the second "olive oil" is the same ingredient, and
  // "boneless, skinless", "2 and 1/4 cups" and "4 tablespoons plus 1/3 cup"
  // each keep the whole ingredient.
  expect(await values(ana)).toEqual([
    "Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Cilantro", "Sour cream", "Juice of 2 limes",
    "Boneless skinless chicken breasts", "All-purpose flour", "Extra virgin olive oil"
  ]);
  await expect(ana.locator("#importCount")).toHaveText("11 ingredients");

  // Fix one guess by hand, drop one, then save.
  await ana.fill('[data-impi="5"]', "Fresh cilantro");
  await ana.click('[data-impx="7"]');
  await expect(rows(ana)).toHaveCount(10);
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator("#mealRows .row-tap", { hasText: "Street Tacos & Lime Crema" })).toBeVisible();
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/street-tacos-and-lime-crema`)).fields.ingredients))
    .toEqual(["Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Fresh cilantro", "Sour cream",
      "Boneless skinless chicken breasts", "All-purpose flour", "Extra virgin olive oil"]);

  // The same recipe again adds what is new to the meal rather than a twin.
  await importFrom(ana, `${SITE}/tacos`);
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator("#mealRows .row-tap", { hasText: "Street Tacos" })).toHaveCount(1);
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/street-tacos-and-lime-crema`)).fields.ingredients))
    .toEqual(["Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Fresh cilantro", "Sour cream",
      "Boneless skinless chicken breasts", "All-purpose flour", "Extra virgin olive oil", "Cilantro", "Juice of 2 limes"]);

  // An older page's microdata, through a redirect.
  await importFrom(ana, `${SITE}/moved`);
  await expect(ana.locator("#importName")).toHaveValue("Street Tacos & Lime Crema");
  await ana.click("#dlgCancel");
  await importFrom(ana, `${SITE}/soup`);
  await expect(ana.locator("#importName")).toHaveValue("Grandma's Chicken Soup");
  expect(await values(ana)).toEqual(["Chicken", "Carrots", "Celery", "Salt and pepper"]);
  await ana.click("#dlgCancel");
  noErrors(ana);
});

test("links the server will not read get a plain reason, and so does a page with no recipe", async ({ browser }) => {
  const { ana } = await managing(browser);
  const refused = async (text, reason) => {
    await importFrom(ana, text);
    await expect(ana.locator("#dlgError")).toHaveText(reason);
    await expect(ana.locator("#importGo")).toHaveText("Next");
    await ana.click("#dlgCancel");
  };
  await refused(`${SITE}/blog`, "No recipe found on that page. Paste the recipe text instead.");
  await refused("http://169.254.169.254/computeMetadata/v1/", "Only https links can be read.");
  await refused("https://169.254.169.254/computeMetadata/v1/", "That link does not go to a website.");
  await refused("https://user:secret@www.example.com/tacos", "That does not look like a link.");
  await refused(`${SITE}/loop`, "That link goes round in circles.");
  await refused(`${SITE}/nothing-here`, "That website did not answer.");
  noErrors(ana);
});

test("pasted text: the name, the ingredients under the heading, and no more than 20 can be saved", async ({ browser }) => {
  const { ana, hid } = await managing(browser);
  const lines = Array.from({ length: 22 }, (_, i) => `${i + 1} cups ingredient ${i + 1}`);
  await importFrom(ana, ["Weeknight Chili Recipe", "Serves 6", "Ingredients", ...lines, "For the topping:", "Shredded cheddar", "Directions", "1. Brown the beef.", "2. Simmer."].join("\n"));
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Check the recipe");
  await expect(ana.locator("#importName")).toHaveValue("Weeknight Chili");
  await expect(rows(ana)).toHaveCount(23);
  expect((await values(ana)).slice(0, 2)).toEqual(["Ingredient 1", "Ingredient 2"]);
  expect((await values(ana))[22]).toBe("Cheddar");
  await expect(ana.locator("#importCount")).toHaveText("23 ingredients: remove 3 to get to 20");
  await ana.click("#importSave");
  await expect(ana.locator("#dlgError")).toHaveText("A meal holds 20 ingredients. Remove 3.");
  for (let i = 0; i < 3; i++) await ana.click('[data-impx="0"]');
  await expect(ana.locator("#importCount")).toHaveText("20 ingredients");
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  const saved = listValues((await stored(`households/${hid}/meals/weeknight-chili`)).fields.ingredients);
  expect(saved).toHaveLength(20);
  expect(saved[0]).toBe("Ingredient 4");
  expect(saved[19]).toBe("Cheddar");

  // No heading: the lines that start with an amount or a bullet are the ingredients.
  await importFrom(ana, "Grilled Cheese\n2 slices bread\n• 1 tbsp butter, softened\n1/2 cup shredded cheddar\nCook in a pan until golden.");
  await expect(ana.locator("#importName")).toHaveValue("Grilled Cheese");
  expect(await values(ana)).toEqual(["Bread", "Butter", "Cheddar"]);
  await ana.click("#dlgCancel");

  // Nothing that reads as an ingredient list.
  await importFrom(ana, "Just a sentence about dinner.\n" + "And another one about the weather.\n".repeat(45));
  await expect(ana.locator("#dlgError")).toHaveText("No ingredients found in that. Paste the whole recipe, one ingredient per line.");
  await ana.click("#dlgCancel");

  // A pasted recipe with no name is saved only once one is typed.
  await importFrom(ana, "Ingredients\n1 onion\n2 eggs");
  await expect(ana.locator("#importName")).toHaveValue("");
  await ana.click("#importSave");
  await expect(ana.locator("#dlgError")).toHaveText("Give the meal a name.");
  await ana.fill("#importName", "Onion Omelette");
  await ana.press("#importName", "Enter");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/onion-omelette`)).fields.ingredients)).toEqual(["Onion", "Eggs"]);
  noErrors(ana);
});

// Lines the way a real site writes them (recipetineats.com, Dec 11, 2026):
// the amount in two units, and notes in brackets inside brackets.
test("pasted lines with two units and nested notes come out as plain ingredients", async ({ browser }) => {
  const { ana } = await managing(browser);
  await importFrom(ana, [
    "Carbonara",
    "175g/6 oz guanciale (pancetta or block bacon), ( weight after skin removed (Note 1))",
    "2 large eggs ((Note 2))",
    "100g/3.5 oz parmigiano reggiano (, finely shredded (or pecorino romano, sub parmesan, Note 3))",
    "1 tbsp cooking/kosher salt ((for cooking pasta))",
    "1 cup / 250 ml whole milk",
    "1 garlic clove (, finely minced (optional, Note 4))"
  ].join("\n"));
  await expect(ana.locator("#importName")).toHaveValue("Carbonara");
  expect(await values(ana)).toEqual(["Guanciale", "Eggs", "Parmigiano reggiano", "Cooking/kosher salt", "Whole milk", "Garlic clove"]);
  noErrors(ana);
});

// Sharing a meal: the share icon on the row sends a link that carries the
// meal after the #. On a phone with no share sheet the link is copied, and
// another family's phone opening it gets the same check screen.
test("share a meal: the row's icon copies a link, and another family opening it gets the meal to check and add", async ({ browser }) => {
  const { ana } = await managing(browser);
  await importFrom(ana, "Pad Thai\n- 8 oz rice noodles\n- 2 eggs\n- 1 cup bean sprouts\n- 3 tbsp peanuts, chopped");
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);

  // The row's buttons: Emoji in words, the rest icons with spoken labels.
  const row = ana.locator("#mealRows .row", { hasText: "Pad Thai" });
  await expect(row.locator("[data-seticon]")).toHaveText("Emoji");
  await expect(row.locator('[aria-label="Rename Pad Thai"] svg')).toBeVisible();
  await expect(row.locator('[aria-label="Remove Pad Thai"] svg')).toBeVisible();

  // The X asks first; Cancel keeps the meal, Remove takes it off the list.
  await ana.click('[aria-label="Remove Pad Thai"]');
  await expect(ana.locator("#dialog .dialog-title")).toHaveText("Remove Pad Thai?");
  await ana.click("#dlgCancel");
  await expect(row).toBeVisible();
  await ana.click('[aria-label="Remove Pad Thai"]');
  await ana.click("#removeMealGo");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator("#mealRows .row", { hasText: "Pad Thai" })).toHaveCount(0);
  await importFrom(ana, "Pad Thai\n- 8 oz rice noodles\n- 2 eggs\n- 1 cup bean sprouts\n- 3 tbsp peanuts, chopped");
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);

  // Chromium here has no share sheet, so the link is copied and the icon ticks.
  await ana.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await ana.click('[aria-label="Share Pad Thai"]');
  await expect(ana.locator('[aria-label="Share Pad Thai"]')).toHaveAttribute("title", "Copied");
  const copied = await ana.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Pad Thai: Rice noodles, Eggs, Bean sprouts, Peanuts");
  const link = copied.split("\n").pop();
  expect(link).toMatch(/^http:\/\/127\.0\.0\.1:5180\/index\.html\?emu=1#meal=[A-Za-z0-9_-]+$/);

  // Another family opens it: nothing until they have a family, then the meal.
  const ben = await phone(browser, { url: link.replace("http://127.0.0.1:5180", "") });
  await expect(ben.locator("#welcomeStart")).toBeVisible();
  await expect(ben.locator("#dialog")).toHaveCount(0);
  await startFamily(ben, "The Parks", "Ben");
  const hid = await ben.evaluate(() => localStorage.getItem("dinner.householdId"));
  await expect(ben.locator("#dialog .dialog-title")).toHaveText("Add this meal?");
  await expect(ben.locator("#importName")).toHaveValue("Pad Thai");
  expect(await values(ben)).toEqual(["Rice noodles", "Eggs", "Bean sprouts", "Peanuts"]);
  await ben.click("#importSave");
  await expect(ben.locator("#dialog")).toHaveCount(0);
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/pad-thai`)).fields.ingredients))
    .toEqual(["Rice noodles", "Eggs", "Bean sprouts", "Peanuts"]);
  // The link is gone from the address bar, so a reload does not offer it again.
  expect(await ben.evaluate(() => location.hash)).toBe("");

  // A made-up link puts at most words in the boxes; junk is ignored.
  const junk = Buffer.from(JSON.stringify({ n: "<b>Bad</b>", i: ["x".repeat(80), 5, ""] })).toString("base64url");
  // (A hash alone does not reload the page, so reload to start it over.)
  await ben.goto(`/index.html?emu=1#meal=${junk}`);
  await ben.reload();
  await expect(ben.locator("#dialog .dialog-title")).toHaveText("Add this meal?");
  await expect(ben.locator("#importName")).toHaveValue("<b>Bad</b>");
  expect(await values(ben)).toEqual(["x".repeat(60)]);
  await ben.click("#dlgClose");
  await ben.goto("/index.html?emu=1#meal=not-base64-at-all!!");
  await ben.reload();
  await ben.click("#tab-manage");
  await expect(ben.locator("#mealRows .row-tap", { hasText: "Pad Thai" })).toBeVisible();
  await expect(ben.locator("#dialog")).toHaveCount(0);
  noErrors(ana, ben);
});
