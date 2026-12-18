// Hit Point rules from SRD 5.2.1, "Playing the Game" > "Damage and Healing".
import { rollDie, type DieRoller } from "../dice/roll.js";
import { hpSummary, isBloodied, type Character } from "./character.js";
import { RuleError } from "./errors.js";

export interface Outcome {
  character: Character;
  events: string[];
}

export interface DamageOptions {
  /** The damage comes from a Critical Hit (two Death Saving Throw failures at 0 HP). */
  critical?: boolean | undefined;
  resistance?: boolean | undefined;
  vulnerability?: boolean | undefined;
  immunity?: boolean | undefined;
}

export function assertAlive(character: Character): void {
  if (character.dead) {
    throw new RuleError(
      `${character.name} is dead. Only magic that returns the dead to life can change that.`,
    );
  }
}

function assertAmount(amount: number, what: string): void {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new RuleError(`${what} must be a whole number of 0 or more (got ${amount}).`);
  }
}

function clone(character: Character): Character {
  return structuredClone(character);
}

function resetDeathSaves(character: Character): void {
  character.deathSaves = { successes: 0, failures: 0 };
}

function addUnconscious(character: Character): void {
  if (!character.conditions.includes("unconscious")) character.conditions.push("unconscious");
}

function removeUnconscious(character: Character): void {
  character.conditions = character.conditions.filter((condition) => condition !== "unconscious");
}

/**
 * Applies damage that was already rolled and adjusted by bonuses or penalties.
 * Order: Immunity, Resistance (halved, round down), Vulnerability (doubled);
 * temporary Hit Points are lost first.
 */
export function applyDamage(character: Character, amount: number, options: DamageOptions = {}): Outcome {
  assertAlive(character);
  assertAmount(amount, "Damage");
  const next = clone(character);
  const events: string[] = [];

  if (options.immunity) {
    events.push(`Immune: no damage taken (${hpSummary(next)}).`);
    return { character: next, events };
  }
  let damage = amount;
  if (options.resistance) {
    const halved = Math.floor(damage / 2);
    events.push(`Resistance halves ${damage} damage to ${halved}.`);
    damage = halved;
  }
  if (options.vulnerability) {
    const doubled = damage * 2;
    events.push(`Vulnerability doubles ${damage} damage to ${doubled}.`);
    damage = doubled;
  }

  const absorbed = Math.min(next.hp.temp, damage);
  if (absorbed > 0) {
    next.hp.temp -= absorbed;
    events.push(`Temporary Hit Points absorb ${absorbed} damage.`);
  }
  const remaining = damage - absorbed;
  if (remaining === 0) {
    events.push(`No damage reaches Hit Points (${hpSummary(next)}).`);
    return { character: next, events };
  }

  if (next.hp.current === 0) {
    next.stable = false;
    if (remaining >= next.hp.max) {
      next.dead = true;
      events.push(
        `Takes ${remaining} damage at 0 HP, at least the Hit Point maximum (${next.hp.max}): ${next.name} dies.`,
      );
      return { character: next, events };
    }
    const failures = options.critical ? 2 : 1;
    next.deathSaves.failures = Math.min(3, next.deathSaves.failures + failures);
    events.push(
      `Takes damage at 0 HP: ${failures} Death Saving Throw failure${failures > 1 ? "s" : ""} (${next.deathSaves.failures}/3).`,
    );
    if (next.deathSaves.failures >= 3) {
      next.dead = true;
      events.push(`Third failure: ${next.name} dies.`);
    }
    return { character: next, events };
  }

  const before = next.hp.current;
  const wasBloodied = isBloodied(next);
  if (remaining < before) {
    next.hp.current = before - remaining;
    events.push(`Loses ${remaining} Hit Points (${hpSummary(next)}).`);
    if (!wasBloodied && isBloodied(next)) events.push(`${next.name} is Bloodied (half HP or fewer).`);
    return { character: next, events };
  }

  const leftover = remaining - before;
  next.hp.current = 0;
  if (leftover >= next.hp.max) {
    next.dead = true;
    events.push(
      `Drops to 0 HP with ${leftover} damage left over, at least the Hit Point maximum (${next.hp.max}): instant death from massive damage.`,
    );
    return { character: next, events };
  }
  addUnconscious(next);
  resetDeathSaves(next);
  next.stable = false;
  events.push(
    `Drops to 0 HP: Unconscious, and makes a Death Saving Throw at the start of each of its turns.`,
  );
  return { character: next, events };
}

