import { randomInt } from "node:crypto";
import {
  DiceNotationError,
  formatDice,
  formatExpression,
  parseDiceExpression,
  type DiceTerm,
  type Term,
} from "./notation.js";

/** Returns one face of a die with the given number of sides, from 1 to sides. */
export type DieRoller = (sides: number) => number;

/** Uniform, unbiased rolls from the operating system's cryptographic random source. */
export const cryptoRoller: DieRoller = (sides) => randomInt(1, sides + 1);

export type RollMode = "normal" | "advantage" | "disadvantage";

export interface DiceTermResult {
  kind: "dice";
  notation: string;
  sign: 1 | -1;
  sides: number;
  rolls: number[];
  kept: number[];
  dropped: number[];
  subtotal: number;
}

export interface ConstantTermResult {
  kind: "constant";
  notation: string;
  sign: 1 | -1;
  value: number;
  subtotal: number;
}

export type TermResult = DiceTermResult | ConstantTermResult;

/** The single d20 that decided the roll, when there is exactly one. */
export interface D20Result {
  natural: number;
  isNatural20: boolean;
  isNatural1: boolean;
}

export interface RollResult {
  expression: string;
  mode: RollMode;
  total: number;
  breakdown: string;
  terms: TermResult[];
  d20?: D20Result;
}

export interface RollOptions {
  mode?: RollMode;
  roller?: DieRoller;
}

/** Rolls a dice expression such as "1d20+5". Throws DiceNotationError on bad input. */
export function roll(expression: string, options: RollOptions = {}): RollResult {
  const mode = options.mode ?? "normal";
  const terms = applyRollMode(parseDiceExpression(expression), mode);
  return rollTerms(terms, mode, options.roller ?? cryptoRoller);
}

/** Advantage and disadvantage turn the one plain 1d20 into 2d20kh1 or 2d20kl1. */
export function applyRollMode(terms: readonly Term[], mode: RollMode): Term[] {
  if (mode === "normal") return [...terms];
  const plainD20 = terms.flatMap((term, index) =>
    term.kind === "dice" &&
    term.sides === 20 &&
    term.count === 1 &&
    term.keep === undefined &&
    term.sign === 1
      ? [index]
      : [],
  );
  if (plainD20.length !== 1) {
    throw new DiceNotationError(
      `Advantage and disadvantage need exactly one 1d20 in the expression (found ${plainD20.length}).`,
    );
  }
  const target = plainD20[0];
  return terms.map((term, index) =>
    index === target && term.kind === "dice"
      ? { ...term, count: 2, keep: { mode: mode === "advantage" ? "kh" : "kl", count: 1 } }
      : term,
  );
}

export function rollTerms(
  terms: readonly Term[],
  mode: RollMode,
  roller: DieRoller = cryptoRoller,
): RollResult {
  const results: TermResult[] = [];
  const displays: string[] = [];

  for (const term of terms) {
    if (term.kind === "constant") {
      results.push({
        kind: "constant",
        notation: String(term.value),
        sign: term.sign,
        value: term.value,
        subtotal: term.sign * term.value,
      });
      displays.push(String(term.value));
      continue;
    }
    const rolls = Array.from({ length: term.count }, () => rollDie(roller, term.sides));
    const keep = keptIndices(rolls, term);
    const kept = rolls.filter((_, index) => keep.has(index));
    const dropped = rolls.filter((_, index) => !keep.has(index));
    const notation = formatDice(term);
    results.push({
      kind: "dice",
      notation,
      sign: term.sign,
      sides: term.sides,
      rolls,
      kept,
      dropped,
      subtotal: term.sign * kept.reduce((sum, value) => sum + value, 0),
    });
    const faces = rolls.map((value, index) => (keep.has(index) ? String(value) : `(${value})`));
    displays.push(`${notation} [${faces.join(", ")}]`);
  }

  const total = results.reduce((sum, result) => sum + result.subtotal, 0);
  const pieces = results.map((result, index) => {
    const display = displays[index] ?? "";
    if (index === 0) return result.sign === -1 ? `-${display}` : display;
    return `${result.sign === -1 ? "-" : "+"} ${display}`;
  });

  const rollResult: RollResult = {
    expression: formatExpression(terms),
    mode,
    total,
    breakdown: `${pieces.join(" ")} = ${total}`,
    terms: results,
  };
  const d20 = decidingD20(results);
  if (d20 !== undefined) rollResult.d20 = d20;
  return rollResult;
}

/** Rolls one die and rejects impossible faces from a faulty roller. */
export function rollDie(roller: DieRoller, sides: number): number {
  const value = roller(sides);
  if (!Number.isInteger(value) || value < 1 || value > sides) {
    throw new Error(`The die roller returned ${value} for a d${sides}.`);
  }
  return value;
}

/** Indices of the dice that count. Ties keep the earlier die. */
function keptIndices(rolls: readonly number[], term: DiceTerm): Set<number> {
  const indices = rolls.map((_, index) => index);
  if (term.keep === undefined) return new Set(indices);
  const face = (index: number): number => rolls[index] ?? 0;
  const highFirst = [...indices].sort((a, b) => face(b) - face(a) || a - b);
  const lowFirst = [...indices].sort((a, b) => face(a) - face(b) || a - b);
  const { mode, count } = term.keep;
  switch (mode) {
    case "kh":
      return new Set(highFirst.slice(0, count));
    case "kl":
      return new Set(lowFirst.slice(0, count));
    case "dh":
      return new Set(lowFirst.slice(0, rolls.length - count));
    case "dl":
      return new Set(highFirst.slice(0, rolls.length - count));
  }
}

function decidingD20(results: readonly TermResult[]): D20Result | undefined {
  const d20Terms = results.filter(
    (result): result is DiceTermResult => result.kind === "dice" && result.sides === 20,
  );
  if (d20Terms.length !== 1) return undefined;
  const kept = d20Terms[0]?.kept ?? [];
  if (kept.length !== 1) return undefined;
  const natural = kept[0] ?? 0;
  return { natural, isNatural20: natural === 20, isNatural1: natural === 1 };
}
