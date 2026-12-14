import { describe, expect, it } from "vitest";
import {
  DiceNotationError,
  LIMITS,
  formatExpression,
  parseDiceExpression,
} from "../src/dice/notation.js";

describe("parseDiceExpression", () => {
  it("parses dice with a modifier", () => {
    expect(parseDiceExpression("1d20+5")).toEqual([
      { kind: "dice", sign: 1, count: 1, sides: 20 },
      { kind: "constant", sign: 1, value: 5 },
    ]);
  });

  it("defaults the dice count to one and reads d% as d100", () => {
    expect(parseDiceExpression("d20")).toEqual([{ kind: "dice", sign: 1, count: 1, sides: 20 }]);
    expect(parseDiceExpression("d%")).toEqual([{ kind: "dice", sign: 1, count: 1, sides: 100 }]);
  });

  it("ignores spaces and letter case", () => {
    expect(formatExpression(parseDiceExpression(" 2D6 + 3 "))).toBe("2d6+3");
  });

  it.each([
    ["4d6kh3", { mode: "kh", count: 3 }],
    ["4d6k3", { mode: "kh", count: 3 }],
    ["2d20kh", { mode: "kh", count: 1 }],
    ["2d20kl1", { mode: "kl", count: 1 }],
    ["4d6dl1", { mode: "dl", count: 1 }],
    ["4d6dh1", { mode: "dh", count: 1 }],
  ])("parses the keep or drop rule in %s", (input, keep) => {
    expect(parseDiceExpression(input)[0]).toMatchObject({ kind: "dice", keep });
  });

  it("handles subtraction and a leading minus", () => {
    expect(formatExpression(parseDiceExpression("1d20-2"))).toBe("1d20-2");
    expect(formatExpression(parseDiceExpression("-1d4+10"))).toBe("-1d4+10");
    expect(formatExpression(parseDiceExpression("2d6+1d4-1"))).toBe("2d6+1d4-1");
  });

  it.each([
    "",
    "   ",
    "abc",
    "1d",
    "d",
    "+",
    "1d6++2",
    "1d6+",
    "0d6",
    "101d6",
    "1d1",
    "1d1001",
    "4d6kh5",
    "4d6kh0",
    "4d6dl4",
    "1d20+10001",
    "2d6*2",
    "1d20 adv",
  ])("rejects %j", (input) => {
    expect(() => parseDiceExpression(input)).toThrow(DiceNotationError);
  });

  it("rejects more terms than the limit", () => {
    const tooMany = Array.from({ length: LIMITS.maxTerms + 1 }, () => "1d4").join("+");
    expect(() => parseDiceExpression(tooMany)).toThrow(DiceNotationError);
  });

  it("rejects overly long expressions", () => {
    expect(() => parseDiceExpression("1".repeat(LIMITS.maxExpressionLength + 1))).toThrow(
      DiceNotationError,
    );
  });
});
