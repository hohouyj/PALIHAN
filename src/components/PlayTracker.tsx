"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  antingAnting,
  statuses as statusData,
  legendArc,
  legendRow,
  ADVANCEMENT_TABLE,
  ALIGNMENT_MAX,
  ATTRIBUTE_MAX,
  LEGEND_MAX,
  LEGEND_MILESTONES,
  MAX_EQUIPPED_TECHNIQUES,
  MILESTONES_TO_GROW,
  MOON_SIZES,
} from "@/lib/data";
import { upsertCharacter } from "@/lib/storage";
import { knownTechniques, plainTechniques } from "@/lib/rules";
import { ELEMENTS, type ActiveStatus, type Character, type Element } from "@/lib/types";

const ABILITIES = ["BRV", "FTH", "POS", "RES", "SPD"] as const;
const BASE_ALIGNMENT_TOTAL = 14; // 4+3+3+2+2 at creation
const BASE_ABILITY_TOTAL = 15; // each Martial Ability starts at 3

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Expand "[Ability] Up" / "[Element] Vulnerability" style entries into concrete choices.
function statusChoices() {
  const out: { name: string; type: "boon" | "bane"; effect: string }[] = [];
  const add = (list: { name: string; effect: string }[], type: "boon" | "bane") => {
    for (const s of list) {
      if (s.name.startsWith("[Ability]")) {
        for (const a of ABILITIES) out.push({ name: s.name.replace("[Ability]", a), type, effect: s.effect });
      } else if (s.name.startsWith("[Element]")) {
        for (const e of ELEMENTS) out.push({ name: s.name.replace("[Element]", cap(e)), type, effect: s.effect });
      } else out.push({ name: s.name, type, effect: s.effect });
    }
  };
  add(statusData.boons, "boon");
  add(statusData.banes, "bane");
  return out;
}

function Box({ title, children, gold }: { title: string; children: React.ReactNode; gold?: boolean }) {
  return (
    <section className={`rounded-md border-2 ${gold ? "border-gold" : "border-maroon"} bg-white/80`}>
      <h3 className={gold ? "sheet-header-gold" : "sheet-header"}>{title}</h3>
      <div className="space-y-2 p-3 text-sm">{children}</div>
    </section>
  );
}

function Btn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="h-9 min-w-9 rounded border-2 border-maroon/40 bg-white px-2 font-bold text-maroon disabled:opacity-30"
    >
      {children}
    </button>
  );
}

