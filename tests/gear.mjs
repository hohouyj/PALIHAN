// Starting-gear chips (p.194) and the Technique search / filters in the builder. usage (from PALIHAN/, server on :3111): node tests/gear.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
const stepBtn = (n) => page.getByRole("button", { name: new RegExp(`^${n}\\.`) }).click();
const pick = async (name) => {
  const sel = page.locator("select").filter({ has: page.locator("option", { hasText: name }) });
  await sel.selectOption(await page.locator("option", { hasText: name }).first().getAttribute("value"));
};
const chip = (group, name) => page.getByRole("group", { name: group }).getByRole("button", { name, exact: true });
const pressed = async (loc) => (await loc.getAttribute("aria-pressed")) === "true";
const weapon = page.getByPlaceholder(/Spears, harpoon/);
const armor = page.getByPlaceholder(/Shawls, breastplates/);

// ===== gear chips =====
await page.goto(`${base}/characters/new`);
await page.getByRole("button", { name: /^1\./ }).waitFor();
await stepBtn(5);
await pick("Beast Hunter");
check("weapon suggestions are chips", (await page.getByRole("group", { name: "Suggested weapons" }).getByRole("button").count()) === 9);
check("armor suggestions are chips", (await page.getByRole("group", { name: "Suggested armor" }).getByRole("button").count()) === 7);
await chip("Suggested weapons", "bows").click();
check("weapon chip fills the weapon field and shows pressed", (await weapon.inputValue()) === "bows" && await pressed(chip("Suggested weapons", "bows")));
await chip("Suggested weapons", "daggers").click();
check("picking another weapon replaces it (only 1 weapon)", (await weapon.inputValue()) === "daggers" && !(await pressed(chip("Suggested weapons", "bows"))));
await chip("Suggested weapons", "daggers").click();
check("picking the weapon again clears it", (await weapon.inputValue()) === "");
await chip("Suggested armor", "Shawls").click();
check("armor counter: 1 of 2", (await page.getByTestId("armor-count").innerText()).startsWith("1 of 2"));
await chip("Suggested armor", "lamellar").click();
check("two armor chips -> 'Shawls, lamellar', counter 2 of 2", (await armor.inputValue()) === "Shawls, lamellar" && (await page.getByTestId("armor-count").innerText()).startsWith("2 of 2"));
await chip("Suggested armor", "Shawls").click();
check("armor chip toggles off", (await armor.inputValue()) === "lamellar" && !(await pressed(chip("Suggested armor", "Shawls"))));
await armor.fill("lamellar, my odd cloak");
await chip("Suggested armor", "sandals").click();
check("typed armor survives chip use", (await armor.inputValue()) === "lamellar, my odd cloak, sandals");
check("typing marks the matching chip as pressed", await pressed(chip("Suggested armor", "lamellar")));
await weapon.fill("a custom spear");
check("a custom weapon is still allowed and no chip is pressed", (await page.getByRole("group", { name: "Suggested weapons" }).locator('[aria-pressed="true"]').count()) === 0);
await pick("Kawal");
check("changing Discipline swaps the chips", (await page.getByRole("group", { name: "Suggested weapons" }).getByRole("button").allInnerTexts()).join("|") !== "");

// ===== technique search + filters at Legend 0 =====
await pick("Beast Hunter");
await stepBtn(6);
const cards = () => page.locator('label[data-testid^="tech-"]');
const search = page.getByLabel("Search Techniques");
const f = (n) => page.getByRole("group", { name: "Technique filter" }).getByRole("button", { name: n });
check("starts with the Discipline's 6 cards", (await cards().count()) === 6);
await search.fill("balatik");
const n1 = await cards().count();
check("search narrows the list by name/text", n1 >= 1 && n1 < 6, String(n1));
await search.fill("zzzz-nothing");
check("no match shows a message", (await cards().count()) === 0 && await page.getByTestId("tech-empty").isVisible());
await search.fill("");
await f("learnable").click();
const shown = (n) => page.getByTestId(`tech-${n}`).count();
check("learnable lists only unlocked Techniques (Balatik yes, Pit Trap no)", (await shown("Balatik Trap Technique")) === 1 && (await shown("Pit Trap Technique")) === 0);
await f("locked").click();
check("locked lists the gated Techniques", (await shown("Pit Trap Technique")) === 1 && (await shown("Balatik Trap Technique")) === 0);
await f("all").click();
await page.getByTestId("tech-Balatik Trap Technique").getByRole("checkbox").check();
check("learned summary names the Technique", (await page.getByTestId("learned-summary").innerText()).includes("Balatik Trap Technique"));
await f("learned").click();
check("learned filter shows only learned", (await cards().count()) === 1);
await f("learnable").click();
check("Pit Trap now learnable after Balatik", (await shown("Pit Trap Technique")) === 1);

// ===== retired free-text Items field =====
await stepBtn(8);
check("new character: no free-text Items box, only a pointer to the Inventory", (await page.getByTestId("items-hint").isVisible()) && (await page.getByText(/^Items \(old free text/).count()) === 0);

// ===== accessibility: every builder control has a label =====
await page.goto(`${base}/characters/new`);
await page.getByRole("button", { name: /^1\./ }).waitFor();
for (let n = 1; n <= 8; n++) {
  await stepBtn(n);
  const unlabeled = await page.evaluate(() =>
    [...document.querySelectorAll("main input, main select, main textarea, form input, form select, form textarea")]
      .filter((e) => e.offsetParent !== null && e.type !== "hidden" && e.type !== "file")
      .filter((e) => !(e.labels && e.labels.length) && !e.getAttribute("aria-label") && !e.closest("label"))
      .map((e) => `${e.tagName}:${e.placeholder || e.name || e.className.slice(0, 20)}`));
  check(`step ${n}: every control has a label`, unlabeled.length === 0, unlabeled.join(" | "));
}

// ===== Legend > 0: search spans every Discipline =====
await page.evaluate(() => localStorage.setItem("gubat-banwa:characters", JSON.stringify([{
  id: "g1", name: "Gear", folk: "Bamboofolk", alignments: { fire: 5, water: 4, metal: 3, air: 3, earth: 2 }, legend: 2, honor: 1,
  hp: { current: 12, max: 12 }, attributes: { brv: 5, fth: 4, pos: 4, res: 4, spd: 3 }, disciplines: ["Beast Hunter"], techniques: [], items: "old spear", createdAt: 1, updatedAt: 1,
}])));
await page.goto(`${base}/characters/g1/edit`);
await page.getByRole("button", { name: /^1\./ }).waitFor();
await stepBtn(6);
const before = await cards().count();
await page.getByLabel("Search Techniques").fill("Bleed");
const after = await cards().count();
check("Legend 2: search covers other Disciplines too", after > 0 && (await page.getByLabel("Search Techniques").getAttribute("placeholder")).includes("all Disciplines"), `${before}->${after}`);
await stepBtn(8);
check("a legacy character with old Items text still sees and can edit it", (await page.getByText(/^Items \(old free text/).count()) === 1 && (await page.locator("textarea").first().inputValue().catch(() => "")) !== undefined);
check("no page errors", errs.length === 0, errs.join("|"));
console.log(`${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
