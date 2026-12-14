// Combat from SRD 5.2.1 "Playing the Game": Initiative (a Dexterity check; one roll for a
// group of identical creatures; Disadvantage when surprised), turns and rounds, and
// "A monster dies the instant it drops to 0 Hit Points".
import { z } from "zod";
import { slugify } from "../campaign/slug.js";
import { roll, type DieRoller } from "../dice/roll.js";
import { abilityModifier } from "../rules/abilities.js";
import type { Character } from "../rules/character.js";
import { d20Test } from "../rules/checks.js";
import { RuleError } from "../rules/errors.js";
import type { DamageOptions } from "../rules/hitpoints.js";

const int = z.number().int();

export const combatantSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["character", "monster"]),
  initiative: int,
  initiativeBonus: int,
  /** Monsters only; characters use their sheet. */
  ac: int.nullable(),
  hp: z.object({ max: int.min(1), current: int.min(0) }).nullable(),
  defeated: z.boolean(),
});
export type Combatant = z.infer<typeof combatantSchema>;

export const combatSchema = z.object({
  schemaVersion: z.literal(1),
  round: int.min(1),
  turn: int.min(0),
  combatants: z.array(combatantSchema).min(1),
  startedAt: z.string(),
});
export type Combat = z.infer<typeof combatSchema>;

export interface MonsterGroup {
  name: string;
  count?: number | undefined;
  ac: number;
  hpMax: number;
  initiativeBonus?: number | undefined;
}

export interface InitiativeRoll {
  ids: string[];
  name: string;
  breakdown: string;
  total: number;
}

function signed(value: number): string {
  if (value === 0) return "";
  return value < 0 ? `${value}` : `+${value}`;
}

/** Highest Initiative first; ties go to the higher Initiative bonus, then by name. */
export function sortByInitiative(combatants: readonly Combatant[]): Combatant[] {
  return [...combatants].sort(
    (a, b) => b.initiative - a.initiative || b.initiativeBonus - a.initiativeBonus || a.name.localeCompare(b.name),
  );
}

export function startCombat(
  characters: readonly Character[],
  monsters: readonly MonsterGroup[],
  surprised: readonly string[],
  roller: DieRoller,
  now: string,
): { combat: Combat; rolls: InitiativeRoll[] } {
  if (characters.length + monsters.length === 0) throw new RuleError("A combat needs at least one combatant.");
  const isSurprised = new Set(surprised.map((entry) => entry.trim().toLowerCase()));
  const used = new Set<string>();
  const combatants: Combatant[] = [];
  const rolls: InitiativeRoll[] = [];

  for (const character of characters) {
    const surprise = isSurprised.has(character.id) || isSurprised.has(character.name.toLowerCase());
    const test = d20Test(character, { kind: "ability", ability: "dex", disadvantage: surprise }, roller);
    const total = test.total ?? 0;
    used.add(character.id);
    combatants.push({
      id: character.id,
      name: character.name,
      kind: "character",
      initiative: total,
      initiativeBonus: abilityModifier(character.abilities.dex),
      ac: null,
      hp: null,
      defeated: false,
    });
    rolls.push({ ids: [character.id], name: character.name, breakdown: test.roll?.breakdown ?? "", total });
  }

  for (const group of monsters) {
    const count = group.count ?? 1;
    const bonus = group.initiativeBonus ?? 0;
    const surprise = isSurprised.has(group.name.trim().toLowerCase());
    const result = roll(`1d20${signed(bonus)}`, { mode: surprise ? "disadvantage" : "normal", roller });
    const ids: string[] = [];
    for (let index = 1; index <= count; index++) {
      const base = slugify(count > 1 ? `${group.name} ${index}` : group.name);
      let id = base;
      for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
      used.add(id);
      ids.push(id);
      combatants.push({
        id,
        name: count > 1 ? `${group.name} ${index}` : group.name,
        kind: "monster",
        initiative: result.total,
        initiativeBonus: bonus,
        ac: group.ac,
        hp: { max: group.hpMax, current: group.hpMax },
        defeated: false,
      });
    }
    rolls.push({ ids, name: group.name, breakdown: result.breakdown, total: result.total });
  }

  return {
    combat: { schemaVersion: 1, round: 1, turn: 0, combatants: sortByInitiative(combatants), startedAt: now },
    rolls,
  };
}

/** Moves to the next combatant that `skip` doesn't rule out; a new round starts after the last. */
export function advanceTurn(combat: Combat, skip: (combatant: Combatant) => boolean): { combat: Combat; newRound: boolean } {
  const next = structuredClone(combat);
  let newRound = false;
  for (let step = 0; step < next.combatants.length; step++) {
    next.turn = (next.turn + 1) % next.combatants.length;
    if (next.turn === 0) {
      next.round += 1;
      newRound = true;
    }
    const current = next.combatants[next.turn];
    if (current !== undefined && !skip(current)) return { combat: next, newRound };
  }
  throw new RuleError("Every combatant is defeated; end the combat with combat_end.");
}

/** Damage to a monster combatant; it dies at 0 Hit Points. */
export function damageMonster(
  combatant: Combatant,
  amount: number,
  options: DamageOptions = {},
): { combatant: Combatant; events: string[] } {
  if (combatant.kind !== "monster" || combatant.hp === null) {
    throw new RuleError(`${combatant.name} is a character; damage it with character_damage.`);
  }
  if (combatant.defeated) throw new RuleError(`${combatant.name} is already defeated.`);
  if (!Number.isInteger(amount) || amount < 0) throw new RuleError(`Damage must be a whole number of 0 or more.`);
  const next = structuredClone(combatant);
  const hp = next.hp ?? { max: 1, current: 0 };
  const events: string[] = [];
  let damage = amount;
  if (options.immunity) {
    events.push(`${next.name} is immune: no damage.`);
    return { combatant: next, events };
  }
  if (options.resistance) {
    events.push(`Resistance halves ${damage} damage to ${Math.floor(damage / 2)}.`);
    damage = Math.floor(damage / 2);
  }
  if (options.vulnerability) {
    events.push(`Vulnerability doubles ${damage} damage to ${damage * 2}.`);
    damage *= 2;
  }
  hp.current = Math.max(0, hp.current - damage);
  next.hp = hp;
  events.push(`${next.name} takes ${damage} damage (${hp.current}/${hp.max} HP).`);
  if (hp.current === 0) {
    next.defeated = true;
    events.push(`${next.name} drops to 0 HP and dies (a GM may treat a monster like a character instead).`);
  }
  return { combatant: next, events };
}
