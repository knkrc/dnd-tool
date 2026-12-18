import { describe, expect, it } from "vitest";
import { advanceTurn, damageMonster, startCombat } from "../src/combat/combat.js";
import { RuleError } from "../src/rules/errors.js";
import { makeCharacter, sequence } from "./helpers.js";

const goblins = { name: "Goblin", count: 2, ac: 15, hpMax: 7, initiativeBonus: 2 };

describe("startCombat", () => {
  it("rolls a Dexterity check per character and one roll per monster group", () => {
    const { combat, rolls } = startCombat([makeCharacter()], [goblins], [], sequence(12, 15), "now");
    expect(combat.combatants.map((c) => [c.id, c.initiative])).toEqual([
      ["goblin-1", 17],
      ["goblin-2", 17],
      ["aria", 13],
    ]);
    expect(rolls.map((r) => r.total)).toEqual([13, 17]);
    expect(combat).toMatchObject({ round: 1, turn: 0 });
  });

  it("gives the surprised Disadvantage on Initiative", () => {
    const { combat } = startCombat([makeCharacter()], [goblins], ["aria"], sequence(12, 5, 15), "now");
    expect(combat.combatants.find((c) => c.id === "aria")?.initiative).toBe(6);
  });

  it("needs at least one combatant", () => {
    expect(() => startCombat([], [], [], sequence(), "now")).toThrow(RuleError);
  });
});

describe("advanceTurn", () => {
  const { combat } = startCombat([makeCharacter()], [goblins], [], sequence(12, 15), "now");

  it("moves through the order and starts a new round after the last", () => {
    let state = combat;
    state = advanceTurn(state, () => false).combat;
    state = advanceTurn(state, () => false).combat;
    const wrap = advanceTurn(state, () => false);
    expect(wrap).toMatchObject({ newRound: true, combat: { round: 2, turn: 0 } });
  });

  it("skips defeated combatants", () => {
    const atAria = { ...combat, turn: 2 };
    const next = advanceTurn(atAria, (c) => c.id === "goblin-1").combat;
    expect(next.combatants[next.turn]?.id).toBe("goblin-2");
  });

  it("refuses when everyone is defeated", () => {
    expect(() => advanceTurn(combat, () => true)).toThrow(RuleError);
  });
});

describe("damageMonster", () => {
  const { combat } = startCombat([], [goblins], [], sequence(10), "now");
  const goblin = combat.combatants[0];
  if (goblin === undefined) throw new Error("no goblin");

  it("removes Hit Points and kills the monster at 0", () => {
    const hurt = damageMonster(goblin, 5).combatant;
    expect(hurt.hp?.current).toBe(2);
    const dead = damageMonster(hurt, 3);
    expect(dead.combatant).toMatchObject({ defeated: true, hp: { current: 0 } });
  });

  it("halves damage for Resistance", () => {
    expect(damageMonster(goblin, 5, { resistance: true }).combatant.hp?.current).toBe(5);
  });
});
