// Armor Class from SRD 5.2.1: "Character Creation" (base AC 10 plus the Dexterity modifier),
// the "Equipment" Armor table, and the Barbarian and Monk Unarmored Defense features.
import { findClass } from "../data/classes.js";
import { SHIELD_BONUS, findArmor } from "../data/equipment.js";
import { abilityModifier, formatModifier } from "./abilities.js";
import type { Character } from "./character.js";

export interface ArmorClass {
  value: number;
  breakdown: string;
  notes: string[];
}

type ArmorFields = Pick<Character, "abilities" | "classes" | "armor" | "shield" | "acBonus" | "acOverride">;

export function armorClass(character: ArmorFields): ArmorClass {
  const notes: string[] = [];
  if (character.acOverride !== undefined) {
    return { value: character.acOverride, breakdown: `set to ${character.acOverride}`, notes };
  }
  const dex = abilityModifier(character.abilities.dex);
  const starting = findClass(character.classes[0]?.name ?? "");
  const classNames = character.classes.map((entry) => entry.name.toLowerCase());
  let value: number;
  let parts: string[];

  const worn = character.armor === undefined ? undefined : findArmor(character.armor);
  if (worn !== undefined) {
    const dexPart = worn.dexCap === null ? dex : Math.min(dex, worn.dexCap);
    value = worn.baseAc + dexPart;
    parts = [`${worn.name} ${worn.baseAc}`, ...(worn.category === "heavy" ? [] : [`Dex ${formatModifier(dexPart)}`])];
    if (worn.stealthDisadvantage) notes.push(`${worn.name}: Disadvantage on Dexterity (Stealth) checks.`);
    if (worn.strength !== null && character.abilities.str < worn.strength) {
      notes.push(`${worn.name} lists Strength ${worn.strength}; this character has ${character.abilities.str}.`);
    }
    if (starting !== undefined && !starting.armorTraining[worn.category]) {
      notes.push(`${starting.name} has no training with ${worn.category} armor.`);
    }
  } else {
    if (character.armor !== undefined) notes.push(`"${character.armor}" is not SRD armor; set acOverride.`);
    const options = [{ value: 10 + dex, parts: ["10", `Dex ${formatModifier(dex)}`] }];
    if (classNames.includes("barbarian")) {
      const con = abilityModifier(character.abilities.con);
      options.push({
        value: 10 + dex + con,
        parts: ["Unarmored Defense 10", `Dex ${formatModifier(dex)}`, `Con ${formatModifier(con)}`],
      });
    }
    if (classNames.includes("monk") && !character.shield) {
      const wis = abilityModifier(character.abilities.wis);
      options.push({
        value: 10 + dex + wis,
        parts: ["Unarmored Defense 10", `Dex ${formatModifier(dex)}`, `Wis ${formatModifier(wis)}`],
      });
    }
    const best = options.reduce((top, option) => (option.value > top.value ? option : top));
    value = best.value;
    parts = best.parts;
  }

  if (character.shield) {
    value += SHIELD_BONUS;
    parts.push(`Shield +${SHIELD_BONUS}`);
    if (starting !== undefined && !starting.armorTraining.shields) notes.push(`${starting.name} has no Shield training.`);
  }
  if (character.acBonus !== 0) {
    value += character.acBonus;
    parts.push(`bonus ${formatModifier(character.acBonus)}`);
  }
  return { value, breakdown: `${parts.join(", ")} = ${value}`, notes };
}
