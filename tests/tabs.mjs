// Checks the Narrative/Combat split of the PALIHAN sheet. usage (from PALIHAN/, server on :3111): node tests/tabs.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}`); };
const ch = {
  id: "t1", name: "Tester", folk: "Bamboofolk", notes: "NOTE-X", items: "ITEM-X",
  warband: { name: "WB-X" }, culture: { name: "x", lineage: "LIN-X" },
  alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 2, honor: 1,
  hp: { current: 10, max: 12 }, attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 },
  disciplines: ["Beast Hunter"], techniques: ["Balatik Trap Technique"], createdAt: 1, updatedAt: 1,
};
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
await page.addInitScript((c) => localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])), ch);
await page.goto(`${base}/characters/t1`);
await page.getByRole("tab", { name: "Narrative" }).waitFor();
const vis = async (t) => page.getByText(t, { exact: false }).first().isVisible().catch(() => false);
const sel = async (n) => (await page.getByRole("tab", { name: n }).getAttribute("aria-selected")) === "true";

check("default tab is Narrative", await sel("Narrative"));
for (const t of ["LIN-X", "WB-X", "NOTE-X", "ITEM-X", "Legend & Moons"]) check(`narrative shows ${t}`, await vis(t));
for (const t of ["Martial Abilities", "Inflict Violences", "Statuses & Loadout", "Alignments"]) check(`narrative hides ${t}`, !(await vis(t)));
await page.screenshot({ path: "tests/out/tab-narrative.png", fullPage: true });

await page.getByRole("tab", { name: "Combat" }).click();
check("Combat tab selected", await sel("Combat"));
for (const t of ["Martial Abilities", "Inflict Violences", "Statuses & Loadout", "Alignments", "Balatik Trap Technique"]) check(`combat shows ${t}`, await vis(t));
for (const t of ["LIN-X", "WB-X", "NOTE-X", "ITEM-X", "Legend & Moons"]) check(`combat hides ${t}`, !(await vis(t)));
check("combat tracker has HP, no Honor/Legend/Debts boxes",
  (await page.getByLabel("HP down").count()) === 1 && (await page.getByLabel("Honor up").count()) === 0 &&
  (await page.getByText("Debts owed to you").count()) === 0);
await page.screenshot({ path: "tests/out/tab-combat.png", fullPage: true });

await page.getByRole("tab", { name: "Narrative" }).click();
check("narrative tracker has Honor, no HP", (await page.getByLabel("Honor up").count()) === 1 && (await page.getByLabel("HP down").count()) === 0);

await page.emulateMedia({ media: "print" });
for (const t of ["LIN-X", "NOTE-X", "Martial Abilities", "Inflict Violences"]) check(`print shows ${t}`, await page.getByText(t, { exact: false }).last().isVisible());
check("print hides tabs/tracker", !(await page.getByRole("tab", { name: "Combat" }).isVisible()));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
