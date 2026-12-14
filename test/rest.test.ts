import { describe, expect, it } from "vitest";
import { RuleError } from "../src/rules/errors.js";
import { longRest, shortRest } from "../src/rules/rest.js";
import { changeConditions } from "../src/rules/status.js";
import { updateCharacter } from "../src/rules/update.js";
import { dying, makeCharacter, sequence, withHp } from "./helpers.js";

describe("shortRest", () => {
  it("spends Hit Point Dice: each die plus the Constitution modifier", () => {
    const { character, rolls } = shortRest(withHp(makeCharacter(), 10), 2, sequence(6, 3));
    expect(character.hp.current).toBe(23);
    expect(character.hitDiceSpent.d10).toBe(2);
    expect(rolls).toEqual([
      { die: 10, roll: 6, conModifier: 2, total: 8, regained: 8 },
      { die: 10, roll: 3, conModifier: 2, total: 5, regained: 5 },
    ]);
  });

  it("regains at least 1 Hit Point per die", () => {
    const frail = makeCharacter({ abilities: { str: 10, dex: 10, con: 6, int: 10, wis: 10, cha: 10 } });
    const { rolls } = shortRest(withHp(frail, 10), 1, sequence(1));
    expect(rolls[0]).toMatchObject({ roll: 1, conModifier: -2, total: 1, regained: 1 });
  });

  it("stops spending once Hit Points are full", () => {
    const { character, rolls, events } = shortRest(withHp(makeCharacter(), 27), 3, sequence(5));
    expect(character.hp.current).toBe(28);
    expect(rolls).toHaveLength(1);
    expect(rolls[0]?.regained).toBe(1);
    expect(events.some((event) => event.includes("full"))).toBe(true);
  });

  it("spends larger dice first and stops when none are left", () => {
    const multiclass = makeCharacter({
      classes: [
        { name: "Fighter", level: 1, hitDie: 10 },
        { name: "Wizard", level: 1, hitDie: 6 },
      ],
    });
    const { character, rolls } = shortRest(withHp(multiclass, 1), 3, sequence(2, 2));
    expect(rolls.map((entry) => entry.die)).toEqual([10, 6]);
    expect(character.hitDiceSpent).toMatchObject({ d10: 1, d6: 1 });
  });

  it("needs at least 1 Hit Point", () => {
    expect(() => shortRest(dying(), 1, sequence(5))).toThrow(RuleError);
  });
});

describe("longRest", () => {
  it("restores Hit Points and Hit Point Dice, ends temporary HP and lowers Exhaustion", () => {
    const tired = {
      ...withHp(makeCharacter(), 5, 3),
      hitDiceSpent: { d6: 0, d8: 0, d10: 2, d12: 0 },
      exhaustion: 2,
    };
    const { character } = longRest(tired);
    expect(character.hp).toEqual({ max: 28, current: 28, temp: 0 });
    expect(character.hitDiceSpent.d10).toBe(0);
    expect(character.exhaustion).toBe(1);
  });

  it("needs at least 1 Hit Point", () => {
    expect(() => longRest(dying())).toThrow(RuleError);
  });
});

describe("changeConditions", () => {
  it("adds and removes conditions", () => {
    const poisoned = changeConditions(makeCharacter(), { add: ["poisoned", "prone"] }).character;
    expect(poisoned.conditions).toEqual(["poisoned", "prone"]);
    const { character, events } = changeConditions(poisoned, { remove: ["prone"], add: ["poisoned"] });
    expect(character.conditions).toEqual(["poisoned"]);
    expect(events).toEqual(["No longer Prone.", "Already Poisoned."]);
  });

  it("tracks Exhaustion levels and their penalties", () => {
    const { character, events } = changeConditions(makeCharacter(), { exhaustionChange: 2 });
    expect(character.exhaustion).toBe(2);
    expect(events).toContain("Exhaustion level 2: D20 Tests -4, Speed -10 feet.");
  });

  it("kills at Exhaustion level 6", () => {
    const { character } = changeConditions({ ...makeCharacter(), exhaustion: 5 }, { exhaustionChange: 1 });
    expect(character.dead).toBe(true);
  });
});

describe("updateCharacter", () => {
  it("reports when XP reaches the next level", () => {
    const { character, events } = updateCharacter(makeCharacter(), { addXp: 2_700 });
    expect(character.xp).toBe(2_700);
    expect(events).toContain("Has enough XP for level 4; leveling up is not automated yet.");
  });

  it("caps current Hit Points at a lower maximum", () => {
    const { character } = updateCharacter(makeCharacter(), { hpMax: 20 });
    expect(character.hp).toMatchObject({ max: 20, current: 20 });
  });
});
