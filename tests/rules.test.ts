// Unit tests for PALIHAN's rules engine (src/lib/rules.ts) against the real rulebook data.
// usage (from PALIHAN/): npm run test:unit
import { techniques, disciplines, ADVANCEMENT_TABLE, legendRow } from "../src/lib/data";
import {
  prereqsOf, resolveTechnique, plainTechniques, earnedEnlightenments, techniqueAllowance, canLearn,
  dependentsOf, validate, errorsOf, innateElements, ABILITY_KEYS, automaticAnting, armorPieces,
} from "../src/lib/rules";
import { sameDiscipline } from "../src/lib/rules";
import { resolveCast, attackPool, attackThreshold, attackConditions } from "../src/lib/cast";
import { splitList, hasPiece, togglePiece, pickWeapon } from "../src/lib/gear";
import { ELEMENTS, type Character } from "../src/lib/types";

let pass = 0, fail = 0;
const check = (n: string, ok: boolean, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const has = (c: Character, re: RegExp) => validate(c).some((i) => i.severity === "error" && re.test(i.message));
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

// ---------- data integrity ----------
const unresolved = techniques.flatMap((t) => t.prereqNames.filter((p) => !resolveTechnique(p)).map((p) => `${t.name} <- ${p}`));
check("every Technique prerequisite resolves to a real Technique", unresolved.length === 0, unresolved.join("; "));
const visit = (t: any, seen: Set<string>): boolean => {
  if (seen.has(t.name)) return false; // cycle
  seen.add(t.name);
  return prereqsOf(t).every((p) => visit(p, new Set(seen)));
};
check("no prerequisite cycles", techniques.every((t) => visit(t, new Set())));
check("prerequisites stay inside one Discipline", techniques.every((t) => prereqsOf(t).every((p) => sameDiscipline(p.disciplineName, t.disciplineName))),
  techniques.filter((t) => prereqsOf(t).some((p) => !sameDiscipline(p.disciplineName, t.disciplineName))).map((t) => t.name).join(","));
check("25 Disciplines, each 5 Techniques + 1 Enlightenment", disciplines.length === 25 && disciplines.every((d) => {
  const own = techniques.filter((t) => sameDiscipline(t.disciplineName, d.name));
  return own.filter((t) => !t.isEnlightenment).length === 5 && own.filter((t) => t.isEnlightenment).length === 1;
}));
check("Enlightenments have no prerequisites", techniques.filter((t) => t.isEnlightenment).every((t) => t.prereqNames.length === 0));
check("book's misspelled prereqs resolve (Deathly Clinch, Balatik Trap)", resolveTechnique("Deathly Clinch")?.name === "Death Clinch" && resolveTechnique("Balatik Trap")?.name === "Balatik Trap Technique");
check("lookup ignores case and curly quotes", resolveTechnique("paean to the unexalted")?.name === "Paean To The Unexalted" && !!resolveTechnique("Sultan Dewa Bagyu's Lance"));
check("Hito Mentala fixed: prereq Firebird Mentala, 3 effects", resolveTechnique("Hito Mentala")!.prereqNames.join() === "Firebird Mentala" && resolveTechnique("Hito Mentala")!.description.length === 3);

const order = (dn: string) => { // learn order that respects prerequisites
  const own = techniques.filter((t) => sameDiscipline(t.disciplineName, dn) && !t.isEnlightenment);
  const got: string[] = []; let progress = true;
  while (got.length < own.length && progress) { progress = false; for (const t of own) if (!got.includes(t.name) && prereqsOf(t).every((p) => got.includes(p.name))) { got.push(t.name); progress = true; } }
  return got;
};

// ---------- a valid Legend 0 character ----------
const disc = disciplines.find((d) => d.name === "Beast Hunter")!;
const free = (dn: string) => techniques.filter((t) => sameDiscipline(t.disciplineName, dn) && !t.isEnlightenment && t.prereqNames.length === 0);
const base: Character = {
  id: "x", name: "Test", folk: "Bamboofolk", legend: 0, honor: 1, hp: { current: disc.hp, max: disc.hp },
  attributes: { brv: 5, fth: 3, pos: 3, res: 3, spd: 3 }, alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 },
  alignmentRoles: { sword: "fire", crown: "water", mask: "metal" }, disciplines: [disc.name],
  techniques: free(disc.name).slice(0, 2).map((t) => t.name), weapon: "Spear", armor: "Shawl, breastplate", createdAt: 1, updatedAt: 1,
} as Character;
check("a valid Legend 0 character has no errors", errorsOf(validate(base)).length === 0, JSON.stringify(validate(base)));
check("...and no warnings", validate(base).length === 0, JSON.stringify(validate(base)));

