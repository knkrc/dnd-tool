import { describe, expect, it } from "vitest";
import { armorClass } from "../src/rules/armor.js";
import { newCharacter } from "../src/rules/character.js";
import { equip } from "../src/rules/equip.js";
import { RuleError } from "../src/rules/errors.js";
import { makeCharacter } from "./helpers.js";

const scores = (overrides: Partial<Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>>) => ({
  str: 10,
  dex: 10,
  con: 10,
  int: 10,
  wis: 10,
  cha: 10,
  ...overrides,
});
const sheet = (name: string, abilities: ReturnType<typeof scores>) =>
  newCharacter({ name: "X", classes: [{ name, level: 1 }], abilities }, "x", "now");

describe("armorClass", () => {
  it("is 10 plus Dexterity without armor", () => {
    expect(armorClass(makeCharacter()).value).toBe(11);
  });

  it("adds all of Dexterity for light armor, up to 2 for medium, none for heavy", () => {
    const nimble = sheet("Fighter", scores({ dex: 16 }));
    expect(armorClass({ ...nimble, armor: "Leather Armor" }).value).toBe(14);
    expect(armorClass({ ...nimble, armor: "Chain Shirt" }).value).toBe(15);
    expect(armorClass({ ...nimble, armor: "Chain Mail" }).value).toBe(16);
  });

  it("adds 2 for a Shield and notes Stealth Disadvantage", () => {
    const { value, breakdown, notes } = armorClass({ ...makeCharacter(), armor: "Chain Mail", shield: true });
    expect(value).toBe(18);
    expect(breakdown).toBe("Chain Mail 16, Shield +2 = 18");
    expect(notes).toContain("Chain Mail: Disadvantage on Dexterity (Stealth) checks.");
  });

  it("uses Barbarian Unarmored Defense, Shield allowed", () => {
    const barbarian = sheet("Barbarian", scores({ str: 15, dex: 14, con: 16 }));
    expect(armorClass(barbarian).value).toBe(15);
    expect(armorClass({ ...barbarian, shield: true }).value).toBe(17);
  });

  it("uses Monk Unarmored Defense only without a Shield", () => {
    const monk = sheet("Monk", scores({ dex: 16, wis: 16 }));
    expect(armorClass(monk).value).toBe(16);
    expect(armorClass({ ...monk, shield: true }).value).toBe(15);
  });

  it("notes missing armor training and Strength", () => {
    const wizard = sheet("Wizard", scores({ str: 8 }));
    expect(armorClass({ ...wizard, armor: "Chain Mail" }).notes).toEqual([
      "Chain Mail: Disadvantage on Dexterity (Stealth) checks.",
      "Chain Mail lists Strength 13; this character has 8.",
      "Wizard has no training with heavy armor.",
    ]);
  });

  it("honors a fixed AC and an AC bonus", () => {
    expect(armorClass({ ...makeCharacter(), acOverride: 20 }).value).toBe(20);
    expect(armorClass({ ...makeCharacter(), acBonus: 1 }).value).toBe(12);
  });
});

describe("equip", () => {
  it("puts on armor and a Shield and reports the new AC", () => {
    const { character, events } = equip(makeCharacter(), { armor: "chain mail", shield: true });
    expect(character).toMatchObject({ armor: "Chain Mail", shield: true });
    expect(events).toContain("Armor Class: Chain Mail 16, Shield +2 = 18.");
  });

  it("takes armor off", () => {
    const armored = equip(makeCharacter(), { armor: "Chain Mail" }).character;
    expect(equip(armored, { armor: "none" }).character.armor).toBeUndefined();
  });

  it("needs a fixed AC for armor outside the SRD", () => {
    expect(() => equip(makeCharacter(), { armor: "Mithral Coat" })).toThrow(RuleError);
    expect(equip(makeCharacter(), { armor: "Mithral Coat", acOverride: 17 }).character.armor).toBe("Mithral Coat");
  });
});

describe("Starting Equipment", () => {
  it("wears the armor and Shield it includes", () => {
    const cleric = newCharacter(
      {
        name: "Tor",
        classes: [{ name: "Cleric", level: 1 }],
        abilities: scores({ dex: 14 }),
        startingEquipment: { class: "A" },
      },
      "tor",
      "now",
    );
    expect(cleric).toMatchObject({ armor: "Chain Shirt", shield: true });
    expect(armorClass(cleric).value).toBe(17);
  });
});
