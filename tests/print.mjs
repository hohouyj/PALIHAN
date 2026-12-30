// Print layout: the printed sheet is two 3-column pages (Narrative, Combat) at A4 width. usage (from PALIHAN/, server on :3111): node tests/print.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 794, height: 1123 } })).newPage();
await page.addInitScript(() => localStorage.setItem("gubat-banwa:characters", JSON.stringify([{
  id: "p1", name: "Print Test", folk: "Bamboofolk", alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 4, honor: 3,
  hp: { current: 12, max: 12 }, attributes: { brv: 5, fth: 4, pos: 4, res: 4, spd: 3 }, disciplines: ["Beast Hunter"],
  techniques: ["Balatik Trap Technique", "Pit Trap Technique"], weapon: "bows", armor: "Shawls, lamellar",
  inventory: [{ id: "i1", item: "Rope-X", notes: "30 ft" }], ownedAnting: ["Pestilent Knife"], equippedAnting: ["Pestilent Knife"],
  warband: { name: "Iron Owl" }, createdAt: 1, updatedAt: 1 }])));
await page.goto(`${base}/characters/p1`);
await page.getByRole("tab", { name: "Combat" }).waitFor();
await page.emulateMedia({ media: "print" });
const grids = await page.evaluate(() => [...document.querySelectorAll(".print-page")].map((e) => ({ cols: getComputedStyle(e).gridTemplateColumns.split(" ").length, shown: getComputedStyle(e).display })));
check("two print pages", grids.length === 2, JSON.stringify(grids));
check("both print pages use 3 columns at A4 width", grids.every((g) => g.cols === 3 && g.shown === "grid"), JSON.stringify(grids));
const text = await page.locator(".print-page").allInnerTexts();
check("print shows inventory rows", /Rope-X/.test(text[0]) && /30 ft/.test(text[0]));
check("print shows owned Anting-Anting", /Pestilent Knife/.test(text.join(" ")));
check("print shows weapon, armor, warband", /bows/.test(text[1]) && /lamellar/.test(text[1]) && /Iron Owl/.test(text[0]));
check("on-screen tabs are hidden when printing", (await page.getByRole("tab", { name: "Combat" }).isVisible()) === false);
console.log(`${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
