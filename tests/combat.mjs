// Tests PALIHAN's play-first Combat view (CombatView). usage (from PALIHAN/, server on :3111): node tests/combat.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const ch = {
  id: "c1", name: "Fighter", folk: "Bamboofolk",
  alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 2, honor: 1,
  hp: { current: 8, max: 12 }, attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 },
  disciplines: ["Beast Hunter"], techniques: ["Balatik Trap Technique"],
  equippedTechniques: ["Balatik Trap Technique"], alignmentRoles: { sword: "fire", crown: "water", mask: "metal" }, createdAt: 1, updatedAt: 1,
};
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
await page.addInitScript((c) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])); localStorage.setItem("seeded", "1"); } }, ch);
const st = () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters"))[0]);
const summary = () => page.getByTestId("cast-summary").innerText();
const btn = (n) => page.getByRole("button", { name: n, exact: true });

await page.goto(`${base}/characters/c1`);
await page.getByRole("tab", { name: "Combat" }).click();

// --- vitals
await page.getByLabel("HP down").click();
check("HP 8 -> 7", (await st()).hp.current === 7);
await page.getByLabel("Block up").click(); await page.getByLabel("Block up").click();
await page.getByLabel("Defends up").click();
await page.getByLabel("Thunderbolt up").click();
await page.getByLabel("Strike up").click();
let c = (await st()).combat;
check("Block/Defends/Thunderbolt/Strike persist", c.block === 2 && c.defends === 1 && c.thunderbolt === 1 && c.strike === 2, JSON.stringify(c));
await page.getByLabel("Block down").click(); await page.getByLabel("Block down").click();
check("Block cannot go below 0", await page.getByLabel("Block down").isDisabled());
await page.getByLabel("Strike down").click();
check("Strike cannot go below 1", await page.getByLabel("Strike down").isDisabled());
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
check("vitals bar stays pinned at the top while scrolled down", await page.evaluate(() => { const r = document.querySelector("div.sticky").getBoundingClientRect(); return window.scrollY > 200 && r.top >= -1 && r.top <= 2 && r.bottom > 40; }));
await page.evaluate(() => window.scrollTo(0, 0));

// --- Fulmination & Beats
check("actions disabled before Begin Fulmination", await btn("Use Stride").isDisabled());
await btn("Begin Fulmination").click();
check("Begin Fulmination -> 3 Beats", (await st()).combat.beats === 3);
check("Stride shows SPD squares", (await btn("Use Stride").innerText()).includes("3 squares"));
check("Surge shows heal 1/4 HP (3 of 12)", (await btn("Use Surge").innerText()).includes("heal 3"));
await btn("Use Stride").click();
check("Stride spends 1 Beat", (await st()).combat.beats === 2);
await btn("Use Deflect").click();
c = (await st()).combat;
check("Deflect spends a Beat and banks 1 Defend", c.beats === 1 && c.defends === 2, JSON.stringify(c));

// --- Violence Cast: pool, combo breaker, modifiers
check("attack #1: BRV 5 -> 5d10, hit 6+", (await summary()).includes("Roll 5d10 · Hit on 6+") && !(await summary()).includes("Combo"), await summary());
await btn("Use Inflict Violence").click();
c = (await st()).combat;
check("Inflict Violence spends a Beat and counts an attack", c.beats === 0 && c.attacks === 1, JSON.stringify(c));
check("all actions disabled at 0 Beats", await btn("Use Shove").isDisabled());
check("attack #2: -2d Combo Breaker", (await summary()).includes("Roll 3d10") && (await summary()).includes("Combo Breaker −2d"), await summary());
await page.getByLabel("Vantage").check();
check("vantage +1 die", (await summary()).includes("Roll 4d10"), await summary());
await page.getByLabel("Sharpness", { exact: true }).check();
check("Sharpness hits on 5+", (await summary()).includes("Hit on 5+"), await summary());
await page.getByLabel("Dullness", { exact: true }).check();
check("Sharpness + Dullness cancel (6+)", (await summary()).includes("Hit on 6+"), await summary());
await page.getByLabel("Sharpness", { exact: true }).uncheck();
check("Dullness alone hits on 7+", (await summary()).includes("Hit on 7+"), await summary());
await page.getByLabel("Dullness", { exact: true }).uncheck();
await page.getByLabel("Other attack dice").fill("-10");
check("Tumbaga Rule: pool never below 1", (await summary()).includes("Roll 1d10"), await summary());
await page.getByLabel("Other attack dice").fill("0");
await page.getByLabel("Attack ability").selectOption("fth");
check("FTH 3 attack uses RES for the target", (await summary()).includes("Roll 2d10") && (await page.getByText("Target RES (d8)").count()) === 1, await summary());
await page.getByLabel("Attack ability").selectOption("brv");

