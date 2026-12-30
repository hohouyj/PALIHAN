"use client";

import { useMemo, useState } from "react";
import { antingAnting } from "@/lib/data";
import SearchInput from "@/components/SearchInput";

export default function AntingAntingPage() {
  const [q, setQ] = useState("");
  const [onlySets, setOnlySets] = useState(false);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return antingAnting.filter((a) => {
      if (onlySets && !a.set) return false;
      if (!query) return true;
      return (a.name + " " + a.lore + " " + a.effect + " " + (a.set?.name ?? "") + " " + (a.set?.effect ?? "")).toLowerCase().includes(query);
    });
  }, [q, onlySets]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-maroon">Anting-Anting</h1>
        <p className="mt-1 max-w-3xl text-ink/70">
          Charms and talismans with minor passive bonuses. You gain your first at Legend 1 (then 3, 5 and 7) and can
          equip 2, 3 or 4 by Arc. Each one is unique: you cannot have two of the same.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[16rem] flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, effect, set…" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-gold" checked={onlySets} onChange={(e) => setOnlySets(e.target.checked)} />
          Set pieces only
        </label>
        <span className="text-sm text-ink/60">{filtered.length} of {antingAnting.length}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {filtered.map((a) => (
          <article key={a.name} className="sheet-box p-4">
            <h2 className="font-display text-lg font-bold text-maroon">{a.name}</h2>
            <p className="mt-1 text-sm italic text-ink/70">{a.lore}</p>
            <p className="mt-2 text-sm"><strong>Effect:</strong> {a.effect}</p>
            {a.set && (
              <p className="mt-1 text-sm text-gold-dark"><strong>{a.set.name}:</strong> {a.set.effect}</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
