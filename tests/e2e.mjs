// End-to-end check of the PALIHAN play trackers (Narrative + Combat views) against a running server.
// usage: node e2e.mjs http://localhost:3111
import { chromium } from "playwright";
import fs from "node:fs";

const base = process.argv[2] ?? "http://localhost:3111";
const results = [];
const waitVis = async (loc) => { await loc.waitFor({ timeout: 5000 }).catch(() => {}); return loc.isVisible(); };
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`);
};

// An OLD-schema character: no play-state fields, Honor 0, Legend 2.
const old = {
  id: "test-1", name: "Tester", folk: "Bamboofolk",
  alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 },
  legend: 2, honor: 0, hp: { current: 10, max: 12 },
  attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 },
  disciplines: ["Beast Hunter"], techniques: ["Balatik Trap Technique"],
  createdAt: 1, updatedAt: 1,
};

const browser = await chromium.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.addInitScript((c) => {
  if (!localStorage.getItem("seeded")) {
    localStorage.setItem("gubat-banwa:characters", JSON.stringify([c]));
    localStorage.setItem("seeded", "1");
  }
}, old);

const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters"))[0]);

await page.goto(`${base}/characters/test-1`);
await page.getByRole("heading", { name: "Legend & Moons" }).waitFor();
check("tracker renders for an old-format character", true);

// --- migration: Honor untouched, new fields present after first write
await page.getByLabel("Honor up").click();
let c = await stored();
check("Honor 0 -> 1 (existing value preserved, then +1)", c.honor === 1, JSON.stringify(c.honor));
check("migration added play-state fields", Array.isArray(c.debts) && Array.isArray(c.legendMarks) && c.schemaVersion === 2);

const tab = (n) => page.getByRole("tab", { name: n }).click();
// --- HP
await tab("Combat");
await page.getByLabel("HP down").click();
c = await stored();
check("HP 10 -> 9", c.hp.current === 9, String(c.hp.current));
for (let i = 0; i < 9; i++) await page.getByLabel("HP down").click();
check("Critical banner at 0 HP", await waitVis(page.getByText("Critical (0 HP)")));
check("HP down disabled at 0", await page.getByLabel("HP down").isDisabled());

// --- Honor cap
await tab("Narrative");
for (let i = 0; i < 10; i++) if (!(await page.getByLabel("Honor up").isDisabled())) await page.getByLabel("Honor up").click();
c = await stored();
check("Honor capped at 8", c.honor === 8, String(c.honor));
for (let i = 0; i < 9; i++) await page.getByLabel("Honor down").click();
check("Honor -1 shows NPC warning", await waitVis(page.getByText("a true villain").first()));
for (let i = 0; i < 10; i++) if (!(await page.getByLabel("Honor up").isDisabled())) await page.getByLabel("Honor up").click();
// settle at 1
c = await stored();
while (c.honor > 1) { await page.getByLabel("Honor down").click(); c = await stored(); }

// --- Statuses
await tab("Combat");
await page.getByLabel("Status to gain").selectOption("Bleed");
await page.getByRole("button", { name: "Gain (1)" }).click();
await page.getByRole("button", { name: "Gain (1)" }).click();
c = await stored();
check("gaining Bleed twice adds duration (d2)", c.statuses.length === 1 && c.statuses[0].die === 2, JSON.stringify(c.statuses));
await page.getByRole("button", { name: "End of Fulmination" }).click();
c = await stored();
check("End of Fulmination ticks d2 -> d1", c.statuses[0].die === 1, JSON.stringify(c.statuses));
await page.getByRole("button", { name: "End of Fulmination" }).click();
c = await stored();
check("status at d1 is removed at end of Fulmination", c.statuses.length === 0, JSON.stringify(c.statuses));
await page.getByLabel("Status to gain").selectOption("BRV Down");
await page.getByRole("button", { name: "Gain (1)" }).click();
check("expanded [Ability] Down status available", (await stored()).statuses[0]?.name === "BRV Down");

// --- Legend: milestones
await tab("Narrative");
const grow = page.getByRole("button", { name: /Your Legend Grows/ });
check("grow disabled with 0 marks", await grow.isDisabled());
const boxes = page.getByRole("checkbox").filter({ hasText: "" });
const marks = ["furthers our glory", "attained Victory", "found a truth"];
for (const m of marks) await page.getByLabel(new RegExp(m)).check();
check("grow enabled at 3 marks", await grow.isEnabled());
await grow.click();
c = await stored();
check("Legend 2 -> 3, marks cleared", c.legend === 3 && c.legendMarks.every((x) => !x), JSON.stringify([c.legend, c.legendMarks]));
check("growth note mentions new form + Anting-Anting", (await page.getByRole("status").first().innerText()).includes("Refined Form") && (await page.getByRole("status").first().innerText()).includes("Anting-Anting"));
const adv = await page.getByText("Advancement Table at Legend 3").locator("..").innerText();
check("Table at Legend 3: 8 techniques, 5 ability points", adv.includes("of 8") && adv.includes("of 5"), adv.slice(0, 200));
check("unspent ability points offered (5 - 2 spent = 3)", adv.includes("3 to spend"), adv.slice(0, 300));
await page.getByRole("button", { name: /BRV 5 \+1/ }).click();
check("spending a point raises BRV to 6", (await stored()).attributes.brv === 6);

// --- Debts: limit = Legend + 2 = 5
await page.getByLabel("Debtor").fill("Datu Baha");
await page.getByRole("button", { name: "Add debt owed to me" }).click();
for (let i = 0; i < 4; i++) await page.getByLabel("Datu Baha debt up").click();
c = await stored();
check("debt climbs to the limit of 5", c.debts[0].amount === 5, JSON.stringify(c.debts));
const honorBefore = c.honor;
await page.getByLabel("Datu Baha debt up").click();
c = await stored();
check("over the limit: debt stays 5, lose 1 Honor", c.debts[0].amount === 5 && c.honor === honorBefore - 1, JSON.stringify([c.debts, c.honor]));

// --- Moons
await page.getByLabel("Moon name").fill("The Raiders");
await page.getByLabel("Crescents").selectOption("6");
await page.getByRole("button", { name: "Add Moon" }).click();
await page.getByLabel("The Raiders fill").click();
await page.getByLabel("The Raiders fill").click();
c = await stored();
check("moon: 6 crescents, 2 filled", c.moons[0].crescents === 6 && c.moons[0].filled === 2, JSON.stringify(c.moons));

// --- Equipped techniques & Anting-Anting
await tab("Combat");
await page.getByRole("checkbox", { name: "Balatik Trap Technique" }).check();
check("technique equipped", (await stored()).equippedTechniques.includes("Balatik Trap Technique"));
await tab("Narrative");
for (const n of ["Healer’s Diadem", "Healer’s Cloak", "Healer’s Sarong"]) {
  await page.getByLabel("Anting-Anting to own").selectOption(n);
  await page.getByRole("button", { name: "Add Anting-Anting" }).click();
}
await tab("Combat");
for (const n of ["Healer’s Diadem", "Healer’s Cloak", "Healer’s Sarong"]) {
  await page.getByLabel("Anting-Anting to equip").selectOption(n);
  await page.getByRole("button", { name: "Equip", exact: true }).click();
}
c = await stored();
check("3 Anting-Anting equipped at Arc 2 (3 slots)", c.equippedAnting.length === 3, JSON.stringify(c.equippedAnting));
check("Equip disabled when slots are full", await page.getByRole("button", { name: "Equip", exact: true }).isDisabled());
check("set progress shows 3/3", await waitVis(page.getByText(/Healer’s Set \(3\/3\)/).first()));

// --- Persistence across reload
await page.reload();
await page.getByRole("heading", { name: "Legend & Moons" }).waitFor();
const after = await stored();
check("state survives reload", after.debts.length === 1 && after.moons.length === 1 && after.equippedAnting.length === 3);

// --- Backup: export, wipe, import
await page.goto(`${base}/characters`);
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export all/ }).click()]);
const path = await dl.path();
const exported = JSON.parse(fs.readFileSync(path, "utf8"));
check("export file has app tag, version and 1 character", exported.app === "gubat-banwa-palihan" && exported.schemaVersion === 2 && exported.characters.length === 1);
await page.evaluate(() => localStorage.setItem("gubat-banwa:characters", "[]"));
await page.reload();
await page.locator('input[type=file]').setInputFiles(path);
await page.getByText(/Imported: 1 added/).waitFor();
check("import (merge) restores the character", (await stored()).name === "Tester");
await page.locator('input[type=file]').setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{nope") });
await page.getByText("not valid JSON").waitFor({ timeout: 5000 }).catch(() => {});
check("bad file gives a readable error", await waitVis(page.getByText("not valid JSON")));
await page.locator('input[type=file]').setInputFiles({ name: "wrong.json", mimeType: "application/json", buffer: Buffer.from('{"characters":[{"id":1}]}') });
await page.getByText(/malformed/).waitFor({ timeout: 5000 }).catch(() => {});
check("malformed character rejected", await waitVis(page.getByText(/malformed/)));
check("bad imports did not change data", (await stored()).name === "Tester");

// --- Compendium pages
await page.goto(`${base}/statuses`);
check("statuses page lists Unbalance", await waitVis(page.getByText("Unbalance").first()));
await page.goto(`${base}/anting-anting`);
await page.getByPlaceholder(/Search name/).fill("Pestilent");
check("anting-anting search finds Pestilent Knife", await waitVis(page.getByText("Pestilent Knife")));

check("no console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
