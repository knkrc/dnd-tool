// Dice notation parser: NdM terms, integer modifiers, keep/drop rules and d%.
// Examples: "1d20+5", "2d6 + 1d4 - 1", "4d6kh3", "2d20kl1", "4d6dl1", "d%".

export type KeepMode = "kh" | "kl" | "dh" | "dl";

export interface KeepRule {
  mode: KeepMode;
  count: number;
}

export interface DiceTerm {
  kind: "dice";
  sign: 1 | -1;
  count: number;
  sides: number;
  keep?: KeepRule;
}

export interface ConstantTerm {
  kind: "constant";
  sign: 1 | -1;
  value: number;
}

export type Term = DiceTerm | ConstantTerm;

export const LIMITS = {
  maxExpressionLength: 200,
  maxTerms: 20,
  maxDicePerTerm: 100,
  maxSides: 1000,
  maxConstant: 10_000,
} as const;

export class DiceNotationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiceNotationError";
  }
}

const DICE_TERM = /^(\d*)d(\d+|%)(?:(kh|kl|dh|dl|k)(\d*))?$/;
const CONSTANT_TERM = /^\d+$/;
const SIGNED_PART = /[+-]?[^+-]+/g;

function toInt(text: string, what: string): number {
  const value = Number(text);
  if (!Number.isSafeInteger(value)) {
    throw new DiceNotationError(`${what} is too large.`);
  }
  return value;
}

export function parseDiceExpression(input: string): Term[] {
  const compact = input.replace(/\s+/g, "").toLowerCase();
  if (compact.length === 0) {
    throw new DiceNotationError("The dice expression is empty.");
  }
  if (compact.length > LIMITS.maxExpressionLength) {
    throw new DiceNotationError(
      `The dice expression is longer than ${LIMITS.maxExpressionLength} characters.`,
    );
  }
  const parts = compact.match(SIGNED_PART);
  if (parts === null || parts.join("") !== compact) {
    throw new DiceNotationError(`"${input}" is not a valid dice expression.`);
  }
  if (parts.length > LIMITS.maxTerms) {
    throw new DiceNotationError(`Use at most ${LIMITS.maxTerms} terms in one roll.`);
  }
  return parts.map((part) => parseTerm(part, input));
}

function parseTerm(part: string, input: string): Term {
  const sign: 1 | -1 = part.startsWith("-") ? -1 : 1;
  const body = part.replace(/^[+-]/, "");

  if (CONSTANT_TERM.test(body)) {
    const value = toInt(body, "A modifier");
    if (value > LIMITS.maxConstant) {
      throw new DiceNotationError(`Modifiers above ${LIMITS.maxConstant} are not supported.`);
    }
    return { kind: "constant", sign, value };
  }

  const match = DICE_TERM.exec(body);
  if (match === null) {
    throw new DiceNotationError(
      `"${body}" in "${input}" is not valid dice notation. Examples: 1d20+5, 2d6, 4d6kh3, d%.`,
    );
  }
  const [, countText = "", sidesText = "", keepText, keepCountText = ""] = match;
  const count = countText === "" ? 1 : toInt(countText, "The number of dice");
  const sides = sidesText === "%" ? 100 : toInt(sidesText, "The number of sides");
  if (count < 1 || count > LIMITS.maxDicePerTerm) {
    throw new DiceNotationError(
      `Roll between 1 and ${LIMITS.maxDicePerTerm} dice per term (got ${count}).`,
    );
  }
  if (sides < 2 || sides > LIMITS.maxSides) {
    throw new DiceNotationError(`Dice need between 2 and ${LIMITS.maxSides} sides (got ${sides}).`);
  }

  const term: DiceTerm = { kind: "dice", sign, count, sides };
  if (keepText !== undefined) {
    const mode: KeepMode = keepText === "k" ? "kh" : (keepText as KeepMode);
    const keepCount = keepCountText === "" ? 1 : toInt(keepCountText, "The keep or drop count");
    const valid =
      mode === "kh" || mode === "kl"
        ? keepCount >= 1 && keepCount <= count
        : keepCount >= 1 && keepCount < count;
    if (!valid) {
      throw new DiceNotationError(
        `"${body}" must keep at least one die and cannot keep or drop more dice than it rolls.`,
      );
    }
    term.keep = { mode, count: keepCount };
  }
  return term;
}

export function formatDice(term: DiceTerm): string {
  const keep = term.keep === undefined ? "" : `${term.keep.mode}${term.keep.count}`;
  return `${term.count}d${term.sides}${keep}`;
}

/** Canonical notation without spaces, for example "2d20kh1+5". */
export function formatExpression(terms: readonly Term[]): string {
  return terms
    .map((term, index) => {
      const body = term.kind === "dice" ? formatDice(term) : String(term.value);
      if (term.sign === -1) return `-${body}`;
      return index === 0 ? body : `+${body}`;
    })
    .join("");
}
