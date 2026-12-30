"use client";

import type { Character } from "@/lib/types";
import { errorsOf, validate } from "@/lib/rules";

/** Summary of every rule the character breaks (errors) or has left to finish (warnings). */
export default function RulesCheck({ character, defaultOpen }: { character: Character; defaultOpen?: boolean }) {
  const issues = validate(character);
  const errors = errorsOf(issues);
  const warns = issues.filter((i) => i.severity === "warn");
  const house = !!character.houseRules;
  const tone = errors.length ? "border-red-700 bg-red-50" : warns.length ? "border-gold bg-gold/10" : "border-green-700 bg-green-50";
  return (
    <details open={defaultOpen || errors.length > 0} data-testid="rules-check" className={`no-print rounded-md border-2 p-2 text-sm ${tone}`}>
      <summary className="cursor-pointer font-semibold">
        {errors.length === 0 && warns.length === 0 && "Rules check: all rules satisfied"}
        {errors.length > 0 && `Rules check: ${errors.length} rule${errors.length > 1 ? "s" : ""} broken`}
        {errors.length === 0 && warns.length > 0 && `Rules check: ${warns.length} thing${warns.length > 1 ? "s" : ""} to finish`}
        {house && " · house rules on (not enforced)"}
      </summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {errors.map((i) => (
          <li key={i.message} className="font-semibold text-red-800" data-severity="error">
            {i.message}
          </li>
        ))}
        {warns.map((i) => (
          <li key={i.message} className="text-ink/80" data-severity="warn">
            {i.message}
          </li>
        ))}
      </ul>
    </details>
  );
}
