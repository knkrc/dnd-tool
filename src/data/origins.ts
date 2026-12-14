import type { Ability } from "../rules/abilities.js";
import type { Skill } from "../rules/skills.js";

export interface BackgroundData {
  name: string;
  /** Increase one by 2 and another by 1, or all three by 1; none above 20. */
  abilityScores: readonly [Ability, Ability, Ability];
  feat: string;
  skills: readonly [Skill, Skill];
  tool: string;
}

// SRD 5.2.1 "Character Origins": Background Descriptions.
export const BACKGROUNDS: readonly BackgroundData[] = [
  {
    name: "Acolyte",
    abilityScores: ["int", "wis", "cha"],
    feat: "Magic Initiate (Cleric)",
    skills: ["insight", "religion"],
    tool: "Calligrapher's Supplies",
  },
  {
    name: "Criminal",
    abilityScores: ["dex", "con", "int"],
    feat: "Alert",
    skills: ["sleight-of-hand", "stealth"],
    tool: "Thieves' Tools",
  },
  {
    name: "Sage",
    abilityScores: ["con", "int", "wis"],
    feat: "Magic Initiate (Wizard)",
    skills: ["arcana", "history"],
    tool: "Calligrapher's Supplies",
  },
  {
    name: "Soldier",
    abilityScores: ["str", "dex", "con"],
    feat: "Savage Attacker",
    skills: ["athletics", "intimidation"],
    tool: "One kind of Gaming Set",
  },
];

export interface SpeciesData {
  name: string;
  sizes: readonly ("Medium" | "Small")[];
  speed: number;
  /** Darkvision range in feet; 0 when the species has none. */
  darkvision: number;
  /** Dwarven Toughness: +1 Hit Point maximum at level 1 and on every level gained. */
  hitPointsPerLevel: number;
}

// SRD 5.2.1 "Character Origins": Species Descriptions (size, speed, Darkvision, Dwarven Toughness).
export const SPECIES: readonly SpeciesData[] = [
  { name: "Dragonborn", sizes: ["Medium"], speed: 30, darkvision: 60, hitPointsPerLevel: 0 },
  { name: "Dwarf", sizes: ["Medium"], speed: 30, darkvision: 120, hitPointsPerLevel: 1 },
  { name: "Elf", sizes: ["Medium"], speed: 30, darkvision: 60, hitPointsPerLevel: 0 },
  { name: "Gnome", sizes: ["Small"], speed: 30, darkvision: 60, hitPointsPerLevel: 0 },
  { name: "Goliath", sizes: ["Medium"], speed: 35, darkvision: 0, hitPointsPerLevel: 0 },
  { name: "Halfling", sizes: ["Small"], speed: 30, darkvision: 0, hitPointsPerLevel: 0 },
  { name: "Human", sizes: ["Medium", "Small"], speed: 30, darkvision: 0, hitPointsPerLevel: 0 },
  { name: "Orc", sizes: ["Medium"], speed: 30, darkvision: 120, hitPointsPerLevel: 0 },
  { name: "Tiefling", sizes: ["Medium", "Small"], speed: 30, darkvision: 60, hitPointsPerLevel: 0 },
];

function byName<T extends { name: string }>(entries: readonly T[], name: string): T | undefined {
  const key = name.trim().toLowerCase();
  return entries.find((entry) => entry.name.toLowerCase() === key);
}

export function findBackground(name: string): BackgroundData | undefined {
  return byName(BACKGROUNDS, name);
}

export function findSpecies(name: string): SpeciesData | undefined {
  return byName(SPECIES, name);
}
