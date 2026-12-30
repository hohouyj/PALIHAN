import type { Character } from "./types";
import { warbandNatures, type WarbandNature } from "./data";

export interface Warband {
  key: string; // normalised name, stable id for the group
  name: string; // display name (first spelling seen)
  members: Character[];
  nature?: WarbandNature; // matched to the book's table (p.187) when the text names one
  natureText?: string; // what the members wrote, when it isn't a book nature
  conviction?: string;
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const plain = (s: string) => norm(s).replace(/[’']/g, "'");

export function matchNature(text?: string): WarbandNature | undefined {
  if (!text || !text.trim()) return undefined;
  const t = plain(text);
  return warbandNatures.find((n) => plain(n.name) === t) ?? warbandNatures.find((n) => t.includes(plain(n.name)));
}

/** Group characters into warbands by Warband Name (case/spacing-insensitive). Unnamed characters are excluded. */
export function groupWarbands(chars: Character[]): Warband[] {
  const groups = new Map<string, Warband>();
  for (const c of chars) {
    const name = c.warband?.name?.trim();
    if (!name) continue;
    const key = norm(name);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, name, members: [] }));
    g.members.push(c);
    const nat = c.warband?.nature;
    if (nat && !g.nature && !g.natureText) {
      g.nature = matchNature(nat);
      if (!g.nature) g.natureText = nat;
    }
    if (!g.conviction && c.warband?.conviction) g.conviction = c.warband.conviction;
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const unaffiliated = (chars: Character[]) => chars.filter((c) => !c.warband?.name?.trim());

/** Total Debts others owe a member / that they owe (excluding none), for the party overview. */
export function debtTotals(c: Character) {
  let owed = 0, owe = 0;
  for (const d of c.debts ?? []) (d.owedByMe ? (owe += d.amount) : (owed += d.amount));
  return { owed, owe };
}
