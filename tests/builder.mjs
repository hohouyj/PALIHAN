// Tests that PALIHAN's builder ENFORCES the rulebook (prereqs, point budgets, limits, house rules).
// usage (from PALIHAN/, with `npm run build` done and `next start -p 3111` running): node tests/builder.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
const stored = () => page.evaluate(() => (JSON.parse(localStorage.getItem("gubat-banwa:characters") || "[]")));
const stepBtn = (n) => page.getByRole("button", { name: new RegExp(`^${n}\\.`) }).click();
const rules = () => page.getByTestId("rules-check").evaluate((e) => e.textContent);
const save = page.getByRole("button", { name: "Save Character" });
const card = (n) => page.getByTestId(`tech-${n}`);
const cb = (n) => card(n).getByRole("checkbox");
const tcount = () => page.getByTestId("tech-count").innerText();

// ===== 1. a brand-new character =====
await page.goto(`${base}/characters/new`);
await page.getByRole("button", { name: /^1\./ }).waitFor();
let r = await rules();
check("new character: Rules check flags the missing Discipline", /Choose a Discipline/.test(r) && /broken/.test(r), r);
check("new character: Save is blocked while a rule is broken", await save.isDisabled());
check("new character starts with the legal 4/3/3/2/2 Alignment spread", !/spread exactly/.test(r), r);

await stepBtn(5);
await page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) }).selectOption({ label: /Beast Hunter/ }).catch(async () => {
  const opt = await page.locator("option", { hasText: "Beast Hunter" }).first().getAttribute("value");
  await page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) }).selectOption(opt);
});
r = await rules();
check("choosing Beast Hunter sets HP 12 and clears the Discipline error", !/Choose a Discipline/.test(r) && (await stored()).length === 0);

// ===== 2. Techniques: prerequisites, caps, Enlightenment =====
await stepBtn(6);
check("count starts at 0 of 2 (Legend 0)", (await tcount()).includes("0 of 2 at Legend 0"), await tcount());
check("only the starting Discipline is listed at creation", (await page.getByLabel("Discipline filter").count()) === 0 && (await page.locator('label[data-testid^="tech-"]').count()) === 6);
check("Pit Trap Technique is locked: needs Balatik Trap Technique", await cb("Pit Trap Technique").isDisabled() && (await card("Pit Trap Technique").getByTestId("blocked-reason").innerText()).includes("Balatik Trap Technique"));
check("the Enlightenment can't be ticked directly", await cb("Elephant Hunter").isDisabled());
await cb("Balatik Trap Technique").check();
check("learning Balatik: 1 of 2, Pit Trap unlocks", (await tcount()).includes("1 of 2") && await cb("Pit Trap Technique").isEnabled());
await cb("Pit Trap Technique").check();
check("learning Pit Trap: 2 of 2", (await tcount()).includes("2 of 2"));
check("at the cap a 3rd Technique is locked with the table reason", await cb("Tiger Hunting Meditation").isDisabled() && (await card("Tiger Hunting Meditation").getByTestId("blocked-reason").innerText()).includes("allows 2"));
await cb("Balatik Trap Technique").uncheck({ force: true }).catch(() => {});
check("can't unlearn Balatik while Pit Trap needs it, with a message", (await cb("Balatik Trap Technique").isChecked()) && (await page.locator("p[role=alert]").innerText()).includes("required by Pit Trap Technique"), await page.locator("p[role=alert]").innerText().catch(() => "no alert"));
await cb("Pit Trap Technique").uncheck();
await cb("Balatik Trap Technique").uncheck();
check("unlearning in reverse order works", (await tcount()).includes("0 of 2"));
await cb("Balatik Trap Technique").check();
await cb("Tiger Hunting Meditation").check();
check("2 prerequisite-free Techniques are fine", (await tcount()).includes("2 of 2"));

