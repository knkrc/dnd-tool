import { describe, expect, it } from "vitest";
import { newCharacter, viewCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import { levelUp } from "../src/rules/leveling.js";
import { makeCharacter, sequence } from "./helpers.js";

describe("levelUp", () => {
  it("adds the fixed Hit Points plus Constitution (Fighter: 6 + 2)", () => {
    const { character, hitPointsGained, roll } = levelUp(makeCharacter(), "Fighter", "fixed", sequence());
    expect(hitPointsGained).toBe(8);
    expect(roll).toBeNull();
    expect(character.classes[0]?.level).toBe(4);
    expect(character.hp).toMatchObject({ max: 36, current: 36 });
  });

  it("rolls the Hit Die with the engine and gains at least 1 Hit Point", () => {
    const frail = makeCharacter({ abilities: { str: 16, dex: 12, con: 6, int: 10, wis: 10, cha: 10 } });
    const { hitPointsGained, roll } = levelUp(frail, "Fighter", "roll", sequence(1));
    expect(roll).toBe(1);
    expect(hitPointsGained).toBe(1);
  });

  it("adds Dwarven Toughness on every level", () => {
    expect(levelUp(makeCharacter({ species: "Dwarf" }), "Fighter", "fixed", sequence()).hitPointsGained).toBe(9);
  });

  it("announces a higher Proficiency Bonus", () => {
    const fourth = makeCharacter({ classes: [{ name: "Fighter", level: 4, hitDie: 10 }] });
    expect(levelUp(fourth, "Fighter", "fixed", sequence()).events).toContain("Proficiency Bonus rises to +3.");
  });

  it("checks the multiclassing prerequisite", () => {
    expect(() => levelUp(makeCharacter(), "Wizard", "fixed", sequence())).toThrow(
      /Wizard needs Intelligence 13\+/,
    );
  });

  it("multiclasses without new saving throw proficiencies", () => {
    const smart = makeCharacter({ abilities: { str: 16, dex: 12, con: 14, int: 13, wis: 12, cha: 8 } });
    const { character, hitPointsGained } = levelUp(smart, "Wizard", "fixed", sequence());
    expect(character.classes.map((entry) => entry.name)).toEqual(["Fighter", "Wizard"]);
    expect(hitPointsGained).toBe(6);
    expect(character.savingThrows).toEqual(["str", "con"]);
    expect(viewCharacter(character).spellcasting.slots.map((slot) => slot.max)).toEqual([2]);
  });

  it("reports new spell slots", () => {
    const wizard = newCharacter(
      {
        name: "Mira",
        classes: [{ name: "Wizard", level: 2 }],
        abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
      },
      "mira",
      "now",
    );
    expect(levelUp(wizard, "Wizard", "fixed", sequence()).events).toContain(
      "Spell slots: 4x level 1, 2x level 2.",
    );
  });

  it("stops at level 20", () => {
    const capped = makeCharacter({ classes: [{ name: "Fighter", level: 20, hitDie: 10 }] });
    expect(() => levelUp(capped, "Fighter", "fixed", sequence())).toThrow(RuleError);
  });
});