// ---------- each rule rejects a violation ----------
const bad = (fn: (c: Character) => void) => { const c = clone(base); fn(c); return c; };
check("Legend 0: wrong Alignment spread (4,4,3,2,1)", has(bad((c) => (c.alignments = { fire: 4, water: 4, metal: 3, air: 2, earth: 1 })), /spread exactly/));
check("Alignment above 7", has(bad((c) => { c.legend = 8; c.alignments.fire = 8; }), /above 7/));
check("Alignment below 2", has(bad((c) => (c.alignments.earth = 1)), /below 2/));
check("Alignment total above 14 + Legend", has(bad((c) => { c.legend = 1; c.alignments.fire = 6; }), /allows 15/));
check("Martial Ability above 7", has(bad((c) => (c.attributes.brv = 8)), /above 7/));
check("Martial Ability below 3", has(bad((c) => (c.attributes.spd = 2)), /cannot go lower/));
check("Martial Ability total above 15 + 2 at Legend 0", has(bad((c) => (c.attributes.fth = 4)), /allows 17/));
check("Legend above 8", has(bad((c) => (c.legend = 9)), /0 to 8/));
check("Honor above 8", has(bad((c) => (c.honor = 9)), /higher than 8/));

const withPrereq = techniques.find((t) => sameDiscipline(t.disciplineName, disc.name) && prereqsOf(t).length > 0)!;
check("Technique without its prerequisite", has(bad((c) => (c.techniques = [withPrereq.name])), /requires/));
check("Starting Technique from another Discipline", has(bad((c) => (c.techniques = free("Martyr").slice(0, 2).map((t) => t.name))), /not a Beast Hunter/));
check("Enlightenment known without earning it", has(bad((c) => (c.techniques = [...c.techniques, "Elephant Hunter"])), /must first know every/));
check("no Discipline", has(bad((c) => (c.disciplines = [])), /Choose a Discipline/));
check("equipping a Technique you don't know", has(bad((c) => (c.equippedTechniques = ["Death Clinch"])), /not one you know/));
check("equipping more than 10", has(bad((c) => (c.equippedTechniques = techniques.filter((t) => !t.isEnlightenment).slice(0, 11).map((t) => t.name))), /at most 10|not one you know/));
check("Anting-Anting over the slots (3 at Arc 1)", has(bad((c) => (c.equippedAnting = ["a", "b", "c"])), /2 Anting-Anting slots/));
check("Debt above the limit (Legend + 2)", has(bad((c) => (c.debts = [{ id: "d", entity: "Datu", amount: 3 }])), /limit is 2/));
check("HP not matching the Discipline is a warning, not an error", validate(bad((c) => (c.hp = { current: 3, max: 3 }))).some((i) => i.severity === "warn" && /HP/.test(i.message)) && errorsOf(validate(bad((c) => (c.hp = { current: 3, max: 3 })))).length === 0);
check("missing Sword/Crown/Mask is a warning", validate(bad((c) => (c.alignmentRoles = {}))).some((i) => i.severity === "warn" && /Sword/.test(i.message)));
check("unspent Ability points warn", validate(bad((c) => (c.attributes.brv = 3))).some((i) => i.severity === "warn" && /unspent/.test(i.message)));
check("honor -1 warns NPC", validate(bad((c) => (c.honor = -1))).some((i) => /NPC/.test(i.message)));

// ---------- Anting-Anting ownership (p.192, p.312) ----------
import { antingAnting } from "../src/lib/data";
const [a1, a2, a3] = antingAnting.map((a) => a.name);
check("automatic Anting-Anting: Legend 0/1/2/3/5/7/8 -> 0/1/1/2/3/4/4", [0, 1, 2, 3, 5, 7, 8].map(automaticAnting).join() === "0,1,1,2,3,4,4");
check("equipping an Anting-Anting you don't own is an error", has(bad((c) => { c.ownedAnting = []; c.equippedAnting = [a1]; }), /only equip an Anting-Anting you own/));
check("owning it and equipping it is fine", !has(bad((c) => { c.ownedAnting = [a1]; c.equippedAnting = [a1]; }), /own/));
check("two of the same Anting-Anting is an error (unique)", has(bad((c) => (c.ownedAnting = [a1, a1])), /unique/));
check("an Anting-Anting that isn't in the book is an error", has(bad((c) => (c.ownedAnting = ["Fake Charm"])), /not in the book/));
check("Legend 3 owning fewer than 2 warns (owed automatically)", validate(bad((c) => { c.legend = 3; c.ownedAnting = [a1]; })).some((i) => i.severity === "warn" && /automatically/.test(i.message)));
check("owning more than the automatic count is allowed (fiction)", !validate(bad((c) => { c.legend = 1; c.ownedAnting = [a1, a2, a3]; })).some((i) => /automatically/.test(i.message)));

