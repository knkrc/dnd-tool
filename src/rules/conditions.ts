// SRD 5.2.1 Rules Glossary conditions. Exhaustion is cumulative, so a character
// tracks it as a level (0-6) instead of in the list of conditions.
export const LISTED_CONDITIONS = [
  "blinded",
  "charmed",
  "deafened",
  "frightened",
  "grappled",
  "incapacitated",
  "invisible",
  "paralyzed",
  "petrified",
  "poisoned",
  "prone",
  "restrained",
  "stunned",
  "unconscious",
] as const;
export type ListedCondition = (typeof LISTED_CONDITIONS)[number];

/** "You die if your Exhaustion level is 6." */
export const MAX_EXHAUSTION = 6;

export function conditionName(condition: ListedCondition): string {
  return condition.charAt(0).toUpperCase() + condition.slice(1);
}
