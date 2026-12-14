// SRD 5.2.1 "Character Creation": Gaining a Level, and Multiclassing (Prerequisites,
// Hit Points and Hit Point Dice).
import { findClass } from "../data/classes.js";
import { rollDie, type DieRoller } from "../dice/roll.js";
import { ABILITY_NAMES, abilityModifier, formatModifier } from "./abilities.js";
import { MAX_LEVEL, levelForXp, proficiencyBonus } from "./advancement.js";
import {
  hpSummary,
  speciesHitPointsPerLevel,
  totalLevel,
  type Character,
  type HitDie,
} from "./character.js";
import { RuleError } from "./errors.js";
import { assertAlive, type Outcome } from "./hitpoints.js";
import { pactMagicSlots, spellSlotMaxima } from "./spellcasting.js";

export type HitPointMethod = "fixed" | "roll";

function sameClass(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Multiclassing needs 13+ in the primary abilities of the new class and of every current class. */
function assertMulticlassPrerequisites(character: Character, newClass: string): void {
  const missing: string[] = [];
  for (const name of [newClass, ...character.classes.map((entry) => entry.name)]) {
    const data = findClass(name);
    if (data === undefined) continue;
    const scores = data.primaryAbilities.map((ability) => character.abilities[ability]);
    const met =
      data.primaryAbilityRule === "any" ? scores.some((value) => value >= 13) : scores.every((value) => value >= 13);
    if (!met) {
      const joiner = data.primaryAbilityRule === "any" ? " or " : " and ";
      missing.push(`${data.name} needs ${data.primaryAbilities.map((a) => ABILITY_NAMES[a]).join(joiner)} 13+`);
    }
  }
  if (missing.length > 0) {
    throw new RuleError(`${character.name} can't multiclass into ${newClass}: ${missing.join("; ")}.`);
  }
}

function slotSummary(maxima: readonly number[]): string {
  return maxima.map((count, index) => `${count}x level ${index + 1}`).join(", ");
}

/**
 * Adds one level in the given class: the Hit Die is rolled with the engine or the fixed value
 * is used, plus the Constitution modifier (minimum 1). Current Hit Points rise by the same
 * amount as the maximum.
 */
export function levelUp(
  character: Character,
  className: string,
  method: HitPointMethod,
  roller: DieRoller,
  customHitDie?: HitDie,
): Outcome & { hitPointsGained: number; roll: number | null } {
  assertAlive(character);
  const before = totalLevel(character);
  if (before >= MAX_LEVEL) throw new RuleError(`${character.name} is already level ${MAX_LEVEL}.`);

  const next = structuredClone(character);
  const data = findClass(className);
  const events: string[] = [];
  let entry = next.classes.find((existing) => sameClass(existing.name, className));
  if (entry === undefined) {
    assertMulticlassPrerequisites(character, data?.name ?? className);
    const hitDie = data?.hitDie ?? customHitDie;
    if (hitDie === undefined) {
      throw new RuleError(`"${className}" is not an SRD 5.2.1 class; give its hitDie (6, 8, 10 or 12).`);
    }
    entry = { name: data?.name ?? className, level: 0, hitDie };
    next.classes.push(entry);
    events.push(`Multiclasses into ${entry.name}; saving throw proficiencies stay those of the first class.`);
  }
  entry.level += 1;

  const con = abilityModifier(next.abilities.con);
  let roll: number | null = null;
  let base: number;
  if (method === "roll") {
    roll = rollDie(roller, entry.hitDie);
    base = roll;
  } else {
    base = data?.fixedHitPointsPerLevel ?? entry.hitDie / 2 + 1;
  }
  const fromDie = Math.max(1, base + con);
  const bonus = speciesHitPointsPerLevel(next.species);
  const gained = fromDie + bonus;
  next.hp.max += gained;
  if (!next.dead) next.hp.current += gained;

  const level = before + 1;
  const how = method === "roll" ? `rolled ${roll} on a d${entry.hitDie}` : `fixed ${base}`;
  events.unshift(`${next.name} reaches character level ${level} (${entry.name} ${entry.level}).`);
  events.push(
    `Hit Points +${gained}: ${how} ${formatModifier(con)} Constitution${bonus > 0 ? ` +${bonus} Dwarven Toughness` : ""} (${hpSummary(next)}). Gains one d${entry.hitDie} Hit Point Die.`,
  );
  if (proficiencyBonus(level) !== proficiencyBonus(before)) {
    events.push(`Proficiency Bonus rises to +${proficiencyBonus(level)}.`);
  }
  const slotsBefore = spellSlotMaxima(character.classes);
  const slotsAfter = spellSlotMaxima(next.classes);
  if (slotsAfter.join() !== slotsBefore.join()) events.push(`Spell slots: ${slotSummary(slotsAfter)}.`);
  const pactBefore = pactMagicSlots(character.classes);
  const pactAfter = pactMagicSlots(next.classes);
  if (pactAfter && (pactAfter.slots !== pactBefore?.slots || pactAfter.slotLevel !== pactBefore?.slotLevel)) {
    events.push(`Pact Magic: ${pactAfter.slots} slots of level ${pactAfter.slotLevel}.`);
  }
  if (next.xp > 0 && levelForXp(next.xp) < level) {
    events.push(`Note: ${next.xp} XP is below the threshold for level ${level}.`);
  }
  events.push(`Check the ${entry.name} Features table for the features of ${entry.name} level ${entry.level}.`);
  return { character: next, events, hitPointsGained: gained, roll };
}