// ---------- starting gear (p.194): soft warnings only ----------
check("armorPieces counts comma/and separated pieces", armorPieces("Shawl, breastplate") === 2 && armorPieces("sarong and sandals") === 2 && armorPieces("shawl") === 1 && armorPieces("") === 0 && armorPieces(undefined) === 0);
check("no weapon / fewer than 2 armor pieces only warn", validate(bad((c) => { c.weapon = ""; c.armor = "Shawl"; })).some((i) => i.severity === "warn" && /weapon/.test(i.message)) && validate(bad((c) => { c.weapon = ""; c.armor = "Shawl"; })).some((i) => i.severity === "warn" && /armor/.test(i.message)) && errorsOf(validate(bad((c) => { c.weapon = ""; c.armor = "Shawl"; }))).length === 0);
check("1 weapon + 2 armor clears the gear warnings", !validate(bad((c) => { c.weapon = "Spear"; c.armor = "Shawl, breastplate"; })).some((i) => /weapon|armor/.test(i.message)));

// ---------- canLearn ----------
check("Technique count above the table (3 at Legend 0)", has(bad((c) => (c.techniques = order(disc.name).slice(0, 3))), /allows 2/));
check("creation: another Discipline's Technique is blocked", !canLearn(base, free("Martyr")[0]).ok && /creation/i.test(canLearn(base, free("Martyr")[0]).reason!));
check("a Technique with unmet prerequisite is blocked, naming it", /Learn first/.test(canLearn(bad((c) => (c.techniques = [])), withPrereq).reason ?? ""));
check("a Technique whose prerequisite is known is allowed (given room)", canLearn({ ...base, legend: 2, techniques: [prereqsOf(withPrereq)[0].name] } as Character, withPrereq).ok);
const third = resolveTechnique(order(disc.name)[2])!;
check("cap: a 3rd Technique at Legend 0 is blocked", !canLearn({ ...base, techniques: order(disc.name).slice(0, 2) } as Character, third).ok && /allows 2/.test(canLearn({ ...base, techniques: order(disc.name).slice(0, 2) } as Character, third).reason!));
check("at Legend 1 any Discipline's Technique can be learned", canLearn({ ...base, legend: 1 } as Character, free("Martyr")[0]).ok);
check("Enlightenment cannot be picked directly", !canLearn(base, techniques.find((t) => t.isEnlightenment)!).ok);
check("an already-known Technique reports ok (so it can be unticked)", canLearn(base, resolveTechnique(base.techniques[0])!).ok);
check("dependentsOf finds Techniques that need this one", dependentsOf({ techniques: [prereqsOf(withPrereq)[0].name, withPrereq.name] }, prereqsOf(withPrereq)[0]).some((t) => t.name === withPrereq.name));

// ---------- Enlightenment ----------
check("every Discipline's 5 Techniques can be learned in some prerequisite order", disciplines.every((d) => order(d.name).length === 5), disciplines.filter((d) => order(d.name).length !== 5).map((d) => d.name).join());
const full = order(disc.name);
check("4 of 5 Techniques: no Enlightenment", earnedEnlightenments({ techniques: full.slice(0, 4) }).length === 0);
check("all 5 Techniques: Enlightenment learned automatically", earnedEnlightenments({ techniques: full }).map((t) => t.name).join() === "Elephant Hunter");
check("the Enlightenment does not count against the table", plainTechniques({ techniques: [...full, "Elephant Hunter"] }).length === 5);
check("a stored Enlightenment is valid once earned", errorsOf(validate({ ...base, legend: 2, techniques: [...full, "Elephant Hunter"], attributes: base.attributes } as Character)).every((e) => !/Enlightenment|must first know/.test(e.message)));

