// Warband view: groups characters by Warband Name, shows live party stats, edits HP/Honor. usage (from PALIHAN/, server on :3111): node tests/warband.mjs [base]
import { launch, waitVis } from "./lib.mjs";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, extra = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + extra}`); };
const mk = (id, name, wb, extra = {}) => ({
  id, name, folk: "Bamboofolk", warband: wb, alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 2, honor: 1,
  hp: { current: 10, max: 12 }, attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 }, disciplines: ["Beast Hunter"], techniques: [], createdAt: 1, updatedAt: 1, ...extra,
});
const chars = [
  mk("a", "Aling", { name: "Iron Owl", nature: "Wandering Mangubat", conviction: "Never leave the boat" }, { debts: [{ id: "d1", entity: "Datu", amount: 2 }, { id: "d2", entity: "Me", amount: 1, owedByMe: true }], statuses: [{ name: "Bleed", die: 3, type: "bane" }] }),
  mk("b", "Bayani", { name: "  iron   OWL " }),
  mk("c", "Cala", { name: "Solo Band", nature: "Homebrew Nature" }),
  mk("d", "Dakila", {}),
];
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${base}/warband`);
check("empty state with no characters", await waitVis(page.getByTestId("no-warbands")));
await page.evaluate((c) => localStorage.setItem("gubat-banwa:characters", JSON.stringify(c)), chars);
await page.reload();
await page.getByTestId("warband-iron owl").waitFor();
const stored = async () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters")));
check("nav has a Warband link", (await page.getByRole("link", { name: "Warband", exact: true }).count()) > 0);
check("two spellings of one name are one warband (2 members)", (await page.getByTestId("warband-iron owl").locator("[data-testid^=member-]").count()) === 2);
check("a second warband is listed", await waitVis(page.getByTestId("warband-solo band")));
check("unaffiliated characters are not in a band but are mentioned", (await page.getByTestId("member-d").count()) === 0 && (await waitVis(page.getByText(/Not in a warband: Dakila/))));
check("book nature is recognised and shows conviction", (await page.getByText("Wandering Mangubat").count()) > 0 && (await waitVis(page.getByText("Never leave the boat"))));
check("custom nature text is shown as written", (await page.getByTestId("warband-solo band").getByText(/Homebrew Nature/).count()) > 0);
await page.getByRole("button", { name: /Show nature rules/ }).click();
check("nature rules expand with book text", await waitVis(page.getByText(/Your Warband has 1 Boat/)));
const a = page.getByTestId("member-a");
check("member shows debts both ways", /owed to them 2/.test(await a.innerText()) && /they owe 1/.test(await a.innerText()));
check("member shows active statuses", await waitVis(a.getByText("Bleed d3")));
await a.getByLabel("Aling HP down").click();
check("HP stepper saves (10 -> 9)", (await stored()).find((c) => c.id === "a").hp.current === 9);
await a.getByLabel("Aling Honor up").click();
check("Honor stepper saves (1 -> 2)", (await stored()).find((c) => c.id === "a").honor === 2);
await page.getByTestId("member-b").getByLabel("Bayani HP up").click();
check("HP up saves (10 -> 11)", (await stored()).find((c) => c.id === "b").hp.current === 11);
await a.getByRole("link", { name: "Aling" }).click();
await page.waitForURL(/\/characters\/a$/);
check("member name links to the sheet", await waitVis(page.getByRole("tab", { name: "Combat" })));
console.log(`\n${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
