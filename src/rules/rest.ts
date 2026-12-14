// Short Rest and Long Rest from the SRD 5.2.1 Rules Glossary.
import { rollDie, type DieRoller } from "../dice/roll.js";
import { abilityModifier, formatModifier } from "./abilities.js";
import { HIT_DICE, hitDiceTotals, hpSummary, type Character, type HitDie } from "./character.js";
import { RuleError } from "./errors.js";
import { assertAlive, type Outcome } from "./hitpoints.js";

export interface HitDieRoll {
  die: HitDie;
  roll: number;
  conModifier: number;
  /** Die plus Constitution modifier, minimum 1. */
  total: number;
  /** Hit Points actually regained, after the maximum. */
  regained: number;
}

function assertCanRest(character: Character, rest: string): void {
  assertAlive(character);
  if (character.hp.current < 1) {
    throw new RuleError(`To start a ${rest}, ${character.name} needs at least 1 Hit Point.`);
  }
}

/**
 * Short Rest: spend Hit Point Dice one at a time; each regains the die plus the
 * Constitution modifier (minimum 1). Larger dice are spent first unless `die` is given.
 * Stops early when Hit Points are full.
 */
export function shortRest(
  character: Character,
  hitDice: number,
  roller: DieRoller,
  die?: HitDie,
): Outcome & { rolls: HitDieRoll[] } {
  assertCanRest(character, "Short Rest");
  if (!Number.isInteger(hitDice) || hitDice < 0) {
    throw new RuleError(`The number of Hit Point Dice to spend must be 0 or more (got ${hitDice}).`);
  }
  const next = structuredClone(character);
  const totals = hitDiceTotals(next);
  const conModifier = abilityModifier(next.abilities.con);
  const order: HitDie[] = die === undefined ? [...HIT_DICE].reverse() : [die];
  const rolls: HitDieRoll[] = [];
  const events: string[] = [];

  for (let spent = 0; spent < hitDice; spent++) {
    if (next.hp.current >= next.hp.max) {
      events.push(`Hit Points are full, so no more Hit Point Dice are spent.`);
      break;
    }
    const size = order.find((d) => totals[`d${d}`] - next.hitDiceSpent[`d${d}`] > 0);
    if (size === undefined) {
      events.push(die === undefined ? `No Hit Point Dice left to spend.` : `No d${die} Hit Point Dice left to spend.`);
      break;
    }
    const roll = rollDie(roller, size);
    const total = Math.max(1, roll + conModifier);
    const before = next.hp.current;
    next.hp.current = Math.min(next.hp.max, before + total);
    next.hitDiceSpent[`d${size}`] += 1;
    const regained = next.hp.current - before;
    rolls.push({ die: size, roll, conModifier, total, regained });
    events.push(
      `Spends a d${size} Hit Point Die: ${roll} ${formatModifier(conModifier)} = ${total}, regains ${regained} (${hpSummary(next)}).`,
    );
  }
  if (hitDice === 0) events.push(`Short Rest finished without spending Hit Point Dice.`);
  // Warlock Pact Magic: "You regain all expended Pact Magic spell slots when you finish a Short or Long Rest."
  if (next.pactSlotsUsed > 0) {
    events.push(`Regains ${plural(next.pactSlotsUsed, "expended Pact Magic slot")}.`);
    next.pactSlotsUsed = 0;
  }
  return { character: next, events, rolls };
}

/**
 * Long Rest: regain all Hit Points and all spent Hit Point Dice, temporary
 * Hit Points end, and the Exhaustion level drops by 1.
 */
export function longRest(character: Character): Outcome {
  assertCanRest(character, "Long Rest");
  const next = structuredClone(character);
  const events: string[] = [];
  if (next.hp.temp > 0) {
    events.push(`${next.hp.temp} temporary Hit Points end.`);
    next.hp.temp = 0;
  }
  const regained = next.hp.max - next.hp.current;
  next.hp.current = next.hp.max;
  events.push(`Regains ${regained} Hit Points (${hpSummary(next)}).`);
  const spentDice = Object.values(next.hitDiceSpent).reduce((sum, value) => sum + value, 0);
  if (spentDice > 0) {
    next.hitDiceSpent = { d6: 0, d8: 0, d10: 0, d12: 0 };
    events.push(`Regains ${spentDice} spent Hit Point Dice.`);
  }
  if (next.exhaustion > 0) {
    next.exhaustion -= 1;
    events.push(
      next.exhaustion === 0 ? `Exhaustion ends.` : `Exhaustion drops to level ${next.exhaustion}.`,
    );
  }
  // Spellcasting: "You regain all expended slots when you finish a Long Rest."
  const usedSlots = next.spellSlotsUsed.reduce((sum, value) => sum + value, 0);
  if (usedSlots > 0) events.push(`Regains ${plural(usedSlots, "expended spell slot")}.`);
  next.spellSlotsUsed = [];
  if (next.pactSlotsUsed > 0) {
    events.push(`Regains ${plural(next.pactSlotsUsed, "expended Pact Magic slot")}.`);
    next.pactSlotsUsed = 0;
  }
  return { character: next, events };
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
