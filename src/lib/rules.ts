// Rules engine: every hard rule the rulebook states, as pure functions shared by the
// builder, the play views and the tests. Page numbers are rulebook v1.3.

import {
  ADVANCEMENT_TABLE,
  ALIGNMENT_MAX,
  ANTING_LEGENDS,
  antingAnting,
  ATTRIBUTE_MAX,
  HONOR_MAX,
  LEGEND_MAX,
  MAX_EQUIPPED_TECHNIQUES,
  debtLimit,
  disciplines,
  legendArc,
  legendRow,
  techniques,
} from "./data";
import { ELEMENTS, type Character, type Technique } from "./types";

export const BASE_ALIGNMENT_TOTAL = 14; // spread 4,3,3,2,2 (p.140)
export const ALIGNMENT_SPREAD = [4, 3, 3, 2, 2];
export const ALIGNMENT_MIN = 2; // the lowest value in the starting spread
export const BASE_ABILITY = 3; // each Martial Ability starts at 3 (p.57)
export const BASE_ABILITY_TOTAL = 15;
export const ABILITY_KEYS = ["brv", "fth", "pos", "res", "spd"] as const;

// The book's own Prereq lines sometimes use a shortened or misspelled Technique name
// ("Deathly Clinch" for Death Clinch, p.229; "Balatik Trap" for Balatik Trap Technique, p.250).
// The data keeps the printed text; these aliases map it to the real Technique.
export const PREREQ_ALIASES: Record<string, string> = {
  "deathly clinch": "Death Clinch",
  "balatik trap": "Balatik Trap Technique",
};

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
/** Discipline names are stored in different cases in the data (five are UPPERCASE). */
export const sameDiscipline = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const byName = new Map(techniques.map((t) => [norm(t.name), t]));

export function resolveTechnique(name: string): Technique | undefined {
  const k = norm(name);
  return byName.get(k) ?? byName.get(norm(PREREQ_ALIASES[k] ?? ""));
}

/** Prerequisite Techniques of t, resolved to real Techniques (p.194). */
export function prereqsOf(t: Technique): Technique[] {
  return t.prereqNames.map(resolveTechnique).filter((x): x is Technique => !!x);
}

/** Known non-Enlightenment Techniques (these count against the Advancement Table). */
export function plainTechniques(c: Pick<Character, "techniques">): Technique[] {
  return c.techniques
    .map(resolveTechnique)
    .filter((t): t is Technique => !!t && !t.isEnlightenment)
    .filter((t, i, a) => a.indexOf(t) === i);
}

/** Enlightenments you have earned: every Technique of a Discipline learned (p.194).
 *  They are learned immediately and for free, so they never count against the table. */
export function earnedEnlightenments(c: Pick<Character, "techniques">): Technique[] {
  const known = new Set(plainTechniques(c).map((t) => t.name));
  const out: Technique[] = [];
  for (const d of disciplines) {
    const own = techniques.filter((t) => sameDiscipline(t.disciplineName, d.name));
    const plain = own.filter((t) => !t.isEnlightenment);
    const enl = own.find((t) => t.isEnlightenment);
    if (enl && plain.length > 0 && plain.every((t) => known.has(t.name))) out.push(enl);
  }
  return out;
}

/** Everything you can use: plain Techniques plus earned Enlightenments. */
export function knownTechniques(c: Pick<Character, "techniques">): Technique[] {
  return [...plainTechniques(c), ...earnedEnlightenments(c)];
}

/** Techniques you may know at this Legend (Advancement Table p.193; past Legend 8 each growth adds one). */
export function techniqueAllowance(c: Pick<Character, "legend" | "extraGrowths">): number {
  return legendRow(c.legend).techniques + (c.extraGrowths ?? 0);
}

/** Starting a new Kadungganan: Techniques must come from the starting Discipline (p.140). */
export const isCreation = (c: Pick<Character, "legend" | "extraGrowths">) => c.legend === 0 && !(c.extraGrowths ?? 0);

/** Learned Techniques that require t, which stop you from unlearning it. */
export function dependentsOf(c: Pick<Character, "techniques">, t: Technique): Technique[] {
  return plainTechniques(c).filter((x) => prereqsOf(x).some((p) => p.name === t.name));
}

export interface Learnability {
  ok: boolean;
  reason?: string;
}

