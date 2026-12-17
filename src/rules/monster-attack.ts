// Monster attacks from SRD stat blocks: attack roll with the listed bonus, natural 20 and
// natural 1, Critical Hits (every damage die rolled twice, flat bonuses once), extra damage.
import type { MonsterAttack, MonsterData } from "../data/monsters.js";
import { roll, type DieRoller, type RollMode, type RollResult } from "../dice/roll.js";
import { criticalDice } from "./attack.js";
import { RuleError } from "./errors.js";

export interface MonsterAttackInput {
  targetAc?: number | undefined;
  advantage?: boolean | undefined;
  disadvantage?: boolean | undefined;
  /** The attacking monster has the Poisoned condition. */
  poisoned?: boolean | undefined;
}

export interface DamagePart {
  roll: RollResult;
  damageType: string;
  total: number;
}

export interface MonsterAttackResult {
  monster: string;
  attack: string;
  roll: RollResult;
  natural: number;
  critical: boolean;
  hit: boolean | null;
  targetAc: number | null;
  damage: DamagePart[];
  damageTotal: number;
  effect: string | null;
  notes: string[];
}

function signed(value: number): string {
  if (value === 0) return "";
  return value < 0 ? `${value}` : `+${value}`;
}

export function findMonsterAttack(monster: MonsterData, name: string): MonsterAttack {
  const key = name.trim().toLowerCase();
  const found = monster.attacks.find((attack) => attack.name.toLowerCase() === key);
  if (found === undefined) {
    throw new RuleError(
      `${monster.name} has no "${name}" attack; its attacks are ${monster.attacks.map((attack) => attack.name).join(", ")}.`,
    );
  }
  return found;
}

export function monsterAttack(
  monster: MonsterData,
  attackName: string,
  input: MonsterAttackInput,
  roller: DieRoller,
): MonsterAttackResult {
  const attack = findMonsterAttack(monster, attackName);
  const notes: string[] = [];
  let disadvantage = input.disadvantage ?? false;
  if (input.poisoned) {
    disadvantage = true;
    notes.push("Poisoned: Disadvantage on attack rolls.");
  }
  const advantage = input.advantage ?? false;
  let mode: RollMode = "normal";
  if (advantage && disadvantage) notes.push("Advantage and Disadvantage cancel out.");
  else if (advantage) mode = "advantage";
  else if (disadvantage) mode = "disadvantage";

  const attackRoll = roll(`1d20${signed(attack.toHit)}`, { mode, roller });
  const natural = attackRoll.d20?.natural ?? 0;
  const critical = natural === 20;
  const targetAc = input.targetAc ?? null;
  let hit: boolean | null = targetAc === null ? null : attackRoll.total >= targetAc;
  if (natural === 20) hit = true;
  if (natural === 1) hit = false;

  const damage: DamagePart[] = [];
  if (hit !== false) {
    const parts = [{ dice: attack.dice, bonus: attack.bonus, damageType: attack.damageType }];
    if (attack.extra !== null) parts.push({ ...attack.extra, bonus: 0 });
    if (attack.extraWithAdvantage !== null && mode === "advantage") parts.push({ ...attack.extraWithAdvantage, bonus: 0 });
    for (const part of parts) {
      const result = roll(`${critical ? criticalDice(part.dice) : part.dice}${signed(part.bonus)}`, { roller });
      damage.push({ roll: result, damageType: part.damageType, total: Math.max(0, result.total) });
    }
    if (critical) notes.push("Critical Hit: the damage dice are rolled twice.");
  }

  return {
    monster: monster.name,
    attack: attack.name,
    roll: attackRoll,
    natural,
    critical,
    hit,
    targetAc,
    damage,
    damageTotal: damage.reduce((sum, part) => sum + part.total, 0),
    effect: hit === false ? null : attack.effect,
    notes,
  };
}
