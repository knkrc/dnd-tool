// Conditions and Exhaustion from the SRD 5.2.1 Rules Glossary.
import type { Character } from "./character.js";
import { MAX_EXHAUSTION, conditionName, type ListedCondition } from "./conditions.js";
import { assertAlive, type Outcome } from "./hitpoints.js";

export interface ConditionChange {
  add?: ListedCondition[] | undefined;
  remove?: ListedCondition[] | undefined;
  /** Each time a creature receives Exhaustion it gains 1 level; a negative value removes levels. */
  exhaustionChange?: number | undefined;
}

export function changeConditions(character: Character, change: ConditionChange): Outcome {
  assertAlive(character);
  const next = structuredClone(character);
  const events: string[] = [];

  for (const condition of new Set(change.remove ?? [])) {
    if (next.conditions.includes(condition)) {
      next.conditions = next.conditions.filter((existing) => existing !== condition);
      events.push(`No longer ${conditionName(condition)}.`);
    }
  }
  for (const condition of new Set(change.add ?? [])) {
    if (next.conditions.includes(condition)) {
      events.push(`Already ${conditionName(condition)}.`);
    } else {
      next.conditions.push(condition);
      events.push(`Now ${conditionName(condition)}.`);
    }
  }

  const delta = change.exhaustionChange ?? 0;
  if (delta !== 0) {
    const level = Math.min(MAX_EXHAUSTION, Math.max(0, next.exhaustion + delta));
    next.exhaustion = level;
    if (level >= MAX_EXHAUSTION) {
      next.dead = true;
      events.push(`Exhaustion level ${MAX_EXHAUSTION}: ${next.name} dies.`);
    } else if (level === 0) {
      events.push(`Exhaustion ends.`);
    } else {
      events.push(
        `Exhaustion level ${level}: D20 Tests -${2 * level}, Speed -${5 * level} feet.`,
      );
    }
  }
  if (events.length === 0) events.push(`No change.`);
  return { character: next, events };
}
