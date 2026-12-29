import { statuses } from "@/lib/data";

function List({ title, items, tone }: { title: string; items: { name: string; effect: string }[]; tone: string }) {
  return (
    <section className="space-y-2">
      <h2 className="sheet-header inline-block">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((s) => (
          <div key={s.name} className="sheet-box p-3">
            <h3 className={`font-display text-lg font-bold ${tone}`}>{s.name}</h3>
            <p className="mt-1 text-sm">{s.effect}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function StatusesPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-maroon">Status Effects</h1>
        <p className="mt-1 max-w-3xl text-ink/70">{statuses.rules.statusDie}</p>
      </div>
      <List title="Boons" items={statuses.boons} tone="text-green-800" />
      <List title="Banes" items={statuses.banes} tone="text-red-800" />
      <section className="space-y-2">
        <h2 className="sheet-header inline-block">Hit Points, Death, and Dying</h2>
        <p className="max-w-3xl text-sm">{statuses.rules.critical}</p>
        <p className="max-w-3xl text-sm">{statuses.rules.defeated}</p>
      </section>
      <p className="text-xs text-ink/50">Source: Core Rulebook v1.3, p.60.</p>
    </div>
  );
}
