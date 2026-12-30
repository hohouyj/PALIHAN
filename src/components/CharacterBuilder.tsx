"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  cultures,
  folk,
  background,
  disciplines,
  techniques as allTechniques,
  techniquesForDiscipline,
  legendArc,
  legendRow,
  ATTRIBUTE_MAX,
  ALIGNMENT_MAX,
  MAX_EQUIPPED_TECHNIQUES,
  CREATION_TECHNIQUES,
  HONOR_MAX,
  HONOR_UI_MIN,
  LEGEND_MAX,
  warbandNatures,
} from "@/lib/data";
import { ELEMENTS, type Character, type Element } from "@/lib/types";
import { emptyCharacter, upsertCharacter } from "@/lib/storage";
import { hasPiece, pickWeapon, splitList, togglePiece } from "@/lib/gear";
import { Chips } from "./ui";
import {
  ALIGNMENT_MIN,
  BASE_ABILITY,
  BASE_ABILITY_TOTAL,
  BASE_ALIGNMENT_TOTAL,
  armorPieces,
  canLearn,
  dependentsOf,
  earnedEnlightenments,
  errorsOf,
  plainTechniques,
  resolveTechnique,
  techniqueAllowance,
  validate,
} from "@/lib/rules";
import RulesCheck from "./RulesCheck";

const STEPS = [
  "Identity",
  "Folk",
  "Culture",
  "Background",
  "Discipline",
  "Techniques",
  "Alignments & Abilities",
  "Warband & Gear",
] as const;

