// Plays a character from Legend 0 to 8 (and past 8) through the real UI and checks every step
// against the rulebook's Advancement Table (p.193, verified against the rendered page) and p.48.
// usage (from PALIHAN/, with `npm run build` done and `next start -p 3111` running): node tests/legend.mjs [base]
import { chromium } from "playwright";
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };

// p.193
const TABLE = [
  [0, 1, 2, 2, 2], [1, 1, 4, 3, 2], [2, 1, 6, 4, 2],
  [3, 2, 8, 5, 3], [4, 2, 10, 6, 3], [5, 2, 12, 7, 3],
  [6, 3, 14, 8, 4], [7, 3, 16, 9, 4], [8, 3, 18, 10, 4],
].map(([legend, arc, techniques, mp, slots]) => ({ legend, arc, techniques, mp, slots }));

const techData = JSON.parse(fs.readFileSync("data/techniques.json", "utf8"));
const techList = Array.isArray(techData) ? techData : Object.values(techData).flat();
const enlNames = techList.filter((t) => t.isEnlightenment).map((t) => t.name);
// A prerequisite-valid learning order: Beast Hunter first (the starting Discipline), then the others.
// (The book's Prereq lines use "Deathly Clinch" / "Balatik Trap" for Death Clinch / Balatik Trap Technique.)
const ALIAS = { "deathly clinch": "death clinch", "balatik trap": "balatik trap technique" };
const nm = (x) => { const k = x.toLowerCase().replace(/[’‘]/g, "'"); return ALIAS[k] ?? k; };
const discOrder = ["beast hunter", ...[...new Set(techList.map((t) => t.disciplineName.toLowerCase()))].filter((d) => d !== "beast hunter")];
const SEQ = [];
for (const d of discOrder) {
  const own = techList.filter((t) => t.disciplineName.toLowerCase() === d && !t.isEnlightenment);
  const got = [];
  for (let pass = 0; got.length < own.length && pass < 10; pass++)
    for (const t of own) if (!got.includes(t) && t.prereqNames.every((p) => got.some((g) => nm(g.name) === nm(p)))) got.push(t);
  SEQ.push(...got.map((t) => t.name));
}
const discOf = (n) => techList.find((t) => t.name === n).disciplineName.toLowerCase();
const earnedEnl = (n) => discOrder.filter((d) => techList.filter((t) => t.disciplineName.toLowerCase() === d && !t.isEnlightenment).every((t) => SEQ.slice(0, n).includes(t.name)))
  .map((d) => techList.find((t) => t.disciplineName.toLowerCase() === d && t.isEnlightenment).name);
const antingNames = JSON.parse(fs.readFileSync("data/antingAnting.json", "utf8")).antingAnting.map((a) => a.name);
// Enlightenments are free and learned automatically (p.194), so only plain Techniques are stored/counted.
const techs = (n) => SEQ.slice(0, n);
const enl = enlNames; const plain = SEQ;

const ABS = ["brv", "fth", "pos", "res", "spd"];
const ELS = ["fire", "water", "metal", "air", "earth"];
const ab = { brv: 5, fth: 3, pos: 3, res: 3, spd: 3 }; // 15 base + the 2 creation points
const al = { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }; // 4/3/3/2/2
const ch = {
  id: "l0", name: "Rising Star", folk: "Bamboofolk", legend: 0, honor: 1, hp: { current: 12, max: 12 },
  attributes: { ...ab }, alignments: { ...al }, alignmentRoles: { sword: "fire", crown: "water", mask: "metal" }, disciplines: ["Beast Hunter"], techniques: techs(2),
  createdAt: 1, updatedAt: 1,
};

const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
await page.addInitScript((c) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])); localStorage.setItem("seeded", "1"); } }, ch);
const st = () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters"))[0]);
const patch = (p) => page.evaluate((p) => { const a = JSON.parse(localStorage.getItem("gubat-banwa:characters")); a[0] = { ...a[0], ...p }; localStorage.setItem("gubat-banwa:characters", JSON.stringify(a)); }, p);
const open = async () => { await page.goto(`${base}/characters/l0`); await page.getByRole("tab", { name: "Narrative" }).waitFor(); };
const tab = (n) => page.getByRole("tab", { name: n }).click();
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cbx = (n) => page.getByRole("checkbox", { name: new RegExp(`^${esc(n)}( Enlightenment)?$`) });
const adv = async (L) => page.getByText(`Advancement Table at Legend ${L}`).locator("..").innerText();

