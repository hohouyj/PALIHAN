// Types mirroring the JSON data files under /data

export interface DisciplineTrait {
  name: string;
  lore: string;
  description: string;
}

export interface ViolenceMove {
  name: string;
  actionCost: string;
  lore: string;
  description: string;
}

export interface Discipline {
  name: string;
  hp: number;
  style: string;
  weaponSuggestions: string;
  armorSuggestions: string;
  traits: DisciplineTrait[];
  violence: ViolenceMove[];
  faction: string;
}

export interface Technique {
  name: string;
  disciplineName: string;
  isEnlightenment: boolean;
  lore: string;
  description: string[];
  prereqNames: string[];
}

export interface NamedDescription {
  name: string;
  description: string;
}

export interface Culture {
  name: string;
  honorifics: string;
  namingConvention: string;
  names: string[];
  tips: string[];
  startingEquipment: string;
  subculture: NamedDescription[];
  lineage: NamedDescription[];
  socialStanding: NamedDescription[];
}

export interface Folk {
  name: string;
  description: string[];
}

export interface Background {
  complications: string[];
  conjunctures: string[];
  conviction: string[];
  debts: string[];
}

// ---- Character (persisted to localStorage) ----

export interface DebtEntry {
  id: string;
  entity: string;
  amount: number;
  owedByMe?: boolean; // true = you owe them (default: they owe you)
}

export interface InventoryItem {
  id: string;
  item: string; // free-form: items given in the fiction
  notes: string;
}

export interface Moon {
  id: string;
  name: string;
  crescents: number; // 4, 6 or 8
  filled: number;
  kind: "impending" | "progress";
}

export interface ActiveStatus {
  name: string; // e.g. "Bleed", "Water Vulnerability"
  die: number; // 1-6 (the Status Die)
  type: "boon" | "bane";
}

/** Live per-Violence state (rulebook p.57-60): not part of the build. */
export interface CombatState {
  block: number; // temporary HP; only the highest instance counts
  defends: number; // banked Defends (Deflect)
  thunderbolt: number; // Thunderbolt Tokens
  beats: number; // Beats left in the current Fulmination
  attacks: number; // attacks made in the current Fulmination (Combo Breaker)
  strike: number; // current Strike (round)
}

export type Element = "fire" | "water" | "metal" | "air" | "earth";

export const ELEMENTS: Element[] = ["fire", "water", "metal", "air", "earth"];

export interface Character {
  id: string;
  name: string;
  pronouns?: string;
  player?: string;
  playerPronouns?: string;
  portrait?: string; // data URL
  folk?: string;
  culture?: {
    name: string;
    subculture?: string;
    lineage?: string;
    socialStanding?: string;
  };
  background?: {
    conviction?: string;
    conjuncture?: string;
    complications?: string;
    debts?: string;
  };
  // Spread 4,3,3,2,2 across the five elements. +1 each time Legend grows, max 7 (rulebook v1.3 p.192; the older v1.2 sheet says 6).
  alignments: { fire: number; water: number; metal: number; air: number; earth: number };
  // Sword = Natural Element, Crown = Tender (Vulnerability), Mask = Barrier (Conditioning)
  alignmentRoles?: { sword?: Element; crown?: Element; mask?: Element };
  legend: number;
  honor: number;
  hp: { current: number; max: number };
  // Martial Abilities: each starts at 3, distribute +2 at creation, +1 per Legend, max 7
  attributes: { brv: number; fth: number; pos: number; res: number; spd: number };
  disciplines: string[];
  style?: string;
  techniques: string[];
  antingAnting?: string;
  weapon?: string;
  armor?: string;
  items?: string;
  warband?: {
    name?: string;
    nature?: string;
    conviction?: string;
    howMet?: string;
  };
  notes?: string;

  // ---- Play state (schema v2) ----
  schemaVersion?: number;
  // Five Downtime milestones (rulebook p.48); mark 3+ and Legend Grows.
  legendMarks?: boolean[];
  // Debts owed TO this character by entities (p.46); capped at Legend + 2 each.
  debts?: DebtEntry[];
  // Progress clocks (p.44).
  moons?: Moon[];
  // The 10 equipped Techniques (+1 Enlightenment slot), chosen at Downtime (p.195).
  equippedTechniques?: string[];
  // Equipped Anting-Anting, limited by Arc slots (p.192).
  equippedAnting?: string[];
  // Legend growths taken past Legend 8; each one is a new Technique (p.192).
  extraGrowths?: number;
  // Active Status Effects, each with a d6 Status Die (p.60).
  statuses?: ActiveStatus[];
  combat?: Partial<CombatState>;
  downtimeActions?: number; // Downtime Actions left (max 2, p.48)
  ownedAnting?: string[]; // Anting-Anting you own (equip only from these, p.312)
  inventory?: InventoryItem[]; // free-form items from the fiction
  houseRules?: boolean; // skip rule enforcement (homebrew); issues become advisory
  createdAt: number;
  updatedAt: number;
}