const ATTR_KEYS: { key: keyof Character["attributes"]; label: string }[] = [
  { key: "brv", label: "BRV" },
  { key: "fth", label: "FTH" },
  { key: "pos", label: "POS" },
  { key: "res", label: "RES" },
  { key: "spd", label: "SPD" },
];

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
  canInc = true,
  canDec = true,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  canInc?: boolean; // false when a point budget is used up
  canDec?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border-2 border-maroon/30 bg-white px-3 py-2">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`${label} down`}
          disabled={!canDec || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="h-6 w-6 rounded bg-maroon/10 text-maroon hover:bg-maroon/20 disabled:opacity-30"
        >
          −
        </button>
        <span className="w-6 text-center font-bold">{value}</span>
        <button
          type="button"
          aria-label={`${label} up`}
          disabled={!canInc || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="h-6 w-6 rounded bg-maroon/10 text-maroon hover:bg-maroon/20 disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  );
}

function ChooseOrRoll({
  label,
  hint,
  options,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  options: string[];
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  const fid = useId();
  function roll() {
    onChange(options[Math.floor(Math.random() * options.length)]);
  }
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={fid} className="field-label">{label}</label>
        <button type="button" onClick={roll} className="text-xs text-gold-dark hover:underline">
          🎲 Roll
        </button>
      </div>
      {hint && <p className="mb-1 text-xs text-ink/60">{hint}</p>}
      <textarea
        id={fid}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        className="field-input"
        placeholder="Choose from the list, roll, or write your own…"
      />
      <details className="mt-1">
        <summary className="cursor-pointer text-xs text-maroon">Browse {options.length} options</summary>
        <div className="mt-1 max-h-40 overflow-auto rounded border border-maroon/20 bg-white/60 p-2 text-xs">
          {options.map((o, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChange(o)}
              className="block w-full rounded px-1 py-0.5 text-left hover:bg-gold/20"
            >
              {o}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}

export default function CharacterBuilder({ initial }: { initial?: Character }) {
  const router = useRouter();
  const [char, setChar] = useState<Character>(() => initial ?? emptyCharacter());
  const [step, setStep] = useState(0);

  function patch(p: Partial<Character>) {
    setChar((c) => ({ ...c, ...p }));
  }

  const selectedCulture = cultures.find(
    (c) => c.name === char.culture?.name,
  );

  const chosenDiscipline = disciplines.find((d) => char.disciplines[0] === d.name);
  const availableTechniques = useMemo(
    () => (chosenDiscipline ? techniquesForDiscipline(chosenDiscipline.name) : []),
    [chosenDiscipline],
  );

  const alignmentTotal =
    char.alignments.fire +
    char.alignments.water +
    char.alignments.metal +
    char.alignments.air +
    char.alignments.earth;
  const attrTotal =
    char.attributes.brv +
    char.attributes.fth +
    char.attributes.pos +
    char.attributes.res +
    char.attributes.spd;
  const arc = legendArc(char.legend);

  // Which builder step fixes a rule problem (step numbers are 0-based).
  const stepFor = (m: string) =>
    /Discipline/.test(m) && !/Technique/.test(m) ? 4 : /Technique|requires|Enlightenment/.test(m) ? 5 : /Alignment|Martial Abilit|spread/.test(m) ? 6 : /Anting/.test(m) ? 7 : 4;

  function save() {
    setSaveError("");
    if (errors.length > 0 && !house) {
      setStep(stepFor(errors[0].message)); // take the player to the first problem instead of a dead button
      return;
    }
    try {
      const saved = upsertCharacter({ ...char, name: char.name.trim() || "Unnamed Kadungganan" });
      router.push(`/characters/${saved.id}`);
    } catch {
      setSaveError(
        "Could not save: this browser's storage is full or blocked. Remove the portrait or delete old characters (export a backup first), then try again.",
      );
    }
  }

  function handlePortrait(file: File | undefined) {
    if (!file) return;
    // Shrink to at most 480px so a phone photo can't fill the browser's ~5 MB of storage.
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width * scale));
      cv.height = Math.max(1, Math.round(img.height * scale));
      cv.getContext("2d")?.drawImage(img, 0, 0, cv.width, cv.height);
      patch({ portrait: cv.toDataURL("image/jpeg", 0.85) });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  const house = !!char.houseRules;
  const issues = validate(char);
  const errors = errorsOf(issues);
  const [techNote, setTechNote] = useState("");
  const [techDisc, setTechDisc] = useState("");
  const [saveError, setSaveError] = useState("");
  const [techQuery, setTechQuery] = useState("");
  const [techShow, setTechShow] = useState<"all" | "learned" | "learnable" | "locked">("all");
  const q = techQuery.trim().toLowerCase();
  const shownTechniques = !chosenDiscipline
    ? []
    : (q && char.legend > 0
        ? allTechniques
        : techniquesForDiscipline(char.legend > 0 ? techDisc || chosenDiscipline.name : chosenDiscipline.name)
      ).filter((t) => {
        if (q && !`${t.name} ${t.lore} ${t.description.join(" ")}`.toLowerCase().includes(q)) return false;
        if (techShow === "all") return true;
        const learned = t.isEnlightenment
          ? earnedEnlightenments(char).some((e) => e.name === t.name)
          : plainTechniques(char).some((x) => x.name === t.name);
        if (techShow === "learned") return learned;
        const ok = canLearn(char, t).ok;
        return !learned && (techShow === "learnable" ? ok : !ok);
      });
  const alignAllowed = BASE_ALIGNMENT_TOTAL + char.legend;
  const abilityAllowed = BASE_ABILITY_TOTAL + legendRow(char.legend).martialAbilityPoints;

  function toggleTechnique(name: string) {
    const t = resolveTechnique(name);
    if (!t) return;
    setTechNote("");
    const has = plainTechniques(char).some((x) => x.name === t.name);
    if (has) {
      const deps = dependentsOf(char, t);
      if (deps.length && !house) {
        setTechNote(`${t.name} is required by ${deps.map((d) => d.name).join(", ")}. Unlearn that first (p.194).`);
        return;
      }
      patch({ techniques: char.techniques.filter((n) => resolveTechnique(n)?.name !== t.name) });
      return;
    }
    const ok = canLearn(char, t);
    if (!ok.ok && !house) {
      setTechNote(ok.reason ?? "");
      return;
    }
    patch({ techniques: [...char.techniques, t.name] });
  }

  function setAlignmentRole(role: "sword" | "crown" | "mask", el: Element) {
    setChar((c) => ({
      ...c,
      alignmentRoles: { ...c.alignmentRoles, [role]: el },
    }));
  }

  return (
    <div className="space-y-6">
      {/* Progress */}
      <div className="no-print flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            className={`tag border-2 transition ${
              i === step
                ? "border-maroon bg-maroon text-parchment"
                : "border-maroon/30 bg-white text-maroon hover:border-maroon"
            }`}
          >
            {i + 1}. {s}
          </button>
        ))}
      </div>

      <div className="sheet-box p-5">
        <h2 className="mb-4 font-display text-2xl font-bold text-maroon">
          {step + 1}. {STEPS[step]}
        </h2>

        {/* STEP 0: Identity */}
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bf-1" className="field-label">Name</label>
              <input id="bf-1"
                className="field-input"
                value={char.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="Your Kadungganan's name"
              />
            </div>
            <div>
              <label htmlFor="bf-2" className="field-label">Pronouns</label>
              <input id="bf-2"
                className="field-input"
                value={char.pronouns ?? ""}
                onChange={(e) => patch({ pronouns: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="bf-3" className="field-label">Player</label>
              <input id="bf-3"
                className="field-input"
                value={char.player ?? ""}
                onChange={(e) => patch({ player: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="bf-4" className="field-label">Player Pronouns</label>
              <input id="bf-4"
                className="field-input"
                value={char.playerPronouns ?? ""}
                onChange={(e) => patch({ playerPronouns: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label">Portrait (optional)</label>
              <div className="flex items-center gap-4">
                {char.portrait && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={char.portrait}
                    alt="portrait"
                    className="h-20 w-20 rounded-md border-2 border-maroon object-cover"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePortrait(e.target.files?.[0])}
                  className="text-sm"
                />
                {char.portrait && (
                  <button
                    type="button"
                    onClick={() => patch({ portrait: undefined })}
                    className="text-xs text-maroon hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 1: Folk */}
        {step === 1 && (
          <div>
            <p className="mb-3 text-sm text-ink/70">
              Folk are a cosmetic choice — all kinds are found across the Isles.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {folk.map((f) => (
                <label
                  key={f.name}
                  className={`cursor-pointer rounded-md border-2 p-3 transition ${
                    char.folk === f.name
                      ? "border-maroon bg-gold/10"
                      : "border-maroon/20 hover:border-maroon"
                  }`}
                >
                  <input
                    type="radio"
                    name="folk"
                    className="sr-only"
                    checked={char.folk === f.name}
                    onChange={() => patch({ folk: f.name })}
                  />
                  <p className="font-display font-bold text-maroon">{f.name}</p>
                  <p className="mt-1 line-clamp-3 text-xs text-ink/70">
                    {f.description[0]}
                  </p>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: Culture */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="bf-5" className="field-label">Culture</label>
              <select id="bf-5"
                className="field-input"
                value={char.culture?.name ?? ""}
                onChange={(e) =>
                  patch({
                    culture: { name: e.target.value },
                  })
                }
              >
                <option value="">Choose a culture…</option>
                {cultures.map((c) => (
                  <option key={c.name} value={c.name}>
                    {cap(c.name)}
                  </option>
                ))}
              </select>
            </div>

            {selectedCulture && (
              <div className="grid gap-4 sm:grid-cols-3">
                <SubSelect
                  label="Subculture"
                  options={selectedCulture.subculture.map((s) => s.name)}
                  value={char.culture?.subculture}
                  onChange={(v) =>
                    patch({ culture: { ...char.culture!, subculture: v } })
                  }
                />
                <SubSelect
                  label="Lineage"
                  options={selectedCulture.lineage.map((s) => s.name)}
                  value={char.culture?.lineage}
                  onChange={(v) =>
                    patch({ culture: { ...char.culture!, lineage: v } })
                  }
                />
                <SubSelect
                  label="Social Standing"
                  options={selectedCulture.socialStanding.map((s) => s.name)}
                  value={char.culture?.socialStanding}
                  onChange={(v) =>
                    patch({ culture: { ...char.culture!, socialStanding: v } })
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Background */}
        {step === 3 && (
          <div className="space-y-4">
            <ChooseOrRoll
              label="Conviction"
              hint="The main ideal your Kadungganan fights for."
              options={background.conviction}
              value={char.background?.conviction}
              onChange={(v) => patch({ background: { ...char.background, conviction: v } })}
            />
            <ChooseOrRoll
              label="Conjuncture"
              hint="Something that happened to you in the past."
              options={background.conjunctures}
              value={char.background?.conjuncture}
              onChange={(v) => patch({ background: { ...char.background, conjuncture: v } })}
            />
            <ChooseOrRoll
              label="Complication"
              hint="Something you share with your bandmates that makes things complex."
              options={background.complications}
              value={char.background?.complications}
              onChange={(v) => patch({ background: { ...char.background, complications: v } })}
            />
            <ChooseOrRoll
              label="Debt"
              hint="Someone you owe something to because of what you did."
              options={background.debts}
              value={char.background?.debts}
              onChange={(v) => patch({ background: { ...char.background, debts: v } })}
            />
          </div>
        )}

        {/* STEP 4: Discipline */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="bf-6" className="field-label">Discipline</label>
              <select id="bf-6"
                className="field-input"
                value={char.disciplines[0] ?? ""}
                onChange={(e) => {
                  const d = disciplines.find((x) => x.name === e.target.value);
                  patch({
                    disciplines: d ? [d.name] : [],
                    style: d?.style,
                    hp: d ? { current: d.hp, max: d.hp } : char.hp,
                    // At creation, Techniques come from the Discipline, so reset them. Later, Change
                    // Discipline keeps every Technique you already know (p.50).
                    techniques: char.legend === 0 ? [] : char.techniques,
                  });
                }}
              >
                <option value="">Choose a discipline…</option>
                {[...disciplines]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} · {d.style} · {d.hp} HP
                    </option>
                  ))}
              </select>
            </div>

            {chosenDiscipline && (
              <div className="space-y-3 rounded-md bg-gold/5 p-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <span className="tag bg-maroon/10 text-maroon">{chosenDiscipline.hp} HP</span>
                  <span className="tag bg-gold/20 text-gold-dark">{chosenDiscipline.style} Style</span>
                  <span className="tag bg-ink/10 text-ink/70">{chosenDiscipline.faction}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bf-7" className="field-label">Weapon (choose 1)</label>
                    <input id="bf-7"
                      className="field-input"
                      value={char.weapon ?? ""}
                      onChange={(e) => patch({ weapon: e.target.value })}
                      placeholder={chosenDiscipline.weaponSuggestions}
                    />
                    <Chips
                      label="Suggested weapons"
                      items={splitList(chosenDiscipline.weaponSuggestions)}
                      selected={(w) => hasPiece(char.weapon, w) && splitList(char.weapon).length === 1}
                      onPick={(w) => patch({ weapon: pickWeapon(char.weapon, w) })}
                    />
                    <p className="mt-1 text-xs text-ink/60">Tap a suggestion or type your own; any weapon is allowed.</p>
                  </div>
                  <div>
                    <label htmlFor="bf-8" className="field-label">Armor (choose 2)</label>
                    <input id="bf-8"
                      className="field-input"
                      value={char.armor ?? ""}
                      onChange={(e) => patch({ armor: e.target.value })}
                      placeholder={chosenDiscipline.armorSuggestions}
                    />
                    <Chips
                      label="Suggested armor"
                      items={splitList(chosenDiscipline.armorSuggestions)}
                      selected={(a) => hasPiece(char.armor, a)}
                      onPick={(a) => patch({ armor: togglePiece(char.armor, a) })}
                    />
                    <p className="mt-1 text-xs text-ink/60" data-testid="armor-count">
                      {armorPieces(char.armor)} of 2 armor pieces. Tap suggestions or type your own.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: Techniques */}
        {step === 5 && (
          <div className="space-y-3">
            {!chosenDiscipline && (
              <p className="text-sm text-ink/70">
                Choose a Discipline first (step 5) to see its Techniques.
              </p>
            )}
            {chosenDiscipline && (
              <>
                <p className="text-sm text-ink/70">
                  At creation, choose <strong>2 Techniques</strong> from your Discipline. Each Technique needs its
                  Prerequisite learned first (p.194). Every time your Legend grows you learn 2 more from{" "}
                  <strong>any</strong> Discipline. You may equip up to {MAX_EQUIPPED_TECHNIQUES} in Violence. An
                  Enlightenment is learned for free once you know all 5 Techniques of its Discipline.
                </p>
                <p className="text-sm font-semibold text-maroon" data-testid="tech-count">
                  Techniques: {plainTechniques(char).length} of {techniqueAllowance(char)} at Legend {char.legend}
                </p>
                {techNote && (
                  <p role="alert" className="rounded border border-red-700 bg-red-50 p-2 text-sm text-red-800">
                    {techNote}
                  </p>
                )}
                {char.legend > 0 && (
                  <label className="flex items-center gap-2 text-sm">
                    Show Techniques from
                    <select
                      aria-label="Discipline filter"
                      className="field-input w-auto"
                      value={techDisc || chosenDiscipline.name}
                      onChange={(e) => setTechDisc(e.target.value)}
                    >
                      {disciplines.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    aria-label="Search Techniques"
                    placeholder={char.legend > 0 ? "Search all Disciplines (name or text)" : "Search this Discipline"}
                    className="field-input w-full sm:w-72"
                    value={techQuery}
                    onChange={(e) => setTechQuery(e.target.value)}
                  />
                  <div className="flex gap-1" role="group" aria-label="Technique filter">
                    {(["all", "learned", "learnable", "locked"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={techShow === k}
                        onClick={() => setTechShow(k)}
                        className={`rounded-full border px-3 py-1 text-xs capitalize ${techShow === k ? "border-gold bg-gold/30 font-semibold text-maroon" : "border-maroon/30 bg-white"}`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
                {plainTechniques(char).length > 0 && (
                  <p className="text-xs text-ink/70" data-testid="learned-summary">
                    Learned: {plainTechniques(char).map((t) => t.name).join(", ")}
                  </p>
                )}
                {shownTechniques.length === 0 && (
                  <p className="text-sm text-ink/60" data-testid="tech-empty">No Techniques match.</p>
                )}
                <div className="grid gap-2">
                  {shownTechniques.map((t) => {
                    const rm = resolveTechnique(t.name);
                    const learned = t.isEnlightenment
                      ? earnedEnlightenments(char).some((e) => e.name === t.name)
                      : plainTechniques(char).some((x) => x.name === t.name);
                    const can = canLearn(char, t);
                    const blocked = !learned && !can.ok && !house;
                    return (
                      <label
                        key={t.name}
                        data-testid={`tech-${t.name}`}
                        className={`rounded-md border-2 p-3 transition ${
                          learned ? "border-gold bg-gold/10" : blocked ? "border-maroon/10 opacity-60" : "cursor-pointer border-maroon/20 hover:border-maroon"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={learned}
                            disabled={t.isEnlightenment || blocked}
                            onChange={() => toggleTechnique(t.name)}
                            className="mt-1 h-4 w-4 accent-gold"
                          />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display font-bold text-maroon">{t.name}</span>
                              {t.isEnlightenment && (
                                <span className="tag bg-gold text-white">
                                  {learned ? "Enlightenment (learned)" : "Enlightenment"}
                                </span>
                              )}
                              {t.prereqNames.length > 0 && (
                                <span className="text-xs text-ink/60">Requires: {t.prereqNames.join(", ")}</span>
                              )}
                            </div>
                            {blocked && rm && (
                              <p className="mt-0.5 text-xs text-maroon" data-testid="blocked-reason">
                                🔒 {can.reason}
                              </p>
                            )}
                            <ul className="mt-1 list-disc pl-5 text-xs text-ink/80">
                              {t.description.map((line, i) => (
                                <li key={i}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 6: Alignments & Abilities */}
        {step === 6 && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between">
                <label className="field-label">Alignments</label>
                <span
                  className={`text-xs font-semibold ${
                    alignmentTotal === alignAllowed ? "text-green-700" : "text-maroon"
                  }`}
                >
                  Total {alignmentTotal} / {alignAllowed} {char.legend === 0 ? "(spread 4,3,3,2,2)" : `(14 + ${char.legend} for Legend)`}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-5">
                {ELEMENTS.map((el) => (
                  <Stepper
                    key={el}
                    label={cap(el)}
                    value={char.alignments[el]}
                    min={house ? 0 : ALIGNMENT_MIN}
                    max={house ? 99 : ALIGNMENT_MAX}
                    canInc={house || alignmentTotal < alignAllowed}
                    onChange={(v) =>
                      patch({ alignments: { ...char.alignments, [el]: v } })
                    }
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {(["sword", "crown", "mask"] as const).map((role) => (
                <div key={role}>
                  <label htmlFor={`bf-role-${role}`} className="field-label">
                    {cap(role)}{" "}
                    <span className="font-normal normal-case text-ink/50">
                      ({role === "sword" ? "Natural" : role === "crown" ? "Tender/Vuln." : "Barrier/Cond."})
                    </span>
                  </label>
                  <select id={`bf-role-${role}`}
                    className="field-input"
                    value={char.alignmentRoles?.[role] ?? ""}
                    onChange={(e) => setAlignmentRole(role, e.target.value as Element)}
                  >
                    <option value="">—</option>
                    {ELEMENTS.map((el) => (
                      <option key={el} value={el}>
                        {cap(el)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="field-label">Martial Abilities</label>
                <span className="text-xs font-semibold text-maroon">
                  Total {attrTotal} / {abilityAllowed} (base 15 + {legendRow(char.legend).martialAbilityPoints} points)
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-5">
                {ATTR_KEYS.map((a) => (
                  <Stepper
                    key={a.key}
                    label={a.label}
                    value={char.attributes[a.key]}
                    min={house ? 0 : BASE_ABILITY}
                    max={house ? 99 : ATTRIBUTE_MAX}
                    canInc={house || attrTotal < abilityAllowed}
                    onChange={(v) =>
                      patch({ attributes: { ...char.attributes, [a.key]: v } })
                    }
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <Stepper
                label="HP (max)"
                value={char.hp.max}
                min={0}
                max={99}
                onChange={(v) => patch({ hp: { current: v, max: v } })}
              />
              <Stepper
                label="Legend"
                value={char.legend}
                min={0}
                max={LEGEND_MAX}
                onChange={(v) => patch({ legend: v })}
              />
              <Stepper
                label="Honor"
                value={char.honor}
                min={HONOR_UI_MIN}
                max={HONOR_MAX}
                onChange={(v) => patch({ honor: v })}
              />
              <div className="flex flex-col justify-center rounded-md border-2 border-gold/40 bg-gold/5 px-3 py-2 text-sm">
                <span className="text-xs font-bold uppercase text-gold-dark">Arc {arc.arc} · {arc.name}</span>
                <span>{arc.antingSlots} Anting-Anting slots</span>
              </div>
              {char.honor <= -1 && (
                <p className="col-span-full text-sm font-semibold text-red-700">
                  Honor −1 or lower: this Kadungganan becomes a true villain and an NPC (rulebook p.45).
                </p>
              )}
            </div>
          </div>
        )}

        {/* STEP 7: Warband & Gear */}
        {step === 7 && (
          <div className="space-y-4">
            <datalist id="warband-natures">
              {warbandNatures.map((n) => (
                <option key={n.name} value={n.name}>{`[${n.roll}]`}</option>
              ))}
            </datalist>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="bf-9" className="field-label">Warband Name</label>
                <input id="bf-9"
                  className="field-input"
                  value={char.warband?.name ?? ""}
                  onChange={(e) => patch({ warband: { ...char.warband, name: e.target.value } })}
                />
              </div>
              <div>
                <label htmlFor="bf-10" className="field-label">Warband Nature (d10 table, p.187)</label>
                <input id="bf-10"
                  className="field-input"
                  list="warband-natures"
                  value={char.warband?.nature ?? ""}
                  onChange={(e) => patch({ warband: { ...char.warband, nature: e.target.value } })}
                />
              </div>
              <div>
                <label htmlFor="bf-11" className="field-label">Warband Conviction</label>
                <input id="bf-11"
                  className="field-input"
                  value={char.warband?.conviction ?? ""}
                  onChange={(e) => patch({ warband: { ...char.warband, conviction: e.target.value } })}
                />
              </div>
              <div>
                <label htmlFor="bf-12" className="field-label">How you met</label>
                <input id="bf-12"
                  className="field-input"
                  value={char.warband?.howMet ?? ""}
                  onChange={(e) => patch({ warband: { ...char.warband, howMet: e.target.value } })}
                />
              </div>
            </div>
            <div>
              <label htmlFor="bf-13" className="field-label">Anting-Anting ({arc.antingSlots} slots at Arc {arc.arc})</label>
              <textarea id="bf-13"
                className="field-input"
                rows={2}
                value={char.antingAnting ?? ""}
                onChange={(e) => patch({ antingAnting: e.target.value })}
              />
            </div>
            {(char.items ?? "").trim() ? (
              <div>
                <label htmlFor="bf-14" className="field-label">Items (old free text: import it into the Inventory box on the Narrative tab)</label>
                <textarea id="bf-14"
                  className="field-input"
                  rows={3}
                  value={char.items ?? ""}
                  onChange={(e) => patch({ items: e.target.value })}
                />
              </div>
            ) : (
              <p className="text-xs text-ink/60" data-testid="items-hint">
                Items from the fiction go in the Inventory box on the Narrative tab of the sheet.
              </p>
            )}
            <div>
              <label htmlFor="bf-15" className="field-label">Notes</label>
              <textarea id="bf-15"
                className="field-input"
                rows={3}
                value={char.notes ?? ""}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </div>
          </div>
        )}
      </div>

      <RulesCheck character={char} />
      <label className="no-print flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          aria-label="House rules"
          checked={house}
          onChange={(e) => patch({ houseRules: e.target.checked })}
        />
        House rules: don&apos;t enforce the rulebook&apos;s limits (homebrew or mid-edit). Issues stay listed above.
      </label>

      {/* Nav / Save */}
      <div className="no-print sticky bottom-0 flex items-center justify-between gap-3 rounded-lg border-2 border-maroon bg-parchment/95 p-3 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="btn-outline"
        >
          ← Back
        </button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {errors.length > 0 && !house && (
            <p role="status" data-testid="save-blocked" className="max-w-xs text-right text-xs text-maroon">
              Can&apos;t save yet: {errors[0].message}
              {errors.length > 1 ? ` (+${errors.length - 1} more, see Rules check below)` : ""}
            </p>
          )}
          {saveError && (
            <p role="alert" data-testid="save-error" className="max-w-xs text-right text-xs text-red-800">
              {saveError}
            </p>
          )}
          <button
            type="button"
            onClick={save}
            aria-disabled={errors.length > 0 && !house}
            className={`btn-gold ${errors.length > 0 && !house ? "opacity-60" : ""}`}
          >
            Save Character
          </button>
          {step < STEPS.length - 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="btn-primary"
            >
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SubSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor="bf-16" className="field-label">{label}</label>
      <select id="bf-16"
        className="field-input"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Choose…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