// --- roll
await page.getByLabel("Target defense dice").fill("4");
await btn("Roll Violence Cast").click();
const res = await page.getByTestId("cast-result").innerText();
const m = res.match(/(\d+) Hits − (\d+) Defends = (\d+) through .*?= (\d+) damage/);
check("roll shows Hits - Defends = through = damage", !!m && Math.max(0, +m[1] - +m[2]) === +m[3] && +m[3] === +m[4], res);
check("roll shows 4 attack and 4 defense dice", res.match(/Attack Teeth: ([\d ]+)/)[1].trim().split(/\s+/).length === 4 && res.match(/Defense Teeth: ([\d ]+)/)[1].trim().split(/\s+/).length === 4, res);

// --- attack type: Area gets no vantage/flanking; Melee flanking = Sharpness; cover/adjacent ranged = Dullness
await page.getByLabel("Attack type").selectOption("area");
check("Area attack: Vantage is disabled and not applied", (await page.getByLabel("Vantage").isDisabled()) && !(await summary()).includes("Roll 6d10"), await summary());
check("Area attack: no Flanking option", (await page.getByLabel(/Flanking/).count()) === 0);
await page.getByLabel("Attack type").selectOption("melee");
const hitOn = async () => +(await summary()).match(/Hit on (\d)\+/)[1];
await page.getByLabel("Vantage").uncheck();
const h0 = await hitOn();
await page.getByLabel(/Flanking/).check();
check("Melee flanking gives Sharpness (Hit on 5+)", h0 === 6 && (await hitOn()) === 5);
await page.getByLabel(/behind cover/).check();
check("Flanking + cover: Sharpness and Dullness cancel (6+)", (await hitOn()) === 6);
await page.getByLabel(/Flanking/).uncheck();
check("Cover alone gives Dullness (7+)", (await hitOn()) === 7);
await page.getByLabel(/behind cover/).uncheck();
await page.getByLabel("Attack type").selectOption("ranged");
check("Ranged: no Flanking option, but an adjacent target is Dullness (7+)", (await page.getByLabel(/Flanking/).count()) === 0 && (await (async () => { await page.getByLabel(/adjacent to you/).check(); return hitOn(); })()) === 7);
await page.getByLabel(/adjacent to you/).uncheck();
await page.getByLabel("Attack type").selectOption("melee");

// --- special cases with fixed dice (every die rolls its max: d10 = 10 = 2 Hits, d8 = 8 = a Defend)
await page.evaluate(() => { window.__r = Math.random; Math.random = () => 0.999; });
const poolN = +(await summary()).match(/Roll (\d+)d10/)[1];
const dmg = async () => { await btn("Roll Violence Cast").click(); return +(await page.getByTestId("cast-result").innerText()).match(/= (\d+) damage/)[1]; };
check("fixed dice: 2 Hits per die minus 4 Defends", (await dmg()) === Math.max(0, poolN * 2 - 4), String(poolN));
await page.getByLabel("Skewering").check();
check("Skewering discards 1 Defend (+1 damage)", (await dmg()) === Math.max(0, poolN * 2 - 3));
await page.getByLabel("Eviscerate").check();
check("target Eviscerate discards another (+1 more)", (await dmg()) === Math.max(0, poolN * 2 - 2));
await page.getByLabel("Overwhelming").check();
check("Overwhelming doubles what gets through", (await dmg()) === Math.max(0, poolN * 2 - 2) * 2);
await page.getByLabel("True Hits").fill("3");
check("True Hits add on top, uncancelled", (await dmg()) === Math.max(0, poolN * 2 - 2) * 2 + 3);
await page.getByLabel("Sunder").check();
await page.getByLabel("Target defense dice").fill("1");
check("Sunder: d8 8 still defends; 1 defend minus Skewering and Eviscerate = 0", (await dmg()) === poolN * 2 * 2 + 3);
await page.getByLabel("Conditioning").check();
check("Conditioning gives back +1 Defend", (await dmg()) === Math.max(0, poolN * 2 - 1) * 2 + 3);
await page.getByLabel("Vulnerability").check();
check("Vulnerability adds +1 Hit", (await dmg()) === Math.max(0, poolN * 2 + 1 - 1) * 2 + 3);
for (const l of ["Skewering", "Eviscerate", "Overwhelming", "Sunder", "Conditioning", "Vulnerability"]) await page.getByLabel(l).uncheck();
await page.getByLabel("True Hits").fill("0");
await page.getByLabel("Target defense dice").fill("4");
await page.evaluate(() => { Math.random = window.__r; });

