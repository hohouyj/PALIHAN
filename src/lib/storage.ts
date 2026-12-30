"use client";

import { useCallback, useEffect, useState } from "react";
import type { Character } from "./types";
import { HONOR_START } from "./data";

export const SCHEMA_VERSION = 2;

const KEY = "gubat-banwa:characters";

function isBrowser() {
  return typeof window !== "undefined";
}

export function loadCharacters(): Character[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Character[]).map(migrateCharacter) : [];
  } catch {
    return [];
  }
}

// Fill in play-state fields for characters saved by older versions.
// Existing values (including Honor) are never changed.
export function migrateCharacter(c: Character): Character {
  return {
    ...c,
    schemaVersion: SCHEMA_VERSION,
    legendMarks: c.legendMarks ?? [false, false, false, false, false],
    debts: c.debts ?? [],
    moons: c.moons ?? [],
    equippedTechniques: c.equippedTechniques ?? [],
    equippedAnting: c.equippedAnting ?? [],
    statuses: c.statuses ?? [],
    // Anting-Anting you already had equipped are owned.
    ownedAnting: Array.from(new Set([...(c.ownedAnting ?? []), ...(c.equippedAnting ?? [])])),
    inventory: c.inventory ?? [],
  };
}

// ---- JSON backup (export / import) ----

export interface BackupFile {
  app: "gubat-banwa-palihan";
  schemaVersion: number;
  exportedAt: string;
  characters: Character[];
}

export function exportBackup(chars: Character[] = loadCharacters()): string {
  const file: BackupFile = {
    app: "gubat-banwa-palihan",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    characters: chars,
  };
  return JSON.stringify(file, null, 2);
}

// Parse and validate a backup. Throws a readable Error if it is not usable.
export function parseBackup(text: string): Character[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const list = Array.isArray(data) ? data : (data as BackupFile)?.characters;
  if (!Array.isArray(list)) throw new Error("No characters found in that file.");
  const out: Character[] = [];
  for (const c of list) {
    if (!c || typeof c !== "object" || typeof c.id !== "string" || typeof c.name !== "string" || !c.alignments || !c.attributes || !c.hp) {
      throw new Error("One of the characters in that file is malformed.");
    }
    out.push(migrateCharacter(c as Character));
  }
  return out;
}

// mode "merge": add new, overwrite same-id only when the import is newer.
// mode "replace": replace everything. Returns counts for the UI.
export function importCharacters(incoming: Character[], mode: "merge" | "replace") {
  if (mode === "replace") {
    saveAll(incoming);
    return { added: incoming.length, updated: 0, skipped: 0 };
  }
  const current = loadCharacters();
  let added = 0, updated = 0, skipped = 0;
  for (const c of incoming) {
    const i = current.findIndex((x) => x.id === c.id);
    if (i < 0) { current.push(c); added++; }
    else if ((c.updatedAt ?? 0) > (current[i].updatedAt ?? 0)) { current[i] = c; updated++; }
    else skipped++;
  }
  saveAll(current);
  return { added, updated, skipped };
}

function saveAll(chars: Character[]) {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(chars));
  } catch (e) {
    // Quota exceeded (large portraits are the usual cause) or storage blocked (private mode).
    window.dispatchEvent(new CustomEvent("gb-storage-error", { detail: String((e as Error)?.message ?? e) }));
    throw new Error("Could not save: browser storage is full or blocked.");
  }
  // notify listeners in the same tab
  window.dispatchEvent(new Event("gb-characters-changed"));
}

function makeId(): string {
  if (isBrowser() && "randomUUID" in crypto) return crypto.randomUUID();
  return `c_${Math.floor(Math.random() * 1e9).toString(36)}${Date.now().toString(36)}`;
}

export function emptyCharacter(): Character {
  const now = Date.now();
  return {
    id: makeId(),
    name: "",
    alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 },
    alignmentRoles: {},
    legend: 0,
    honor: HONOR_START,
    schemaVersion: SCHEMA_VERSION,
    legendMarks: [false, false, false, false, false],
    debts: [],
    moons: [],
    equippedTechniques: [],
    equippedAnting: [],
    statuses: [],
    ownedAnting: [],
    inventory: [],
    hp: { current: 0, max: 0 },
    // Each Martial Ability starts at 3; distribute +2 among them at creation.
    attributes: { brv: 3, fth: 3, pos: 3, res: 3, spd: 3 },
    disciplines: [],
    techniques: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function getCharacter(id: string): Character | undefined {
  return loadCharacters().find((c) => c.id === id);
}

export function upsertCharacter(char: Character): Character {
  const chars = loadCharacters();
  const idx = chars.findIndex((c) => c.id === char.id);
  const updated = { ...char, updatedAt: Date.now() };
  if (idx >= 0) chars[idx] = updated;
  else chars.push(updated);
  saveAll(chars);
  return updated;
}

export function deleteCharacter(id: string): void {
  saveAll(loadCharacters().filter((c) => c.id !== id));
}

// React hook: list of characters, reactive to changes in this tab and others
export function useCharacters() {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    setCharacters(loadCharacters());
  }, []);

  useEffect(() => {
    refresh();
    setReady(true);
    const onChange = () => refresh();
    window.addEventListener("storage", onChange);
    window.addEventListener("gb-characters-changed", onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener("gb-characters-changed", onChange);
    };
  }, [refresh]);

  return { characters, ready, refresh };
}

export function useCharacter(id: string | undefined) {
  const [character, setCharacter] = useState<Character | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!id) {
      setReady(true);
      return;
    }
    setCharacter(getCharacter(id));
    setReady(true);
    const onChange = () => setCharacter(getCharacter(id));
    window.addEventListener("gb-characters-changed", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("gb-characters-changed", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [id]);

  return { character, ready };
}
