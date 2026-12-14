import { describe, expect, it } from "vitest";
import { ID_PATTERN, slugify } from "../src/campaign/slug.js";
import { abilityModifier } from "../src/rules/abilities.js";
import { levelForXp, proficiencyBonus } from "../src/rules/advancement.js";
import { viewCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import { makeCharacter, withHp } from "./helpers.js";

describe("abilityModifier (SRD Ability Scores and Modifiers table)", () => {
  it.each([
    [1, -5],
    [3, -4],
    [4, -3],
    [5, -3],
    [8, -1],
    [9, -1],
    [10, 0],
    [11, 0],
    [12, 1],
    [13, 1],
    [18, 4],
    [19, 4],
    [20, 5],
    [30, 10],
  ])("score %i gives %i", (score, modifier) => {
    expect(abilityModifier(score)).toBe(modifier);
  });
});

describe("Character Advancement table", () => {
  it.each([
    [1, 2],
    [4, 2],
    [5, 3],
    [8, 3],
    [9, 4],
    [12, 4],
    [13, 5],
    [16, 5],
    [17, 6],
    [20, 6],
  ])("level %i has Proficiency Bonus +%i", (level, bonus) => {
    expect(proficiencyBonus(level)).toBe(bonus);
  });

  it("rejects levels outside 1 to 20", () => {
    expect(() => proficiencyBonus(0)).toThrow(RangeError);
    expect(() => proficiencyBonus(21)).toThrow(RangeError);
  });

  it.each([
    [0, 1],
    [299, 1],
    [300, 2],
    [899, 2],
    [900, 3],
    [6_500, 5],
    [354_999, 19],
    [355_000, 20],
    [1_000_000, 20],
  ])("%i XP reaches level %i", (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });
});

describe("viewCharacter", () => {
  it("derives level, modifiers, Proficiency Bonus and Hit Point Dice", () => {
    const view = viewCharacter(
      makeCharacter({
        classes: [
          { name: "Fighter", level: 3, hitDie: 10 },
          { name: "Wizard", level: 2, hitDie: 6 },
        ],
      }),
    );
    expect(view.level).toBe(5);
    expect(view.proficiencyBonus).toBe(3);
    expect(view.modifiers).toEqual({ str: 3, dex: 1, con: 2, int: 0, wis: 1, cha: -1 });
    expect(view.hitDice).toEqual([
      { die: 6, total: 2, spent: 0, remaining: 2 },
      { die: 10, total: 3, spent: 0, remaining: 3 },
    ]);
  });

  it("marks Bloodied at half Hit Points or fewer", () => {
    expect(viewCharacter(withHp(makeCharacter(), 15)).bloodied).toBe(false);
    expect(viewCharacter(withHp(makeCharacter(), 14)).bloodied).toBe(true);
  });

  it("refuses a total level above 20", () => {
    expect(() =>
      makeCharacter({
        classes: [
          { name: "Fighter", level: 15, hitDie: 10 },
          { name: "Rogue", level: 6, hitDie: 8 },
        ],
      }),
    ).toThrow(RuleError);
  });
});

describe("slugify", () => {
  it.each([
    ["Kayıp Madenin Şarkısı", "kayip-madenin-sarkisi"],
    ["İstanbul Gölgeleri", "istanbul-golgeleri"],
    ["Çağ Ötesi", "cag-otesi"],
    ["  Lost Mine!! ", "lost-mine"],
    ["???", "untitled"],
  ])("turns %j into %j", (name, slug) => {
    expect(slugify(name)).toBe(slug);
    expect(ID_PATTERN.test(slug)).toBe(true);
  });

  it("keeps ids short enough for a numeric suffix", () => {
    expect(slugify("a".repeat(100))).toHaveLength(48);
  });
});