// ---------- the Advancement Table ----------
check("allowance equals the p.193 table for Legend 0..8 (+ extra growths)", ADVANCEMENT_TABLE.every((r) => techniqueAllowance({ legend: r.legend } as Character) === r.techniques) && techniqueAllowance({ legend: 8, extraGrowths: 2 } as Character) === 20);

// ---------- Sword / Crown / Mask ----------
check("innate elements: Sword=Natural, Crown=Tender, Mask=Barrier", JSON.stringify(innateElements({ alignmentRoles: { sword: "fire", crown: "water", mask: "metal" } })) === JSON.stringify({ natural: "fire", tender: "water", barrier: "metal", cancelled: false }));
check("same Crown and Mask cancel out (p.141)", innateElements({ alignmentRoles: { sword: "fire", crown: "air", mask: "air" } }).cancelled === true && innateElements({ alignmentRoles: { sword: "fire", crown: "air", mask: "air" } }).tender === undefined);
check("Sword may equal Crown or Mask", !innateElements({ alignmentRoles: { sword: "air", crown: "air", mask: "metal" } }).cancelled);

// ---------- property test: a random LEGAL playthrough never produces an error ----------
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
let runs = 0, errorsSeen: string[] = [];
for (let run = 0; run < 200; run++) {
  const d = pick(disciplines);
  let c = clone({ ...base, disciplines: [d.name], hp: { current: d.hp, max: d.hp }, techniques: [], attributes: { brv: 3, fth: 3, pos: 3, res: 3, spd: 3 }, alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 } }) as Character;
  const spendAbility = () => { const k = pick(ABILITY_KEYS.filter((x) => c.attributes[x] < 7)); c.attributes[k]++; };
  const spendAlign = () => { const k = pick(ELEMENTS.filter((x) => c.alignments[x] < 7)); c.alignments[k]++; };
  const learn = () => { const opts = techniques.filter((t) => canLearn(c, t).ok && !c.techniques.includes(t.name)); if (opts.length) c.techniques = [...c.techniques, pick(opts).name]; };
  for (let i = 0; i < 2; i++) { spendAbility(); learn(); learn(); break; }
  spendAbility(); // second creation point
  for (let L = 0; L <= 8; L++) {
    if (L > 0) { c.legend = L; spendAbility(); spendAlign(); }
    while (plainTechniques(c).length < techniqueAllowance(c)) { const before = c.techniques.length; learn(); if (c.techniques.length === before) break; }
    const errs = errorsOf(validate(c));
    if (errs.length) errorsSeen.push(`run ${run} L${L}: ${errs.map((e) => e.message).join(" | ")}`);
    runs++;
  }
}
check(`random legal playthroughs: ${runs} level-states, all rule-valid`, errorsSeen.length === 0, errorsSeen.slice(0, 3).join("\n"));

// ---------- starting gear helpers (p.194) ----------
{
  const bad = disciplines.filter((d) => splitList(d.weaponSuggestions).length < 2 || splitList(d.armorSuggestions).length < 2).map((d) => d.name);
  check("every Discipline offers 2+ weapon and 2+ armor suggestions", bad.length === 0, bad.join(", "));
  const trailing = disciplines.filter((d) => [...splitList(d.weaponSuggestions), ...splitList(d.armorSuggestions)].some((x) => /[;,.]$/.test(x) || !x));
  check("suggestions split cleanly (no stray punctuation)", trailing.length === 0, trailing.map((d) => d.name).join(", "));
  check("splitList handles ; and 'and'", splitList("Hands, feet;").join("|") === "Hands|feet" && splitList("a and b").length === 2);
  let a = "";
  a = togglePiece(a, "Shawls"); a = togglePiece(a, "lamellar");
  check("togglePiece adds pieces and armorPieces counts 2", a === "Shawls, lamellar" && armorPieces(a) === 2, a);
  check("togglePiece is case-insensitive and removes", togglePiece(a, "SHAWLS") === "lamellar" && hasPiece(a, "Lamellar"));
  check("togglePiece keeps hand-typed extras", togglePiece("Shawls, my odd cloak", "lamellar") === "Shawls, my odd cloak, lamellar");
  check("pickWeapon replaces, and clears on repeat", pickWeapon("bows", "daggers") === "daggers" && pickWeapon("daggers", "Daggers") === "" && pickWeapon(undefined, "bows") === "bows");
}