await open();
for (const row of TABLE) {
  const L = row.legend, tag = `L${L}`;
  if (L > 0) { /* arrived via growth below */ }

  // ---- state shown at this Legend
  let s = await st();
  check(`${tag}: Legend ${L} in the pinned bar, Arc ${row.arc}`, (await page.locator("div.sticky").innerText()).includes(`Arc ${row.arc}`) && s.legend === L);
  check(`${tag}: Debt limit is Legend + 2 = ${L + 2}`, (await page.getByText("Legend + 2 =").first().innerText()).includes(`= ${L + 2}`));
  let a = await adv(L);
  check(`${tag}: table says ${row.mp} ability points, ${row.slots} Anting slots`, a.includes(`of ${row.mp}`) && a.includes(`Anting-Anting slots: ${row.slots}`), a);
  check(`${tag}: Techniques allowed ${row.techniques}`, a.includes(`Techniques: ${s.techniques.length} of ${row.techniques}`), a);

  // ---- spend ability + alignment points
  const abSpent = Object.values(ab).reduce((x, y) => x + y, 0) - 15;
  const abUnspent = row.mp - abSpent;
  const alUnspent = 14 + L - Object.values(al).reduce((x, y) => x + y, 0);
  check(`${tag}: ${abUnspent} ability point(s) to spend`, abUnspent === 0 ? !a.includes("to spend") || !/\d+ to spend[\s\S]*Alignment/.test(a) : a.includes(`${abUnspent} to spend`), a);
  check(`${tag}: ${alUnspent} alignment point(s) to spend`, alUnspent === 0 ? !/Alignment points[^\n]*to spend/.test(a) : a.includes(`${alUnspent} to spend`), a);
  if (abUnspent > 0) {
    const capped = ABS.filter((k) => ab[k] >= 7);
    for (const k of capped) check(`${tag}: ${k.toUpperCase()} is at the cap of 7, its +1 is disabled`, await page.getByRole("button", { name: `${k.toUpperCase()} 7 +1`, exact: true }).isDisabled());
  }
  for (let i = 0; i < abUnspent; i++) {
    const k = ABS.find((x) => ab[x] < 7);
    await page.getByRole("button", { name: `${k.toUpperCase()} ${ab[k]} +1`, exact: true }).click();
    ab[k]++;
  }
  if (alUnspent > 0) {
    for (const k of ELS.filter((x) => al[x] >= 7)) check(`${tag}: ${k} is at the cap of 7, its +1 is disabled`, await page.getByRole("button", { name: `${k[0].toUpperCase() + k.slice(1)} 7 +1`, exact: true }).isDisabled());
  }
  for (let i = 0; i < alUnspent; i++) {
    const k = ELS.find((x) => al[x] < 7);
    await page.getByRole("button", { name: `${k[0].toUpperCase() + k.slice(1)} ${al[k]} +1`, exact: true }).click();
    al[k]++;
  }
  s = await st();
  check(`${tag}: Martial Abilities now ${JSON.stringify(ab)}`, ABS.every((k) => s.attributes[k] === ab[k]), JSON.stringify(s.attributes));
  check(`${tag}: Alignments now ${JSON.stringify(al)}`, ELS.every((k) => s.alignments[k] === al[k]), JSON.stringify(s.alignments));
  check(`${tag}: totals = table (abilities ${15 + row.mp}, alignments ${14 + L})`,
    Object.values(s.attributes).reduce((x, y) => x + y, 0) === 15 + row.mp && Object.values(s.alignments).reduce((x, y) => x + y, 0) === 14 + L);
  a = await adv(L);
  check(`${tag}: nothing left to spend`, !/to spend/.test(a), a);

  // ---- Techniques: after growth the table asks for 2 more; seed them (the builder does this) and re-check
  if (L > 0) check(`${tag}: prompts "pick 2 more" Techniques`, a.includes("pick 2 more"), a);
  await patch({ techniques: techs(row.techniques) });
  await open();
  a = await adv(L);
  check(`${tag}: ${row.techniques} Techniques known, no prompt`, a.includes(`Techniques: ${row.techniques} of ${row.techniques}`) && !a.includes("pick") && !a.includes("over the table"), a);

  s = await st();
  check(`${tag}: stored Techniques are plain only (Enlightenments are free)`, s.techniques.every((t) => !enl.includes(t)) && s.techniques.length === row.techniques);
  const rc = await page.getByTestId("rules-check").locator("summary").innerText();
  check(`${tag}: Rules check reports no broken rules`, !rc.includes("broken"), rc);
  const rcList = await page.getByTestId("rules-check").innerText();
  check(`${tag}: Rules check lists every point as spent`, !/unspent|still to choose/.test(rcList), rcList);

  // ---- Anting-Anting slots (Combat tab)
  await tab("Combat");
  for (const e of earnedEnl(row.techniques)) check(`${tag}: Enlightenment ${e} was learned automatically`, (await cbx(e).count()) === 1);
  for (const e of enlNames.filter((x) => !earnedEnl(row.techniques).includes(x))) if ((await cbx(e).count()) !== 0) check(`${tag}: unearned Enlightenment ${e} must not be offered`, false);
  check(`${tag}: only earned Enlightenments are offered`, true);
  check(`${tag}: ${row.slots} Anting-Anting slots in the loadout`, (await page.getByText(/Anting-Anting \d+\/\d+ slots/).first().innerText()).includes(`/${row.slots} slots`));
  // Anting-Anting must be owned before it can be equipped (p.312): add them on the Narrative tab
  await tab("Narrative");
  s = await st();
  for (let i = (s.ownedAnting ?? []).length; i < row.slots; i++) {
    await page.getByLabel("Anting-Anting to own").selectOption(antingNames[i]);
    await page.getByRole("button", { name: "Add Anting-Anting" }).click();
  }
  await tab("Combat");
  s = await st();
  let have = (s.equippedAnting ?? []).length;
  while (have < row.slots) {
    await page.getByLabel("Anting-Anting to equip").selectOption(antingNames[have]);
    await page.getByRole("button", { name: "Equip", exact: true }).click();
    have++;
  }
  s = await st();
  check(`${tag}: ${row.slots} Anting-Anting equipped, no more allowed`, s.equippedAnting.length === row.slots && await page.getByRole("button", { name: "Equip", exact: true }).isDisabled(), JSON.stringify(s.equippedAnting));
  if (L === 8) {
    // equip limit: 10 plain + 1 Enlightenment
    for (const n of s.techniques.filter((t) => !enl.includes(t))) { const cb = cbx(n); if (await cb.isEnabled()) await cb.check(); }
    const earned8 = earnedEnl(18);
    await cbx(earned8[0]).check();
    s = await st();
    const eq = s.equippedTechniques;
    check("L8: 10 Techniques + 1 Enlightenment equipped (max)", eq.length === 11 && eq.filter((t) => enl.includes(t)).length === 1, String(eq.length));
    check(`L8: ${earned8.length} Enlightenments earned, only one can be equipped`, earned8.length >= 2 && await cbx(earned8[1]).isDisabled(), earned8.join());
    const rest = s.techniques.filter((t) => !eq.includes(t));
    check("L8: the 11th plain Technique cannot be equipped", rest.length > 0 && await cbx(rest[0]).isDisabled());
  }
  await tab("Narrative");

  if (L === 8) break;

  // ---- grow: milestones 0..5 -> need 3 (p.48)
  const boxes = page.getByRole("checkbox");
  const marks = page.locator("li", { hasText: "We have" }).getByRole("checkbox");
  await marks.nth(0).check(); await marks.nth(1).check();
  const grow = page.getByRole("button", { name: /Your Legend Grows/ });
  check(`${tag}: 2 milestones are not enough to grow`, await grow.isDisabled() && (await grow.innerText()).includes("(2/3)"));
  s = await st();
  check(`${tag}: 1-2 marks are kept (p.48)`, s.legendMarks.filter(Boolean).length === 2);
  await marks.nth(4).check();
  check(`${tag}: 3 milestones enable Your Legend Grows`, await grow.isEnabled());
  await grow.click();
  s = await st();
  const nl = L + 1;
  check(`${tag}: Legend grows ${L} -> ${nl}, marks cleared`, s.legend === nl && s.legendMarks.every((x) => !x), JSON.stringify([s.legend, s.legendMarks]));
  const note = await page.getByRole("status").first().innerText();
  check(`${tag}: growth note lists 2 Techniques, +1 Alignment, +1 Martial Ability`, note.includes(`Legend ${nl}`) && note.includes("2 new Techniques") && note.includes("+1 Alignment") && note.includes("+1 Martial Ability"), note);
  check(`${tag}: new form announced only at Legend 3 and 6`, [3, 6].includes(nl) ? note.includes("new form") : !note.includes("new form"), note);
  check(`${tag}: Anting-Anting granted only at Legend 1, 3, 5, 7`, [1, 3, 5, 7].includes(nl) ? note.includes("Anting-Anting") : !note.includes("Anting-Anting"), note);
  await page.reload(); await page.getByRole("tab", { name: "Narrative" }).waitFor();
}

