import { z } from "zod";
import {
  ABILITIES,
  MAX_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  abilityModifier,
  type Ability,
} from "./abilities.js";
import { MAX_LEVEL, levelForXp, proficiencyBonus } from "./advancement.js";
import { LISTED_CONDITIONS, MAX_EXHAUSTION } from "./conditions.js";
import { RuleError } from "./errors.js";

export const HIT_DICE = [6, 8, 10, 12] as const;
export type HitDie = (typeof HIT_DICE)[number];
export type HitDieKey = `d${HitDie}`;

const score = z.number().int().min(MIN_ABILITY_SCORE).max(MAX_ABILITY_SCORE);
export const abilityScoresSchema = z.object({
  str: score,
  dex: score,
  con: score,
  int: score,
  wis: score,
  cha: score,
});

export const hitDieSchema = z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]);

export const classEntrySchema = z.object({
  name: z.string().min(1).max(50),
  level: z.number().int().min(1).max(MAX_LEVEL),
  hitDie: hitDieSchema.describe("The class's Hit Point Die size: 6, 8, 10 or 12"),
});

const count = z.number().int().min(0);

export const characterSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string(),
  name: z.string().min(1).max(100),
  edition: z.literal("2024"),
  species: z.string().max(100).optional(),
  background: z.string().max(100).optional(),
  classes: z.array(classEntrySchema).min(1).max(12),
  abilities: abilityScoresSchema,
  xp: count,
  hp: z.object({ max: z.number().int().min(1), current: count, temp: count }),
  hitDiceSpent: z.object({ d6: count, d8: count, d10: count, d12: count }),
  conditions: z.array(z.enum(LISTED_CONDITIONS)),
  exhaustion: z.number().int().min(0).max(MAX_EXHAUSTION),
  deathSaves: z.object({
    successes: z.number().int().min(0).max(3),
    failures: z.number().int().min(0).max(3),
  }),
  stable: z.boolean(),
  dead: z.boolean(),
  notes: z.string().max(4000).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Character = z.infer<typeof characterSchema>;
export type ClassEntry = z.infer<typeof classEntrySchema>;
export type AbilityScores = z.infer<typeof abilityScoresSchema>;

const modifier = z.number().int();
export const characterViewSchema = characterSchema.extend({
  level: z.number().int(),
  proficiencyBonus: z.number().int(),
  modifiers: z.object({
    str: modifier,
    dex: modifier,
    con: modifier,
    int: modifier,
    wis: modifier,
    cha: modifier,
  }),
  levelForXp: z.number().int().describe("Level the XP total reaches; may be above the current level"),
  bloodied: z.boolean().describe("Half Hit Points or fewer"),
  dying: z.boolean().describe("At 0 HP, not Stable and not dead: makes Death Saving Throws"),
  hitDice: z.array(
    z.object({
      die: z.number().int(),
      total: z.number().int(),
      spent: z.number().int(),
      remaining: z.number().int(),
    }),
  ),
});
export type CharacterView = z.infer<typeof characterViewSchema>;

export function totalLevel(character: Pick<Character, "classes">): number {
  return character.classes.reduce((sum, entry) => sum + entry.level, 0);
}

export function hitDiceTotals(character: Pick<Character, "classes">): Record<HitDieKey, number> {
  const totals: Record<HitDieKey, number> = { d6: 0, d8: 0, d10: 0, d12: 0 };
  for (const entry of character.classes) totals[`d${entry.hitDie}`] += entry.level;
  return totals;
}

/** "If you have half your Hit Points or fewer, you're Bloodied." */
export function isBloodied(character: Pick<Character, "hp">): boolean {
  return character.hp.current * 2 <= character.hp.max;
}

export interface NewCharacter {
  name: string;
  classes: ClassEntry[];
  abilities: AbilityScores;
  hpMax: number;
  species?: string | undefined;
  background?: string | undefined;
  xp?: number | undefined;
  notes?: string | undefined;
}

export function newCharacter(input: NewCharacter, id: string, now: string): Character {
  const level = totalLevel(input);
  if (level > MAX_LEVEL) {
    throw new RuleError(`A character's total level can't exceed ${MAX_LEVEL} (got ${level}).`);
  }
  return characterSchema.parse({
    schemaVersion: 1,
    id,
    name: input.name,
    edition: "2024",
    species: input.species,
    background: input.background,
    classes: input.classes,
    abilities: input.abilities,
    xp: input.xp ?? 0,
    hp: { max: input.hpMax, current: input.hpMax, temp: 0 },
    hitDiceSpent: { d6: 0, d8: 0, d10: 0, d12: 0 },
    conditions: [],
    exhaustion: 0,
    deathSaves: { successes: 0, failures: 0 },
    stable: false,
    dead: false,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  });
}

export function viewCharacter(character: Character): CharacterView {
  const level = totalLevel(character);
  const modifiers = Object.fromEntries(
    ABILITIES.map((ability) => [ability, abilityModifier(character.abilities[ability])]),
  ) as Record<Ability, number>;
  const totals = hitDiceTotals(character);
  const hitDice = HIT_DICE.filter((die) => totals[`d${die}`] > 0).map((die) => {
    const total = totals[`d${die}`];
    const spent = Math.min(total, character.hitDiceSpent[`d${die}`]);
    return { die, total, spent, remaining: total - spent };
  });
  return {
    ...character,
    level,
    proficiencyBonus: proficiencyBonus(Math.min(level, MAX_LEVEL)),
    modifiers,
    levelForXp: levelForXp(character.xp),
    bloodied: !character.dead && isBloodied(character),
    dying: character.hp.current === 0 && !character.stable && !character.dead,
    hitDice,
  };
}

export function hpSummary(character: Pick<Character, "hp">): string {
  const temp = character.hp.temp > 0 ? ` + ${character.hp.temp} temporary` : "";
  return `${character.hp.current}/${character.hp.max} HP${temp}`;
}
