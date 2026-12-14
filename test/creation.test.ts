import { describe, expect, it } from "vitest";
import { findClass } from "../src/data/classes.js";
import { findBackground } from "../src/data/origins.js";
import { newCharacter } from "../src/rules/character.js";
import {
  applyBackgroundIncreases,
  equipmentOption,
  pointBuy,
  rollAbilityScores,
  validateClassSkills,
} from "../src/rules/creation.js";
import { RuleError } from "../src/rules/errors.js";
import { sequence } from "./helpers.js";

const acolyte = () => {
  const background = findBackground("Acolyte");
  if (background === undefined) throw new Error("Acolyte missing");
  return background;
};
const classData = (name: string) => {
  const data = findClass(name);
  if (data === undefined) throw new Error(`${name} missing`);
  return data;
};
const base = { str: 10, dex: 12, con: 14, int: 8, wis: 15, cha: 13 };

describe("pointBuy (Ability Score Point Costs)", () => {
  it("spends exactly 27 points on three 15s and three 8s", () => {
    expect(pointBuy({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 })).toMatchObject({ spent: 27, remaining: 0 });
  });

  it("charges 7 points for a 14 (SRD example)", () => {
    expect(pointBuy({ str: 14, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }).costs.str).toBe(7);
  });

  it("refuses scores outside 8 to 15 and budgets above 27", () => {
    expect(() => pointBuy({ ...base, str: 16 })).toThrow(RuleError);
    expect(() => pointBuy({ str: 15, dex: 15, con: 15, int: 15, wis: 8, cha: 8 })).toThrow(/27/);
  });
});

describe("rollAbilityScores (Random Generation)", () => {
  it("keeps the highest three of 4d6, six times", () => {
    const faces = [6, 6, 6, 1, 5, 4, 3, 2, 1, 1, 1, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 2, 2, 2];
    const { scores, rolls } = rollAbilityScores(sequence(...faces));
    expect(scores).toEqual([18, 12, 3, 12, 15, 6]);
    expect(rolls[0]?.breakdown).toBe("4d6kh3 [6, 6, 6, (1)] = 18");
  });
});

describe("applyBackgroundIncreases", () => {
  it("applies +2 and +1 to two of the background's abilities", () => {
    expect(applyBackgroundIncreases(base, acolyte(), { wis: 2, cha: 1 })).toMatchObject({ wis: 17, cha: 14 });
  });

  it("applies +1 to all three", () => {
    expect(applyBackgroundIncreases(base, acolyte(), { int: 1, wis: 1, cha: 1 })).toMatchObject({
      int: 9,
      wis: 16,
      cha: 14,
    });
  });

  it("refuses other abilities, other patterns and scores above 20", () => {
    expect(() => applyBackgroundIncreases(base, acolyte(), { str: 2, wis: 1 })).toThrow(/Acolyte increases only/);
    expect(() => applyBackgroundIncreases(base, acolyte(), { wis: 2, cha: 2 })).toThrow(RuleError);
    expect(() => applyBackgroundIncreases(base, acolyte(), { wis: 1 })).toThrow(RuleError);
    expect(() => applyBackgroundIncreases({ ...base, wis: 19 }, acolyte(), { wis: 2, cha: 1 })).toThrow(/above 20/);
  });
});

describe("validateClassSkills", () => {
  it("accepts the right number of skills from the class list", () => {
    expect(validateClassSkills(classData("Fighter"), ["athletics", "perception"])).toEqual(["athletics", "perception"]);
  });

  it("lets a Bard choose any three skills", () => {
    expect(validateClassSkills(classData("Bard"), ["arcana", "stealth", "medicine"])).toHaveLength(3);
  });

  it("refuses the wrong number or a skill outside the list", () => {
    expect(() => validateClassSkills(classData("Fighter"), ["athletics"])).toThrow(/chooses 2/);
    expect(() => validateClassSkills(classData("Fighter"), ["athletics", "arcana"])).toThrow(/Arcana/);
  });
});

describe("equipmentOption", () => {
  it("finds a lettered option", () => {
    expect(equipmentOption(classData("Fighter").startingEquipment, "c", "Fighter")).toEqual({
      option: "C",
      items: [],
      gp: 155,
    });
  });

  it("refuses a missing option", () => {
    expect(() => equipmentOption(classData("Wizard").startingEquipment, "C", "Wizard")).toThrow(RuleError);
  });
});

describe("newCharacter with creation choices", () => {
  it("applies increases, skills, languages and Starting Equipment", () => {
    const sheet = newCharacter(
      {
        name: "Tor",
        classes: [{ name: "Cleric", level: 1 }],
        abilities: base,
        background: "Acolyte",
        backgroundIncreases: { wis: 2, cha: 1 },
        species: "Dwarf",
        classSkills: ["medicine", "persuasion"],
        languages: ["Dwarvish", "Draconic"],
        startingEquipment: { class: "A", background: "B" },
        alignment: "Lawful Good",
      },
      "tor",
      "now",
    );
    expect(sheet.abilities).toMatchObject({ wis: 17, cha: 14 });
    expect(sheet.skills).toEqual(["medicine", "persuasion", "insight", "religion"]);
    expect(sheet.languages).toEqual(["Common", "Dwarvish", "Draconic"]);
    expect(sheet.equipment).toEqual(["Chain Shirt", "Shield", "Mace", "Holy Symbol", "Priest's Pack"]);
    expect(sheet.coins.gp).toBe(57);
    expect(sheet).toMatchObject({ size: "Medium", alignment: "Lawful Good" });
    expect(sheet.hp.max).toBe(11);
  });

  it("checks the size against the species", () => {
    expect(() =>
      newCharacter(
        { name: "X", classes: [{ name: "Fighter", level: 1 }], abilities: base, species: "Dwarf", size: "Small" },
        "x",
        "now",
      ),
    ).toThrow(/Dwarf is Medium/);
  });

  it("needs SRD data for the choices it checks", () => {
    const custom = { name: "X", classes: [{ name: "Artificer", level: 1, hitDie: 8 as const }], abilities: base, hpMax: 9 };
    expect(() => newCharacter({ ...custom, classSkills: ["arcana", "history"] }, "x", "now")).toThrow(RuleError);
    expect(() => newCharacter({ ...custom, backgroundIncreases: { int: 2, wis: 1 } }, "x", "now")).toThrow(RuleError);
  });
});
