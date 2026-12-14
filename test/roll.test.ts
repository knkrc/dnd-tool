import { describe, expect, it } from "vitest";
import { DiceNotationError } from "../src/dice/notation.js";
import { cryptoRoller, roll, type DieRoller } from "../src/dice/roll.js";

/** A roller that returns the given faces in order. */
function sequence(...faces: number[]): DieRoller {
  let next = 0;
  return (sides) => {
    const face = faces[next++];
    if (face === undefined) throw new Error("The test sequence ran out of faces.");
    expect(face).toBeLessThanOrEqual(sides);
    return face;
  };
}

describe("roll", () => {
  it("adds dice and modifiers", () => {
    const result = roll("1d20+5", { roller: sequence(17) });
    expect(result.total).toBe(22);
    expect(result.breakdown).toBe("1d20 [17] + 5 = 22");
    expect(result.d20).toEqual({ natural: 17, isNatural20: false, isNatural1: false });
  });

  it("keeps the highest three of 4d6 and shows the dropped die", () => {
    const result = roll("4d6kh3", { roller: sequence(6, 1, 4, 3) });
    expect(result.total).toBe(13);
    expect(result.terms[0]).toMatchObject({ rolls: [6, 1, 4, 3], kept: [6, 4, 3], dropped: [1] });
    expect(result.breakdown).toBe("4d6kh3 [6, (1), 4, 3] = 13");
  });

  it("drops the lowest die with dl", () => {
    const result = roll("4d6dl1", { roller: sequence(2, 5, 5, 1) });
    expect(result.total).toBe(12);
    expect(result.terms[0]).toMatchObject({ kept: [2, 5, 5], dropped: [1] });
  });

  it("keeps tied dice in roll order", () => {
    const result = roll("3d6kh2", { roller: sequence(5, 2, 5) });
    expect(result.terms[0]).toMatchObject({ kept: [5, 5], dropped: [2] });
  });

  it("rolls with advantage", () => {
    const result = roll("1d20+3", { mode: "advantage", roller: sequence(7, 18) });
    expect(result.expression).toBe("2d20kh1+3");
    expect(result.total).toBe(21);
    expect(result.d20?.natural).toBe(18);
    expect(result.breakdown).toBe("2d20kh1 [(7), 18] + 3 = 21");
  });

  it("rolls with disadvantage", () => {
    const result = roll("d20", { mode: "disadvantage", roller: sequence(7, 18) });
    expect(result.expression).toBe("2d20kl1");
    expect(result.total).toBe(7);
  });

  it.each(["2d6+3", "2d20+1", "1d20+1d20", "1d20kh1", "10-1d20"])(
    "refuses advantage on %s",
    (expression) => {
      expect(() => roll(expression, { mode: "advantage", roller: sequence(10, 10, 10) })).toThrow(
        DiceNotationError,
      );
    },
  );

  it("flags a natural 20 and a natural 1", () => {
    expect(roll("1d20", { roller: sequence(20) }).d20).toEqual({
      natural: 20,
      isNatural20: true,
      isNatural1: false,
    });
    expect(roll("1d20+7", { roller: sequence(1) }).d20).toEqual({
      natural: 1,
      isNatural20: false,
      isNatural1: true,
    });
  });

  it("leaves d20 empty when no single d20 decides the roll", () => {
    expect(roll("2d6", { roller: sequence(3, 4) }).d20).toBeUndefined();
    expect(roll("2d20", { roller: sequence(3, 4) }).d20).toBeUndefined();
  });

  it("subtracts dice terms", () => {
    const result = roll("10-1d4", { roller: sequence(3) });
    expect(result.total).toBe(7);
    expect(result.breakdown).toBe("10 - 1d4 [3] = 7");
  });

  it("rejects a roller that returns an impossible face", () => {
    expect(() => roll("1d6", { roller: () => 7 })).toThrow(/returned 7/);
  });
});

describe("cryptoRoller", () => {
  it("stays within 1..20 and reaches every face", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 10_000; i++) seen.add(cryptoRoller(20));
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it("is close to uniform on a d6", () => {
    const counts = Array.from({ length: 6 }, () => 0);
    for (let i = 0; i < 60_000; i++) {
      const face = cryptoRoller(6) - 1;
      counts[face] = (counts[face] ?? 0) + 1;
    }
    // Expected 10,000 per face with a standard deviation of about 91.
    for (const count of counts) {
      expect(count).toBeGreaterThan(9_400);
      expect(count).toBeLessThan(10_600);
    }
  });
});
