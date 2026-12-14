import type { Ability } from "../rules/abilities.js";

export type CasterKind = "full" | "half" | "pact";

export interface ClassData {
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  /** Primary abilities; multiclassing needs 13+ in them. */
  primaryAbilities: readonly Ability[];
  /** "any": one primary ability at 13+ is enough (Fighter: Strength or Dexterity). */
  primaryAbilityRule: "all" | "any";
  savingThrows: readonly [Ability, Ability];
  /** Level 1 Hit Points by Class table, before the Constitution modifier. */
  level1HitPoints: number;
  /** Fixed Hit Points by Class table, before the Constitution modifier. */
  fixedHitPointsPerLevel: number;
  spellcasting?: { kind: CasterKind; ability: Ability };
}

// SRD 5.2.1: "Classes" (Core <Class> Traits tables; Spellcasting and Pact Magic features)
// and "Character Creation" (Level 1 Hit Points by Class; Fixed Hit Points by Class).
export const CLASSES: readonly ClassData[] = [
  {
    name: "Barbarian",
    hitDie: 12,
    primaryAbilities: ["str"],
    primaryAbilityRule: "all",
    savingThrows: ["str", "con"],
    level1HitPoints: 12,
    fixedHitPointsPerLevel: 7,
  },
  {
    name: "Bard",
    hitDie: 8,
    primaryAbilities: ["cha"],
    primaryAbilityRule: "all",
    savingThrows: ["dex", "cha"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    spellcasting: { kind: "full", ability: "cha" },
  },
  {
    name: "Cleric",
    hitDie: 8,
    primaryAbilities: ["wis"],
    primaryAbilityRule: "all",
    savingThrows: ["wis", "cha"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    spellcasting: { kind: "full", ability: "wis" },
  },
  {
    name: "Druid",
    hitDie: 8,
    primaryAbilities: ["wis"],
    primaryAbilityRule: "all",
    savingThrows: ["int", "wis"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    spellcasting: { kind: "full", ability: "wis" },
  },
  {
    name: "Fighter",
    hitDie: 10,
    primaryAbilities: ["str", "dex"],
    primaryAbilityRule: "any",
    savingThrows: ["str", "con"],
    level1HitPoints: 10,
    fixedHitPointsPerLevel: 6,
  },
  {
    name: "Monk",
    hitDie: 8,
    primaryAbilities: ["dex", "wis"],
    primaryAbilityRule: "all",
    savingThrows: ["str", "dex"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
  },
  {
    name: "Paladin",
    hitDie: 10,
    primaryAbilities: ["str", "cha"],
    primaryAbilityRule: "all",
    savingThrows: ["wis", "cha"],
    level1HitPoints: 10,
    fixedHitPointsPerLevel: 6,
    spellcasting: { kind: "half", ability: "cha" },
  },
  {
    name: "Ranger",
    hitDie: 10,
    primaryAbilities: ["dex", "wis"],
    primaryAbilityRule: "all",
    savingThrows: ["str", "dex"],
    level1HitPoints: 10,
    fixedHitPointsPerLevel: 6,
    spellcasting: { kind: "half", ability: "wis" },
  },
  {
    name: "Rogue",
    hitDie: 8,
    primaryAbilities: ["dex"],
    primaryAbilityRule: "all",
    savingThrows: ["dex", "int"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
  },
  {
    name: "Sorcerer",
    hitDie: 6,
    primaryAbilities: ["cha"],
    primaryAbilityRule: "all",
    savingThrows: ["con", "cha"],
    level1HitPoints: 6,
    fixedHitPointsPerLevel: 4,
    spellcasting: { kind: "full", ability: "cha" },
  },
  {
    name: "Warlock",
    hitDie: 8,
    primaryAbilities: ["cha"],
    primaryAbilityRule: "all",
    savingThrows: ["wis", "cha"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    spellcasting: { kind: "pact", ability: "cha" },
  },
  {
    name: "Wizard",
    hitDie: 6,
    primaryAbilities: ["int"],
    primaryAbilityRule: "all",
    savingThrows: ["int", "wis"],
    level1HitPoints: 6,
    fixedHitPointsPerLevel: 4,
    spellcasting: { kind: "full", ability: "int" },
  },
];

/** Case-insensitive lookup by the English class name. */
export function findClass(name: string): ClassData | undefined {
  const key = name.trim().toLowerCase();
  return CLASSES.find((entry) => entry.name.toLowerCase() === key);
}