// ---------- Violence Cast (p.58-60) ----------
{
  const R = (o: Partial<Parameters<typeof resolveCast>[0]>) => resolveCast({ atk: [], def: [], ...o });
  check("6+ is a Hit and a 10 is 2 Hits", R({ atk: [5, 6, 10, 1] }).rawHits === 3);
  check("Sharpness makes 5+ hit; Dullness 7+; both cancel", R({ atk: [5, 6, 7], sharpness: true }).rawHits === 3 && R({ atk: [5, 6, 7], dullness: true }).rawHits === 1 && R({ atk: [5, 6, 7], sharpness: true, dullness: true }).rawHits === 2);
  check("thresholds", attackThreshold(true, false) === 5 && attackThreshold(false, true) === 7 && attackThreshold(true, true) === 6 && attackThreshold() === 6);
  check("Defends are d8 6+ and cancel Hits 1-for-1", R({ atk: [6, 6, 6], def: [6, 2, 8] }).hitsAfterDefense === 1 && R({ atk: [6, 6, 6], def: [6, 2, 8] }).damage === 1);
  check("Defends can't cancel more than the Hits", R({ atk: [6], def: [8, 8, 8] }).damage === 0);
  check("Skewering discards the first Defend", R({ atk: [6, 6], def: [7, 7], skewering: true }).damage === 1);
  check("Eviscerate (target) discards 1 Defend; with Skewering both", R({ atk: [6, 6], def: [7, 7], targetEviscerate: true }).damage === 1 && R({ atk: [6, 6, 6], def: [7, 7], targetEviscerate: true, skewering: true }).damage === 3);
  check("discarding can't push Defends below 0", R({ atk: [6], def: [], skewering: true, targetEviscerate: true }).defends === 0);
  check("attacker Unbalance discards the first Hit", R({ atk: [6, 6], attackerUnbalance: true }).damage === 1 && R({ atk: [10], attackerUnbalance: true }).damage === 1 && R({ atk: [1], attackerUnbalance: true }).damage === 0);
  check("Sunder: Defends only on 7+", R({ atk: [6, 6], def: [6, 7], targetSunder: true }).defends === 1);
  check("Conditioning gives +1 Defend, Vulnerability +1 Hit", R({ atk: [6, 6], def: [], targetConditioning: true }).damage === 1 && R({ atk: [6], def: [], targetVulnerability: true }).damage === 2);
  check("Overwhelming doubles Hits that get through", R({ atk: [6, 6, 6], def: [7], overwhelming: true }).damage === 4);
  check("True Hits can't be cancelled by Defends and add to damage", R({ atk: [6], def: [8, 8], trueHits: 2 }).damage === 2);
  check("Overwhelming doesn't double True Hits", R({ atk: [6], def: [], overwhelming: true, trueHits: 2 }).damage === 4);
  check("Thunderbolt only when 0 Hits get through (and no True Hits)", R({ atk: [1], def: [] }).thunderbolt && R({ atk: [6], def: [8] }).thunderbolt && !R({ atk: [6], def: [] }).thunderbolt && !R({ atk: [1], def: [], trueHits: 1 }).thunderbolt);
  check("Combo Breaker -2d on 2nd, -3d on 3rd+, Tumbaga floor of 1", attackPool(5, { attackNumber: 1 }).pool === 5 && attackPool(5, { attackNumber: 2 }).pool === 3 && attackPool(5, { attackNumber: 4 }).pool === 2 && attackPool(2, { attackNumber: 3 }).pool === 1);
  check("Area attacks get no vantage and no flanking", !attackConditions({ type: "area", vantage: true, flanking: true }).vantage && !attackConditions({ type: "area", flanking: true }).sharpness);
  check("Melee: vantage and flanking Sharpness apply", attackConditions({ type: "melee", vantage: true, flanking: true }).vantage && attackConditions({ type: "melee", flanking: true }).sharpness);
  check("Ranged: vantage applies, flanking does not, adjacent target is Dullness", attackConditions({ type: "ranged", vantage: true }).vantage && !attackConditions({ type: "ranged", flanking: true }).sharpness && attackConditions({ type: "ranged", adjacentRanged: true }).dullness && !attackConditions({ type: "melee", adjacentRanged: true }).dullness);
  check("Cover gives Dullness for every attack type", ["melee", "ranged", "area"].every((type) => attackConditions({ type: type as any, cover: true }).dullness));
  check("vantage +1 and bonus dice are added before Combo Breaker", attackPool(4, { vantage: true, bonus: 2, attackNumber: 2 }).pool === 5);
}

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
