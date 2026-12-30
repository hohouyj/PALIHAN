// The Violence Cast (rulebook p.58-60) as a pure function, so the roller UI and the tests share one rule set.

export interface CastInput {
  atk: number[]; // d10 Attack Teeth already rolled
  def: number[]; // d8 Defense Teeth already rolled
  sharpness?: boolean; // Hit on 5+ (flanking, Juggle on the target, ...)
  dullness?: boolean; // Hit on 7+ (cover, ranged vs adjacent, ...). Cancels out Sharpness
  skewering?: boolean; // attack: discard the first Defend
  overwhelming?: boolean; // attack: each Hit reduces 2 HP
  trueHits?: number; // Hits that Defends cannot cancel
  attackerUnbalance?: boolean; // attacker: discard the first Hit
  targetEviscerate?: boolean; // target: discard 1 Defend
  targetSunder?: boolean; // target: Defense Teeth only give Defends on 7+
  targetConditioning?: boolean; // target: +1 Defend against this element
  targetVulnerability?: boolean; // target: +1 Hit from this element
}

export interface CastResult {
  threshold: number;
  rawHits: number; // from the Attack Teeth, 10 = 2
  hits: number; // after Unbalance and Vulnerability
  rawDefends: number;
  defends: number; // after Sunder / Skewering / Eviscerate / Conditioning
  cancelled: number;
  hitsAfterDefense: number; // Hits that got through (before Overwhelming), excluding True Hits
  damage: number; // HP lost: through-Hits (x2 if Overwhelming) + True Hits
  thunderbolt: boolean; // 0 Hits after all defenses: gain a Thunderbolt Token
}

export const attackThreshold = (sharpness?: boolean, dullness?: boolean) => (sharpness && !dullness ? 5 : dullness && !sharpness ? 7 : 6);

export function resolveCast(i: CastInput): CastResult {
  const threshold = attackThreshold(i.sharpness, i.dullness);
  const rawHits = i.atk.reduce((n, d) => n + (d === 10 ? 2 : d >= threshold ? 1 : 0), 0);
  let hits = rawHits;
  if (i.attackerUnbalance) hits = Math.max(0, hits - 1);
  if (i.targetVulnerability) hits += 1;

  const defThr = i.targetSunder ? 7 : 6;
  const rawDefends = i.def.filter((d) => d >= defThr).length;
  let defends = rawDefends;
  if (i.skewering) defends = Math.max(0, defends - 1);
  if (i.targetEviscerate) defends = Math.max(0, defends - 1);
  if (i.targetConditioning) defends += 1;

  const cancelled = Math.min(hits, defends);
  const hitsAfterDefense = hits - cancelled;
  const trueHits = Math.max(0, i.trueHits ?? 0);
  const damage = hitsAfterDefense * (i.overwhelming ? 2 : 1) + trueHits;
  return { threshold, rawHits, hits, rawDefends, defends, cancelled, hitsAfterDefense, damage, thunderbolt: hitsAfterDefense + trueHits === 0 };
}

/** Attack Teeth pool: ability + vantage + other dice - Combo Breaker (p.58). The Tumbaga Rule: a pool of 0 still rolls 1. */
export function attackPool(ability: number, opts: { vantage?: boolean; bonus?: number; attackNumber: number }) {
  const combo = opts.attackNumber >= 3 ? 3 : opts.attackNumber === 2 ? 2 : 0;
  return { combo, pool: Math.max(1, ability + (opts.vantage ? 1 : 0) + (opts.bonus ?? 0) - combo) };
}

export type AttackType = "melee" | "ranged" | "area";

/** What the situation gives an attack (p.58): vantage for melee/ranged only, flanking Sharpness for melee only,
 *  Dullness from cover or a ranged attack on an adjacent fighter. Area attacks get neither vantage nor flanking. */
export function attackConditions(i: { type: AttackType; vantage?: boolean; flanking?: boolean; cover?: boolean; adjacentRanged?: boolean; sharpness?: boolean; dullness?: boolean }) {
  return {
    vantage: !!i.vantage && i.type !== "area",
    sharpness: !!i.sharpness || (i.type === "melee" && !!i.flanking),
    dullness: !!i.dullness || !!i.cover || (i.type === "ranged" && !!i.adjacentRanged),
  };
}
