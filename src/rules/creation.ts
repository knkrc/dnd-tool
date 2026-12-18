// SRD 5.2.1 "Character Creation": Step 2 (Character Origin) and Step 3 (Ability Scores),
// plus the class Skill Proficiencies and Starting Equipment choices.
import type { ClassData, EquipmentOption } from "../data/classes.js";
import type { BackgroundData } from "../data/origins.js";
import { roll, type DieRoller, type RollResult } from "../dice/roll.js";
import { ABILITIES, ABILITY_NAMES, type Ability } from "./abilities.js";
import type { AbilityScores } from "./character.js";
import { RuleError } from "./errors.js";
import { skillName, type Skill } from "./skills.js";

/** "Standard Array. Use the following six scores for your abilities: 15, 14, 13, 12, 10, 8." */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** Ability Score Point Costs table; "You have 27 points to spend on your ability scores." */
export const POINT_BUY_COSTS: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
export const POINT_BUY_BUDGET = 27;

/** Background ability increases never raise a score above 20. */
export const BACKGROUND_INCREASE_CAP = 20;

export function pointBuy(scores: AbilityScores): {
  costs: Record<Ability, number>;
  spent: number;
  remaining: number;
} {
  const costs = {} as Record<Ability, number>;
  for (const ability of ABILITIES) {
    const cost = POINT_BUY_COSTS[scores[ability]];
    if (cost === undefined) {
      throw new RuleError(
        `Point Cost allows scores from 8 to 15 before background increases; ${ABILITY_NAMES[ability]} is ${scores[ability]}.`,
      );
    }
    costs[ability] = cost;
  }
  const spent = Object.values(costs).reduce((sum, cost) => sum + cost, 0);
  if (spent > POINT_BUY_BUDGET) {
    throw new RuleError(`These scores cost ${spent} points; Point Cost gives ${POINT_BUY_BUDGET}.`);
  }
  return { costs, spent, remaining: POINT_BUY_BUDGET - spent };
}

/** "Roll four d6s and record the total of the highest three dice. Do this five more times." */
export function rollAbilityScores(roller: DieRoller): { scores: number[]; rolls: RollResult[] } {
  const rolls = Array.from({ length: 6 }, () => roll("4d6kh3", { roller }));
  return { scores: rolls.map((result) => result.total), rolls };
}

export type AbilityIncreases = Partial<Record<Ability, number>>;

/** "Increase one by 2 and another one by 1, or increase all three by 1. None of these increases can raise a score above 20." */
export function applyBackgroundIncreases(
  scores: AbilityScores,
  background: BackgroundData,
  increases: AbilityIncreases,
): AbilityScores {
  const entries = Object.entries(increases).filter(([, value]) => value !== undefined && value !== 0) as [
    Ability,
    number,
  ][];
  const allowed = background.abilityScores.map((ability) => ABILITY_NAMES[ability]).join(", ");
  for (const [ability] of entries) {
    if (!background.abilityScores.includes(ability)) {
      throw new RuleError(`${background.name} increases only ${allowed}, not ${ABILITY_NAMES[ability]}.`);
    }
  }
  const values = entries.map(([, value]) => value).sort((a, b) => b - a);
  const twoAndOne = values.length === 2 && values[0] === 2 && values[1] === 1;
  const threeOnes = values.length === 3 && values.every((value) => value === 1);
  if (!twoAndOne && !threeOnes) {
    throw new RuleError(
      `Background increases must be +2 and +1 to two different abilities, or +1 to all three of ${allowed}.`,
    );
  }
  const result = { ...scores };
  for (const [ability, value] of entries) {
    const raised = result[ability] + value;
    if (raised > BACKGROUND_INCREASE_CAP) {
      throw new RuleError(
        `Background increases can't raise a score above ${BACKGROUND_INCREASE_CAP}; ${ABILITY_NAMES[ability]} would be ${raised}.`,
      );
    }
    result[ability] = raised;
  }
  return result;
}

/** Checks the starting class's Skill Proficiencies choice: the right number, from its list. */
export function validateClassSkills(data: ClassData, skills: readonly Skill[]): Skill[] {
  const chosen = [...new Set(skills)];
  const { count, from } = data.skillChoices;
  if (chosen.length !== count) {
    throw new RuleError(`${data.name} chooses ${count} skill proficiencies (got ${chosen.length}).`);
  }
  if (from !== "any") {
    const outside = chosen.filter((skill) => !from.includes(skill));
    if (outside.length > 0) {
      throw new RuleError(
        `${data.name} can't choose ${outside.map(skillName).join(", ")}; the options are ${from.map(skillName).join(", ")}.`,
      );
    }
  }
  return chosen;
}

/** Looks up a lettered Starting Equipment option. */
export function equipmentOption(
  options: readonly EquipmentOption[],
  choice: string,
  source: string,
): EquipmentOption {
  const found = options.find((option) => option.option === choice.toUpperCase());
  if (found === undefined) {
    throw new RuleError(
      `${source} has Starting Equipment options ${options.map((option) => option.option).join(", ")}, not ${choice}.`,
    );
  }
  return found;
}