/** Can this Technique be learned right now? */
export function canLearn(c: Character, t: Technique): Learnability {
  if (t.isEnlightenment)
    return { ok: false, reason: `Learned automatically once you know every ${t.disciplineName} Technique (p.194).` };
  if (plainTechniques(c).some((x) => x.name === t.name)) return { ok: true };
  if (isCreation(c) && c.disciplines[0] && !sameDiscipline(t.disciplineName, c.disciplines[0]))
    return { ok: false, reason: `At creation, Techniques come from your Discipline, ${c.disciplines[0]} (p.140).` };
  const known = new Set(plainTechniques(c).map((x) => x.name));
  const missing = prereqsOf(t).filter((p) => !known.has(p.name));
  if (missing.length)
    return { ok: false, reason: `Learn first: ${missing.map((m) => m.name).join(", ")} (p.194).` };
  const allow = techniqueAllowance(c);
  if (plainTechniques(c).length >= allow)
    return { ok: false, reason: `Legend ${c.legend} allows ${allow} Techniques (p.193). Unlearn one or grow in Legend.` };
  return { ok: true };
}

export interface Issue {
  severity: "error" | "warn";
  message: string;
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** Every rule check, in one list. Errors break a hard rule; warnings are unfinished or unusual. */
export function validate(c: Character): Issue[] {
  const out: Issue[] = [];
  const err = (message: string) => out.push({ severity: "error", message });
  const warn = (message: string) => out.push({ severity: "warn", message });

  // Legend / Honor
  if (!Number.isInteger(c.legend) || c.legend < 0 || c.legend > LEGEND_MAX) err(`Legend must be 0 to ${LEGEND_MAX} (p.192).`);
  if (c.honor > HONOR_MAX) err(`Honor cannot be higher than ${HONOR_MAX} (p.45).`);
  if (c.honor <= -1) warn("Honor is −1 or lower: this Kadungganan is a true villain and becomes an NPC (p.45).");
  const L = Math.min(Math.max(c.legend, 0), LEGEND_MAX);
  const row = legendRow(L);

  // Alignments (p.140, p.192)
  const al = ELEMENTS.map((e) => c.alignments[e]);
  const alTotal = al.reduce((a, b) => a + b, 0);
  if (al.some((v) => v > ALIGNMENT_MAX)) err(`No Alignment can be above ${ALIGNMENT_MAX} (p.192).`);
  if (al.some((v) => v < ALIGNMENT_MIN)) err(`No Alignment can be below ${ALIGNMENT_MIN}: you start with a 4, 3, 3, 2, 2 spread (p.140).`);
  if (L === 0) {
    const sorted = [...al].sort((a, b) => b - a);
    if (sorted.join() !== ALIGNMENT_SPREAD.join()) err("At Legend 0, spread exactly 4, 3, 3, 2, 2 among your five Alignments (p.140).");
  } else {
    const allowed = BASE_ALIGNMENT_TOTAL + L;
    if (alTotal > allowed) err(`Alignments total ${alTotal}, but Legend ${L} allows ${allowed} (14 + 1 per Legend, p.192).`);
    else if (alTotal < allowed) warn(`${allowed - alTotal} Alignment point(s) unspent (+1 per Legend).`);
  }

  // Martial Abilities (p.57, p.192, p.193)
  const ab = ABILITY_KEYS.map((k) => c.attributes[k]);
  const abTotal = ab.reduce((a, b) => a + b, 0);
  if (ab.some((v) => v > ATTRIBUTE_MAX)) err(`No Martial Ability can be above ${ATTRIBUTE_MAX} (p.192).`);
  if (ab.some((v) => v < BASE_ABILITY)) err(`Each Martial Ability starts at ${BASE_ABILITY} and cannot go lower (p.57).`);
  const abAllowed = BASE_ABILITY_TOTAL + row.martialAbilityPoints;
  if (abTotal > abAllowed) err(`Martial Abilities total ${abTotal}, but Legend ${L} allows ${abAllowed} (15 + ${row.martialAbilityPoints} points, p.193).`);
  else if (abTotal < abAllowed) warn(`${abAllowed - abTotal} Martial Ability point(s) unspent.`);

  // Discipline / HP
  const disc = disciplines.find((d) => d.name === c.disciplines[0]);
  if (!disc) err("Choose a Discipline.");
  else if (c.hp.max !== disc.hp) warn(`${disc.name} has ${disc.hp} HP; this character has ${c.hp.max}.`);

  // Techniques (p.193, p.194)
  const plain = plainTechniques(c);
  const known = new Set(plain.map((t) => t.name));
  const unknown = c.techniques.filter((n) => !resolveTechnique(n));
  if (unknown.length) err(`Unknown Technique(s): ${unknown.join(", ")}.`);
  const allow = techniqueAllowance(c);
  if (plain.length > allow) err(`${plain.length} Techniques known, but Legend ${L} allows ${allow} (p.193).`);
  else if (plain.length < allow) warn(`${allow - plain.length} Technique(s) still to choose.`);
  for (const t of plain) {
    const missing = prereqsOf(t).filter((p) => !known.has(p.name));
    if (missing.length) err(`${t.name} requires ${missing.map((m) => m.name).join(", ")} first (p.194).`);
    if (isCreation(c) && disc && !sameDiscipline(t.disciplineName, disc.name)) err(`${t.name} is not a ${disc.name} Technique (starting Techniques come from your Discipline, p.140).`);
  }
  const earned = new Set(earnedEnlightenments(c).map((t) => t.name));
  for (const n of c.techniques) {
    const t = resolveTechnique(n);
    if (t?.isEnlightenment && !earned.has(t.name)) err(`${t.name} is an Enlightenment: you must first know every ${t.disciplineName} Technique (p.194).`);
  }

  // Equipped (p.195)
  const equipped = (c.equippedTechniques ?? []).map(resolveTechnique).filter((t): t is Technique => !!t);
  const usable = new Set([...known, ...earned]);
  if (equipped.some((t) => !usable.has(t.name))) err("An equipped Technique is not one you know.");
  if (equipped.filter((t) => !t.isEnlightenment).length > MAX_EQUIPPED_TECHNIQUES) err(`You can equip at most ${MAX_EQUIPPED_TECHNIQUES} Techniques (p.195).`);
  if (equipped.filter((t) => t.isEnlightenment).length > 1) err("You can equip only one Enlightenment (p.195).");
  const slots = legendArc(L).antingSlots;
  if ((c.equippedAnting ?? []).length > slots) err(`Legend ${L} has ${slots} Anting-Anting slots; ${(c.equippedAnting ?? []).length} equipped (p.192).`);

  // Owned Anting-Anting (p.312): unique, real, and you equip only what you own
  const owned = c.ownedAnting ?? [];
  const antingNames = new Set(antingAnting.map((a) => a.name));
  if (owned.some((n) => !antingNames.has(n))) err("An owned Anting-Anting is not in the book.");
  if (new Set(owned).size !== owned.length) err("Each Anting-Anting is unique: you cannot own two of the same one (p.312).");
  if ((c.equippedAnting ?? []).some((n) => !owned.includes(n))) err("You can only equip an Anting-Anting you own.");
  if (owned.length < automaticAnting(L)) warn(`Legend ${L} gives ${automaticAnting(L)} Anting-Anting automatically (Legend 1, 3, 5, 7); you own ${owned.length}.`);

  // Starting gear (p.194): "must begin with 1 Weapon and 2 Armor pieces", purely for fiction
  if (!(c.weapon ?? "").trim()) warn("Choose 1 starting weapon (p.194).");
  if (armorPieces(c.armor) < 2) warn("Choose 2 starting armor pieces, separated by commas (p.194).");

  // Debts (p.46)
  for (const d of c.debts ?? []) if (d.amount > debtLimit(L)) err(`Debt with ${d.entity} is ${d.amount}; the limit is ${debtLimit(L)} (p.46).`);

  // Sword / Crown / Mask (p.141)
  const r = c.alignmentRoles ?? {};
  if (!r.sword || !r.crown || !r.mask) warn("Choose your Sword, Crown and Mask Alignments (p.141).");

  return out;
}

/** Anting-Anting you are given automatically at Legend 1, 3, 5, 7 (p.192, p.312). More can come from the fiction. */
export const automaticAnting = (legend: number) => ANTING_LEGENDS.filter((l) => l <= legend).length;

/** Armor pieces named in the free-text armor field ("Shawls, breastplates"). */
export const armorPieces = (armor?: string) => (armor ?? "").split(/[,;&+\n]|\band\b/i).map((x) => x.trim()).filter(Boolean).length;

export const errorsOf = (issues: Issue[]) => issues.filter((i) => i.severity === "error");

/** Natural / Tender / Barrier elements from Sword / Crown / Mask (p.141). */
export function innateElements(c: Pick<Character, "alignmentRoles">) {
  const r = c.alignmentRoles ?? {};
  const cancelled = !!r.crown && r.crown === r.mask; // same Crown and Mask cancel out
  return {
    natural: r.sword,
    tender: cancelled ? undefined : r.crown,
    barrier: cancelled ? undefined : r.mask,
    cancelled,
  };
}

export { ADVANCEMENT_TABLE };