await page.getByLabel("Vantage").uncheck();
// --- statuses: Up/Down applied to abilities, chips in vitals bar
await page.getByLabel("Status to gain").selectOption("BRV Down");
await page.getByRole("button", { name: "Gain (1)" }).click();
check("status chip shows in the vitals bar", await page.getByLabel("Active statuses").getByText("BRV Down · d1").isVisible());
check("BRV Down lowers effective BRV 5 -> 3", (await page.getByText("base 5").count()) === 1);
check("calc uses effective BRV 3 minus Combo Breaker 2 = 1d10", (await summary()).includes("Roll 1d10"), await summary());
await page.getByLabel("Status to gain").selectOption("Unbalance");
await page.getByRole("button", { name: "Gain (1)" }).click();
check("own Unbalance is applied to the cast automatically (first Hit discarded)", await page.getByText(/You have Unbalance: the first Hit is discarded/).isVisible());
await btn("End of Fulmination").click();
c = await st();
check("End of Fulmination: d1 status removed, Beats/attacks reset", c.statuses.length === 0 && c.combat.beats === 0 && c.combat.attacks === 0, JSON.stringify([c.statuses, c.combat]));
check("effective BRV back to 5 after status ends", (await page.getByText("base 5").count()) === 0 && (await summary()).includes("Roll 5d10"), await summary());

// --- content
for (const t of ["Equipped Techniques", "Balatik Trap Technique", "Inflict Violences", "Martial Abilities", "Alignments", "Discipline Traits"])
  check(`shows ${t}`, (await page.getByText(t, { exact: false }).count()) > 0);

// --- Sword / Crown / Mask -> Natural / Tender / Barrier (p.141)
const innate = await page.getByTestId("innate-elements").innerText();
check("Natural = Sword (Fire), Tender = Crown (Water), Barrier = Mask (Metal)", innate.includes("Natural (Sword): Fire") && innate.includes("Tender (Crown): Water") && innate.includes("Barrier (Mask): Metal"), innate);
check("states the effects: replace element / +1 Hit / +1 Defend", innate.includes("replace the Attack") && innate.includes("Vulnerability") && innate.includes("Conditioning"));
await page.evaluate(() => { const a = JSON.parse(localStorage.getItem("gubat-banwa:characters")); a[0].alignmentRoles = { sword: "air", crown: "earth", mask: "earth" }; localStorage.setItem("gubat-banwa:characters", JSON.stringify(a)); });
await page.reload(); await page.getByRole("tab", { name: "Combat" }).click();
const cancelled = await page.getByTestId("innate-elements").innerText();
check("same Crown and Mask cancel out", cancelled.includes("cancel out") && cancelled.includes("Tender (Crown): —"), cancelled);

// --- reload keeps live combat state
await btn("Begin Fulmination").click();
await page.reload();
await page.getByRole("tab", { name: "Combat" }).click();
check("Beats survive reload", (await st()).combat.beats === 3 && (await btn("Use Stride").isEnabled()));

// --- Start new Violence
page.once("dialog", (d) => d.accept());
await btn("Start new Violence").click();
c = await st();
check("new Violence: full HP, counters zero", c.hp.current === 12 && c.statuses.length === 0 && c.combat.beats === 0 && c.combat.defends === 0 && c.combat.thunderbolt === 0 && c.combat.strike === 1, JSON.stringify(c.combat));
page.once("dialog", (d) => d.dismiss());
await page.getByLabel("HP down").click();
await btn("Start new Violence").click();
check("dismissing the confirm changes nothing", (await st()).hp.current === 11);

// --- print still gets the full static sheet
await page.emulateMedia({ media: "print" });
check("print shows static Combat page", await page.getByText("Martial Abilities").last().isVisible() && await page.getByText("Techniques & Enlightenment").isVisible());
check("print hides the live view", !(await btn("Begin Fulmination").isVisible()));
await page.emulateMedia({ media: "screen" });

// --- phone viewport: no horizontal overflow, tap targets
await page.setViewportSize({ width: 390, height: 800 });
await page.reload();
await page.getByRole("tab", { name: "Combat" }).click();
check("phone: no horizontal scroll", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await page.evaluate(() => document.documentElement.scrollWidth));
const hpBtn = await page.getByLabel("HP up").boundingBox();
check("phone: HP buttons >= 44px tap target", hpBtn.width >= 44 && hpBtn.height >= 44, JSON.stringify(hpBtn));
await page.screenshot({ path: "tests/out/combat-phone.png" });
await page.setViewportSize({ width: 1280, height: 900 });
await page.screenshot({ path: "tests/out/combat-desktop.png", fullPage: true });

check("no page errors", errs.length === 0, errs.join("|"));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
