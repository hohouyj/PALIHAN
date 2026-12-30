// Tests PALIHAN's play-first Narrative view (NarrativeView). usage (from PALIHAN/, server on :3111): node tests/narrative.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const ch = {
  id: "n1", name: "Talker", pronouns: "they/them", player: "Sam", folk: "Bamboofolk", notes: "OLD-NOTE", items: "ITEM-X",
  culture: { name: "x", lineage: "LIN-X", socialStanding: "SS-X", subculture: "SUB-X" },
  background: { conviction: "CONV-X", conjuncture: "CONJ-X", complications: "COMP-X" },
  warband: { name: "WB-X", nature: "NAT-X" }, weapon: "Spear", armor: "Shawl, breastplate",
  alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 2, honor: 3,
  hp: { current: 10, max: 12 }, attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 },
  disciplines: ["Beast Hunter"], techniques: [], createdAt: 1, updatedAt: 1,
};
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
await page.addInitScript((c) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])); localStorage.setItem("seeded", "1"); } }, ch);
const st = () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters"))[0]);
const btn = (n) => page.getByRole("button", { name: n, exact: true });
const visLast = (t) => page.getByText(t, { exact: false }).last().isVisible().catch(() => false);
const tab2 = (n) => page.getByRole("tab", { name: n }).click();
const vis = (t) => page.getByText(t, { exact: false }).first().isVisible().catch(() => false);

await page.goto(`${base}/characters/n1`);
await page.getByRole("tab", { name: "Narrative" }).waitFor();

// --- layout & content
for (const t of ["Debts", "Spend Honor", "Downtime", "Who you are", "Session notes", "Legend & Moons"]) check(`shows ${t}`, await vis(t));
for (const t of ["CONV-X", "LIN-X", "SS-X", "SUB-X", "CONJ-X", "COMP-X", "ITEM-X", "WB-X", "NAT-X"]) check(`who-you-are shows ${t}`, await vis(t));
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
check("vitals bar stays pinned at the top while scrolled down", await page.evaluate(() => { const r = document.querySelector("div.sticky").getBoundingClientRect(); return window.scrollY > 200 && r.top >= -1 && r.top <= 2 && r.bottom > 40; }));
await page.evaluate(() => window.scrollTo(0, 0));
const bar = await page.locator("div.sticky").innerText();
check("sticky bar shows Legend arc + milestones", bar.includes("Arc 1") && bar.includes("0/5 milestones"), bar);
for (const t of ["Hit Points", "Equipped Techniques", "Violence Cast"]) check(`no combat content: ${t}`, !(await vis(t)));

// --- Honor
await page.getByLabel("Honor up").click();
check("Honor 3 -> 4", (await st()).honor === 4);
for (let i = 0; i < 6; i++) if (await page.getByLabel("Honor up").isEnabled()) await page.getByLabel("Honor up").click();
check("Honor capped at 8", (await st()).honor === 8 && await page.getByLabel("Honor up").isDisabled());
await page.getByLabel("Honor down").click();
check("Honor 8 -> 7", (await st()).honor === 7);

// --- influence table
check("Honor table shows all three costs", await vis("Honor: 1 + 1d4") && await vis("Honor: 2 + 1d4") && (await page.getByText("Honor: 1", { exact: true }).count()) === 1);
check("variable cost needs a roll first", await page.getByLabel("Spend Honor 2").isDisabled());
await page.getByLabel("Spend Honor 1").click();
check("spend fixed 1 Honor", (await st()).honor === 6);
await page.getByLabel("Roll Honor cost 3").click();
const spendTxt = await page.getByLabel("Spend Honor 3").innerText();
const cost = Number(spendTxt.match(/Spend (\d+) Honor/)?.[1]);
check("2 + 1d4 costs 3 to 6", cost >= 3 && cost <= 6, spendTxt);
await page.getByLabel("Spend Honor 3").click();
check("spending deducts the rolled amount", (await st()).honor === 6 - cost, `${(await st()).honor} vs ${6 - cost}`);
await page.getByText("When Honor changes").click();
check("Honor gain/lose lists show", await vis("Break a promise.") && await vis("Earn the favor of kings."));

// --- Debts: limit = Legend + 2 = 4
const honorStart = (await st()).honor;
await page.getByLabel("Debtor").fill("Datu Baha");
await page.getByLabel("Debtor").press("Enter");
let c = await st();
check("add a debt owed to me (Enter key)", c.debts.length === 1 && c.debts[0].entity === "Datu Baha" && !c.debts[0].owedByMe, JSON.stringify(c.debts));
for (let i = 0; i < 3; i++) await page.getByLabel("Datu Baha debt up").click();
check("debt climbs to limit 4", (await st()).debts[0].amount === 4);
await page.getByLabel("Datu Baha debt up").click();
c = await st();
check("past limit: no more Debt, lose 1 Honor", c.debts[0].amount === 4 && c.honor === honorStart - 1, JSON.stringify([c.debts, c.honor]));
check("limit note shown", (await page.getByRole("status").first().innerText()).includes("lose 1 Honor"));
await page.getByLabel("Use Datu Baha Debt").click();
c = await st();
check("Spend 1 Debt reduces it and lists the 3 options", c.debts[0].amount === 3 && (await page.getByRole("status").first().innerText()).includes("gain 1 Hit"));
await page.getByLabel("Creditor").fill("Lakan Dula");
await page.getByRole("button", { name: "Add debt I owe" }).click();
c = await st();
check("add a debt I owe", c.debts.length === 2 && c.debts[1].owedByMe === true, JSON.stringify(c.debts));
for (let i = 0; i < 3; i++) await page.getByLabel("Honor up").click(); // paying needs Honor >= 1
c = await st();
const hBefore = c.honor;
await page.getByLabel("Pay Lakan Dula with 1 Honor").click();
c = await st();
check("pay off: spend 1 Honor, debt cancelled and removed", c.honor === hBefore - 1 && c.debts.length === 1, JSON.stringify([c.honor, c.debts]));