// ---- past Legend 8: no more Legend, each growth is a Technique
let s = await st();
check("L8: Legend stays 8, button offers a Technique instead", s.legend === 8 && (await page.getByRole("button", { name: /Grow \(gain a Technique\)/ }).count()) === 1);
for (let g = 1; g <= 2; g++) {
  const marks = page.locator("li", { hasText: "We have" }).getByRole("checkbox");
  for (const i of [0, 1, 2]) await marks.nth(i).check();
  await page.getByRole("button", { name: /Grow \(gain a Technique\)/ }).click();
  s = await st();
  check(`past 8, growth #${g}: Legend stays 8, extraGrowths ${g}, marks cleared`, s.legend === 8 && s.extraGrowths === g && s.legendMarks.every((x) => !x), JSON.stringify([s.legend, s.extraGrowths]));
  check(`past 8, growth #${g}: table allows ${18 + g} Techniques`, (await adv(8)).includes(`Techniques: 18 of ${18 + g}`) && (await adv(8)).includes("pick"), await adv(8));
}
check("past 8: ability and alignment points do not increase", !/to spend/.test(await adv(8)));
await patch({ techniques: techs(20) });
await open();
check("past 8: 20 Techniques known matches the table", (await adv(8)).includes("Techniques: 20 of 20"), await adv(8));
await patch({ techniques: techs(21) });
await open();
check("over the table is flagged", (await adv(8)).includes("over the table"), await adv(8));

check("no page errors", errs.length === 0, errs.join("|"));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
