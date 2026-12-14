import { z } from "zod";
import { findClass } from "../data/classes.js";
import { findArmor } from "../data/equipment.js";
import { findBackground, findSpecies } from "../data/origins.js";
import {
  ABILITIES,
  MAX_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  abilityModifier,
  type Ability,
} from "./abilities.js";
import { MAX_LEVEL, levelForXp, proficiencyBonus } from "./advancement.js";
import { armorClass } from "./armor.js";
import { LISTED_CONDITIONS, MAX_EXHAUSTION } from "./conditions.js";
import {
  applyBackgroundIncreases,
  equipmentOption,
  validateClassSkills,
  type AbilityIncreases,
} from "./creation.js";
import { RuleError } from "./errors.js";
import { SKILLS, SKILL_ABILITIES, type Skill } from "./skills.js";
import { pactMagicSlots, spellSlotMaxima } from "./spellcasting.js";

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

export const abilitySchema = z.enum(ABILITIES);
export const skillSchema = z.enum(SKILLS);
export const hitDieSchema = z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]);

export const classEntrySchema = z.object({
  name: z.string().min(1).max(50),
  level: z.number().int().min(1).max(MAX_LEVEL),
  hitDie: hitDieSchema.describe("The class's Hit Point Die size: 6, 8, 10 or 12"),
  subclass: z.string().max(80).optional(),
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
  savingThrows: z.array(abilitySchema).default([]),
  skills: z.array(skillSchema).default([]),
  feats: z.array(z.string().max(100)).default([]),
  speed: z.number().int().min(0).max(200).default(30),
  darkvision: z.number().int().min(0).max(300).default(0),
  size: z.enum(["Medium", "Small"]).optional(),
  armor: z.string().max(60).optional(),
  shield: z.boolean().default(false),
  acBonus: z.number().int().min(-10).max(10).default(0),
  acOverride: z.number().int().min(0).max(40).optional(),
  alignment: z.string().max(40).optional(),
  languages: z.array(z.string().max(50)).default([]),
  equipment: z.array(z.string().max(120)).default([]),
  coins: z
    .object({ cp: count, sp: count, ep: count, gp: count, pp: count })
    .default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  xp: count,
  hp: z.object({ max: z.number().int().min(1), current: count, temp: count }),
  hitDiceSpent: z.object({ d6: count, d8: count, d10: count, d12: count }),
  spellSlotsUsed: z.array(count).max(9).default([]),
  pactSlotsUsed: count.default(0),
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
const abilityNumbers = z.object({
  str: modifier,
  dex: modifier,
  con: modifier,
  int: modifier,
  wis: modifier,
  cha: modifier,
});
const slotUse = { max: z.number().int(), used: z.number().int(), remaining: z.number().int() };

export const characterViewSchema = characterSchema.extend({
  level: z.number().int(),
  proficiencyBonus: z.number().int(),
  modifiers: abilityNumbers,
  savingThrowModifiers: abilityNumbers,
  skillModifiers: z.record(skillSchema, z.number().int()),
  passivePerception: z.number().int(),
  armorClass: z.number().int(),
  armorClassBreakdown: z.string(),
  armorNotes: z.array(z.string()),
  currentSpeed: z.number().int().describe("Speed after Exhaustion"),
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
  spellcasting: z.object({
    slots: z.array(z.object({ level: z.number().int(), ...slotUse })),
    pactMagic: z.object({ slotLevel: z.number().int(), ...slotUse }).nullable(),
    classes: z.array(
      z.object({
        class: z.string(),
        ability: abilitySchema,
        saveDc: z.number().int(),
        attackBonus: z.number().int(),
      }),
    ),
  }),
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

/** Extra Hit Point maximum per character level from the species (Dwarven Toughness). */
export function speciesHitPointsPerLevel(species: string | undefined): number {
  return species === undefined ? 0 : (findSpecies(species)?.hitPointsPerLevel ?? 0);
}

/**
 * Hit Point maximum from SRD classes: the first class's level 1 Hit Points, then the fixed
 * Hit Points per level for every other level (each level at least 1), plus any species bonus.
 */
export function computeHitPointMaximum(
  classes: readonly Pick<ClassEntry, "name" | "level">[],
  constitution: number,
  bonusPerLevel = 0,
): number {
  const con = abilityModifier(constitution);
  let total = 0;
  let first = true;
  for (const entry of classes) {
    const data = findClass(entry.name);
    if (data === undefined) {
      throw new RuleError(
        `"${entry.name}" is not an SRD 5.2.1 class, so its Hit Points can't be computed; give hpMax.`,
      );
    }
    for (let level = 0; level < entry.level; level++) {
      const base = first ? data.level1HitPoints : data.fixedHitPointsPerLevel;
      total += Math.max(1, base + con) + bonusPerLevel;
      first = false;
    }
  }
  return Math.max(1, total);
}

export interface NewCharacterClass {
  name: string;
  level: number;
  hitDie?: HitDie | undefined;
  subclass?: string | undefined;
}

export interface NewCharacter {
  name: string;
  /** The starting class first: it gives level 1 Hit Points and saving throw proficiencies. */
  classes: NewCharacterClass[];
  /** Ability scores; with backgroundIncreases these are the scores before the increases. */
  abilities: AbilityScores;
  /** Background ability increases: +2 and +1, or +1 to all three of the background's abilities. */
  backgroundIncreases?: AbilityIncreases | undefined;
  hpMax?: number | undefined;
  species?: string | undefined;
  size?: "Medium" | "Small" | undefined;
  background?: string | undefined;
  /** The starting class's Skill Proficiencies choice, checked against its list. */
  classSkills?: Skill[] | undefined;
  /** Other skill proficiencies, for example from a species trait. */
  skills?: Skill[] | undefined;
  savingThrows?: Ability[] | undefined;
  feats?: string[] | undefined;
  speed?: number | undefined;
  darkvision?: number | undefined;
  /** Languages besides Common, which every character knows. */
  languages?: string[] | undefined;
  /** Lettered Starting Equipment choices for the starting class and the background. */
  startingEquipment?: { class?: string | undefined; background?: string | undefined } | undefined;
  equipment?: string[] | undefined;
  gp?: number | undefined;
  /** Worn armor; by default the first SRD armor in the equipment. */
  armor?: string | undefined;
  /** By default true when the equipment includes a Shield. */
  shield?: boolean | undefined;
  alignment?: string | undefined;
  xp?: number | undefined;
  notes?: string | undefined;
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

/** Uses SRD class, species and background data when the names match, and the input otherwise. */
export function newCharacter(input: NewCharacter, id: string, now: string): Character {
  const classes: ClassEntry[] = input.classes.map((entry) => {
    const data = findClass(entry.name);
    const hitDie = data?.hitDie ?? entry.hitDie;
    if (hitDie === undefined) {
      throw new RuleError(
        `"${entry.name}" is not an SRD 5.2.1 class; give its hitDie (6, 8, 10 or 12).`,
      );
    }
    return {
      name: data?.name ?? entry.name,
      level: entry.level,
      hitDie,
      ...(entry.subclass ? { subclass: entry.subclass } : {}),
    };
  });
  const level = totalLevel({ classes });
  if (level > MAX_LEVEL) {
    throw new RuleError(`A character's total level can't exceed ${MAX_LEVEL} (got ${level}).`);
  }

  const species = input.species === undefined ? undefined : findSpecies(input.species);
  const background = input.background === undefined ? undefined : findBackground(input.background);
  const startingClass = classes[0] === undefined ? undefined : findClass(classes[0].name);

  let abilities = input.abilities;
  if (input.backgroundIncreases !== undefined) {
    if (background === undefined) {
      throw new RuleError("backgroundIncreases needs one of the SRD backgrounds: Acolyte, Criminal, Sage or Soldier.");
    }
    abilities = applyBackgroundIncreases(abilities, background, input.backgroundIncreases);
  }

  let classSkills: Skill[] = [];
  if (input.classSkills !== undefined) {
    if (startingClass === undefined) {
      throw new RuleError("classSkills needs an SRD starting class; pass the skills in skills instead.");
    }
    classSkills = validateClassSkills(startingClass, input.classSkills);
  }

  if (input.size !== undefined && species !== undefined && !species.sizes.includes(input.size)) {
    throw new RuleError(`A ${species.name} is ${species.sizes.join(" or ")}, not ${input.size}.`);
  }
  const size = input.size ?? (species?.sizes.length === 1 ? species.sizes[0] : undefined);

  const equipment = [...(input.equipment ?? [])];
  let gp = input.gp ?? 0;
  const choice = input.startingEquipment;
  if (choice?.class !== undefined) {
    if (startingClass === undefined) throw new RuleError("Starting Equipment choices need an SRD starting class.");
    const option = equipmentOption(startingClass.startingEquipment, choice.class, startingClass.name);
    equipment.unshift(...option.items);
    gp += option.gp;
  }
  if (choice?.background !== undefined) {
    if (background === undefined) throw new RuleError("A background Starting Equipment choice needs an SRD background.");
    const option = equipmentOption(background.equipment, choice.background, background.name);
    equipment.push(...option.items);
    gp += option.gp;
  }

  const hpMax =
    input.hpMax ?? computeHitPointMaximum(classes, abilities.con, species?.hitPointsPerLevel ?? 0);

  return characterSchema.parse({
    schemaVersion: 1,
    id,
    name: input.name,
    edition: "2024",
    species: species?.name ?? input.species,
    background: background?.name ?? input.background,
    classes,
    abilities,
    savingThrows: input.savingThrows ?? [...(startingClass?.savingThrows ?? [])],
    skills: unique([...classSkills, ...(input.skills ?? []), ...(background?.skills ?? [])]),
    feats: unique([...(input.feats ?? []), ...(background ? [background.feat] : [])]),
    speed: input.speed ?? species?.speed ?? 30,
    darkvision: input.darkvision ?? species?.darkvision ?? 0,
    size,
    armor: input.armor ?? equipment.find((item) => findArmor(item) !== undefined),
    shield: input.shield ?? equipment.includes("Shield"),
    alignment: input.alignment,
    languages: unique(["Common", ...(input.languages ?? [])]),
    equipment,
    coins: { cp: 0, sp: 0, ep: 0, gp, pp: 0 },
    xp: input.xp ?? 0,
    hp: { max: hpMax, current: hpMax, temp: 0 },
    hitDiceSpent: { d6: 0, d8: 0, d10: 0, d12: 0 },
    spellSlotsUsed: [],
    pactSlotsUsed: 0,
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

function abilityRecord(value: (ability: Ability) => number): Record<Ability, number> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, value(ability)])) as Record<
    Ability,
    number
  >;
}

export function viewCharacter(character: Character): CharacterView {
  const level = totalLevel(character);
  const bonus = proficiencyBonus(Math.min(level, MAX_LEVEL));
  const modifiers = abilityRecord((ability) => abilityModifier(character.abilities[ability]));
  const savingThrowModifiers = abilityRecord(
    (ability) => modifiers[ability] + (character.savingThrows.includes(ability) ? bonus : 0),
  );
  const skillModifiers = Object.fromEntries(
    SKILLS.map((skill) => [
      skill,
      modifiers[SKILL_ABILITIES[skill]] + (character.skills.includes(skill) ? bonus : 0),
    ]),
  ) as Record<Skill, number>;

  const totals = hitDiceTotals(character);
  const hitDice = HIT_DICE.filter((die) => totals[`d${die}`] > 0).map((die) => {
    const total = totals[`d${die}`];
    const spent = Math.min(total, character.hitDiceSpent[`d${die}`]);
    return { die, total, spent, remaining: total - spent };
  });

  const slots = spellSlotMaxima(character.classes).map((max, index) => {
    const used = Math.min(max, character.spellSlotsUsed[index] ?? 0);
    return { level: index + 1, max, used, remaining: max - used };
  });
  const ac = armorClass(character);
  const pact = pactMagicSlots(character.classes);
  const pactUsed = pact === undefined ? 0 : Math.min(pact.slots, character.pactSlotsUsed);
  const casterClasses = character.classes.flatMap((entry) => {
    const ability = findClass(entry.name)?.spellcasting?.ability;
    if (ability === undefined) return [];
    return [
      {
        class: entry.name,
        ability,
        saveDc: 8 + modifiers[ability] + bonus,
        attackBonus: modifiers[ability] + bonus,
      },
    ];
  });

  return {
    ...character,
    level,
    proficiencyBonus: bonus,
    modifiers,
    savingThrowModifiers,
    skillModifiers,
    passivePerception: 10 + skillModifiers.perception,
    armorClass: ac.value,
    armorClassBreakdown: ac.breakdown,
    armorNotes: ac.notes,
    currentSpeed: Math.max(0, character.speed - 5 * character.exhaustion),
    levelForXp: levelForXp(character.xp),
    bloodied: !character.dead && isBloodied(character),
    dying: character.hp.current === 0 && !character.stable && !character.dead,
    hitDice,
    spellcasting: {
      slots,
      pactMagic:
        pact === undefined
          ? null
          : { slotLevel: pact.slotLevel, max: pact.slots, used: pactUsed, remaining: pact.slots - pactUsed },
      classes: casterClasses,
    },
  };
}

export function hpSummary(character: Pick<Character, "hp">): string {
  const temp = character.hp.temp > 0 ? ` + ${character.hp.temp} temporary` : "";
  return `${character.hp.current}/${character.hp.max} HP${temp}`;
}
