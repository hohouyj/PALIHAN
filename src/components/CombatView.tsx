"use client";

import { attackConditions, attackPool, attackThreshold, resolveCast, type AttackType, type CastResult } from "@/lib/cast";
import { useState } from "react";
import {
  antingAnting,
  combatRules,
  disciplines,
} from "@/lib/data";
import { upsertCharacter } from "@/lib/storage";
import type { Character, CombatState } from "@/lib/types";
import { innateElements, knownTechniques } from "@/lib/rules";
import { Section, Stepper } from "./ui";

// Play-first Combat view, ordered by how often each thing is needed in a Fulmination
// (rulebook p.57-60): vitals -> Beats & actions -> attack roll -> abilities ->
// Inflict Violences -> equipped Techniques / Anting-Anting -> reference.

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const roll = (sides: number) => 1 + Math.floor(Math.random() * sides);

type Ab = "brv" | "fth" | "pos" | "res" | "spd";
const ABILITY_KEYS: Ab[] = ["brv", "fth", "pos", "res", "spd"];

export default function CombatView({ character }: { character: Character }) {
  const c = character;
  const cb: CombatState = { block: 0, defends: 0, thunderbolt: 0, beats: 0, attacks: 0, strike: 1, ...c.combat };
  const statuses = c.statuses ?? [];
  const innate = innateElements(c);
  const critical = c.hp.max > 0 && c.hp.current === 0;

  const [calcAb, setCalcAb] = useState<"brv" | "fth">("brv");
  const [vantage, setVantage] = useState(false);
  const [sharp, setSharp] = useState(false);
  const [dull, setDull] = useState(false);
  const [atkType, setAtkType] = useState<AttackType>("melee");
  const [flanking, setFlanking] = useState(false);
  const [cover, setCover] = useState(false);
  const [adjRanged, setAdjRanged] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [defPool, setDefPool] = useState(3);
  const [mods, setMods] = useState({ skewering: false, overwhelming: false, targetEviscerate: false, targetSunder: false, targetConditioning: false, targetVulnerability: false });
  const [trueHits, setTrueHits] = useState(0);
  const [result, setResult] = useState<null | { atk: number[]; def: number[]; r: CastResult }>(null);

  const save = (p: Partial<Character>) => upsertCharacter({ ...c, ...p });
  const setCb = (p: Partial<CombatState>) => save({ combat: { ...cb, ...p } });
  const setHp = (v: number) => save({ hp: { ...c.hp, current: clamp(v, 0, c.hp.max) } });

  // Effective Martial Abilities: "<Ability> Up" +2, "<Ability> Down" -2 (p.60).
  const eff = (k: Ab) => {
    const K = k.toUpperCase();
    let v = c.attributes[k];
    if (statuses.some((s) => s.name === `${K} Up`)) v += 2;
    if (statuses.some((s) => s.name === `${K} Down`)) v -= 2;
    return v;
  };

  const disc = disciplines.find((d) => d.name === c.disciplines[0]);
  const known = knownTechniques(c);
  const equippedNames = c.equippedTechniques ?? [];
  const equipped = known.filter((t) => equippedNames.includes(t.name));
  const shownTechs = equipped.length > 0 ? equipped : known;
  const anting = (c.equippedAnting ?? [])
    .map((n) => antingAnting.find((a) => a.name === n))
    .filter((a): a is NonNullable<typeof a> => !!a);

  // ---- Fulmination ----
  const beginFulmination = () => setCb({ beats: combatRules.beatsPerFulmination, attacks: 0 });
  function endFulmination() {
    save({
      statuses: statuses.filter((s) => s.die > 1).map((s) => ({ ...s, die: s.die - 1 })),
      combat: { ...cb, beats: 0, attacks: 0 },
    });
  }
  function useAction(name: string, cost: number) {
    setCb({
      beats: Math.max(0, cb.beats - cost),
      attacks: name === "Inflict Violence" ? cb.attacks + 1 : cb.attacks,
      defends: name === "Deflect" ? cb.defends + 1 : cb.defends,
    });
  }
  function newViolence() {
    save({
      hp: { ...c.hp, current: c.hp.max }, // you begin all fights with full HP (p.60)
      statuses: [],
      combat: { block: 0, defends: 0, thunderbolt: 0, beats: 0, attacks: 0, strike: 1 },
    });
    setResult(null);
  }

  // ---- Violence Cast (p.58) ----
  const nextAttack = cb.attacks + 1;
  const attackerUnbalance = statuses.some((st) => st.name === "Unbalance"); // you discard the first Hit (p.60)
  const cond = attackConditions({ type: atkType, vantage, flanking, cover, adjacentRanged: adjRanged, sharpness: sharp, dullness: dull });
  const { combo, pool } = attackPool(eff(calcAb), { vantage: cond.vantage, bonus, attackNumber: nextAttack });
  const thr = attackThreshold(cond.sharpness, cond.dullness); // Sharpness and Dullness cancel out
  const defKey = calcAb === "brv" ? "POS" : "RES";
  const castInput = { sharpness: cond.sharpness, dullness: cond.dullness, ...mods, trueHits, attackerUnbalance };

  function rollCast() {
    const atk = Array.from({ length: pool }, () => roll(10));
    const def = Array.from({ length: Math.max(1, defPool) }, () => roll(8));
    setResult({ atk, def, r: resolveCast({ atk, def, ...castInput }) });
  }

  return (
    <div className="no-print space-y-3">
      {/* VITALS — pinned while scrolling */}
      <div className="sticky top-0 z-20 rounded-md border-2 border-maroon bg-parchment p-3 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase text-maroon">HP</p>
            <div className="flex items-center gap-2">
              <Stepper label="HP" value={c.hp.current} min={0} max={c.hp.max} onChange={setHp} big />
              <span className="font-display text-xl text-ink/60">/ {c.hp.max}</span>
              <button type="button" aria-label="Heal to full" className="btn-outline" onClick={() => setHp(c.hp.max)}>
                Full
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Block</p>
            <Stepper label="Block" value={cb.block} onChange={(v) => setCb({ block: v })} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Banked Defends</p>
            <Stepper label="Defends" value={cb.defends} onChange={(v) => setCb({ defends: v })} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Thunderbolt</p>
            <Stepper label="Thunderbolt" value={cb.thunderbolt} onChange={(v) => setCb({ thunderbolt: v })} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-maroon">Strike</p>
            <Stepper label="Strike" value={cb.strike} min={1} onChange={(v) => setCb({ strike: v })} />
          </div>
        </div>
        {critical && (
          <p className="mt-2 font-semibold text-red-700">
            Critical (0 HP). You can still Fulminate. An Attack or Fray that would take you below 0 lets the attacker
            inflict a Deathblow, and you are Defeated (p.60).
          </p>
        )}
        {statuses.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1" aria-label="Active statuses">
            {statuses.map((s) => (
              <li
                key={s.name}
                className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                  s.type === "bane" ? "border-red-700 bg-red-50 text-red-800" : "border-green-700 bg-green-50 text-green-800"
                }`}
              >
                {s.name} · d{s.die}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* FULMINATION */}
      <Section title={`Your Fulmination · ${cb.beats}/${combatRules.beatsPerFulmination} Beats`}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" onClick={beginFulmination}>
            Begin Fulmination
          </button>
          <span aria-label="Beats left" className="flex gap-1">
            {Array.from({ length: combatRules.beatsPerFulmination }, (_, i) => (
              <span
                key={i}
                className={`h-6 w-6 rounded-full border-2 border-maroon ${i < cb.beats ? "bg-maroon" : "bg-white"}`}
              />
            ))}
          </span>
          <button type="button" className="btn-outline" onClick={endFulmination}>
            End of Fulmination
          </button>
        </div>
        <p className="text-xs text-ink/70">
          <strong>Start:</strong> {combatRules.start}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {combatRules.actions.map((a) => (
            <button
              key={a.name}
              type="button"
              aria-label={`Use ${a.name}`}
              disabled={cb.beats < a.cost}
              onClick={() => useAction(a.name, a.cost)}
              className="rounded border-2 border-maroon/40 bg-white p-2 text-left disabled:opacity-40"
            >
              <span className="font-display font-bold text-maroon">
                {a.name} [{a.cost}]
                {a.name === "Stride" && ` · ${eff("spd")} squares`}
                {a.name === "Leap" && ` · rush ${Math.ceil(eff("spd") / 2)}`}
                {a.name === "Surge" && ` · heal ${Math.ceil(c.hp.max / 4)}`}
              </span>
              <span className="block text-xs text-ink/80">{a.text}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-ink/70">
          <strong>End:</strong> {combatRules.end}
        </p>
      </Section>

      {/* VIOLENCE CAST */}
      <Section title="Violence Cast (Attack)">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1">
            Attack with
            <select aria-label="Attack ability" className="field-input w-auto" value={calcAb} onChange={(e) => setCalcAb(e.target.value as "brv" | "fth")}>
              <option value="brv">BRV (vs POS)</option>
              <option value="fth">FTH (vs RES)</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            Attack type
            <select aria-label="Attack type" className="field-input w-auto" value={atkType} onChange={(e) => setAtkType(e.target.value as AttackType)}>
              <option value="melee">Melee</option>
              <option value="ranged">Ranged</option>
              <option value="area">Area</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={vantage && atkType !== "area"} disabled={atkType === "area"} onChange={(e) => setVantage(e.target.checked)} /> Vantage (+1)
          </label>
          {atkType === "melee" && (
            <label className="flex items-center gap-1"><input type="checkbox" checked={flanking} onChange={(e) => setFlanking(e.target.checked)} /> Flanking (Sharpness)</label>
          )}
          {atkType === "ranged" && (
            <label className="flex items-center gap-1"><input type="checkbox" checked={adjRanged} onChange={(e) => setAdjRanged(e.target.checked)} /> Target is adjacent to you (Dullness)</label>
          )}
          <label className="flex items-center gap-1"><input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} /> Target behind cover (Dullness)</label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={sharp} onChange={(e) => setSharp(e.target.checked)} /> Sharpness
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={dull} onChange={(e) => setDull(e.target.checked)} /> Dullness
          </label>
          <label className="flex items-center gap-1">
            Other dice
            <input type="number" aria-label="Other attack dice" className="field-input w-16" value={bonus} onChange={(e) => setBonus(Number(e.target.value) || 0)} />
          </label>
          <label className="flex items-center gap-1">
            Target {defKey} (d8)
            <input type="number" min={1} aria-label="Target defense dice" className="field-input w-16" value={defPool} onChange={(e) => setDefPool(Math.max(1, Number(e.target.value) || 1))} />
          </label>
        </div>
        <p data-testid="cast-summary" className="font-semibold">
          Roll {pool}d10 · Hit on {thr}+ (a 10 is 2 Hits)
          {combo > 0 && ` · Combo Breaker −${combo}d (attack #${nextAttack} this Fulmination)`}
        </p>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="text-xs font-bold uppercase text-maroon">This attack</legend>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.skewering} onChange={(e) => setMods({ ...mods, skewering: e.target.checked })} /> Skewering</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.overwhelming} onChange={(e) => setMods({ ...mods, overwhelming: e.target.checked })} /> Overwhelming</label>
          <label className="flex items-center gap-1">
            True Hits
            <input type="number" min={0} aria-label="True Hits" className="field-input w-16" value={trueHits} onChange={(e) => setTrueHits(Math.max(0, Number(e.target.value) || 0))} />
          </label>
        </fieldset>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="text-xs font-bold uppercase text-maroon">Target</legend>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.targetEviscerate} onChange={(e) => setMods({ ...mods, targetEviscerate: e.target.checked })} /> Eviscerate</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.targetSunder} onChange={(e) => setMods({ ...mods, targetSunder: e.target.checked })} /> Sunder</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.targetConditioning} onChange={(e) => setMods({ ...mods, targetConditioning: e.target.checked })} /> Conditioning (+1 Defend)</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={mods.targetVulnerability} onChange={(e) => setMods({ ...mods, targetVulnerability: e.target.checked })} /> Vulnerability (+1 Hit)</label>
        </fieldset>
        <p className="text-xs text-ink/70">
          Target rolls {defKey} d8s: 6+ is a Defend (7+ with Sunder) and cancels 1 Hit.
          {attackerUnbalance && " You have Unbalance: the first Hit is discarded."}  Area attacks get neither vantage nor flanking. A Bravery+Faith attack defends against the higher of POS or RES: enter that number. Block is not applied here.
        </p>
        <button type="button" className="btn-primary" onClick={rollCast}>
          Roll Violence Cast
        </button>
        {result && (
          <div data-testid="cast-result" className="rounded border border-maroon/30 bg-white p-2">
            <p>
              Attack Teeth: {result.atk.map((d, i) => (
                <span key={i} className={d >= result.r.threshold ? "font-bold text-maroon" : "text-ink/50"}>{d} </span>
              ))}
            </p>
            <p>
              Defense Teeth: {result.def.map((d, i) => (
                <span key={i} className={d >= (mods.targetSunder ? 7 : 6) ? "font-bold text-maroon" : "text-ink/50"}>{d} </span>
              ))}
            </p>
            <p className="font-display text-lg font-bold">
              {result.r.hits} Hits − {result.r.defends} Defends = {result.r.hitsAfterDefense} through
              {mods.overwhelming && " ×2 (Overwhelming)"}
              {trueHits > 0 && ` + ${trueHits} True`} = {result.r.damage} damage
              {result.r.thunderbolt && " (0 Hits: gain a Thunderbolt Token)"}
            </p>
          </div>
        )}
      </Section>

      {/* ABILITIES */}
      <Section title="Martial Abilities">
        <div className="grid grid-cols-5 gap-1 text-center">
          {ABILITY_KEYS.map((k) => {
            const e = eff(k);
            const base = c.attributes[k];
            return (
              <div key={k} className="rounded bg-maroon/5 py-1">
                <p className="text-xs font-bold text-maroon">{k.toUpperCase()}</p>
                <p className={`font-display text-2xl font-bold ${e > base ? "text-green-800" : e < base ? "text-red-800" : ""}`}>{e}</p>
                {e !== base && <p className="text-[10px] text-ink/60">base {base}</p>}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-ink/70">
          BRV attacks roll against POS; FTH attacks against RES. SPD is the squares you move when you Stride. Up/Down
          statuses are applied automatically.
        </p>
      </Section>

      {/* INFLICT VIOLENCES */}
      {disc && disc.violence?.length > 0 && (
        <Section title="Inflict Violences" gold>
          {disc.violence.map((v) => (
            <div key={v.name} className="border-b border-gold/20 pb-2 last:border-0">
              <p className="font-semibold text-maroon">
                {v.name} <span className="text-xs font-normal text-ink/60">({v.actionCost} Beat)</span>
              </p>
              <p className="text-xs">{v.description}</p>
            </div>
          ))}
        </Section>
      )}

      {/* EQUIPPED TECHNIQUES */}
      <Section title={equipped.length > 0 ? "Equipped Techniques" : "Techniques (none equipped yet)"} gold>
        {shownTechs.length === 0 && <p className="text-ink/60">No techniques selected.</p>}
        {shownTechs.map((t) => (
          <div key={t.name} className="border-b border-gold/20 pb-2 last:border-0">
            <p className="font-display font-bold text-maroon">
              {t.name} {t.isEnlightenment && <span className="tag bg-gold text-white">Enlightenment</span>}
            </p>
            <ul className="list-disc pl-5 text-xs">
              {t.description.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        ))}
        {equipped.length > 0 && known.length > equipped.length && (
          <p className="text-xs text-ink/60">{known.length - equipped.length} known Technique(s) not equipped. Swap at Downtime.</p>
        )}
      </Section>

      {anting.length > 0 && (
        <Section title="Equipped Anting-Anting" gold>
          {anting.map((a) => (
            <div key={a.name}>
              <p className="font-semibold text-maroon">{a.name}</p>
              <p className="text-xs">{a.effect}</p>
              {a.set && <p className="text-xs text-ink/70">{a.set.name}: {a.set.effect}</p>}
            </div>
          ))}
        </Section>
      )}

      {/* REFERENCE */}
      <Section title="Alignments">
        <div className="flex flex-wrap gap-3">
          {(["fire", "water", "metal", "air", "earth"] as const).map((el) => (
            <span key={el} className="rounded bg-maroon/5 px-2 py-1">
              <span className="text-xs font-bold uppercase text-maroon">{cap(el)}</span>{" "}
              <span className="font-display text-lg font-bold">{c.alignments[el]}</span>
            </span>
          ))}
        </div>
        <ul className="space-y-0.5 text-xs" data-testid="innate-elements">
          <li>
            <strong>Natural (Sword): {innate.natural ? cap(innate.natural) : "—"}.</strong> Whenever you attack, you can
            replace the Attack&apos;s Element with it.
          </li>
          <li>
            <strong>Tender (Crown): {innate.tender ? cap(innate.tender) : "—"}.</strong> You have an innate Vulnerability
            to it (+1 Hit against you).
          </li>
          <li>
            <strong>Barrier (Mask): {innate.barrier ? cap(innate.barrier) : "—"}.</strong> You have an innate
            Conditioning against it (+1 Defend).
          </li>
          {innate.cancelled && <li className="text-ink/60">Your Crown and Mask are the same Alignment, so they cancel out.</li>}
          <li className="text-ink/60">
            Anything that gives you Conditioning or Vulnerability overwrites your innate resistances (p.141).
          </li>
        </ul>
      </Section>

      {disc && (
        <Section title="Discipline Traits">
          {disc.traits.map((t) => (
            <div key={t.name}>
              <p className="font-semibold text-maroon">{t.name}</p>
              <p className="text-xs">{t.description}</p>
            </div>
          ))}
        </Section>
      )}

      <div className="text-right">
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            if (window.confirm("Start a new Violence? This restores full HP and clears statuses, Block, Defends, Tokens and Beats.")) newViolence();
          }}
        >
          Start new Violence
        </button>
      </div>
    </div>
  );
}
