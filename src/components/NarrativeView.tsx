"use client";

import { useState } from "react";
import {
  antingAnting,
  debtLimit,
  downtime,
  honorRules,
  legendArc,
  HONOR_MAX,
  HONOR_UI_MIN,
} from "@/lib/data";
import { upsertCharacter } from "@/lib/storage";
import { automaticAnting, armorPieces } from "@/lib/rules";
import type { Character, DebtEntry, InventoryItem } from "@/lib/types";
import RulesCheck from "./RulesCheck";
import { Section, Stepper } from "./ui";

// Play-first Narrative view, ordered by how often each thing comes up between
// fights (rulebook pp.44-52): Honor & Debt -> Downtime -> who you are -> notes.
// Legend milestones and Moons live in the tracker below.

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const uid = () => Math.random().toString(36).slice(2, 10);
const roll = (sides: number) => 1 + Math.floor(Math.random() * sides);

function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded bg-maroon/5 px-2 py-1">
      <p className="text-[10px] font-bold uppercase text-maroon">{label}</p>
      <p className="whitespace-pre-line text-sm">{value || "—"}</p>
    </div>
  );
}

export default function NarrativeView({ character }: { character: Character }) {
  const c = character;
  const arc = legendArc(c.legend);
  const limit = debtLimit(c.legend);
  const debts = c.debts ?? [];
  const owedToMe = debts.filter((d) => !d.owedByMe);
  const iOwe = debts.filter((d) => d.owedByMe);
  const marks = (c.legendMarks ?? []).filter(Boolean).length;
  const actionsLeft = clamp(c.downtimeActions ?? 0, 0, downtime.maxActions);

  const [note, setNote] = useState("");
  const [theyOwe, setTheyOwe] = useState("");
  const [iOweName, setIOweName] = useState("");
  const [influenceRolls, setInfluenceRolls] = useState<Record<number, number>>({});
  const [dtRolls, setDtRolls] = useState<Record<string, { value: number; text: string }>>({});
  const [notes, setNotes] = useState(c.notes ?? "");
  const [rows, setRows] = useState<InventoryItem[]>(c.inventory ?? []);
  const [antingPick, setAntingPick] = useState("");
  const owned = c.ownedAnting ?? [];

  const save = (p: Partial<Character>) => upsertCharacter({ ...c, ...p });
  const setHonor = (v: number) => save({ honor: clamp(v, HONOR_UI_MIN, HONOR_MAX) });

  // ---- Debt (p.46-47) ----
  function addDebt(name: string, owedByMe: boolean) {
    if (!name.trim()) return;
    save({ debts: [...debts, { id: uid(), entity: name.trim(), amount: 1, ...(owedByMe ? { owedByMe: true } : {}) }] });
  }
  function patchDebt(d: DebtEntry, amount: number, extra: Partial<Character> = {}) {
    save({
      ...extra,
      debts: amount <= 0 ? debts.filter((x) => x.id !== d.id) : debts.map((x) => (x.id === d.id ? { ...x, amount } : x)),
    });
  }
  function changeDebt(d: DebtEntry, delta: number) {
    if (delta > 0 && d.amount >= limit) {
      // Over the limit: no more Debt, lose 1 Honor instead.
      setHonor(c.honor - 1);
      setNote(`The Debt limit with ${d.entity} is ${limit}. You gain no more Debt and lose 1 Honor instead (p.46).`);
      return;
    }
    patchDebt(d, d.amount + delta);
  }
  function useDebt(d: DebtEntry) {
    patchDebt(d, d.amount - 1);
    setNote(`Spent 1 of ${d.entity}'s Debt. Choose 1: ${honorRules.debt.usingOptions.join(" / ")}`);
  }
  function payOff(d: DebtEntry) {
    patchDebt(d, d.amount - 1, { honor: clamp(c.honor - 1, HONOR_UI_MIN, HONOR_MAX) });
    setNote(`Spent 1 Honor to cancel 1 Debt owed to ${d.entity} (p.47).`);
  }

  // ---- Inventory: free-form Item | Notes rows, plus owned Anting-Anting (p.312) ----
  const saveRows = (next: InventoryItem[]) => {
    setRows(next);
    save({ inventory: next });
  };
  const editRow = (id: string, p: Partial<InventoryItem>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const addRow = () => saveRows([...rows, { id: uid(), item: "", notes: "" }]);
  const removeRow = (id: string) => saveRows(rows.filter((x) => x.id !== id));
  const importLegacyItems = () =>
    saveRows([
      ...rows,
      ...(c.items ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((item) => ({ id: uid(), item, notes: "" })),
    ]);
  function addAnting() {
    if (!antingPick || owned.includes(antingPick)) return;
    save({ ownedAnting: [...owned, antingPick] });
    setAntingPick("");
  }
  const dropAnting = (n: string) =>
    save({ ownedAnting: owned.filter((x) => x !== n), equippedAnting: (c.equippedAnting ?? []).filter((x) => x !== n) });
  const autoAnting = automaticAnting(c.legend);

  // ---- Honor influence (p.45) ----
  function rollInfluence(i: number) {
    setInfluenceRolls((r) => ({ ...r, [i]: roll(4) }));
  }
  const influenceCost = (i: number) => {
    const row = honorRules.influence.table[i];
    return row.die ? (influenceRolls[i] === undefined ? null : row.base + influenceRolls[i]) : row.base;
  };

  // ---- Downtime (p.48-52) ----
  const enterDowntime = () => save({ downtimeActions: downtime.maxActions });
  const doAction = () => save({ downtimeActions: Math.max(0, actionsLeft - 1) });
  function rollAction(name: string) {
    const a = downtime.actions.find((x) => x.name === name);
    if (!a?.roll) return;
    const value = roll(a.roll.die);
    const row = a.roll.rows.find((r) => value >= r.from && value <= r.to);
    setDtRolls((r) => ({ ...r, [name]: { value, text: row?.text ?? "" } }));
  }

  const debtRow = (d: DebtEntry, mine: boolean) => (
    <li key={d.id} className="space-y-1 rounded border border-maroon/20 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{mine ? `I owe ${d.entity}` : `${d.entity} owes me`}</span>
        <div className="flex items-center gap-1">
          <Stepper
            label={mine ? `I owe ${d.entity} debt` : `${d.entity} debt`}
            value={d.amount}
            min={0}
            onChange={(v) => changeDebt(d, v - d.amount)}
          />
          <span className="text-xs text-ink/60">/ {limit}</span>
        </div>
      </div>
      {mine ? (
        <button
          type="button"
          className="btn-outline"
          aria-label={`Pay ${d.entity} with 1 Honor`}
          disabled={c.honor < 1}
          onClick={() => payOff(d)}
        >
          Pay off 1 with 1 Honor
        </button>
      ) : (
        <button type="button" className="btn-outline" aria-label={`Use ${d.entity} Debt`} onClick={() => useDebt(d)}>
          Spend 1 Debt
        </button>
      )}
    </li>
  );

  return (
    <div className="no-print space-y-3">
      {/* STANDING — pinned while scrolling */}
      <div className="sticky top-0 z-20 rounded-md border-2 border-maroon bg-parchment p-3 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Honor</p>
            <Stepper label="Honor" value={c.honor} min={HONOR_UI_MIN} max={HONOR_MAX} onChange={setHonor} big />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Legend</p>
            <p className="font-display text-2xl font-bold">
              {c.legend}{" "}
              <span className="text-xs font-normal text-ink/60">
                Arc {arc.arc} · {arc.name} · {marks}/5 milestones
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Downtime Actions</p>
            <div className="flex items-center gap-2">
              <Stepper
                label="Downtime actions"
                value={actionsLeft}
                min={0}
                max={downtime.maxActions}
                onChange={(v) => save({ downtimeActions: v })}
              />
              <button type="button" className="btn-primary" onClick={enterDowntime}>
                Enter Downtime
              </button>
            </div>
          </div>
        </div>
        {c.honor <= -1 && (
          <p className="mt-2 font-semibold text-red-700">
            Honor −1 or lower: a true villain. This Kadungganan becomes an NPC (p.45).
          </p>
        )}
        {note && (
          <p role="status" className="mt-2 rounded border border-gold bg-gold/10 p-2 text-sm">
            {note}{" "}
            <button type="button" className="underline" onClick={() => setNote("")}>
              dismiss
            </button>
          </p>
        )}
      </div>

      <RulesCheck character={c} />

      {/* DEBTS */}
      <Section title="Debts">
        <p className="text-xs text-ink/70">
          Limit with one entity: Legend + 2 = <strong>{limit}</strong>. Past the limit you gain no more Debt and lose 1
          Honor instead (p.46).
        </p>
        <h4 className="font-display font-bold text-maroon">Owed to me</h4>
        {owedToMe.length === 0 && <p className="text-ink/60">Nobody owes you yet.</p>}
        <ul className="space-y-2">{owedToMe.map((d) => debtRow(d, false))}</ul>
        <div className="flex gap-2">
          <input
            className="field-input"
            placeholder="Who owes you?"
            aria-label="Debtor"
            value={theyOwe}
            onChange={(e) => setTheyOwe(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (addDebt(theyOwe, false), setTheyOwe(""))}
          />
          <button type="button" className="btn-outline" aria-label="Add debt owed to me" onClick={() => (addDebt(theyOwe, false), setTheyOwe(""))}>
            Add
          </button>
        </div>
        <h4 className="font-display font-bold text-maroon">I owe</h4>
        {iOwe.length === 0 && <p className="text-ink/60">You owe nobody.</p>}
        <ul className="space-y-2">{iOwe.map((d) => debtRow(d, true))}</ul>
        <div className="flex gap-2">
          <input
            className="field-input"
            placeholder="Who do you owe?"
            aria-label="Creditor"
            value={iOweName}
            onChange={(e) => setIOweName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (addDebt(iOweName, true), setIOweName(""))}
          />
          <button type="button" className="btn-outline" aria-label="Add debt I owe" onClick={() => (addDebt(iOweName, true), setIOweName(""))}>
            Add
          </button>
        </div>
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-maroon">How Debt works (p.46-47)</summary>
          <div className="mt-1 space-y-1 text-xs">
            <p>{honorRules.debt.using}</p>
            <ul className="list-disc pl-5">
              {honorRules.debt.usingOptions.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
            <p>
              <strong>Paying off:</strong> {honorRules.debt.payingOff}
            </p>
            <p>
              <strong>Transferring:</strong> {honorRules.debt.transferring}
            </p>
          </div>
        </details>
      </Section>

      {/* HONOR */}
      <Section title="Spend Honor (influence & barter)" gold>
        <p className="text-xs">{honorRules.influence.intro}</p>
        <ul className="space-y-2">
          {honorRules.influence.table.map((row, i) => {
            const cost = influenceCost(i);
            return (
              <li key={row.disposition} className="rounded border border-gold/40 p-2">
                <p className="text-xs">{row.disposition}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-display font-bold text-maroon">Honor: {row.honor}</span>
                  {row.die > 0 && (
                    <button type="button" className="btn-outline" aria-label={`Roll Honor cost ${i + 1}`} onClick={() => rollInfluence(i)}>
                      Roll 1d{row.die}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    aria-label={`Spend Honor ${i + 1}`}
                    disabled={cost === null || c.honor < cost}
                    onClick={() => cost !== null && setHonor(c.honor - cost)}
                  >
                    {cost === null ? "Roll first" : `Spend ${cost} Honor`}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs">
          <strong>Haggling:</strong> {honorRules.barter}
        </p>
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-maroon">When Honor changes (p.45)</summary>
          <div className="mt-1 grid gap-2 text-xs sm:grid-cols-2">
            <div>
              <p className="font-bold text-red-800">Lose Honor when you…</p>
              <ul className="list-disc pl-5">{honorRules.lose.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div>
              <p className="font-bold text-green-800">Gain Honor when you…</p>
              <ul className="list-disc pl-5">{honorRules.gain.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          </div>
        </details>
      </Section>

      {/* DOWNTIME */}
      <Section title={`Downtime · ${actionsLeft}/${downtime.maxActions} actions left`}>
        <p className="text-xs text-ink/70">
          {downtime.intro} On entering Downtime, check your Legend milestones ({marks}/5 marked; 3+ and your Legend Grows)
          in the Legend &amp; Moons box below.
        </p>
        <div className="space-y-2">
          {downtime.actions.map((a) => {
            const r = dtRolls[a.name];
            return (
              <details key={a.name} className="rounded border border-maroon/30 bg-white p-2">
                <summary className="cursor-pointer font-display font-bold text-maroon">
                  {a.name} <span className="text-xs font-normal text-ink/50">p.{a.page}</span>
                </summary>
                <div className="mt-2 space-y-1 text-xs">
                  {a.text.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                  {a.roll && (
                    <table className="w-full text-left">
                      <tbody>
                        {a.roll.rows.map((row) => (
                          <tr
                            key={row.from}
                            className={r && r.value >= row.from && r.value <= row.to ? "bg-gold/20 font-semibold" : ""}
                          >
                            <td className="w-12 align-top font-bold text-maroon">
                              {row.from === row.to ? row.from : `${row.from}-${row.to}`}
                            </td>
                            <td>{row.text}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {r && (
                    <p data-testid={`roll-${a.name}`} className="font-semibold text-maroon">
                      Rolled {r.value}: {r.text}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {a.roll && (
                      <button type="button" className="btn-outline" aria-label={`Roll ${a.name}`} onClick={() => rollAction(a.name)}>
                        Roll d{a.roll.die}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-primary"
                      aria-label={`Do ${a.name}`}
                      disabled={actionsLeft < 1}
                      onClick={doAction}
                    >
                      Do this (uses 1 action)
                    </button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </Section>

      {/* INVENTORY */}
      <Section title="Weapons & Armor">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded bg-maroon/5 px-2 py-1">
            <p className="text-[10px] font-bold uppercase text-maroon">Weapon</p>
            <p>{c.weapon || "—"}</p>
          </div>
          <div className="rounded bg-maroon/5 px-2 py-1">
            <p className="text-[10px] font-bold uppercase text-maroon">Armor</p>
            <p>{c.armor || "—"}</p>
          </div>
        </div>
        <p className="text-xs text-ink/60">
          You begin with 1 weapon and 2 armor pieces. They are purely for fiction (p.194).
          {armorPieces(c.armor) < 2 && c.armor ? " Your armor lists fewer than 2 pieces." : ""} Change them on the Edit page.
        </p>
      </Section>

      {/* INVENTORY */}
      <Section title="Inventory" gold>
        <table className="w-full text-sm" data-testid="inventory">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase text-maroon">
              <th className="w-1/3 pb-1">Item</th>
              <th className="pb-1">Notes</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="pr-1 align-top">
                  <input
                    className="field-input"
                    aria-label={`Item ${i + 1}`}
                    value={r.item}
                    onChange={(e) => editRow(r.id, { item: e.target.value })}
                    onBlur={() => save({ inventory: rows })}
                  />
                </td>
                <td className="pr-1 align-top">
                  <input
                    className="field-input"
                    aria-label={`Notes ${i + 1}`}
                    value={r.notes}
                    onChange={(e) => editRow(r.id, { notes: e.target.value })}
                    onBlur={() => save({ inventory: rows })}
                  />
                </td>
                <td className="align-top">
                  <button type="button" aria-label={`Delete row ${i + 1}`} className="h-9 w-9 rounded border-2 border-maroon/40 font-bold text-maroon" onClick={() => removeRow(r.id)}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="text-ink/60">Nothing yet. Add items you are given or find.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline" onClick={addRow}>
            Add item
          </button>
          {rows.length === 0 && (c.items ?? "").trim() && (
            <button type="button" className="btn-outline" onClick={importLegacyItems}>
              Import from the Items text on the Edit page
            </button>
          )}
        </div>
      </Section>

      {/* ANTING-ANTING */}
      <Section title={`Anting-Anting · ${owned.length} owned`} gold>
        <h4 className="font-display font-bold text-maroon">
          Owned <span className="text-xs font-normal text-ink/60">equip them in the Combat tab</span>
        </h4>
        <p className="text-xs text-ink/70">
          You gain one automatically at Legend 1, 3, 5 and 7 (so {autoAnting} at Legend {c.legend}), and more from the
          fiction. Each is unique (p.312).
        </p>
        <ul className="space-y-1">
          {owned.map((n) => {
            const a = antingAnting.find((x) => x.name === n);
            const worn = (c.equippedAnting ?? []).includes(n);
            return (
              <li key={n} className="flex items-start justify-between gap-2 rounded border border-gold/40 p-2">
                <div>
                  <p className="font-semibold text-maroon">
                    {n} {worn && <span className="tag bg-gold text-white">equipped</span>}
                  </p>
                  {a && <p className="text-xs">{a.effect}</p>}
                </div>
                <button type="button" aria-label={`Drop ${n}`} className="h-9 w-9 shrink-0 rounded border-2 border-maroon/40 font-bold text-maroon" onClick={() => dropAnting(n)}>
                  ×
                </button>
              </li>
            );
          })}
        </ul>
        {owned.length < autoAnting && (
          <p className="text-xs font-semibold text-maroon">
            You are owed {autoAnting - owned.length} more Anting-Anting from your Legend. Pick it below.
          </p>
        )}
        <div className="flex gap-2">
          <select aria-label="Anting-Anting to own" className="field-input" value={antingPick} onChange={(e) => setAntingPick(e.target.value)}>
            <option value="">Add an Anting-Anting…</option>
            {antingAnting.filter((a) => !owned.includes(a.name)).map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn-outline" aria-label="Add Anting-Anting" disabled={!antingPick} onClick={addAnting}>
            Add
          </button>
        </div>
      </Section>

      {/* WHO YOU ARE */}
      <Section title="Who you are" gold>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Conviction" value={c.background?.conviction} />
          <Fact label="Folk" value={c.folk} />
          <Fact label="Culture" value={c.culture?.name ? cap(c.culture.name) : undefined} />
          <Fact label="Subculture" value={c.culture?.subculture} />
          <Fact label="Lineage" value={c.culture?.lineage} />
          <Fact label="Social Standing" value={c.culture?.socialStanding} />
          <Fact label="Conjuncture" value={c.background?.conjuncture} />
          <Fact label="Complications" value={c.background?.complications} />
          <Fact label="Items" value={c.items} />
        </div>
        {c.warband && (c.warband.name || c.warband.nature || c.warband.conviction || c.warband.howMet) && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Warband" value={c.warband.name} />
            <Fact label="Nature" value={c.warband.nature} />
            <Fact label="Warband Conviction" value={c.warband.conviction} />
            <Fact label="How you met" value={c.warband.howMet} />
          </div>
        )}
        <p className="text-xs text-ink/60">
          {c.name || "Unnamed"}
          {c.pronouns ? ` (${c.pronouns})` : ""}, played by {c.player || "—"}. Change these on the Edit page.
        </p>
      </Section>

      <Section title="Session notes">
        <textarea
          aria-label="Session notes"
          className="field-input min-h-28 w-full"
          placeholder="Names, promises, clues, who to ask next…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (c.notes ?? "") && save({ notes })}
        />
      </Section>
    </div>
  );
}