// --- paying needs Honor
await page.getByLabel("Creditor").fill("Broke Test");
await page.getByRole("button", { name: "Add debt I owe" }).click();
while (await page.getByLabel("Honor down").isEnabled() && (await st()).honor > 0) await page.getByLabel("Honor down").click();
check("pay-off disabled at 0 Honor", await page.getByLabel("Pay Broke Test with 1 Honor").isDisabled());
await page.getByLabel("Honor up").click();
await page.getByLabel("Honor up").click();
// --- Downtime
await page.getByRole("button", { name: "Enter Downtime" }).click();
check("Enter Downtime gives 2 actions", (await st()).downtimeActions === 2);
check("lists all 10 Downtime Actions", (await page.locator("details > summary", { hasText: /^(Mingle|Town Talk|Change Discipline|Market|Hunt|Dance With Hearts and Thoughts|Retrain|Dive Into Complications|Heal Injuries|Feast)/ }).count()) === 10);
await page.locator("summary", { hasText: "Mingle" }).click();
await page.getByLabel("Do Mingle").click();
check("doing an action uses 1", (await st()).downtimeActions === 1);
await page.getByLabel("Do Mingle").click();
check("second action uses the last one", (await st()).downtimeActions === 0 && await page.getByLabel("Do Mingle").isDisabled());
await page.getByLabel("Roll Mingle").click();
const mr = await page.getByTestId("roll-Mingle").innerText();
const mv = Number(mr.match(/Rolled (\d+)/)[1]);
const expect = { 1: "fiercely hostile", 2: "wary", 3: "neutral", 4: "neutral", 5: "receptive", 6: "enthusiastic" }[mv];
check("Mingle d6 result matches the table", mv >= 1 && mv <= 6 && mr.includes(expect), mr);
await page.locator("summary", { hasText: "Feast" }).click();
await page.getByLabel("Roll Feast").click();
const fr = await page.getByTestId("roll-Feast").innerText();
const fv = Number(fr.match(/Rolled (\d+)/)[1]);
check("Feast d10 rolls 1-10 with text", fv >= 1 && fv <= 10 && fr.length > 20, fr);
await page.locator("summary", { hasText: "Heal Injuries" }).click();
await page.getByLabel("Roll Heal Injuries").click();
const hv = Number((await page.getByTestId("roll-Heal Injuries").innerText()).match(/Rolled (\d+)/)[1]);
check("Heal Injuries d6 rolls 1-6", hv >= 1 && hv <= 6);
check("rolling does not spend an action", (await st()).downtimeActions === 0);
await page.getByLabel("Downtime actions up").click();
check("manual stepper adjusts actions", (await st()).downtimeActions === 1);

// --- three separate boxes: Weapons & Armor, Inventory, Anting-Anting
const box = (t) => page.locator("section", { has: page.locator("h3", { hasText: t }) });
check("Weapons & Armor, Inventory and Anting-Anting are three separate boxes", (await box("Weapons & Armor").count()) === 1 && (await box("Inventory").count()) === 1 && (await box("Anting-Anting ·").count()) === 1);
check("Weapons & Armor box keeps the weapon and armor", (await box("Weapons & Armor").innerText()).includes("Spear") && (await box("Weapons & Armor").innerText()).includes("Shawl, breastplate"));
check("Inventory box has no Anting-Anting inside it", !(await box("Inventory").innerText()).includes("Anting"));

// --- Inventory: free-form 2-column table
check("inventory table has Item and Notes columns", (await page.getByTestId("inventory").innerText()).includes("ITEM") && (await page.getByTestId("inventory").innerText()).includes("NOTES"));
check("legacy Items text offers an import", await page.getByRole("button", { name: /Import from the Items text/ }).isVisible());
await page.getByRole("button", { name: /Import from the Items text/ }).click();
c = await st();
check("import turns each line of the old Items text into a row", c.inventory.length === 1 && c.inventory[0].item === "ITEM-X", JSON.stringify(c.inventory));
await page.getByRole("button", { name: "Add item" }).click();
await page.getByLabel("Item 2").fill("Jade amulet from Datu Baha");
await page.getByLabel("Notes 2").fill("Given for saving his son. Warm to the touch.");
await page.getByLabel("Notes 2").blur();
c = await st();
check("a new row saves item and notes (free-form text)", c.inventory.length === 2 && c.inventory[1].item === "Jade amulet from Datu Baha" && c.inventory[1].notes.startsWith("Given for saving"), JSON.stringify(c.inventory));
await page.getByRole("button", { name: "Add item" }).click();
await page.getByLabel("Item 3").fill("Sack of rice");
await page.getByLabel("Item 3").blur();
await page.getByLabel("Delete row 3").click();
check("removing a row deletes it", (await st()).inventory.length === 2);
check("no row means the import button is gone", (await page.getByRole("button", { name: /Import from the Items text/ }).count()) === 0);

