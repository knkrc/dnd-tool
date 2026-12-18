// Builds what the dice tray shows (DiceDisplay) from the engine's own results.
import { z } from "zod";
import { applyRollMode, parseDiceExpression, type RollMode, type RollResult } from "../dice/index.js";
import type { AttackResult } from "../rules/attack.js";
import type { CharacterView } from "../rules/character.js";
import type { D20TestKind, D20TestResult } from "../rules/checks.js";
import type { MonsterAttackResult } from "../rules/monster-attack.js";
import type { DiceDisplay, DisplayDie, DisplayGroup, DisplayGroupKind, PreviewDie } from "./display-types.js";

const int = z.number().int();

export const diceDisplaySchema = z
  .object({
    label: z.string(),
    language: z.string().optional(),
    actor: z.string().optional(),
    mode: z.enum(["normal", "advantage", "disadvantage"]),
    groups: z.array(
      z.object({
        kind: z.enum(["dice", "check", "save", "attack", "damage", "death_save"]),
        dice: z.array(
          z.object({ sides: int, value: int, kept: z.boolean(), sign: z.union([z.literal(1), z.literal(-1)]) }),
        ),
        modifier: int,
        total: int.nullable(),
        breakdown: z.string().nullable(),
        natural: int.optional(),
        target: z.object({ kind: z.enum(["dc", "ac"]), value: int }).optional(),
        success: z.boolean().nullable().optional(),
        critical: z.boolean().optional(),
        note: z.string().optional(),
      }),
    ),
    deathSaves: z
      .object({ successes: int, failures: int, stable: z.boolean(), dead: z.boolean() })
      .optional(),
  })
  .describe("What the dice tray shows; the same numbers as the rest of the result");

export const previewDiceSchema = z.array(z.object({ sides: int, count: int }));

/** The player's language: Claude passes it with each roll and the tray's words follow it. */
export const languageInput = z
  .string()
  .min(2)
  .max(35)
  .optional()
  .describe("The language the user writes in, as a BCP 47 tag such as 'tr' or 'en': the dice tray's button and words follow it");

export function inLanguage(display: DiceDisplay, language: string | undefined): DiceDisplay {
  return language ? { ...display, language } : display;
}

/** Every die of a roll in order, marking the ones that keep or drop rules set aside. */
export function diceOf(roll: RollResult): DisplayDie[] {
  const dice: DisplayDie[] = [];
  for (const term of roll.terms) {
    if (term.kind !== "dice") continue;
    const dropped = [...term.dropped];
    for (const value of term.rolls) {
      const index = dropped.indexOf(value);
      if (index !== -1) dropped.splice(index, 1);
      dice.push({ sides: term.sides, value, kept: index === -1, sign: term.sign });
    }
  }
  return dice;
}

function groupOf(kind: DisplayGroupKind, roll: RollResult, total = roll.total): DisplayGroup {
  const dice = diceOf(roll);
  const keptSum = dice.filter((die) => die.kept).reduce((sum, die) => sum + die.sign * die.value, 0);
  const group: DisplayGroup = { kind, dice, modifier: total - keptSum, total, breakdown: roll.breakdown };
  if (roll.d20 !== undefined) group.natural = roll.d20.natural;
  return group;
}

export function rollDisplay(roll: RollResult, label: string): DiceDisplay {
  return { label, mode: roll.mode, groups: [groupOf("dice", roll)] };
}

export function checkDisplay(kind: D20TestKind, result: D20TestResult, actor: string, label: string): DiceDisplay {
  const groupKind: DisplayGroupKind = kind === "save" ? "save" : "check";
  const group: DisplayGroup =
    result.roll === null
      ? { kind: groupKind, dice: [], modifier: 0, total: null, breakdown: null }
      : groupOf(groupKind, result.roll, result.total ?? result.roll.total);
  if (result.dc !== null) group.target = { kind: "dc", value: result.dc };
  if (result.success !== null) group.success = result.success;
  return { label, actor, mode: result.roll?.mode ?? "normal", groups: [group] };
}

function attackGroup(
  roll: RollResult,
  hit: boolean | null,
  critical: boolean,
  targetAc: number | null,
): DisplayGroup {
  const group = groupOf("attack", roll);
  if (targetAc !== null) group.target = { kind: "ac", value: targetAc };
  group.success = hit;
  group.critical = critical;
  return group;
}

export function attackDisplay(result: AttackResult, actor: string, label: string): DiceDisplay {
  const groups = [attackGroup(result.attack, result.hit, result.critical, result.targetAc)];
  if (result.damage !== null) {
    groups.push({ ...groupOf("damage", result.damage, result.damageTotal), note: result.damageType });
  }
  return { label, actor, mode: result.attack.mode, groups };
}

export function monsterAttackDisplay(result: MonsterAttackResult, actor: string, label: string): DiceDisplay {
  const groups = [attackGroup(result.roll, result.hit, result.critical, result.targetAc)];
  if (result.damage.length > 0) {
    const dice = result.damage.flatMap((part) => diceOf(part.roll));
    const keptSum = dice.filter((die) => die.kept).reduce((sum, die) => sum + die.sign * die.value, 0);
    groups.push({
      kind: "damage",
      dice,
      modifier: result.damageTotal - keptSum,
      total: result.damageTotal,
      breakdown: result.damage.map((part) => part.roll.breakdown).join("; "),
      note: [...new Set(result.damage.map((part) => part.damageType))].join(", "),
    });
  }
  return { label, actor, mode: result.roll.mode, groups };
}

export function deathSaveDisplay(roll: number, character: CharacterView, label: string): DiceDisplay {
  return {
    label,
    actor: character.name,
    mode: "normal",
    groups: [
      {
        kind: "death_save",
        dice: [{ sides: 20, value: roll, kept: true, sign: 1 }],
        modifier: 0,
        total: roll,
        breakdown: `1d20 [${roll}] = ${roll}`,
        natural: roll,
        target: { kind: "dc", value: 10 },
        success: roll >= 10,
      },
    ],
    deathSaves: { ...character.deathSaves, stable: character.stable, dead: character.dead },
  };
}

function modeOf(args: Record<string, unknown>): RollMode {
  const advantage = args.advantage === true;
  const disadvantage = args.disadvantage === true;
  if (advantage === disadvantage) return "normal";
  return advantage ? "advantage" : "disadvantage";
}

/**
 * The dice to show before the player throws. Only a picture: the engine decides
 * what is rolled when the player throws, for example Disadvantage from a condition.
 */
export function previewDice(tool: string, args: Record<string, unknown>): PreviewDie[] {
  const d20 = (): PreviewDie[] => [{ sides: 20, count: modeOf(args) === "normal" ? 1 : 2 }];
  switch (tool) {
    case "roll": {
      if (typeof args.expression !== "string") return [];
      try {
        const terms = applyRollMode(parseDiceExpression(args.expression), modeOf(args));
        return terms.flatMap((term) => (term.kind === "dice" ? [{ sides: term.sides, count: term.count }] : []));
      } catch {
        return [];
      }
    }
    case "character_check":
    case "character_attack":
      return d20();
    case "character_death_save":
      return [{ sides: 20, count: 1 }];
    default:
      return [];
  }
}