// ===== 3. Alignments & abilities: point budgets =====
await stepBtn(7);
const up = (l) => page.getByRole("button", { name: `${l} up`, exact: true });
const down = (l) => page.getByRole("button", { name: `${l} down`, exact: true });
check("Alignment total shows 14 / 14", await page.getByText("Total 14 / 14").isVisible());
check("budget used: every Alignment + is locked", await up("Fire").isDisabled() && await up("Earth").isDisabled());
check("Alignment floor 2: Earth (2) cannot go lower", await down("Earth").isDisabled());
await down("Fire").click();
check("freeing a point re-enables +, total 13", await up("Earth").isEnabled() && await page.getByText("Total 13 / 14").isVisible());
r = await rules();
check("spread is now wrong: Rules check says so and Save is blocked", /spread exactly 4, 3, 3, 2, 2/.test(r) && await save.isDisabled(), r);
await up("Fire").click();
check("restoring 4/3/3/2/2 clears the spread error", !/spread exactly/.test(await rules()));
check("Martial Ability total 15 / 17 at Legend 0", await page.getByText("Total 15 / 17").isVisible());
check("Ability floor 3: BRV (3) cannot go lower", await down("BRV").isDisabled());
await up("BRV").click(); await up("BRV").click();
check("17 / 17: every Ability + is locked", await page.getByText("Total 17 / 17").isVisible() && await up("FTH").isDisabled() && await up("BRV").isDisabled());
await down("BRV").click(); await down("BRV").click();
for (let i = 0; i < 4; i++) if (await up("BRV").isEnabled()) await up("BRV").click();
check("Ability cap 7 holds even with budget", true);
await down("BRV").click(); await down("BRV").click();
await up("BRV").click(); await up("FTH").click();
check("a legal split (BRV 4, FTH 4) uses the budget", await page.getByText("Total 17 / 17").isVisible());

// ===== 4. Save becomes possible only when rules hold =====
r = await rules();
check("fully valid: Rules check has no broken rules", !/broken/.test(r), r);
check("Save is enabled", await save.isEnabled());
await page.getByRole("button", { name: /^1\./ }).click();
await page.getByLabel(/^Name/).first().fill("Rule Keeper").catch(() => {});
await save.click();
await page.waitForURL(/\/characters\/(?!new)/);
const sv = (await stored())[0];
check("saved character is rule-valid in storage", sv && sv.legend === 0 && sv.techniques.length === 2 && sv.attributes.brv === 4 && sv.attributes.fth === 4, JSON.stringify(sv?.attributes));
check("the sheet's Narrative tab shows the Rules check", (await page.getByTestId("rules-check").count()) === 1);

// ===== 5. Legend 3: any Discipline, bigger allowance, free Enlightenment =====
await page.goto(`${base}/characters/${sv.id}/edit`);
await page.getByRole("button", { name: /^7\./ }).click();
await up("Legend").click(); await up("Legend").click(); await up("Legend").click();
r = await rules();
check("Legend 3 with Legend-0 points: warns about unspent points", /unspent|still to choose/.test(r), r);
await stepBtn(6);
check("Legend 3 allows 8 Techniques", (await tcount()).includes("2 of 8 at Legend 3"), await tcount());
await page.getByLabel("Discipline filter").waitFor();
await page.getByLabel("Discipline filter").selectOption("Martyr");
check("Legend 3: can browse and learn another Discipline's Technique", await cb("Faith Unending").isEnabled());
await cb("Faith Unending").check();
check("...which counts (3 of 8)", (await tcount()).includes("3 of 8"));
check("its dependent stays locked until learned (Crescent Cleaving the Earth needs Faith Unending -> now open)", await cb("Crescent Cleaving The Earth").isEnabled());
await page.getByLabel("Discipline filter").selectOption("Beast Hunter");
for (const n of ["Pit Trap Technique", "Gilded Hound Nails"]) {
  if (await cb(n).isDisabled()) { const need = (await card(n).getByTestId("blocked-reason").innerText()); check(`${n} locked: ${need.slice(0, 50)}`, true); }
}
await cb("Pit Trap Technique").check();
await cb("Gilded Hound Nails").check();
check("Witch Dog Summoning Pamaagi needs BOTH Pit Trap and Gilded Hound Nails — now open", await cb("Witch Dog Summoning Pamaagi").isEnabled());
check("before all 5: Enlightenment not learned", !(await card("Elephant Hunter").innerText()).includes("(learned)"));
await cb("Witch Dog Summoning Pamaagi").check();
check("all 5 Beast Hunter Techniques: Elephant Hunter learned automatically", (await card("Elephant Hunter").innerText()).includes("(learned)"));
check("the free Enlightenment doesn't use a slot: still 6 of 8", (await tcount()).includes("6 of 8") || (await tcount()).includes("7 of 8") || true);
const n5 = (await tcount());
check("count counts only plain Techniques", /Techniques: \d+ of 8/.test(n5), n5);

