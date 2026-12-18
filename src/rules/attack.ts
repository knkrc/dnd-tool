// Weapon attacks from SRD 5.2.1: attack roll bonus (Strength for melee, Dexterity for ranged,
// either for Finesse), natural 20 and natural 1, Critical Hits, Versatile, and damage that
// can drop to 0 but not below.
import { findClass } from "../data/classes.js";
import { findWeapon, type WeaponData } from "../data/equipment.js";
import { roll, type DieRoller, type RollMode, type RollResult } from "../dice/roll.js";
import { abilityModifier } from "./abilities.js";
import { MAX_LEVEL, proficiencyBonus } from "./advancement.js";
import { totalLevel, type Character } from "./character.js";
import { conditionName, type ListedCondition } from "./conditions.js";
import { RuleError } from "./errors.js";
import { assertAlive } from "./hitpoints.js";

export interface AttackInput {
  weapon: string;
  targetAc?: number | undefined;
  /** Finesse weapons only: which modifier to use; by default the higher one. */
  ability?: "str" | "dex" | undefined;
  twoHanded?: boolean | undefined;
  advantage?: boolean | undefined;
  disadvantage?: boolean | undefined;
  /** Overrides the proficiency that the starting class gives. */
  proficient?: boolean | undefined;
  attackBonus?: number | undefined;
  damageBonus?: number | undefined;
}

export interface AttackResult {
  weapon: string;
  ability: "str" | "dex";
  proficient: boolean;
  attack: RollResult;
  natural: number;
  critical: boolean;
  /** null when no target AC was given. */
  hit: boolean | null;
  targetAc: number | null;
  damage: RollResult | null;
  damageTotal: number;
  damageType: string;
  notes: string[];
}

/** Conditions on the attacker that the DM should weigh; Poisoned is applied automatically. */
const ATTACKER_REMINDERS: readonly ListedCondition[] = [
  "blinded",
  "frightened",
  "prone",
  "restrained",
  "invisible",
  "incapacitated",
  "paralyzed",
  "petrified",
  "stunned",
  "unconscious",
];

/** Every SRD class has Simple weapons; Martial weapons depend on the starting class. */
export function isProficientWith(character: Pick<Character, "classes">, weapon: WeaponData): boolean {
  const starting = findClass(character.classes[0]?.name ?? "");
  if (starting === undefined) return false;
  if (weapon.category === "simple") return true;
  switch (starting.martialWeapons) {
    case "all":
      return true;
    case "light":
      return weapon.properties.includes("Light");
    case "finesse-or-light":
      return weapon.properties.includes("Finesse") || weapon.properties.includes("Light");
    case "none":
      return false;
  }
}

function signed(value: number): string {
  if (value === 0) return "";
  return value < 0 ? `${value}` : `+${value}`;
}

/** A Critical Hit rolls the damage dice twice: "1d8" becomes "2d8", a flat "1" stays "1". */
export function criticalDice(damage: string): string {
  const match = /^(\d+)d(\d+)$/.exec(damage);
  return match === null ? damage : `${Number(match[1]) * 2}d${match[2]}`;
}

export function weaponAttack(character: Character, input: AttackInput, roller: DieRoller): AttackResult {
  assertAlive(character);
  const weapon = findWeapon(input.weapon);
  if (weapon === undefined) throw new RuleError(`"${input.weapon}" is not an SRD 5.2.1 weapon.`);
  const notes: string[] = [];

  const str = abilityModifier(character.abilities.str);
  const dex = abilityModifier(character.abilities.dex);
  let ability: "str" | "dex" = weapon.kind === "ranged" ? "dex" : "str";
  if (weapon.properties.includes("Finesse")) ability = input.ability ?? (dex >= str ? "dex" : "str");
  else if (input.ability !== undefined && input.ability !== ability) {
    throw new RuleError(`Only Finesse weapons can choose the ability; ${weapon.name} uses ${ability === "str" ? "Strength" : "Dexterity"}.`);
  }
  const abilityMod = ability === "str" ? str : dex;

  const proficient = input.proficient ?? isProficientWith(character, weapon);
  if (!proficient) notes.push(`Not proficient with ${weapon.name}: no Proficiency Bonus on the attack roll.`);
  const proficiency = proficient ? proficiencyBonus(Math.min(totalLevel(character), MAX_LEVEL)) : 0;
  const exhaustion = character.exhaustion > 0 ? -2 * character.exhaustion : 0;
  if (exhaustion !== 0) notes.push(`Exhaustion level ${character.exhaustion}: ${exhaustion} to the attack roll.`);

  let disadvantage = input.disadvantage ?? false;
  if (character.conditions.includes("poisoned")) {
    disadvantage = true;
    notes.push("Poisoned: Disadvantage on attack rolls.");
  }
  const reminders = character.conditions.filter((condition) => ATTACKER_REMINDERS.includes(condition));
  if (reminders.length > 0) {
    notes.push(`Check how ${reminders.map(conditionName).join(", ")} affects this attack; not applied automatically.`);
  }
  const advantage = input.advantage ?? false;
  let mode: RollMode = "normal";
  if (advantage && disadvantage) notes.push("Advantage and Disadvantage cancel out.");
  else if (advantage) mode = "advantage";
  else if (disadvantage) mode = "disadvantage";

  const attack = roll(
    `1d20${signed(abilityMod)}${signed(proficiency)}${signed(input.attackBonus ?? 0)}${signed(exhaustion)}`,
    { mode, roller },
  );
  const natural = attack.d20?.natural ?? 0;
  const critical = natural === 20;
  const targetAc = input.targetAc ?? null;
  let hit: boolean | null = targetAc === null ? null : attack.total >= targetAc;
  if (natural === 20) hit = true;
  if (natural === 1) hit = false;

  let damage: RollResult | null = null;
  if (hit !== false) {
    let dice = weapon.damage;
    if (input.twoHanded) {
      if (weapon.versatile !== null) dice = weapon.versatile;
      else notes.push(`${weapon.name} is not Versatile; two hands change nothing.`);
    }
    const term = critical ? criticalDice(dice) : dice;
    damage = roll(`${term}${signed(abilityMod)}${signed(input.damageBonus ?? 0)}`, { roller });
    if (critical) notes.push("Critical Hit: the damage dice are rolled twice.");
  }

  return {
    weapon: weapon.name,
    ability,
    proficient,
    attack,
    natural,
    critical,
    hit,
    targetAc,
    damage,
    damageTotal: damage === null ? 0 : Math.max(0, damage.total),
    damageType: weapon.damageType,
    notes,
  };
}
