import { describe, expect, it } from "vitest";
import { findMonster } from "../src/data/monsters.js";
import { roll } from "../src/dice/index.js";
import { weaponAttack } from "../src/rules/attack.js";
import { viewCharacter } from "../src/rules/character.js";
import { d20Test } from "../src/rules/checks.js";
import { monsterAttack } from "../src/rules/monster-attack.js";
import {
  attackDisplay,
  checkDisplay,
  deathSaveDisplay,
  diceDisplaySchema,
  diceOf,
  inLanguage,
  monsterAttackDisplay,
  previewDice,
  rollDisplay,
} from "../src/ui/dice-display.js";
import { makeCharacter, sequence } from "./helpers.js";

describe("dice on the tray", () => {
  it("marks the d20 that Advantage sets aside", () => {
    const result = roll("1d20+5", { mode: "advantage", roller: sequence(17, 11) });
    const display = rollDisplay(result, "Gizlilik");
    expect(display).toMatchObject({ label: "Gizlilik", mode: "advantage" });
    expect(display.groups[0]).toMatchObject({
      kind: "dice",
      dice: [
        { sides: 20, value: 17, kept: true, sign: 1 },
        { sides: 20, value: 11, kept: false, sign: 1 },
      ],
      modifier: 5,
      total: 22,
      natural: 17,
      breakdown: result.breakdown,
    });
    expect(diceDisplaySchema.safeParse(display).success).toBe(true);
  });

  it("carries the player's language when Claude gives it", () => {
    const display = rollDisplay(roll("1d20", { roller: sequence(7) }), "Algı");
    expect(inLanguage(display, "tr")).toMatchObject({ label: "Algı", language: "tr" });
    expect(inLanguage(display, undefined)).not.toHaveProperty("language");
    expect(diceDisplaySchema.safeParse(inLanguage(display, "tr")).success).toBe(true);
  });

  it("sets aside one of two equal dice, not both", () => {
    const dice = diceOf(roll("2d6kh1", { roller: sequence(4, 4) }));
    expect(dice.filter((die) => die.kept)).toHaveLength(1);
    expect(dice.map((die) => die.value)).toEqual([4, 4]);
  });

  it("keeps the sign of subtracted dice in the modifier", () => {
    const display = rollDisplay(roll("1d20-1d4+2", { roller: sequence(15, 3) }), "x");
    expect(display.groups[0]?.dice.map((die) => die.sign)).toEqual([1, -1]);
    expect(display.groups[0]).toMatchObject({ total: 14, modifier: 2 });
  });
});

describe("checks and saves on the tray", () => {
  it("shows the DC and whether the save succeeded", () => {
    const result = d20Test(makeCharacter(), { kind: "save", ability: "str", dc: 15 }, sequence(12));
    const display = checkDisplay("save", result, "Aria", "Strength save");
    const group = display.groups[0];
    expect(group).toMatchObject({ kind: "save", total: result.total, target: { kind: "dc", value: 15 } });
    expect(group?.success).toBe(result.success);
    expect(group?.modifier).toBe((result.total ?? 0) - 12);
    expect(display.actor).toBe("Aria");
  });

  it("shows an automatic failure without dice", () => {
    const paralyzed = { ...makeCharacter(), conditions: ["paralyzed" as const] };
    const result = d20Test(paralyzed, { kind: "save", ability: "dex", dc: 12 }, sequence());
    const group = checkDisplay("save", result, "Aria", "Dexterity save").groups[0];
    expect(group).toMatchObject({ dice: [], total: null, success: false });
  });
});

describe("attacks on the tray", () => {
  it("throws the damage dice after a hit", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword", targetAc: 15 }, sequence(13, 6));
    const display = attackDisplay(result, "Aria", "Longsword");
    expect(display.groups).toHaveLength(2);
    expect(display.groups[0]).toMatchObject({
      kind: "attack",
      target: { kind: "ac", value: 15 },
      success: result.hit,
      critical: false,
      natural: 13,
    });
    expect(display.groups[1]).toMatchObject({ kind: "damage", total: result.damageTotal, note: result.damageType });
    expect(diceDisplaySchema.safeParse(display).success).toBe(true);
  });

  it("shows the doubled dice of a Critical Hit", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword", targetAc: 15 }, sequence(20, 6, 4));
    const display = attackDisplay(result, "Aria", "Longsword");
    expect(display.groups[0]).toMatchObject({ critical: true, success: true, natural: 20 });
    expect(display.groups[1]?.dice.map((die) => die.value)).toEqual([6, 4]);
  });

  it("shows a monster's attack and every damage die", () => {
    const goblin = findMonster("Goblin Warrior");
    const attack = goblin?.attacks[0];
    if (goblin === undefined || attack === undefined) throw new Error("Goblin Warrior missing");
    const result = monsterAttack(goblin, attack.name, { targetAc: 1 }, () => 1 + 1);
    const display = monsterAttackDisplay(result, "Goblin 1", attack.name);
    const damage = display.groups[1];
    expect(damage?.total).toBe(result.damageTotal);
    const diceRolled = result.damage.reduce((sum, part) => sum + diceOf(part.roll).length, 0);
    expect(damage?.dice).toHaveLength(diceRolled);
    expect(diceDisplaySchema.safeParse(display).success).toBe(true);
  });
});

describe("death saving throws on the tray", () => {
  it("compares the d20 with 10 and shows the count", () => {
    const view = viewCharacter({ ...makeCharacter(), deathSaves: { successes: 2, failures: 1 } });
    const display = deathSaveDisplay(14, view, "Death Saving Throw");
    expect(display.groups[0]).toMatchObject({ total: 14, success: true, target: { kind: "dc", value: 10 } });
    expect(display.deathSaves).toMatchObject({ successes: 2, failures: 1, stable: false, dead: false });
    expect(deathSaveDisplay(9, view, "x").groups[0]?.success).toBe(false);
  });
});

describe("dice shown before the player throws", () => {
  it("reads the dice of an expression", () => {
    expect(previewDice("roll", { expression: "2d6+1d4+3" })).toEqual([
      { sides: 6, count: 2 },
      { sides: 4, count: 1 },
    ]);
  });

  it("shows two d20s for Advantage or Disadvantage, one when they cancel", () => {
    expect(previewDice("roll", { expression: "1d20+5", advantage: true })).toEqual([{ sides: 20, count: 2 }]);
    expect(previewDice("roll", { expression: "1d20", advantage: true, disadvantage: true })).toEqual([
      { sides: 20, count: 1 },
    ]);
    expect(previewDice("character_check", { disadvantage: true })).toEqual([{ sides: 20, count: 2 }]);
    expect(previewDice("character_death_save", {})).toEqual([{ sides: 20, count: 1 }]);
  });

  it("shows nothing for an expression it cannot read", () => {
    expect(previewDice("roll", { expression: "two dice" })).toEqual([]);
  });
});
