import type { Ability } from "./abilities.js";

// SRD 5.2.1 "Playing the Game", Skills table: each skill and the ability it usually uses.
export const SKILL_ABILITIES = {
  acrobatics: "dex",
  "animal-handling": "wis",
  arcana: "int",
  athletics: "str",
  deception: "cha",
  history: "int",
  insight: "wis",
  intimidation: "cha",
  investigation: "int",
  medicine: "wis",
  nature: "int",
  perception: "wis",
  performance: "cha",
  persuasion: "cha",
  religion: "int",
  "sleight-of-hand": "dex",
  stealth: "dex",
  survival: "wis",
} as const satisfies Record<string, Ability>;

export type Skill = keyof typeof SKILL_ABILITIES;

export const SKILLS = Object.keys(SKILL_ABILITIES) as [Skill, ...Skill[]];

/** "sleight-of-hand" becomes "Sleight of Hand". */
export function skillName(skill: Skill): string {
  return skill
    .split("-")
    .map((word) => (word === "of" ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}