// --- Anting-Anting: owned list, unique, auto-owed hint
const AA = ["Healer’s Diadem", "Healer’s Cloak", "Healer’s Sarong"];
check("Legend 2 (1 automatic): shows you are owed 1 Anting-Anting", await vis("You are owed 1 more Anting-Anting"));
check("rules check warns too", (await page.getByTestId("rules-check").evaluate((e) => e.textContent)).includes("gives 1 Anting-Anting automatically"));
await page.getByLabel("Anting-Anting to own").selectOption(AA[0]);
await page.getByRole("button", { name: "Add Anting-Anting" }).click();
check("owning one: stored, owed hint disappears", (await st()).ownedAnting.join() === AA[0] && !(await vis("You are owed")));
check("an owned one is no longer offered (unique)", (await page.getByLabel("Anting-Anting to own").locator(`option[value="${AA[0]}"]`).count()) === 0);
check("its effect text is shown", (await box("Anting-Anting ·").innerText()).includes("heal them an extra +1"));
await page.getByLabel("Anting-Anting to own").selectOption(AA[1]);
await page.getByRole("button", { name: "Add Anting-Anting" }).click();
check("more than the automatic count is allowed (from the fiction)", (await st()).ownedAnting.length === 2);

// --- Combat tab: equip only from owned
await tab2("Combat");
const opts = await page.getByLabel("Anting-Anting to equip").locator("option").allInnerTexts();
check("Combat equip list offers only the owned Anting-Anting", opts.includes(AA[0]) && opts.includes(AA[1]) && !opts.includes(AA[2]) && opts.length === 3, opts.join("|"));
await page.getByLabel("Anting-Anting to equip").selectOption(AA[0]);
await page.getByRole("button", { name: "Equip", exact: true }).click();
check("equipping an owned one works", (await st()).equippedAnting.join() === AA[0]);
await tab2("Narrative");
check("owned list marks the equipped one", (await box("Anting-Anting ·").innerText()).includes("equipped"));
await page.getByLabel(`Drop ${AA[0]}`).click();
c = await st();
check("dropping an equipped Anting-Anting also unequips it", !c.ownedAnting.includes(AA[0]) && c.equippedAnting.length === 0, JSON.stringify([c.ownedAnting, c.equippedAnting]));

// --- notes
await page.getByLabel("Session notes").fill("Ask Lakan about the raiders");
await page.getByLabel("Session notes").blur();
check("session notes saved on blur", (await st()).notes === "Ask Lakan about the raiders", (await st()).notes);

// --- persistence
await page.reload();
await page.getByRole("tab", { name: "Narrative" }).waitFor();
c = await st();
check("inventory and Anting-Anting survive reload", c.inventory.length === 2 && c.ownedAnting.length === 1 && (await page.getByLabel("Item 2").inputValue()) === "Jade amulet from Datu Baha");
check("state survives reload", c.debts.length === 2 && c.downtimeActions === 1 && c.notes.startsWith("Ask Lakan"));
check("notes box shows saved text after reload", (await page.getByLabel("Session notes").inputValue()).startsWith("Ask Lakan"));

// --- NPC warning
for (let i = 0; i < 12; i++) if (await page.getByLabel("Honor down").isEnabled()) await page.getByLabel("Honor down").click();
check("Honor below 0 shows NPC warning", await vis("a true villain"));

// --- print gets the static sheet; screen hides it
await page.emulateMedia({ media: "print" });
check("print shows the inventory table and owned Anting-Anting", await visLast("Jade amulet from Datu Baha") && await visLast("Healer’s Cloak"));
check("print shows static Narrative page", await visLast("Social Standing") && await visLast("Complications"));
check("print hides the live view", !(await btn("Enter Downtime").isVisible()));
await page.emulateMedia({ media: "screen" });

// --- phone
await page.setViewportSize({ width: 390, height: 800 });
await page.reload();
await page.getByRole("tab", { name: "Narrative" }).waitFor();
check("phone: no horizontal scroll", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), String(await page.evaluate(() => document.documentElement.scrollWidth)));
const hb = await page.getByLabel("Honor up").boundingBox();
check("phone: Honor buttons >= 44px", hb.width >= 44 && hb.height >= 44, JSON.stringify(hb));
await page.screenshot({ path: "tests/out/narrative-phone.png" });
await page.setViewportSize({ width: 1280, height: 900 });
await page.screenshot({ path: "tests/out/narrative-desktop.png", fullPage: true });

check("no page errors", errs.length === 0, errs.join("|"));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
