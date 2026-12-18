import { describe, expect, it } from "vitest";
import { d20Test } from "../src/rules/checks.js";
import { RuleError } from "../src/rules/errors.js";
import { makeCharacter, sequence } from "./helpers.js";

/** Fighter 3 (Proficiency Bonus +2), Strength 16 (+3), saves in Strength and Constitution. */
const aria = () => makeCharacter({ skills: ["athletics"] });

describe("d20Test", () => {
  it("adds the ability modifier and Proficiency Bonus for a proficient skill", () => {
    const result = d20Test(aria(), { kind: "skill", skill: "athletics", dc: 15 }, sequence(10));
    expect(result.test).toBe("Strength (Athletics) check");
    expect(result.modifiers).toEqual({ ability: 3, proficiency: 2, exhaustion: 0, bonus: 0 });
    expect(result.roll?.breakdown).toBe("1d20 [10] + 3 + 2 = 15");
    expect(result.success).toBe(true);
  });

  it("leaves out the Proficiency Bonus without proficiency", () => {
    const result = d20Test(aria(), { kind: "save", ability: "wis" }, sequence(10));
    expect(result.proficient).toBe(false);
    expect(result.total).toBe(11);
  });

  it("uses the starting class's saving throw proficiencies", () => {
    expect(d20Test(aria(), { kind: "save", ability: "con" }, sequence(10)).total).toBe(14);
  });

  it("subtracts 2 per Exhaustion level", () => {
    const tired = { ...aria(), exhaustion: 2 };
    expect(d20Test(tired, { kind: "ability", ability: "str" }, sequence(10)).total).toBe(9);
  });

  it("gives Disadvantage on ability checks while Poisoned", () => {
    const poisoned = { ...aria(), conditions: ["poisoned" as const] };
    const result = d20Test(poisoned, { kind: "skill", skill: "athletics" }, sequence(18, 4));
    expect(result.roll?.mode).toBe("disadvantage");
    expect(result.total).toBe(9);
  });

  it("cancels Advantage against a condition's Disadvantage", () => {
    const poisoned = { ...aria(), conditions: ["poisoned" as const] };
    const result = d20Test(poisoned, { kind: "ability", ability: "str", advantage: true }, sequence(12));
    expect(result.roll?.mode).toBe("normal");
  });

  it("gives Disadvantage on Dexterity saves while Restrained", () => {
    const restrained = { ...aria(), conditions: ["restrained" as const] };
    expect(d20Test(restrained, { kind: "save", ability: "dex" }, sequence(3, 15)).roll?.mode).toBe(
      "disadvantage",
    );
  });

  it("fails Strength and Dexterity saves automatically while Stunned", () => {
    const stunned = { ...aria(), conditions: ["stunned" as const] };
    const result = d20Test(stunned, { kind: "save", ability: "str", dc: 10 }, sequence());
    expect(result).toMatchObject({ automaticFailure: true, success: false, total: null, roll: null });
  });

  it("needs a skill or an ability", () => {
    expect(() => d20Test(aria(), { kind: "skill" }, sequence())).toThrow(RuleError);
    expect(() => d20Test(aria(), { kind: "save" }, sequence())).toThrow(RuleError);
  });
});
