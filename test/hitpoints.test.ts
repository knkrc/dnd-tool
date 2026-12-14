import { describe, expect, it } from "vitest";
import { viewCharacter } from "../src/rules/character.js";
import { RuleError } from "../src/rules/errors.js";
import {
  applyDamage,
  deathSavingThrow,
  gainTemporaryHitPoints,
  heal,
  stabilize,
} from "../src/rules/hitpoints.js";
import { dying, makeCharacter, sequence, withHp } from "./helpers.js";

describe("applyDamage", () => {
  it("takes temporary Hit Points first (SRD: 5 temporary, 7 damage, lose 2 HP)", () => {
    const { character } = applyDamage(withHp(makeCharacter(), 28, 5), 7);
    expect(character.hp).toMatchObject({ current: 26, temp: 0 });
  });

  it("applies Resistance before Vulnerability (SRD: 23 becomes 11, then 22)", () => {
    const { character, events } = applyDamage(makeCharacter(), 23, {
      resistance: true,
      vulnerability: true,
    });
    expect(character.hp.current).toBe(6);
    expect(events).toContain("Resistance halves 23 damage to 11.");
    expect(events).toContain("Vulnerability doubles 11 damage to 22.");
  });

  it("ignores damage the character is immune to", () => {
    expect(applyDamage(makeCharacter(), 40, { immunity: true }).character.hp.current).toBe(28);
  });

  it("announces Bloodied when Hit Points fall to half", () => {
    const { events } = applyDamage(withHp(makeCharacter(), 20), 6);
    expect(events.some((event) => event.includes("Bloodied"))).toBe(true);
  });

  it("drops to 0 HP and falls Unconscious", () => {
    const { character } = applyDamage(withHp(makeCharacter(), 5), 10);
    expect(character.hp.current).toBe(0);
    expect(character.conditions).toContain("unconscious");
    expect(character.dead).toBe(false);
    expect(viewCharacter(character).dying).toBe(true);
  });

  it("kills outright with massive damage (SRD: maximum 12, at 6 HP, 18 damage)", () => {
    const { character } = applyDamage(withHp(makeCharacter({ hpMax: 12 }), 6), 18);
    expect(character.dead).toBe(true);
  });

  it("adds a Death Saving Throw failure for damage at 0 HP, two for a Critical Hit", () => {
    const once = applyDamage(dying(), 3).character;
    expect(once.deathSaves.failures).toBe(1);
    const twice = applyDamage(once, 3, { critical: true }).character;
    expect(twice.deathSaves.failures).toBe(3);
    expect(twice.dead).toBe(true);
  });

  it("kills a character at 0 HP when the damage reaches the Hit Point maximum", () => {
    expect(applyDamage(dying(), 28).character.dead).toBe(true);
  });

  it("ends Stable when a Stable character takes damage", () => {
    const stable = stabilize(dying()).character;
    const { character } = applyDamage(stable, 2);
    expect(character.stable).toBe(false);
    expect(character.deathSaves.failures).toBe(1);
  });

  it("refuses to damage the dead", () => {
    const dead = { ...dying(), dead: true };
    expect(() => applyDamage(dead, 1)).toThrow(RuleError);
  });
});

describe("heal", () => {
  it("never goes above the maximum (SRD: 14 of 20 HP, 8 healing, regain 6)", () => {
    const { character, events } = heal(withHp(makeCharacter({ hpMax: 20 }), 14), 8);
    expect(character.hp.current).toBe(20);
    expect(events[0]).toContain("Regains 6");
    expect(events).toContain("2 healing is lost above the Hit Point maximum.");
  });

  it("wakes a character at 0 HP and resets Death Saving Throws", () => {
    const hurt = { ...dying(), deathSaves: { successes: 1, failures: 2 } };
    const { character } = heal(hurt, 4);
    expect(character.hp.current).toBe(4);
    expect(character.conditions).not.toContain("unconscious");
    expect(character.deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it("cannot heal the dead", () => {
    expect(() => heal({ ...dying(), dead: true }, 5)).toThrow(RuleError);
  });
});

describe("gainTemporaryHitPoints", () => {
  it("doesn't stack (SRD: 12 when you have 10 gives 12, not 22)", () => {
    expect(gainTemporaryHitPoints(withHp(makeCharacter(), 28, 10), 12).character.hp.temp).toBe(12);
    expect(gainTemporaryHitPoints(withHp(makeCharacter(), 28, 12), 10).character.hp.temp).toBe(12);
  });

  it("takes a lower value only when asked to replace", () => {
    expect(gainTemporaryHitPoints(withHp(makeCharacter(), 28, 12), 10, true).character.hp.temp).toBe(10);
  });

  it("doesn't restore consciousness at 0 HP", () => {
    const { character } = gainTemporaryHitPoints(dying(), 5);
    expect(character.hp).toMatchObject({ current: 0, temp: 5 });
    expect(character.conditions).toContain("unconscious");
  });
});

describe("deathSavingThrow", () => {
  it("succeeds on 10 or higher and fails below", () => {
    expect(deathSavingThrow(dying(), sequence(10)).character.deathSaves).toEqual({ successes: 1, failures: 0 });
    expect(deathSavingThrow(dying(), sequence(9)).character.deathSaves).toEqual({ successes: 0, failures: 1 });
  });

  it("counts a natural 1 as two failures", () => {
    expect(deathSavingThrow(dying(), sequence(1)).character.deathSaves.failures).toBe(2);
  });

  it("restores 1 Hit Point on a natural 20", () => {
    const { character, roll } = deathSavingThrow(dying(), sequence(20));
    expect(roll).toBe(20);
    expect(character.hp.current).toBe(1);
    expect(character.conditions).not.toContain("unconscious");
  });

  it("makes the character Stable on the third success", () => {
    const close = { ...dying(), deathSaves: { successes: 2, failures: 2 } };
    const { character } = deathSavingThrow(close, sequence(15));
    expect(character.stable).toBe(true);
    expect(character.deathSaves).toEqual({ successes: 0, failures: 0 });
    expect(character.conditions).toContain("unconscious");
  });

  it("kills on the third failure", () => {
    const close = { ...dying(), deathSaves: { successes: 2, failures: 2 } };
    expect(deathSavingThrow(close, sequence(4)).character.dead).toBe(true);
  });

  it("is only made at 0 HP and not while Stable", () => {
    expect(() => deathSavingThrow(makeCharacter(), sequence(10))).toThrow(RuleError);
    expect(() => deathSavingThrow(stabilize(dying()).character, sequence(10))).toThrow(RuleError);
  });
});

describe("stabilize", () => {
  it("stops Death Saving Throws at 0 HP", () => {
    const hurt = { ...dying(), deathSaves: { successes: 1, failures: 1 } };
    const { character } = stabilize(hurt);
    expect(character.stable).toBe(true);
    expect(character.deathSaves).toEqual({ successes: 0, failures: 0 });
    expect(viewCharacter(character).dying).toBe(false);
  });

  it("needs a character at 0 HP", () => {
    expect(() => stabilize(makeCharacter())).toThrow(RuleError);
  });
});
