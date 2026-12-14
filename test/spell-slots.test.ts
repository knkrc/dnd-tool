import { describe, expect, it } from "vitest";
import { newCharacter, viewCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import { longRest, shortRest } from "../src/rules/rest.js";
import { changeSpellSlot } from "../src/rules/spell-slots.js";
import { sequence, withHp } from "./helpers.js";

const scores = { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 16 };
const wizard = () =>
  newCharacter({ name: "Mira", classes: [{ name: "Wizard", level: 3 }], abilities: scores }, "mira", "now");
const warlock = () =>
  newCharacter({ name: "Vex", classes: [{ name: "Warlock", level: 3 }], abilities: scores }, "vex", "now");

describe("changeSpellSlot", () => {
  it("expends and regains slots of one level", () => {
    const spent = changeSpellSlot(wizard(), "expend", 2).character;
    expect(viewCharacter(spent).spellcasting.slots[1]).toEqual({ level: 2, max: 2, used: 1, remaining: 1 });
    const back = changeSpellSlot(spent, "regain", 2).character;
    expect(viewCharacter(back).spellcasting.slots[1]?.used).toBe(0);
  });

  it("refuses slots that are used up or don't exist", () => {
    let sheet = wizard();
    sheet = changeSpellSlot(sheet, "expend", 2).character;
    sheet = changeSpellSlot(sheet, "expend", 2).character;
    expect(() => changeSpellSlot(sheet, "expend", 2)).toThrow(RuleError);
    expect(() => changeSpellSlot(wizard(), "expend", 3)).toThrow(RuleError);
    expect(() => changeSpellSlot(wizard(), "regain", 1)).toThrow(RuleError);
  });

  it("tracks Warlock Pact Magic slots separately", () => {
    const spent = changeSpellSlot(warlock(), "expend", 0, true);
    expect(spent.events).toEqual(["Expends a level 2 Pact Magic slot (1 of 2 left)."]);
    expect(viewCharacter(spent.character).spellcasting.pactMagic).toEqual({
      slotLevel: 2,
      max: 2,
      used: 1,
      remaining: 1,
    });
    expect(() => changeSpellSlot(warlock(), "expend", 1)).toThrow(/Pact Magic/);
  });
});

describe("rests restore spell slots", () => {
  it("restores Pact Magic slots on a Short Rest", () => {
    const spent = changeSpellSlot(warlock(), "expend", 0, true).character;
    expect(shortRest(spent, 0, sequence()).character.pactSlotsUsed).toBe(0);
  });

  it("keeps other spell slots spent through a Short Rest", () => {
    const spent = changeSpellSlot(wizard(), "expend", 1).character;
    expect(shortRest(withHp(spent, 5), 0, sequence()).character.spellSlotsUsed[0]).toBe(1);
  });

  it("restores all spell slots on a Long Rest", () => {
    const spent = changeSpellSlot(wizard(), "expend", 1).character;
    const { character, events } = longRest(spent);
    expect(character.spellSlotsUsed).toEqual([]);
    expect(events).toContain("Regains 1 expended spell slot.");
  });
});
