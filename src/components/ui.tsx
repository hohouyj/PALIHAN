"use client";

// Shared building blocks for the play-first Combat and Narrative views.

export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
  big,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  big?: boolean;
}) {
  const btn =
    "h-11 w-11 rounded border-2 border-maroon/40 bg-white text-lg font-bold text-maroon disabled:opacity-30";
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={`${label} down`} className={btn} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className={`min-w-10 text-center font-display font-bold ${big ? "text-3xl" : "text-xl"}`}>{value}</span>
      <button type="button" aria-label={`${label} up`} className={btn} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

export function Section({ title, gold, children }: { title: string; gold?: boolean; children: React.ReactNode }) {
  return (
    <section className={`rounded-md border-2 ${gold ? "border-gold" : "border-maroon"} bg-white/80`}>
      <h3 className={gold ? "sheet-header-gold" : "sheet-header"}>{title}</h3>
      <div className="space-y-2 p-3 text-sm">{children}</div>
    </section>
  );
}

/** Clickable suggestions for a free-text gear field. `selected(piece)` marks chosen ones. */
export function Chips({
  label,
  items,
  selected,
  onPick,
}: {
  label: string;
  items: string[];
  selected: (item: string) => boolean;
  onPick: (item: string) => void;
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {items.map((it) => {
        const on = selected(it);
        return (
          <button
            key={it}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(it)}
            className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-gold bg-gold/30 font-semibold text-maroon" : "border-maroon/30 bg-white text-ink/80 hover:border-maroon"}`}
          >
            {it}
          </button>
        );
      })}
    </div>
  );
}
