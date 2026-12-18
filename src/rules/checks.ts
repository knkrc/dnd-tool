// D20 Tests for characters: ability checks, skill checks and saving throws, with
// proficiency, Exhaustion and the conditions that change these rolls (SRD 5.2.1).
import { roll, type DieRoller, type RollMode, type RollResult } from "../dice/roll.js";
import { ABILITY_NAMES, abilityModifier, type Ability } from "./abilities.js";
import { MAX_LEVEL, proficiencyBonus } from "./advancement.js";
import { totalLevel, type Character } from "./character.js";
import { conditionName, type ListedCondition } from "./conditions.js";
import { assertAlive } from "./hitpoints.js";
import { RuleError } from "./errors.js";
import { SKILL_ABILITIES, skillName, type Skill } from "./skills.js";

export type D20TestKind = "ability" | "save" | "skill";

export interface D20TestInput {
  kind: D20TestKind;
  ability?: Ability | undefined;
  skill?: Skill | undefined;
  dc?: number | undefined;
  advantage?: boolean | undefined;
  disadvantage?: boolean | undefined;
  /** Situational bonus or penalty from the GM or a feature. */
  bonus?: number | undefined;
}

export interface D20TestResult {
  test: string;
  ability: Ability;
  skill: Skill | null;
  proficient: boolean;
  modifiers: { ability: number; proficiency: number; exhaustion: number; bonus: number };
  automaticFailure: boolean;
  total: number | null;
  dc: number | null;
  success: boolean | null;
  roll: RollResult | null;
  notes: string[];
}

/** These conditions make a creature fail Strength and Dexterity saving throws. */
const FAILS_STR_DEX_SAVES: readonly ListedCondition[] = ["paralyzed", "petrified", "stunned", "unconscious"];

function signed(value: number): string {
  return value < 0 ? `${value}` : `+${value}`;
}

export function d20Test(character: Character, input: D20TestInput, roller: DieRoller): D20TestResult {
  assertAlive(character);
  if (input.kind === "skill" && input.skill === undefined) throw new RuleError("A skill check needs a skill.");
  if (input.kind !== "skill" && input.ability === undefined) {
    throw new RuleError(`An ${input.kind === "save" ? "saving throw" : "ability check"} needs an ability.`);
  }
  const skill = input.kind === "skill" ? (input.skill ?? null) : null;
  const ability: Ability = input.ability ?? (skill === null ? "str" : SKILL_ABILITIES[skill]);

  let test = `${ABILITY_NAMES[ability]} check`;
  if (input.kind === "save") test = `${ABILITY_NAMES[ability]} saving throw`;
  if (skill !== null) test = `${ABILITY_NAMES[ability]} (${skillName(skill)}) check`;

  const proficient =
    input.kind === "save" ? character.savingThrows.includes(ability) : skill !== null && character.skills.includes(skill);
  const modifiers = {
    ability: abilityModifier(character.abilities[ability]),
    proficiency: proficient ? proficiencyBonus(Math.min(totalLevel(character), MAX_LEVEL)) : 0,
    exhaustion: character.exhaustion > 0 ? -2 * character.exhaustion : 0,
    bonus: input.bonus ?? 0,
  };
  const dc = input.dc ?? null;
  const notes: string[] = [];

  if (input.kind === "save" && (ability === "str" || ability === "dex")) {
    const failing = character.conditions.filter((condition) => FAILS_STR_DEX_SAVES.includes(condition));
    if (failing.length > 0) {
      notes.push(
        `${failing.map(conditionName).join(", ")}: automatically fails Strength and Dexterity saving throws.`,
      );
      return {
        test,
        ability,
        skill,
        proficient,
        modifiers,
        automaticFailure: true,
        total: null,
        dc,
        success: dc === null ? null : false,
        roll: null,
        notes,
      };
    }
  }

  let disadvantage = input.disadvantage ?? false;
  if (input.kind === "save" && ability === "dex" && character.conditions.includes("restrained")) {
    disadvantage = true;
    notes.push("Restrained: Disadvantage on Dexterity saving throws.");
  }
  if (input.kind !== "save" && character.conditions.includes("poisoned")) {
    disadvantage = true;
    notes.push("Poisoned: Disadvantage on ability checks.");
  }
  if (input.kind !== "save" && character.conditions.includes("frightened")) {
    notes.push(
      "Frightened: Disadvantage on ability checks while the source of fear is within line of sight (not applied automatically).",
    );
  }
  if (character.exhaustion > 0) {
    notes.push(`Exhaustion level ${character.exhaustion}: ${modifiers.exhaustion} to the roll.`);
  }

  const advantage = input.advantage ?? false;
  let mode: RollMode = "normal";
  if (advantage && disadvantage) notes.push("Advantage and Disadvantage cancel out.");
  else if (advantage) mode = "advantage";
  else if (disadvantage) mode = "disadvantage";

  const parts = [modifiers.ability, modifiers.proficiency, modifiers.exhaustion, modifiers.bonus]
    .filter((value) => value !== 0)
    .map(signed);
  const result = roll(`1d20${parts.join("")}`, { mode, roller });
  return {
    test,
    ability,
    skill,
    proficient,
    modifiers,
    automaticFailure: false,
    total: result.total,
    dc,
    success: dc === null ? null : result.total >= dc,
    roll: result,
    notes,
  };
}
