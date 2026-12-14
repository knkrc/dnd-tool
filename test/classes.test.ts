import { describe, expect, it } from "vitest";
import { CLASSES, findClass } from "../src/data/classes.js";
import { findBackground, findSpecies } from "../src/data/origins.js";
import { computeHitPointMaximum, newCharacter, viewCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import { pactMagicSlots, spellSlotMaxima, spellcastingLevel } from "../src/rules/spellcasting.js";

const scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

describe("SRD class data", () => {
  // Core <Class> Traits, Level 1 Hit Points by Class and Fixed Hit Points by Class tables.
  it.each([
    ["Barbarian", 12, ["str", "con"], 12, 7],
    ["Bard", 8, ["dex", "cha"], 8, 5],
    ["Cleric", 8, ["wis", "cha"], 8, 5],
    ["Druid", 8, ["int", "wis"], 8, 5],
    ["Fighter", 10, ["str", "con"], 10, 6],
    ["Monk", 8, ["str", "dex"], 8, 5],
    ["Paladin", 10, ["wis", "cha"], 10, 6],
    ["Ranger", 10, ["str", "dex"], 10, 6],
    ["Rogue", 8, ["dex", "int"], 8, 5],
    ["Sorcerer", 6, ["con", "cha"], 6, 4],
    ["Warlock", 8, ["wis", "cha"], 8, 5],
    ["Wizard", 6, ["int", "wis"], 6, 4],
  ])("%s: d%i, saves %j, %i HP at level 1, %i per level", (name, hitDie, saves, level1, fixed) => {
    expect(findClass(name)).toMatchObject({
      hitDie,
      savingThrows: saves,
      level1HitPoints: level1,
      fixedHitPointsPerLevel: fixed,
    });
  });

  it("has the 12 SRD classes and finds them in any letter case", () => {
    expect(CLASSES).toHaveLength(12);
    expect(findClass(" wIzArD ")?.name).toBe("Wizard");
    expect(findClass("Artificer")).toBeUndefined();
  });

  it("knows the SRD backgrounds and species", () => {
    expect(findBackground("sage")?.skills).toEqual(["arcana", "history"]);
    expect(findSpecies("Goliath")?.speed).toBe(35);
    expect(findSpecies("Orc")?.darkvision).toBe(120);
  });
});

describe("computeHitPointMaximum", () => {
  it("uses level 1 Hit Points, then the fixed value per level", () => {
    expect(computeHitPointMaximum([{ name: "Fighter", level: 3 }], 14)).toBe(28);
    expect(computeHitPointMaximum([{ name: "Wizard", level: 1 }], 12)).toBe(7);
  });

  it("gives level 1 Hit Points only for the first class", () => {
    const classes = [
      { name: "Fighter", level: 1 },
      { name: "Wizard", level: 1 },
    ];
    expect(computeHitPointMaximum(classes, 10)).toBe(14);
  });

  it("adds at least 1 Hit Point per level", () => {
    expect(computeHitPointMaximum([{ name: "Wizard", level: 3 }], 3)).toBe(4);
  });

  it("adds a species bonus per level (Dwarven Toughness)", () => {
    expect(computeHitPointMaximum([{ name: "Fighter", level: 3 }], 14, 1)).toBe(31);
  });

  it("refuses classes outside the SRD", () => {
    expect(() => computeHitPointMaximum([{ name: "Artificer", level: 1 }], 10)).toThrow(RuleError);
  });
});

describe("spell slots", () => {
  it("follows the full caster table", () => {
    expect(spellSlotMaxima([{ name: "Wizard", level: 1 }])).toEqual([2]);
    expect(spellSlotMaxima([{ name: "Wizard", level: 5 }])).toEqual([4, 3, 2]);
    expect(spellSlotMaxima([{ name: "Cleric", level: 20 }])).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
  });

  it("gives Paladins and Rangers the slots of half their level, rounded up", () => {
    expect(spellSlotMaxima([{ name: "Paladin", level: 1 }])).toEqual([2]);
    expect(spellSlotMaxima([{ name: "Paladin", level: 5 }])).toEqual([4, 2]);
    expect(spellSlotMaxima([{ name: "Ranger", level: 17 }])).toEqual([4, 3, 3, 3, 1]);
  });

  it("combines multiclass spellcasters (SRD example: Ranger 4 / Sorcerer 3)", () => {
    const classes = [
      { name: "Ranger", level: 4 },
      { name: "Sorcerer", level: 3 },
    ];
    expect(spellcastingLevel(classes)).toBe(5);
    expect(spellSlotMaxima(classes)).toEqual([4, 3, 2]);
  });

  it("gives no slots to classes without Spellcasting", () => {
    expect(spellSlotMaxima([{ name: "Fighter", level: 10 }])).toEqual([]);
  });

  it("keeps Warlock Pact Magic separate", () => {
    expect(spellSlotMaxima([{ name: "Warlock", level: 5 }])).toEqual([]);
    expect(pactMagicSlots([{ name: "Warlock", level: 5 }])).toEqual({ slots: 2, slotLevel: 3 });
    expect(pactMagicSlots([{ name: "Warlock", level: 11 }])).toEqual({ slots: 3, slotLevel: 5 });
    expect(pactMagicSlots([{ name: "Wizard", level: 5 }])).toBeUndefined();
  });
});

describe("newCharacter with SRD data", () => {
  it("fills in Hit Die, Hit Points and saving throws from the starting class", () => {
    const sheet = newCharacter(
      {
        name: "Aria",
        classes: [
          { name: "fighter", level: 1 },
          { name: "Wizard", level: 1 },
        ],
        abilities: { ...scores, str: 13, int: 13, con: 14 },
      },
      "aria",
      "now",
    );
    expect(sheet.classes).toEqual([
      { name: "Fighter", level: 1, hitDie: 10 },
      { name: "Wizard", level: 1, hitDie: 6 },
    ]);
    expect(sheet.hp.max).toBe(18);
    expect(sheet.savingThrows).toEqual(["str", "con"]);
  });

  it("adds background skills and feat, and species Speed, Darkvision and Dwarven Toughness", () => {
    const sheet = newCharacter(
      {
        name: "Tor",
        classes: [{ name: "Cleric", level: 1 }],
        abilities: { ...scores, con: 14 },
        background: "acolyte",
        species: "dwarf",
        skills: ["medicine"],
      },
      "tor",
      "now",
    );
    expect(sheet).toMatchObject({ background: "Acolyte", species: "Dwarf", speed: 30, darkvision: 120 });
    expect(sheet.skills).toEqual(["medicine", "insight", "religion"]);
    expect(sheet.feats).toEqual(["Magic Initiate (Cleric)"]);
    expect(sheet.hp.max).toBe(11);
  });

  it("derives saving throws, skills, Passive Perception and spellcasting numbers", () => {
    const view = viewCharacter(
      newCharacter(
        {
          name: "Mira",
          classes: [{ name: "Wizard", level: 5 }],
          abilities: { ...scores, int: 16, wis: 14 },
          skills: ["perception"],
        },
        "mira",
        "now",
      ),
    );
    expect(view.savingThrowModifiers).toMatchObject({ int: 6, wis: 5, str: 0 });
    expect(view.skillModifiers.perception).toBe(5);
    expect(view.passivePerception).toBe(15);
    expect(view.spellcasting.slots.map((slot) => slot.max)).toEqual([4, 3, 2]);
    expect(view.spellcasting.classes).toEqual([
      { class: "Wizard", ability: "int", saveDc: 14, attackBonus: 6 },
    ]);
  });

  it("needs hitDie and hpMax for classes outside the SRD", () => {
    const custom = { name: "Artificer", level: 1 };
    expect(() => newCharacter({ name: "X", classes: [custom], abilities: scores }, "x", "now")).toThrow(
      RuleError,
    );
    expect(() =>
      newCharacter({ name: "X", classes: [{ ...custom, hitDie: 8 }], abilities: scores }, "x", "now"),
    ).toThrow(RuleError);
    const sheet = newCharacter(
      { name: "X", classes: [{ ...custom, hitDie: 8 }], abilities: scores, hpMax: 9 },
      "x",
      "now",
    );
    expect(sheet.hp.max).toBe(9);
  });
});