export default function PlayTracker({
  character,
  view,
}: {
  character: Character;
  view: "combat" | "narrative";
}) {
  const combat = view === "combat";
  const c = character;
  const [open, setOpen] = useState(true);
  const [statusPick, setStatusPick] = useState("");
  const [moonName, setMoonName] = useState("");
  const [moonSize, setMoonSize] = useState<number>(4);
  const [moonKind, setMoonKind] = useState<"impending" | "progress">("impending");
  const [antingPick, setAntingPick] = useState("");
  const [note, setNote] = useState("");

  const choices = useMemo(statusChoices, []);
  const arc = legendArc(c.legend);
  const row = legendRow(c.legend);
  const marks = c.legendMarks ?? [false, false, false, false, false];
  const markCount = marks.filter(Boolean).length;
  const known = knownTechniques(c); // plain Techniques + free Enlightenments (p.194)
  const plainCount = plainTechniques(c).length;
  const equipped = c.equippedTechniques ?? [];
  const equippedPlain = known.filter((t) => equipped.includes(t.name) && !t.isEnlightenment).length;
  const equippedEnl = known.filter((t) => equipped.includes(t.name) && t.isEnlightenment).length;
  const equippedAnting = c.equippedAnting ?? [];
  const ownedAnting = c.ownedAnting ?? [];
  const activeStatuses = c.statuses ?? [];
  const moons = c.moons ?? [];

  // Derived "unspent" counts from the Advancement Table.
  const extra = c.extraGrowths ?? 0;
  const techAllowed = row.techniques + extra;
  const abilityTotal = Object.values(c.attributes).reduce((a, b) => a + b, 0);
  const alignTotal = Object.values(c.alignments).reduce((a, b) => a + b, 0);
  const unspentTech = techAllowed - plainCount;
  const unspentAbility = row.martialAbilityPoints - (abilityTotal - BASE_ABILITY_TOTAL);
  const unspentAlign = BASE_ALIGNMENT_TOTAL + c.legend - alignTotal;

  function save(p: Partial<Character>) {
    upsertCharacter({ ...c, ...p });
  }

  // ---- Statuses (rulebook p.60) ----
  function gainStatus() {
    const ch = choices.find((x) => x.name === statusPick);
    if (!ch) return;
    const dur = 1; // durations are stated per source; start at 1 and adjust with +/-
    const existing = activeStatuses.find((s) => s.name === ch.name);
    const next: ActiveStatus[] = existing
      ? activeStatuses.map((s) => (s.name === ch.name ? { ...s, die: Math.min(6, s.die + dur) } : s))
      : [...activeStatuses, { name: ch.name, die: dur, type: ch.type }];
    save({ statuses: next });
  }
  const setDie = (name: string, die: number) =>
    save({ statuses: activeStatuses.map((s) => (s.name === name ? { ...s, die: clamp(die, 1, 6) } : s)) });
  const removeStatus = (name: string) => save({ statuses: activeStatuses.filter((s) => s.name !== name) });
  // ---- Legend (p.48, p.192) ----
  const toggleMark = (i: number) => save({ legendMarks: marks.map((m, j) => (j === i ? !m : m)) });
  function growLegend() {
    if (c.legend >= LEGEND_MAX) {
      // Past Legend 8 you gain a new Technique instead of a Legend.
      save({ legendMarks: [false, false, false, false, false], extraGrowths: extra + 1 });
      setNote("Legend is already 8: you gain a new Technique instead.");
      return;
    }
    const next = c.legend + 1;
    save({ legend: next, legendMarks: [false, false, false, false, false] });
    setNote(
      `Legend ${next}. Gain 2 new Techniques, +1 Alignment (max ${ALIGNMENT_MAX}), +1 Martial Ability (max ${ATTRIBUTE_MAX})` +
        (next === 3 || next === 6 ? `, and a new form: Arc ${legendArc(next).arc} (${legendArc(next).formName}).` : ".") +
        ([1, 3, 5, 7].includes(next) ? " You also gain an Anting-Anting." : ""),
    );
  }
  const bumpAbility = (k: keyof Character["attributes"]) =>
    save({ attributes: { ...c.attributes, [k]: Math.min(ATTRIBUTE_MAX, c.attributes[k] + 1) } });
  const bumpAlignment = (k: Element) =>
    save({ alignments: { ...c.alignments, [k]: Math.min(ALIGNMENT_MAX, c.alignments[k] + 1) } });

  // ---- Moons (p.44) ----
  function addMoon() {
    if (!moonName.trim()) return;
    save({ moons: [...moons, { id: uid(), name: moonName.trim(), crescents: moonSize, filled: 0, kind: moonKind }] });
    setMoonName("");
  }
  const fillMoon = (id: string, delta: number) =>
    save({ moons: moons.map((m) => (m.id === id ? { ...m, filled: clamp(m.filled + delta, 0, m.crescents) } : m)) });
  const removeMoon = (id: string) => save({ moons: moons.filter((m) => m.id !== id) });

  // ---- Equipped Techniques (p.195): 10 + one Enlightenment ----
  function toggleEquip(name: string, isEnl: boolean) {
    const has = equipped.includes(name);
    if (has) return save({ equippedTechniques: equipped.filter((n) => n !== name) });
    if (isEnl ? equippedEnl >= 1 : equippedPlain >= MAX_EQUIPPED_TECHNIQUES) return;
    save({ equippedTechniques: [...equipped, name] });
  }

  // ---- Anting-Anting (p.192, p.312) ----
  const setCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of equippedAnting) {
      const a = antingAnting.find((x) => x.name === n);
      if (a?.set) m.set(a.set.name, (m.get(a.set.name) ?? 0) + 1);
    }
    return m;
  }, [equippedAnting]);
  function equipAnting() {
    if (!antingPick || !ownedAnting.includes(antingPick) || equippedAnting.includes(antingPick) || equippedAnting.length >= arc.antingSlots) return;
    save({ equippedAnting: [...equippedAnting, antingPick] });
    setAntingPick("");
  }

  return (
    <div className="no-print rounded-md border-2 border-maroon bg-parchment/60 p-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-maroon">
          {combat ? "Statuses & Loadout" : "Legend & Moons"}
        </h2>
        <button type="button" className="btn-outline" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {note && (
        <p role="status" className="mt-2 rounded border border-gold bg-gold/10 p-2 text-sm">
          {note}{" "}
          <button type="button" className="underline" onClick={() => setNote("")}>
            dismiss
          </button>
        </p>
      )}
      {open && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {/* Statuses */}
          {combat && (
          <Box title="Status Effects">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Status to gain"
                className="field-input max-w-[14rem]"
                value={statusPick}
                onChange={(e) => setStatusPick(e.target.value)}
              >
                <option value="">Gain a status…</option>
                <optgroup label="Boons">
                  {choices.filter((x) => x.type === "boon").map((x) => (
                    <option key={x.name} value={x.name}>{x.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Banes">
                  {choices.filter((x) => x.type === "bane").map((x) => (
                    <option key={x.name} value={x.name}>{x.name}</option>
                  ))}
                </optgroup>
              </select>
              <button type="button" className="btn-primary" onClick={gainStatus} disabled={!statusPick}>
                Gain (1)
              </button>
            </div>
            {activeStatuses.length === 0 && <p className="text-ink/60">No active statuses.</p>}
            <ul className="space-y-1">
              {activeStatuses.map((s) => {
                const info = choices.find((x) => x.name === s.name);
                return (
                  <li key={s.name} className="rounded border border-maroon/20 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-semibold ${s.type === "bane" ? "text-red-800" : "text-green-800"}`}>
                        {s.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <Btn label={`${s.name} duration down`} onClick={() => setDie(s.name, s.die - 1)} disabled={s.die <= 1}>−</Btn>
                        <span className="w-8 text-center font-display text-lg font-bold">d{s.die}</span>
                        <Btn label={`${s.name} duration up`} onClick={() => setDie(s.name, s.die + 1)} disabled={s.die >= 6}>+</Btn>
                        <Btn label={`Remove ${s.name}`} onClick={() => removeStatus(s.name)}>×</Btn>
                      </div>
                    </div>
                    {info && <p className="mt-1 text-xs text-ink/70">{info.effect}</p>}
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-ink/60">
              The Status Die ticks down 1 at the end of each of your Fulminations and the status ends when it
              would go below 1. Gaining a status you already have adds to its duration (max 6).
            </p>
          </Box>
          )}

          {/* Legend */}
          {!combat && (
          <Box title={`Legend ${c.legend} · Arc ${arc.arc} ${arc.name}`} gold>
            <p className="font-semibold">Downtime milestones: mark {MILESTONES_TO_GROW}+ and your Legend Grows.</p>
            <ul className="space-y-1">
              {LEGEND_MILESTONES.map((m, i) => (
                <li key={m}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-gold"
                      checked={!!marks[i]}
                      onChange={() => toggleMark(i)}
                    />
                    <span>{m}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className="btn-primary" disabled={markCount < MILESTONES_TO_GROW} onClick={growLegend}>
              {c.legend >= LEGEND_MAX ? "Grow (gain a Technique)" : "Your Legend Grows"} ({markCount}/{MILESTONES_TO_GROW})
            </button>
            <div className="rounded border border-gold/40 bg-gold/5 p-2">
              <p className="font-semibold text-gold-dark">Advancement Table at Legend {Math.min(c.legend, LEGEND_MAX)}</p>
              <ul className="mt-1 space-y-1">
                <li>
                  Techniques: {plainCount} of {techAllowed}
                  {unspentTech > 0 && <strong className="text-maroon"> — pick {unspentTech} more</strong>}
                  {unspentTech < 0 && <strong className="text-red-700"> — {-unspentTech} over the table</strong>}
                  {unspentTech !== 0 && (
                    <>
                      {" "}
                      <Link href={`/characters/${c.id}/edit`} className="underline">
                        edit
                      </Link>
                    </>
                  )}
                </li>
                <li>
                  Martial Ability points spent: {abilityTotal - BASE_ABILITY_TOTAL} of {row.martialAbilityPoints}
                  {unspentAbility > 0 && <strong className="text-maroon"> — {unspentAbility} to spend</strong>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(["brv", "fth", "pos", "res", "spd"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className="rounded border border-maroon/40 px-2 py-0.5 text-xs disabled:opacity-30"
                        disabled={unspentAbility <= 0 || c.attributes[k] >= ATTRIBUTE_MAX}
                        onClick={() => bumpAbility(k)}
                      >
                        {k.toUpperCase()} {c.attributes[k]} +1
                      </button>
                    ))}
                  </div>
                </li>
                <li>
                  Alignment points: {alignTotal - BASE_ALIGNMENT_TOTAL} of {c.legend} gained
                  {unspentAlign > 0 && <strong className="text-maroon"> — {unspentAlign} to spend</strong>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {ELEMENTS.map((el) => (
                      <button
                        key={el}
                        type="button"
                        className="rounded border border-maroon/40 px-2 py-0.5 text-xs disabled:opacity-30"
                        disabled={unspentAlign <= 0 || c.alignments[el] >= ALIGNMENT_MAX}
                        onClick={() => bumpAlignment(el)}
                      >
                        {cap(el)} {c.alignments[el]} +1
                      </button>
                    ))}
                  </div>
                </li>
                <li>Anting-Anting slots: {row.antingSlots}</li>
              </ul>
              <p className="mt-1 text-xs text-ink/60">
                Advancement Table (p.193): {ADVANCEMENT_TABLE.length} rows, Legend 0 to 8. Past Legend 8 each growth is a new Technique.
              </p>
            </div>
          </Box>
          )}

          {!combat && (<>
          {/* Moons */}
          <Box title="Moons (progress clocks)">
            <ul className="space-y-2">
              {moons.map((m) => (
                <li key={m.id} className="rounded border border-maroon/20 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {m.name} <span className="text-xs font-normal text-ink/60">({m.kind}, {m.crescents})</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <Btn label={`${m.name} unfill`} onClick={() => fillMoon(m.id, -1)} disabled={m.filled <= 0}>−</Btn>
                      <Btn label={`${m.name} fill`} onClick={() => fillMoon(m.id, 1)} disabled={m.filled >= m.crescents}>+</Btn>
                      <Btn label={`Remove ${m.name}`} onClick={() => removeMoon(m.id)}>×</Btn>
                    </div>
                  </div>
                  <div className="mt-1 flex gap-1" aria-label={`${m.filled} of ${m.crescents} crescents filled`}>
                    {Array.from({ length: m.crescents }, (_, i) => (
                      <span
                        key={i}
                        className={`h-5 w-5 rounded-full border-2 border-maroon ${i < m.filled ? "bg-maroon" : "bg-white"}`}
                      />
                    ))}
                  </div>
                  {m.filled >= m.crescents && <p className="mt-1 font-semibold text-maroon">Moon is full.</p>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <input
                className="field-input max-w-[12rem]"
                placeholder="Moon name"
                aria-label="Moon name"
                value={moonName}
                onChange={(e) => setMoonName(e.target.value)}
              />
              <select aria-label="Crescents" className="field-input w-auto" value={moonSize} onChange={(e) => setMoonSize(+e.target.value)}>
                {MOON_SIZES.map((n) => (
                  <option key={n} value={n}>{n} crescents</option>
                ))}
              </select>
              <select aria-label="Moon kind" className="field-input w-auto" value={moonKind} onChange={(e) => setMoonKind(e.target.value as "impending" | "progress")}>
                <option value="impending">Impending</option>
                <option value="progress">Progress</option>
              </select>
              <button type="button" className="btn-outline" onClick={addMoon}>Add Moon</button>
            </div>
          </Box>

          </>)}

          {combat && (<>
          {/* Equipped Techniques */}
          <Box title={`Equipped Techniques ${equippedPlain}/${MAX_EQUIPPED_TECHNIQUES} + Enlightenment ${equippedEnl}/1`} gold>
            {known.length === 0 && <p className="text-ink/60">No techniques known yet.</p>}
            <ul className="space-y-1">
              {known.map((t) => {
                const on = equipped.includes(t.name);
                const full = t.isEnlightenment ? equippedEnl >= 1 : equippedPlain >= MAX_EQUIPPED_TECHNIQUES;
                return (
                  <li key={t.name}>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-gold"
                        checked={on}
                        disabled={!on && full}
                        onChange={() => toggleEquip(t.name, t.isEnlightenment)}
                      />
                      <span>{t.name}</span>
                      {t.isEnlightenment && <span className="tag bg-gold text-white">Enlightenment</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-ink/60">You can only swap equipped Techniques at Downtime (p.195).</p>
          </Box>

          {/* Anting-Anting */}
          <Box title={`Anting-Anting ${equippedAnting.length}/${arc.antingSlots} slots`} gold>
            <ul className="space-y-2">
              {equippedAnting.map((n) => {
                const a = antingAnting.find((x) => x.name === n);
                return (
                  <li key={n} className="rounded border border-gold/40 p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-maroon">{n}</span>
                      <Btn label={`Unequip ${n}`} onClick={() => save({ equippedAnting: equippedAnting.filter((x) => x !== n) })}>×</Btn>
                    </div>
                    {a && <p className="text-xs">{a.effect}</p>}
                    {a?.set && (
                      <p className="text-xs text-ink/70">
                        {a.set.name.replace(/\(\d+\/(\d+)\)/, `(${setCounts.get(a.set.name) ?? 0}/$1)`)}: {a.set.effect}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex gap-2">
              <select
                aria-label="Anting-Anting to equip"
                className="field-input"
                value={antingPick}
                onChange={(e) => setAntingPick(e.target.value)}
              >
                <option value="">{ownedAnting.length === 0 ? "No Anting-Anting owned" : "Equip an Anting-Anting…"}</option>
                {antingAnting
                  .filter((a) => ownedAnting.includes(a.name) && !equippedAnting.includes(a.name))
                  .map((a) => (
                    <option key={a.name} value={a.name}>{a.name}</option>
                  ))}
              </select>
              <button
                type="button"
                className="btn-outline"
                disabled={!antingPick || equippedAnting.length >= arc.antingSlots}
                onClick={equipAnting}
              >
                Equip
              </button>
            </div>
            {ownedAnting.length === 0 && (
              <p className="text-xs text-ink/60">Add the Anting-Anting you own in the Narrative tab, under Inventory.</p>
            )}
            {equippedAnting.length >= arc.antingSlots && (
              <p className="text-xs text-ink/60">All {arc.antingSlots} slots are full. Unequip one to swap.</p>
            )}
          </Box>
          </>)}
        </div>
      )}
    </div>
  );
}
