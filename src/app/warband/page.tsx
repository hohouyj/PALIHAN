"use client";

import Link from "next/link";
import { useState } from "react";
import { upsertCharacter, useCharacters } from "@/lib/storage";
import { HONOR_MAX, HONOR_UI_MIN, legendArc } from "@/lib/data";
import { debtTotals, groupWarbands, unaffiliated } from "@/lib/warband";
import { Stepper } from "@/components/ui";
import type { Character } from "@/lib/types";



function Member({ c }: { c: Character }) {
  const { owed, owe } = debtTotals(c);
  const save = (patch: Partial<Character>) => upsertCharacter({ ...c, ...patch });
  const arc = legendArc(c.legend);
  return (
    <div className="rounded-md border border-maroon/30 bg-white/80 p-3" data-testid={`member-${c.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/characters/${c.id}`} className="font-display text-lg font-bold text-maroon hover:underline">
          {c.name || "Unnamed"}
        </Link>
        <span className="text-xs text-ink/60">
          {[c.folk, c.disciplines[0]].filter(Boolean).join(" · ") || "—"} · Legend {c.legend} · Arc {arc.arc}
          {c.player ? ` · played by ${c.player}` : ""}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div>
          <p className="text-xs font-semibold uppercase text-ink/60">
            HP <span className="font-normal normal-case">/ {c.hp.max}</span>
          </p>
          <Stepper label={`${c.name} HP`} value={c.hp.current} min={0} max={c.hp.max} onChange={(v) => save({ hp: { ...c.hp, current: v } })} />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-ink/60">Honor</p>
          <Stepper label={`${c.name} Honor`} value={c.honor} min={HONOR_UI_MIN} max={HONOR_MAX} onChange={(v) => save({ honor: v })} />
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase text-ink/60">Debts</p>
          <p>
            owed to them <b>{owed}</b> · they owe <b>{owe}</b>
          </p>
        </div>
      </div>
      {(c.statuses?.length ?? 0) > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {c.statuses!.map((s, i) => (
            <span key={i} className={`tag ${s.type === "bane" ? "bg-red-100 text-red-900" : "bg-green-100 text-green-900"}`}>
              {s.name} d{s.die}
            </span>
          ))}
        </p>
      )}
      {(c.equippedAnting?.length ?? 0) > 0 && (
        <p className="mt-1 text-xs text-ink/70">Anting-Anting: {c.equippedAnting!.join(", ")}</p>
      )}
    </div>
  );
}

export default function WarbandPage() {
  const { characters, ready } = useCharacters();
  const [open, setOpen] = useState<string | null>(null);
  const bands = groupWarbands(characters);
  const loose = unaffiliated(characters);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-maroon">Warband</h1>
        <p className="mt-1 text-ink/70">
          Characters saved on this device, grouped by Warband Name. Set it on a character&apos;s Warband &amp; Gear step.
        </p>
      </div>

      {!ready ? (
        <p className="text-ink/60">Loading…</p>
      ) : bands.length === 0 ? (
        <div className="sheet-box p-8 text-center" data-testid="no-warbands">
          <p className="text-ink/70">No warbands yet. Give two or more characters the same Warband Name to see them together.</p>
          <Link href="/characters" className="btn-primary mt-4">My Characters</Link>
        </div>
      ) : (
        bands.map((b) => (
          <section key={b.key} className="space-y-3" data-testid={`warband-${b.key}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-maroon pb-1">
              <h2 className="font-display text-2xl font-bold text-maroon">{b.name}</h2>
              <span className="text-sm text-ink/70">
                {b.members.length} member{b.members.length === 1 ? "" : "s"} · {b.nature?.name ?? b.natureText ?? "nature not set"}
              </span>
            </div>
            {b.conviction && <p className="text-sm italic">Conviction: {b.conviction}</p>}
            {b.nature && (
              <div className="text-sm">
                <button type="button" className="text-maroon underline" onClick={() => setOpen(open === b.key ? null : b.key)}>
                  {open === b.key ? "Hide" : "Show"} nature rules (p.187)
                </button>
                {open === b.key && <p className="mt-2 rounded-md bg-parchment/60 p-3">{b.nature.description}</p>}
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {b.members.map((c) => (
                <Member key={c.id} c={c} />
              ))}
            </div>
          </section>
        ))
      )}

      {ready && bands.length > 0 && loose.length > 0 && (
        <p className="text-sm text-ink/60">
          Not in a warband: {loose.map((c) => c.name || "Unnamed").join(", ")}.
        </p>
      )}
    </div>
  );
}
