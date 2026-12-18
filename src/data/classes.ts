import type { Ability } from "../rules/abilities.js";
import type { Skill } from "../rules/skills.js";

export type CasterKind = "full" | "half" | "pact";

/** One lettered choice from a "Starting Equipment" entry: items plus gold pieces. */
export interface EquipmentOption {
  option: "A" | "B" | "C";
  items: readonly string[];
  gp: number;
}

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
  /** Skill Proficiencies at level 1: choose `count`, from the list or from any skill. */
  skillChoices: { count: number; from: readonly Skill[] | "any" };
  startingEquipment: readonly EquipmentOption[];
  /** Weapon Proficiencies: every class has Simple weapons; Martial ones are all, some or none. */
  martialWeapons: "all" | "light" | "finesse-or-light" | "none";
  armorTraining: { light: boolean; medium: boolean; heavy: boolean; shields: boolean };
}

// SRD 5.2.1: "Classes" (Core <Class> Traits tables, including Skill Proficiencies and
// Starting Equipment; Spellcasting and Pact Magic features) and "Character Creation"
// (Level 1 Hit Points by Class; Fixed Hit Points by Class).
export const CLASSES: readonly ClassData[] = [
  {
    name: "Barbarian",
    hitDie: 12,
    primaryAbilities: ["str"],
    primaryAbilityRule: "all",
    savingThrows: ["str", "con"],
    level1HitPoints: 12,
    fixedHitPointsPerLevel: 7,
    skillChoices: { count: 2, from: ["animal-handling", "athletics", "intimidation", "nature", "perception", "survival"] },
    startingEquipment: [{ option: "A", items: ["Greataxe", "4 Handaxes", "Explorer's Pack"], gp: 15 }, { option: "B", items: [], gp: 75 }],
    martialWeapons: "all",
    armorTraining: { light: true, medium: true, heavy: false, shields: true },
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
    skillChoices: { count: 3, from: "any" },
    startingEquipment: [{ option: "A", items: ["Leather Armor", "2 Daggers", "Musical Instrument of your choice", "Entertainer's Pack"], gp: 19 }, { option: "B", items: [], gp: 90 }],
    martialWeapons: "none",
    armorTraining: { light: true, medium: false, heavy: false, shields: false },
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
    skillChoices: { count: 2, from: ["history", "insight", "medicine", "persuasion", "religion"] },
    startingEquipment: [{ option: "A", items: ["Chain Shirt", "Shield", "Mace", "Holy Symbol", "Priest's Pack"], gp: 7 }, { option: "B", items: [], gp: 110 }],
    martialWeapons: "none",
    armorTraining: { light: true, medium: true, heavy: false, shields: true },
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
    skillChoices: { count: 2, from: ["animal-handling", "arcana", "insight", "medicine", "nature", "perception", "religion", "survival"] },
    startingEquipment: [{ option: "A", items: ["Leather Armor", "Shield", "Sickle", "Druidic Focus (Quarterstaff)", "Explorer's Pack", "Herbalism Kit"], gp: 9 }, { option: "B", items: [], gp: 50 }],
    martialWeapons: "none",
    armorTraining: { light: true, medium: false, heavy: false, shields: true },
  },
  {
    name: "Fighter",
    hitDie: 10,
    primaryAbilities: ["str", "dex"],
    primaryAbilityRule: "any",
    savingThrows: ["str", "con"],
    level1HitPoints: 10,
    fixedHitPointsPerLevel: 6,
    skillChoices: { count: 2, from: ["acrobatics", "animal-handling", "athletics", "history", "insight", "intimidation", "persuasion", "perception", "survival"] },
    startingEquipment: [{ option: "A", items: ["Chain Mail", "Greatsword", "Flail", "8 Javelins", "Dungeoneer's Pack"], gp: 4 }, { option: "B", items: ["Studded Leather Armor", "Scimitar", "Shortsword", "Longbow", "20 Arrows", "Quiver", "Dungeoneer's Pack"], gp: 11 }, { option: "C", items: [], gp: 155 }],
    martialWeapons: "all",
    armorTraining: { light: true, medium: true, heavy: true, shields: true },
  },
  {
    name: "Monk",
    hitDie: 8,
    primaryAbilities: ["dex", "wis"],
    primaryAbilityRule: "all",
    savingThrows: ["str", "dex"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    skillChoices: { count: 2, from: ["acrobatics", "athletics", "history", "insight", "religion", "stealth"] },
    startingEquipment: [{ option: "A", items: ["Spear", "5 Daggers", "Artisan's Tools or Musical Instrument chosen for the tool proficiency", "Explorer's Pack"], gp: 11 }, { option: "B", items: [], gp: 50 }],
    martialWeapons: "light",
    armorTraining: { light: false, medium: false, heavy: false, shields: false },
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
    skillChoices: { count: 2, from: ["athletics", "insight", "intimidation", "medicine", "persuasion", "religion"] },
    startingEquipment: [{ option: "A", items: ["Chain Mail", "Shield", "Longsword", "6 Javelins", "Holy Symbol", "Priest's Pack"], gp: 9 }, { option: "B", items: [], gp: 150 }],
    martialWeapons: "all",
    armorTraining: { light: true, medium: true, heavy: true, shields: true },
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
    skillChoices: { count: 3, from: ["animal-handling", "athletics", "insight", "investigation", "nature", "perception", "stealth", "survival"] },
    startingEquipment: [{ option: "A", items: ["Studded Leather Armor", "Scimitar", "Shortsword", "Longbow", "20 Arrows", "Quiver", "Druidic Focus (sprig of mistletoe)", "Explorer's Pack"], gp: 7 }, { option: "B", items: [], gp: 150 }],
    martialWeapons: "all",
    armorTraining: { light: true, medium: true, heavy: false, shields: true },
  },
  {
    name: "Rogue",
    hitDie: 8,
    primaryAbilities: ["dex"],
    primaryAbilityRule: "all",
    savingThrows: ["dex", "int"],
    level1HitPoints: 8,
    fixedHitPointsPerLevel: 5,
    skillChoices: { count: 4, from: ["acrobatics", "athletics", "deception", "insight", "intimidation", "investigation", "perception", "persuasion", "sleight-of-hand", "stealth"] },
    startingEquipment: [{ option: "A", items: ["Leather Armor", "2 Daggers", "Shortsword", "Shortbow", "20 Arrows", "Quiver", "Thieves' Tools", "Burglar's Pack"], gp: 8 }, { option: "B", items: [], gp: 100 }],
    martialWeapons: "finesse-or-light",
    armorTraining: { light: true, medium: false, heavy: false, shields: false },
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
    skillChoices: { count: 2, from: ["arcana", "deception", "insight", "intimidation", "persuasion", "religion"] },
    startingEquipment: [{ option: "A", items: ["Spear", "2 Daggers", "Arcane Focus (crystal)", "Dungeoneer's Pack"], gp: 28 }, { option: "B", items: [], gp: 50 }],
    martialWeapons: "none",
    armorTraining: { light: false, medium: false, heavy: false, shields: false },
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
    skillChoices: { count: 2, from: ["arcana", "deception", "history", "intimidation", "investigation", "nature", "religion"] },
    startingEquipment: [{ option: "A", items: ["Leather Armor", "Sickle", "2 Daggers", "Arcane Focus (orb)", "Book (occult lore)", "Scholar's Pack"], gp: 15 }, { option: "B", items: [], gp: 100 }],
    martialWeapons: "none",
    armorTraining: { light: true, medium: false, heavy: false, shields: false },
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
    skillChoices: { count: 2, from: ["arcana", "history", "insight", "investigation", "medicine", "nature", "religion"] },
    startingEquipment: [{ option: "A", items: ["2 Daggers", "Arcane Focus (Quarterstaff)", "Robe", "Spellbook", "Scholar's Pack"], gp: 5 }, { option: "B", items: [], gp: 55 }],
    martialWeapons: "none",
    armorTraining: { light: false, medium: false, heavy: false, shields: false },
  },
];

/** Case-insensitive lookup by the English class name. */
export function findClass(name: string): ClassData | undefined {
  const key = name.trim().toLowerCase();
  return CLASSES.find((entry) => entry.name.toLowerCase() === key);
}
