// Starting gear helpers (rulebook p.194: 1 Weapon + 2 Armor pieces, purely for fiction). Each Discipline lists
// suggestions, but any weapon or armor is allowed, so the fields stay free text and chips are only a shortcut.

const SPLIT = /[,;&+\n]|\band\b/i;

export const splitList = (s?: string): string[] => (s ?? "").split(SPLIT).map((x) => x.trim()).filter(Boolean);

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const hasPiece = (list: string | undefined, piece: string) => splitList(list).some((x) => same(x, piece));

/** Add the piece if absent, remove it if present. */
export function togglePiece(list: string | undefined, piece: string): string {
  const cur = splitList(list);
  return (cur.some((x) => same(x, piece)) ? cur.filter((x) => !same(x, piece)) : [...cur, piece]).join(", ");
}

/** The weapon field holds one weapon: picking replaces it, picking it again clears it. */
export const pickWeapon = (current: string | undefined, piece: string) => (same(current ?? "", piece) ? "" : piece);
