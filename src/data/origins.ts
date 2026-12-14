import type { Ability } from "../rules/abilities.js";
import type { Skill } from "../rules/skills.js";
import type { EquipmentOption } from "./classes.js";

export interface BackgroundData {
  name: string;
  /** Increase one by 2 and another by 1, or all three by 1; none above 20. */
  abilityScores: readonly [Ability, Ability, Ability];
  feat: string;
  skills: readonly [Skill, Skill];
  tool: string;
  equipment: readonly EquipmentOption[];
}

// SRD 5.2.1 "Character Origins": Background Descriptions.
export const BACKGROUNDS: readonly BackgroundData[] = [
  {
    name: "Acolyte",
    abilityScores: ["int", "wis", "cha"],
    feat: "Magic Initiate (Cleric)",
    skills: ["insight", "religion"],
    tool: "Calligrapher's Supplies",
    equipment: [
      {
        option: "A",
        items: ["Calligrapher's Supplies", "Book (prayers)", "Holy Symbol", "Parchment (10 sheets)", "Robe"],
        gp: 8,
      },
      { option: "B", items: [], gp: 50 },
    ],
  },
  {
    name: "Criminal",
    abilityScores: ["dex", "con", "int"],
    feat: "Alert",
    skills: ["sleight-of-hand", "stealth"],
    tool: "Thieves' Tools",
    equipment: [
      { option: "A", items: ["2 Daggers", "Thieves' Tools", "Crowbar", "2 Pouches", "Traveler's Clothes"], gp: 16 },
      { option: "B", items: [], gp: 50 },
    ],
  },
  {
    name: "Sage",
    abilityScores: ["con", "int", "wis"],
    feat: "Magic Initiate (Wizard)",
    skills: ["arcana", "history"],
    tool: "Calligrapher's Supplies",
    equipment: [
      {
        option: "A",
        items: ["Quarterstaff", "Calligrapher's Supplies", "Book (history)", "Parchment (8 sheets)", "Robe"],
        gp: 8,
      },
      { option: "B", items: [], gp: 50 },
    ],
  },
  {
    name: "Soldier",
    abilityScores: ["str", "dex", "con"],
    feat: "Savage Attacker",
    skills: ["athletics", "intimidation"],
    tool: "One kind of Gaming Set",
    equipment: [
      {
        option: "A",
        items: ["Spear", "Shortbow", "20 Arrows", "Gaming Set (same as above)", "Healer's Kit", "Quiver", "Traveler's Clothes"],
        gp: 14,
      },
      { option: "B", items: [], gp: 50 },
    ],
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

/**
 * SRD 5.2.1 "Character Creation", Standard Languages table. A character knows Common plus two
 * languages rolled (1d12) or chosen from this table.
 */
export const STANDARD_LANGUAGES: ReadonlyArray<{ language: string; roll: readonly [number, number] }> = [
  { language: "Common Sign Language", roll: [1, 1] },
  { language: "Draconic", roll: [2, 2] },
  { language: "Dwarvish", roll: [3, 4] },
  { language: "Elvish", roll: [5, 6] },
  { language: "Giant", roll: [7, 7] },
  { language: "Gnomish", roll: [8, 8] },
  { language: "Goblin", roll: [9, 9] },
  { language: "Halfling", roll: [10, 11] },
  { language: "Orc", roll: [12, 12] },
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
