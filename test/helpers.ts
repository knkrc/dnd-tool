import { expect } from "vitest";
import type { DieRoller } from "../src/dice/roll.js";
import { newCharacter, type Character, type NewCharacter } from "../src/rules/character.js";

/** A roller that returns the given faces in order. */
export function sequence(...faces: number[]): DieRoller {
  let next = 0;
  return (sides) => {
    const face = faces[next++];
    if (face === undefined) throw new Error("The test sequence ran out of faces.");
    expect(face).toBeLessThanOrEqual(sides);
    return face;
  };
}

/** A level 3 Fighter with 28 HP and Constitution 14 (+2), unless overridden. */
export function makeCharacter(overrides: Partial<NewCharacter> = {}): Character {
  return newCharacter(
    {
      name: "Aria",
      classes: [{ name: "Fighter", level: 3, hitDie: 10 }],
      abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
      hpMax: 28,
      ...overrides,
    },
    "aria",
    "2026-12-14T00:00:00.000Z",
  );
}

export function withHp(character: Character, current: number, temp = 0): Character {
  return { ...character, hp: { ...character.hp, current, temp } };
}

/** A character at 0 HP that has fallen Unconscious. */
export function dying(character: Character = makeCharacter()): Character {
  return { ...withHp(character, 0), conditions: ["unconscious"] };
}