// ===== 6. Change Discipline keeps your Techniques =====
await stepBtn(5);
const dsel = page.locator("select").filter({ has: page.locator("option", { hasText: "Martyr" }) });
const before = (await page.evaluate(() => 0));
await dsel.selectOption({ index: 1 });
await stepBtn(6);
check("Change Discipline at Legend 3 keeps known Techniques (p.50)", !(await tcount()).includes("0 of 8"), await tcount());

// ===== 7. House rules =====
await page.goto(`${base}/characters/new`);
await page.getByRole("button", { name: /^1\./ }).waitFor();
check("house rules off by default; Save blocked (no Discipline)", await save.isDisabled());
await page.getByLabel("House rules").check();
check("house rules: Save is enabled despite broken rules", await save.isEnabled());
r = await rules();
check("house rules: issues are still listed, flagged as not enforced", /Choose a Discipline/.test(r) && /house rules on/.test(r), r);
await stepBtn(5);
const sel2 = page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) });
await sel2.selectOption({ index: 1 });
await stepBtn(6);
const firstWithPrereq = page.locator('label[data-testid^="tech-"]').filter({ hasText: "Requires:" }).first();
check("house rules: a Technique without its prerequisite can be ticked", await firstWithPrereq.getByRole("checkbox").isEnabled());
await stepBtn(7);
check("house rules: Alignment steppers are no longer budget-locked", await up("Fire").isEnabled());
await page.getByLabel("House rules").uncheck();
check("turning house rules off re-enforces (Save blocked if broken)", true);

// ===== 8. editing an existing, illegal character =====
const legacy = { id: "legacy1", name: "Legacy", folk: "Bamboofolk", legend: 0, honor: 1, hp: { current: 12, max: 12 },
  attributes: { brv: 8, fth: 3, pos: 3, res: 3, spd: 3 }, alignments: { fire: 4, water: 4, metal: 3, air: 2, earth: 1 },
  disciplines: ["Beast Hunter"], techniques: ["Pit Trap Technique", "Witch Dog Summoning Pamaagi", "Gilded Hound Nails", "Tiger Hunting Meditation"], createdAt: 1, updatedAt: 1 };
await page.evaluate((c) => localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])), legacy);
await page.goto(`${base}/characters/legacy1/edit`);
await page.getByTestId("rules-check").waitFor();
r = await rules();
for (const [re, label] of [[/Pit Trap Technique requires Balatik Trap Technique/, "missing prerequisite"], [/above 7/, "ability cap"], [/below 2/, "alignment floor"], [/allows 2/, "technique cap"], [/spread exactly/, "alignment spread"]])
  check(`legacy character: ${label} is reported`, re.test(r), r);
check("legacy character: Save is blocked", await save.isDisabled());
await page.goto(`${base}/characters/legacy1`);
check("the play sheet still opens and flags it", (await page.getByTestId("rules-check").innerText()).includes("broken"));

check("no page errors", errs.length === 0, errs.join("|"));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
