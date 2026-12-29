import disciplinesRaw from "@data/disciplines.json";
import techniquesRaw from "@data/techniques.json";
import culturesRaw from "@data/culture.json";
import folkRaw from "@data/folk.json";
import backgroundRaw from "@data/background.json";
import statusesRaw from "@data/statuses.json";
import combatRaw from "@data/combat.json";
import honorRaw from "@data/honor.json";
import downtimeRaw from "@data/downtime.json";
import antingRaw from "@data/antingAnting.json";
import warbandsRaw from "@data/warbands.json";

import type {
  Discipline,
  Technique,
  Culture,
  Folk,
  Background,
} from "./types";

export const disciplines: Discipline[] = (
  disciplinesRaw as { disciplines: Discipline[] }
).disciplines;

export const techniques: Technique[] = (
  techniquesRaw as { techniques: Technique[] }
).techniques;

export const cultures: Culture[] = culturesRaw as Culture[];
export const folk: Folk[] = folkRaw as Folk[];
export const background: Background = backgroundRaw as Background;

// ---- helpers ----

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getDiscipline(slug: string): Discipline | undefined {
  return disciplines.find((d) => slugify(d.name) === slug);
}

// disciplineName casing is inconsistent in techniques.json (e.g. "KAWAL" vs "Kawal")
export function techniquesForDiscipline(disciplineName: string): Technique[] {
  const target = disciplineName.toLowerCase();
  return techniques.filter((t) => t.disciplineName.toLowerCase() === target);
}

export const styles: string[] = Array.from(
  new Set(disciplines.map((d) => d.style).filter(Boolean)),
).sort();

export const factions: string[] = Array.from(
  new Set(disciplines.map((d) => d.faction).filter(Boolean)),
).sort();

// Discipline names, canonicalized, for technique filtering
export const disciplineNames: string[] = disciplines
  .map((d) => d.name)
  .sort((a, b) => a.localeCompare(b));

// ---- Advancement / Legend (rulebook p.192) ----

export const MAX_EQUIPPED_TECHNIQUES = 10; // + 1 Enlightenment slot
export const ATTRIBUTE_MAX = 7;
export const ALIGNMENT_MAX = 7;

export interface LegendArc {
  arc: 1 | 2 | 3;
  name: string; // Earth / Lightning / Heaven
  antingSlots: number;
  formName: string;
}

export function legendArc(legend: number): LegendArc {
  if (legend <= 2) return { arc: 1, name: "Earth", antingSlots: 2, formName: "Base Form" };
  if (legend <= 5) return { arc: 2, name: "Lightning", antingSlots: 3, formName: "Refined Form" };
  return { arc: 3, name: "Heaven", antingSlots: 4, formName: "Perfected Form" };
}

// Style rock-paper-scissors ("X laughs at Y"). Medium is neutral.
export const STYLE_MATCHUPS: Record<string, string> = {
  Sentinel: "Raider",
  Raider: "Sharpshooter",
  Sharpshooter: "Witch",
  Witch: "Sentinel",
};

// ---- Rules transcribed from the Core Rulebook v1.3 ----

// Advancement Table (p.193 — an image in the PDF, transcribed by eye).
// Techniques and Martial Ability Points are CUMULATIVE totals at each Legend.
export const ADVANCEMENT_TABLE: {
  legend: number;
  arc: 1 | 2 | 3;
  techniques: number;
  martialAbilityPoints: number;
  antingSlots: number;
}[] = [
  { legend: 0, arc: 1, techniques: 2, martialAbilityPoints: 2, antingSlots: 2 },
  { legend: 1, arc: 1, techniques: 4, martialAbilityPoints: 3, antingSlots: 2 },
  { legend: 2, arc: 1, techniques: 6, martialAbilityPoints: 4, antingSlots: 2 },
  { legend: 3, arc: 2, techniques: 8, martialAbilityPoints: 5, antingSlots: 3 },
  { legend: 4, arc: 2, techniques: 10, martialAbilityPoints: 6, antingSlots: 3 },
  { legend: 5, arc: 2, techniques: 12, martialAbilityPoints: 7, antingSlots: 3 },
  { legend: 6, arc: 3, techniques: 14, martialAbilityPoints: 8, antingSlots: 4 },
  { legend: 7, arc: 3, techniques: 16, martialAbilityPoints: 9, antingSlots: 4 },
  { legend: 8, arc: 3, techniques: 18, martialAbilityPoints: 10, antingSlots: 4 },
];

export const LEGEND_MAX = 8; // p.192: Legend starts at 0 and ends at 8
export const CREATION_TECHNIQUES = 2; // p.140 step 6
export const ANTING_LEGENDS = [1, 3, 5, 7]; // p.192: gain an Anting-Anting at these Legends

// Honor (p.45): begin with 1, cannot exceed 8; -1 or lower = true villain (NPC).
export const HONOR_START = 1;
export const HONOR_MAX = 8;
// The book gives no lower bound. This is only a UI floor for the stepper.
export const HONOR_UI_MIN = -10;

// Legend milestones (p.48): mark 3+ at Downtime and Legend Grows.
export const LEGEND_MILESTONES = [
  "We have done something that furthers our glory.",
  "We have attained Victory in Violence.",
  "We have found a truth about the world.",
  "We have proven our Convictions even to our detriment.",
  "We have performed a great deed for someone we care for, we work for, or we respect.",
];
export const MILESTONES_TO_GROW = 3;

// Debt (p.46): a Kadungganan cannot hold more Debt from one entity than Legend + 2.
export function debtLimit(legend: number): number {
  return legend + 2;
}

// Moons (p.44): progress clocks, most commonly 4 crescents; 6 or 8 for harder ones.
export const MOON_SIZES = [4, 6, 8] as const;

// What the next Legend gives you (p.192 + Advancement Table).
export function legendRow(legend: number) {
  return ADVANCEMENT_TABLE[Math.min(Math.max(legend, 0), LEGEND_MAX)];
}

// ---- Combat / item data (JSON under /data) ----

export interface StatusEntry {
  name: string;
  effect: string;
}
export interface StatusData {
  source: string;
  rules: { statusDie: string; critical: string; defeated: string };
  boons: StatusEntry[];
  banes: StatusEntry[];
}
export interface AntingAnting {
  name: string;
  lore: string;
  effect: string;
  set: { name: string; effect: string } | null;
}
export interface WarbandNature {
  name: string;
  roll: string;
  description: string;
}

export const statuses = statusesRaw as StatusData;
export const antingAnting: AntingAnting[] = (antingRaw as { antingAnting: AntingAnting[] }).antingAnting;
export const warbandNatures: WarbandNature[] = (warbandsRaw as { natures: WarbandNature[] }).natures;

export interface FulminationAction {
  name: string;
  cost: number;
  text: string;
}
export const combatRules = combatRaw as {
  source: string;
  beatsPerFulmination: number;
  start: string;
  end: string;
  actions: FulminationAction[];
};

export const honorRules = honorRaw as {
  source: string;
  influence: {
    intro: string;
    table: { disposition: string; honor: string; base: number; die: number }[];
  };
  barter: string;
  npc: string;
  lose: string[];
  gain: string[];
  debt: { using: string; usingOptions: string[]; payingOff: string; transferring: string };
};

export interface DowntimeRollRow {
  from: number;
  to: number;
  text: string;
}
export interface DowntimeAction {
  name: string;
  page: number;
  text: string[];
  roll?: { die: number; rows: DowntimeRollRow[] };
}
export const downtime = downtimeRaw as {
  source: string;
  intro: string;
  maxActions: number;
  actions: DowntimeAction[];
};
