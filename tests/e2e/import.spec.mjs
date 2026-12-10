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
  // 9 lines on the page; the second "olive oil" is the same ingredient.
  expect(await values(ana)).toEqual([
    "Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Cilantro", "Sour cream", "Juice of 2 limes"
  ]);
  await expect(ana.locator("#importCount")).toHaveText("8 ingredients");

  // Fix one guess by hand, drop one, then save.
  await ana.fill('[data-impi="5"]', "Fresh cilantro");
  await ana.click('[data-impx="7"]');
  await expect(rows(ana)).toHaveCount(7);
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator("#mealRows .row-tap", { hasText: "Street Tacos & Lime Crema" })).toBeVisible();
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/street-tacos-and-lime-crema`)).fields.ingredients))
    .toEqual(["Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Fresh cilantro", "Sour cream"]);

  // The same recipe again adds what is new to the meal rather than a twin.
  await importFrom(ana, `${SITE}/tacos`);
  await ana.click("#importSave");
  await expect(ana.locator("#dialog")).toHaveCount(0);
  await expect(ana.locator("#mealRows .row-tap", { hasText: "Street Tacos" })).toHaveCount(1);
  await expect.poll(async () => listValues((await stored(`households/${hid}/meals/street-tacos-and-lime-crema`)).fields.ingredients))
    .toEqual(["Skirt steak", "Olive oil", "Ground cumin", "Corn tortillas", "White onion", "Fresh cilantro", "Sour cream", "Cilantro", "Juice of 2 limes"]);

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
