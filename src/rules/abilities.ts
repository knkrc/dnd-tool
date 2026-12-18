export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

export const ABILITY_NAMES: Record<Ability, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

export const MIN_ABILITY_SCORE = 1;
export const MAX_ABILITY_SCORE = 30;

/**
 * SRD 5.2.1 "Ability Scores and Modifiers" table (3 is -4, 10-11 is +0, 20 is +5):
 * floor((score - 10) / 2).
 */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatModifier(modifier: number): string {
  return modifier < 0 ? `-${Math.abs(modifier)}` : `+${modifier}`;
}