/** Healing never goes above the Hit Point maximum and never restores temporary Hit Points. */
export function heal(character: Character, amount: number): Outcome {
  assertAlive(character);
  assertAmount(amount, "Healing");
  const next = clone(character);
  const before = next.hp.current;
  const wasBloodied = isBloodied(next);
  next.hp.current = Math.min(next.hp.max, before + amount);
  const gained = next.hp.current - before;
  const events = [`Regains ${gained} Hit Points (${hpSummary(next)}).`];
  if (gained < amount) events.push(`${amount - gained} healing is lost above the Hit Point maximum.`);
  if (before === 0 && gained > 0) {
    removeUnconscious(next);
    resetDeathSaves(next);
    next.stable = false;
    events.push(`Back above 0 HP: no longer Unconscious, and Death Saving Throws reset.`);
  } else if (wasBloodied && !isBloodied(next)) {
    events.push(`${next.name} is no longer Bloodied.`);
  }
  return { character: next, events };
}

/** Temporary Hit Points don't stack: keep the higher value unless `replace` is set. */
export function gainTemporaryHitPoints(character: Character, amount: number, replace = false): Outcome {
  assertAlive(character);
  assertAmount(amount, "Temporary Hit Points");
  const next = clone(character);
  const had = next.hp.temp;
  const events: string[] = [];
  if (replace || amount > had) {
    next.hp.temp = amount;
    events.push(`Temporary Hit Points set to ${amount} (had ${had}).`);
  } else {
    events.push(`Keeps ${had} temporary Hit Points: they don't stack, and ${amount} is not more.`);
  }
  if (next.hp.current === 0) {
    events.push(`Temporary Hit Points don't restore consciousness at 0 HP; only healing does.`);
  }
  return { character: next, events };
}

/** Rolls a Death Saving Throw with the engine's d20. */
/** Throws unless the character can make a Death Saving Throw now. */
export function assertCanMakeDeathSave(character: Character): void {
  assertAlive(character);
  if (character.hp.current > 0) {
    throw new RuleError(
      `${character.name} has ${character.hp.current} HP; Death Saving Throws are made only at 0 HP.`,
    );
  }
  if (character.stable) {
    throw new RuleError(`${character.name} is Stable and doesn't make Death Saving Throws.`);
  }
}

export function deathSavingThrow(character: Character, roller: DieRoller): Outcome & { roll: number } {
  assertCanMakeDeathSave(character);
  const roll = rollDie(roller, 20);
  const next = clone(character);
  const events: string[] = [];

  if (roll === 20) {
    next.hp.current = 1;
    removeUnconscious(next);
    resetDeathSaves(next);
    events.push(`Death Saving Throw: natural 20. ${next.name} regains 1 Hit Point and is conscious.`);
    return { character: next, events, roll };
  }
  if (roll === 1) {
    next.deathSaves.failures = Math.min(3, next.deathSaves.failures + 2);
    events.push(`Death Saving Throw: natural 1, two failures.`);
  } else if (roll >= 10) {
    next.deathSaves.successes = Math.min(3, next.deathSaves.successes + 1);
    events.push(`Death Saving Throw: ${roll}, a success.`);
  } else {
    next.deathSaves.failures = Math.min(3, next.deathSaves.failures + 1);
    events.push(`Death Saving Throw: ${roll}, a failure.`);
  }

  if (next.deathSaves.failures >= 3) {
    next.dead = true;
    events.push(`Third failure: ${next.name} dies.`);
  } else if (next.deathSaves.successes >= 3) {
    next.stable = true;
    resetDeathSaves(next);
    events.push(`Third success: ${next.name} is Stable, still Unconscious at 0 HP.`);
  } else {
    events.push(
      `Death Saving Throws so far: ${next.deathSaves.successes} successes, ${next.deathSaves.failures} failures.`,
    );
  }
  return { character: next, events, roll };
}

/** Stabilizing, for example with a successful DC 10 Wisdom (Medicine) check. */
export function stabilize(character: Character): Outcome {
  assertAlive(character);
  if (character.hp.current > 0) {
    throw new RuleError(`${character.name} has ${character.hp.current} HP; only a creature at 0 HP can be stabilized.`);
  }
  const next = clone(character);
  if (next.stable) {
    return { character: next, events: [`${next.name} is already Stable.`] };
  }
  next.stable = true;
  resetDeathSaves(next);
  return {
    character: next,
    events: [
      `${next.name} is Stable: no more Death Saving Throws, still Unconscious. A Stable creature that isn't healed regains 1 Hit Point after 1d4 hours.`,
    ],
  };
}
