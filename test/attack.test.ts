import { describe, expect, it } from "vitest";
import { findWeapon } from "../src/data/equipment.js";
import { criticalDice, isProficientWith, weaponAttack } from "../src/rules/attack.js";
import { newCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import { makeCharacter, sequence } from "./helpers.js";

const abilities = { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 10 };
const as = (name: string) => newCharacter({ name: "X", classes: [{ name, level: 1 }], abilities }, "x", "now");
const weapon = (name: string) => {
  const data = findWeapon(name);
  if (data === undefined) throw new Error(`${name} missing`);
  return data;
};

describe("weapon proficiency from the starting class", () => {
  it.each([
    ["Wizard", "Dagger", true],
    ["Wizard", "Longsword", false],
    ["Rogue", "Rapier", true],
    ["Rogue", "Longsword", false],
    ["Monk", "Shortsword", true],
    ["Monk", "Longsword", false],
    ["Fighter", "Halberd", true],
  ])("%s with a %s: %s", (className, weaponName, expected) => {
    expect(isProficientWith(as(className), weapon(weaponName))).toBe(expected);
  });
});

describe("weaponAttack", () => {
  // makeCharacter: Fighter 3, Strength 16 (+3), Dexterity 12 (+1), Proficiency Bonus +2.
  it("adds Strength and Proficiency Bonus and hits when the total equals the AC", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword", targetAc: 15 }, sequence(10, 6));
    expect(result.attack.breakdown).toBe("1d20 [10] + 3 + 2 = 15");
    expect(result.hit).toBe(true);
    expect(result.damage?.breakdown).toBe("1d8 [6] + 3 = 9");
    expect(result.damageType).toBe("Slashing");
  });

  it("uses the Versatile damage with two hands", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword", twoHanded: true }, sequence(10, 9));
    expect(result.damage?.breakdown).toBe("1d10 [9] + 3 = 12");
  });

  it("rolls the damage dice twice on a natural 20, whatever the AC", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Greatsword", targetAc: 30 }, sequence(20, 1, 2, 3, 4));
    expect(result).toMatchObject({ critical: true, hit: true, damageTotal: 13 });
    expect(result.damage?.expression).toBe("4d6+3");
  });

  it("misses on a natural 1, whatever the AC", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword", targetAc: 2 }, sequence(1));
    expect(result.hit).toBe(false);
    expect(result.damage).toBeNull();
  });

  it("still rolls damage when no AC is known", () => {
    const result = weaponAttack(makeCharacter(), { weapon: "Longsword" }, sequence(10, 4));
    expect(result.hit).toBeNull();
    expect(result.damageTotal).toBe(7);
  });

  it("uses Dexterity for ranged weapons and the better ability for Finesse", () => {
    expect(weaponAttack(makeCharacter(), { weapon: "Longbow" }, sequence(10, 1)).ability).toBe("dex");
    expect(weaponAttack(as("Rogue"), { weapon: "Rapier" }, sequence(10, 1)).ability).toBe("dex");
    expect(() => weaponAttack(makeCharacter(), { weapon: "Longsword", ability: "dex" }, sequence())).toThrow(RuleError);
  });

  it("leaves out the Proficiency Bonus without proficiency", () => {
    const result = weaponAttack(as("Wizard"), { weapon: "Longsword" }, sequence(10, 1));
    expect(result.attack.breakdown).toBe("1d20 [10] = 10");
    expect(result.proficient).toBe(false);
  });

  it("gives Disadvantage while Poisoned", () => {
    const poisoned = { ...makeCharacter(), conditions: ["poisoned" as const] };
    expect(weaponAttack(poisoned, { weapon: "Longsword" }, sequence(15, 3, 5)).attack.mode).toBe("disadvantage");
  });

  it("deals 0 damage rather than negative damage", () => {
    const weak = makeCharacter({ abilities: { str: 3, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } });
    expect(weaponAttack(weak, { weapon: "Club" }, sequence(10, 1)).damageTotal).toBe(0);
  });

  it("doubles dice but not flat damage", () => {
    expect(criticalDice("1d8")).toBe("2d8");
    expect(criticalDice("2d6")).toBe("4d6");
    expect(criticalDice("1")).toBe("1");
  });
});
