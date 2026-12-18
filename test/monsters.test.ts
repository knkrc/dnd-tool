import { describe, expect, it } from "vitest";
import { conditionStillImposed, passTurnBoundaries, startCombat, type Combat } from "../src/combat/combat.js";
import { MONSTERS, findMonster } from "../src/data/monsters.js";
import { abilityModifier } from "../src/rules/abilities.js";
import { RuleError } from "../src/rules/errors.js";
import { monsterAttack } from "../src/rules/monster-attack.js";
import { sequence } from "./helpers.js";

const monster = (name: string) => {
  const data = findMonster(name);
  if (data === undefined) throw new Error(`${name} missing`);
  return data;
};

/** Average of a Hit Point expression such as "3d6-3", rounded down as stat blocks do. */
function averageHp(expression: string): number {
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expression);
  if (match === null) throw new Error(expression);
  return Math.floor((Number(match[1]) * (Number(match[2]) + 1)) / 2) + Number(match[3] ?? 0);
}

describe("SRD stat blocks", () => {
  it.each(MONSTERS.map((data) => [data.name, data] as const))("%s: Hit Points match their dice", (_, data) => {
    expect(averageHp(data.hpDice)).toBe(data.hp);
  });

  it.each(MONSTERS.map((data) => [data.name, data] as const))("%s: saves start from the ability modifiers", (_, data) => {
    for (const [ability, score] of Object.entries(data.abilities)) {
      expect(data.saves[ability as keyof typeof data.saves]).toBeGreaterThanOrEqual(abilityModifier(score));
    }
  });

  it("matches the Goblin Warrior and Ogre stat blocks", () => {
    expect(monster("goblin warrior")).toMatchObject({ ac: 15, initiative: 2, hp: 10, cr: "1/4", xp: 50 });
    expect(monster("Ogre").attacks[0]).toMatchObject({ name: "Greatclub", toHit: 6, dice: "2d8", bonus: 4 });
    expect(monster("Zombie").saves.wis).toBe(0);
    expect(monster("Skeleton").vulnerabilities).toBe("Bludgeoning");
  });
});

describe("monsterAttack", () => {
  it("hits when the roll plus the bonus reaches the AC", () => {
    const result = monsterAttack(monster("Wolf"), "Bite", { targetAc: 14 }, sequence(10, 3));
    expect(result.roll.breakdown).toBe("1d20 [10] + 4 = 14");
    expect(result).toMatchObject({ hit: true, damageTotal: 5 });
    expect(result.effect).toBe("If the target is a Medium or smaller creature, it has the Prone condition.");
  });

  it("rolls every damage die twice on a Critical Hit, extra damage included", () => {
    const result = monsterAttack(monster("Ghoul"), "Bite", { targetAc: 30 }, sequence(20, 1, 2, 3, 4));
    expect(result.critical).toBe(true);
    expect(result.damage.map((part) => part.roll.expression)).toEqual(["2d6+2", "2d6"]);
    expect(result.damage.map((part) => part.damageType)).toEqual(["Piercing", "Necrotic"]);
    expect(result.damageTotal).toBe(12);
  });

  it("adds the goblin's extra die only with Advantage", () => {
    const withAdvantage = monsterAttack(monster("Goblin Warrior"), "Scimitar", { advantage: true }, sequence(3, 15, 4, 2));
    expect(withAdvantage.damage).toHaveLength(2);
    const cancelled = monsterAttack(
      monster("Goblin Warrior"),
      "Scimitar",
      { advantage: true, disadvantage: true },
      sequence(15, 4),
    );
    expect(cancelled.damage).toHaveLength(1);
  });

  it("misses on a natural 1 and has Disadvantage while Poisoned", () => {
    expect(monsterAttack(monster("Ogre"), "Greatclub", { targetAc: 5 }, sequence(1)).hit).toBe(false);
    expect(monsterAttack(monster("Ogre"), "Greatclub", { poisoned: true }, sequence(12, 6, 1, 1)).roll.mode).toBe(
      "disadvantage",
    );
  });

  it("names the attacks a monster has", () => {
    expect(() => monsterAttack(monster("Wolf"), "Claw", {}, sequence())).toThrow(RuleError);
  });
});

describe("timed conditions", () => {
  const base: Combat = startCombat([], [{ name: "Goblin", count: 2, ac: 15, hpMax: 7 }], [], sequence(10), "now").combat;
  const withEffect = (ends: "start" | "end", turns: number): Combat => ({
    ...base,
    effects: [{ id: "e1", target: "goblin-2", condition: "prone", ends, of: "goblin-2", turns }],
  });

  it("ends at the end of the named combatant's turn", () => {
    expect(passTurnBoundaries(withEffect("end", 1), "goblin-1", "goblin-2").expired).toHaveLength(0);
    const after = passTurnBoundaries(withEffect("end", 1), "goblin-2", "goblin-1");
    expect(after.expired.map((effect) => effect.id)).toEqual(["e1"]);
    expect(after.combat.effects).toEqual([]);
  });

  it("ends at the start of a turn and counts several turns", () => {
    const once = passTurnBoundaries(withEffect("start", 2), "goblin-1", "goblin-2");
    expect(once.expired).toHaveLength(0);
    expect(once.combat.effects[0]?.turns).toBe(1);
    expect(passTurnBoundaries(once.combat, "goblin-1", "goblin-2").expired).toHaveLength(1);
  });

  it("knows when another effect still imposes the condition", () => {
    expect(conditionStillImposed(withEffect("end", 1), { target: "goblin-2", condition: "prone" })).toBe(true);
    expect(conditionStillImposed(base, { target: "goblin-2", condition: "prone" })).toBe(false);
  });
});
