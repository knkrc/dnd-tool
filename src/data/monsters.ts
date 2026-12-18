// SRD 5.2.1 "Monsters" and "Animals": a starter set of stat blocks for low-level play.
// Trait and effect text is copied from the SRD (CC-BY-4.0; see docs/srd.md).
import type { Ability } from "../rules/abilities.js";

export interface MonsterAttack {
  name: string;
  kind: "melee" | "ranged" | "melee or ranged";
  toHit: number;
  reach: number | null;
  range: readonly [number, number] | null;
  /** Damage dice and flat bonus; a Critical Hit doubles only the dice. */
  dice: string;
  bonus: number;
  damageType: string;
  /** Extra damage dealt on every hit. */
  extra: { dice: string; damageType: string } | null;
  /** Extra damage dealt when the attack roll had Advantage. */
  extraWithAdvantage: { dice: string; damageType: string } | null;
  /** The rest of the hit text, for effects the DM applies. */
  effect: string | null;
}

export interface MonsterData {
  name: string;
  sizeAndType: string;
  alignment: string;
  ac: number;
  initiative: number;
  hp: number;
  hpDice: string;
  speed: string;
  abilities: Record<Ability, number>;
  saves: Record<Ability, number>;
  skills: string | null;
  vulnerabilities: string | null;
  immunities: string | null;
  gear: string | null;
  senses: string;
  languages: string;
  cr: string;
  xp: number;
  pb: number;
  traits: readonly { name: string; text: string }[];
  multiattack: string | null;
  attacks: readonly MonsterAttack[];
  bonusActions: readonly { name: string; text: string }[];
}

type Scores = [number, number, number, number, number, number];

function scores([str, dex, con, int, wis, cha]: Scores): Record<Ability, number> {
  return { str, dex, con, int, wis, cha };
}

function attack(
  name: string,
  kind: MonsterAttack["kind"],
  toHit: number,
  where: { reach?: number; range?: [number, number] },
  dice: string,
  bonus: number,
  damageType: string,
  more: Partial<Pick<MonsterAttack, "extra" | "extraWithAdvantage" | "effect">> = {},
): MonsterAttack {
  return {
    name,
    kind,
    toHit,
    reach: where.reach ?? null,
    range: where.range ?? null,
    dice,
    bonus,
    damageType,
    extra: more.extra ?? null,
    extraWithAdvantage: more.extraWithAdvantage ?? null,
    effect: more.effect ?? null,
  };
}

const PACK_TACTICS = (who: string) => ({
  name: "Pack Tactics",
  text: `The ${who} has Advantage on an attack roll against a creature if at least one of the ${who}'s allies is within 5 feet of the creature and the ally doesn't have the Incapacitated condition.`,
});

export const MONSTERS: readonly MonsterData[] = [
  {
    name: "Ghoul",
    sizeAndType: "Medium Undead",
    alignment: "Chaotic Evil",
    ac: 12,
    initiative: 2,
    hp: 22,
    hpDice: "5d8",
    speed: "30 ft.",
    abilities: scores([13, 15, 10, 7, 10, 6]),
    saves: scores([1, 2, 0, -2, 0, -2]),
    skills: null,
    vulnerabilities: null,
    immunities: "Poison; Charmed, Exhaustion, Poisoned",
    gear: null,
    senses: "Darkvision 60 ft.; Passive Perception 10",
    languages: "Common",
    cr: "1",
    xp: 200,
    pb: 2,
    traits: [],
    multiattack: "The ghoul makes two Bite attacks.",
    attacks: [
      attack("Bite", "melee", 4, { reach: 5 }, "1d6", 2, "Piercing", {
        extra: { dice: "1d6", damageType: "Necrotic" },
      }),
      attack("Claw", "melee", 4, { reach: 5 }, "1d4", 2, "Slashing", {
        effect:
          "If the target is a creature that isn't an Undead or elf, it is subjected to the following effect. Constitution Saving Throw: DC 10. Failure: The target has the Paralyzed condition until the end of its next turn.",
      }),
    ],
    bonusActions: [],
  },
  {
    name: "Gnoll Warrior",
    sizeAndType: "Medium Fiend",
    alignment: "Chaotic Evil",
    ac: 15,
    initiative: 1,
    hp: 27,
    hpDice: "6d8",
    speed: "30 ft.",
    abilities: scores([14, 12, 11, 6, 10, 7]),
    saves: scores([2, 1, 0, -2, 0, -2]),
    skills: null,
    vulnerabilities: null,
    immunities: null,
    gear: null,
    senses: "Darkvision 60 ft.; Passive Perception 10",
    languages: "Gnoll",
    cr: "1/2",
    xp: 100,
    pb: 2,
    traits: [],
    multiattack: null,
    attacks: [
      attack("Rend", "melee", 4, { reach: 5 }, "1d6", 2, "Piercing"),
      attack("Bone Bow", "ranged", 3, { range: [150, 600] }, "1d10", 1, "Piercing"),
    ],
    bonusActions: [
      {
        name: "Rampage (1/Day)",
        text: "Immediately after dealing damage to a creature that is already Bloodied, the gnoll moves up to half its Speed, and it makes one Rend attack.",
      },
    ],
  },
  {
    name: "Goblin Warrior",
    sizeAndType: "Small Fey (Goblinoid)",
    alignment: "Chaotic Neutral",
    ac: 15,
    initiative: 2,
    hp: 10,
    hpDice: "3d6",
    speed: "30 ft.",
    abilities: scores([8, 15, 10, 10, 8, 8]),
    saves: scores([-1, 2, 0, 0, -1, -1]),
    skills: "Stealth +6",
    vulnerabilities: null,
    immunities: null,
    gear: "Leather Armor, Scimitar, Shield, Shortbow",
    senses: "Darkvision 60 ft.; Passive Perception 9",
    languages: "Common, Goblin",
    cr: "1/4",
    xp: 50,
    pb: 2,
    traits: [],
    multiattack: null,
    attacks: [
      attack("Scimitar", "melee", 4, { reach: 5 }, "1d6", 2, "Slashing", {
        extraWithAdvantage: { dice: "1d4", damageType: "Slashing" },
      }),
      attack("Shortbow", "ranged", 4, { range: [80, 320] }, "1d6", 2, "Piercing", {
        extraWithAdvantage: { dice: "1d4", damageType: "Piercing" },
      }),
    ],
    bonusActions: [{ name: "Nimble Escape", text: "The goblin takes the Disengage or Hide action." }],
  },
  {
    name: "Kobold Warrior",
    sizeAndType: "Small Dragon",
    alignment: "Neutral",
    ac: 14,
    initiative: 2,
    hp: 7,
    hpDice: "3d6-3",
    speed: "30 ft.",
    abilities: scores([7, 15, 9, 8, 7, 8]),
    saves: scores([-2, 2, -1, -1, -2, -1]),
    skills: null,
    vulnerabilities: null,
    immunities: null,
    gear: "Daggers (3)",
    senses: "Darkvision 60 ft.; Passive Perception 8",
    languages: "Common, Draconic",
    cr: "1/8",
    xp: 25,
    pb: 2,
    traits: [
      PACK_TACTICS("kobold"),
      {
        name: "Sunlight Sensitivity",
        text: "While in sunlight, the kobold has Disadvantage on ability checks and attack rolls.",
      },
    ],
    multiattack: null,
    attacks: [attack("Dagger", "melee or ranged", 4, { reach: 5, range: [20, 60] }, "1d4", 2, "Piercing")],
    bonusActions: [],
  },
  {
    name: "Ogre",
    sizeAndType: "Large Giant",
    alignment: "Chaotic Evil",
    ac: 11,
    initiative: -1,
    hp: 68,
    hpDice: "8d10+24",
    speed: "40 ft.",
    abilities: scores([19, 8, 16, 5, 7, 7]),
    saves: scores([4, -1, 3, -3, -2, -2]),
    skills: null,
    vulnerabilities: null,
    immunities: null,
    gear: "Greatclub, Javelins (3)",
    senses: "Darkvision 60 ft.; Passive Perception 8",
    languages: "Common, Giant",
    cr: "2",
    xp: 450,
    pb: 2,
    traits: [],
    multiattack: null,
    attacks: [
      attack("Greatclub", "melee", 6, { reach: 5 }, "2d8", 4, "Bludgeoning"),
      attack("Javelin", "melee or ranged", 6, { reach: 5, range: [30, 120] }, "2d6", 4, "Piercing"),
    ],
    bonusActions: [],
  },
  {
    name: "Skeleton",
    sizeAndType: "Medium Undead",
    alignment: "Lawful Evil",
    ac: 14,
    initiative: 3,
    hp: 13,
    hpDice: "2d8+4",
    speed: "30 ft.",
    abilities: scores([10, 16, 15, 6, 8, 5]),
    saves: scores([0, 3, 2, -2, -1, -3]),
    skills: null,
    vulnerabilities: "Bludgeoning",
    immunities: "Poison; Exhaustion, Poisoned",
    gear: "Shortbow, Shortsword",
    senses: "Darkvision 60 ft.; Passive Perception 9",
    languages: "Understands Common plus one other language but can't speak",
    cr: "1/4",
    xp: 50,
    pb: 2,
    traits: [],
    multiattack: null,
    attacks: [
      attack("Shortsword", "melee", 5, { reach: 5 }, "1d6", 3, "Piercing"),
      attack("Shortbow", "ranged", 5, { range: [80, 320] }, "1d6", 3, "Piercing"),
    ],
    bonusActions: [],
  },
  {
    name: "Warrior Infantry",
    sizeAndType: "Medium or Small Humanoid",
    alignment: "Neutral",
    ac: 13,
    initiative: 0,
    hp: 9,
    hpDice: "2d8",
    speed: "30 ft.",
    abilities: scores([13, 11, 11, 8, 11, 8]),
    saves: scores([1, 0, 0, -1, 0, -1]),
    skills: null,
    vulnerabilities: null,
    immunities: null,
    gear: "Chain Shirt, Spear",
    senses: "Passive Perception 10",
    languages: "Common",
    cr: "1/8",
    xp: 25,
    pb: 2,
    traits: [PACK_TACTICS("warrior")],
    multiattack: null,
    attacks: [attack("Spear", "melee or ranged", 3, { reach: 5, range: [20, 60] }, "1d6", 1, "Piercing")],
    bonusActions: [],
  },
  {
    name: "Wolf",
    sizeAndType: "Medium Beast",
    alignment: "Unaligned",
    ac: 12,
    initiative: 2,
    hp: 11,
    hpDice: "2d8+2",
    speed: "40 ft.",
    abilities: scores([14, 15, 12, 3, 12, 6]),
    saves: scores([2, 2, 1, -4, 1, -2]),
    skills: "Perception +5, Stealth +4",
    vulnerabilities: null,
    immunities: null,
    gear: null,
    senses: "Darkvision 60 ft.; Passive Perception 15",
    languages: "None",
    cr: "1/4",
    xp: 50,
    pb: 2,
    traits: [PACK_TACTICS("wolf")],
    multiattack: null,
    attacks: [
      attack("Bite", "melee", 4, { reach: 5 }, "1d6", 2, "Piercing", {
        effect: "If the target is a Medium or smaller creature, it has the Prone condition.",
      }),
    ],
    bonusActions: [],
  },
  {
    name: "Worg",
    sizeAndType: "Large Fey",
    alignment: "Neutral Evil",
    ac: 13,
    initiative: 1,
    hp: 26,
    hpDice: "4d10+4",
    speed: "50 ft.",
    abilities: scores([16, 13, 13, 7, 11, 8]),
    saves: scores([3, 1, 1, -2, 0, -1]),
    skills: "Perception +4",
    vulnerabilities: null,
    immunities: null,
    gear: null,
    senses: "Darkvision 60 ft.; Passive Perception 14",
    languages: "Goblin, Worg",
    cr: "1/2",
    xp: 100,
    pb: 2,
    traits: [],
    multiattack: null,
    attacks: [
      attack("Bite", "melee", 5, { reach: 5 }, "1d8", 3, "Piercing", {
        effect:
          "The next attack roll made against the target before the start of the worg's next turn has Advantage.",
      }),
    ],
    bonusActions: [],
  },
  {
    name: "Zombie",
    sizeAndType: "Medium Undead",
    alignment: "Neutral Evil",
    ac: 8,
    initiative: -2,
    hp: 15,
    hpDice: "2d8+6",
    speed: "20 ft.",
    abilities: scores([13, 6, 16, 3, 6, 5]),
    saves: scores([1, -2, 3, -4, 0, -3]),
    skills: null,
    vulnerabilities: null,
    immunities: "Poison; Exhaustion, Poisoned",
    gear: null,
    senses: "Darkvision 60 ft.; Passive Perception 8",
    languages: "Understands Common plus one other language but can't speak",
    cr: "1/4",
    xp: 50,
    pb: 2,
    traits: [
      {
        name: "Undead Fortitude",
        text: "If damage reduces the zombie to 0 Hit Points, it makes a Constitution saving throw (DC 5 plus the damage taken) unless the damage is Radiant or from a Critical Hit. On a successful save, the zombie drops to 1 Hit Point instead.",
      },
    ],
    multiattack: null,
    attacks: [attack("Slam", "melee", 3, { reach: 5 }, "1d8", 1, "Bludgeoning")],
    bonusActions: [],
  },
];

export function findMonster(name: string): MonsterData | undefined {
  const key = name.trim().toLowerCase();
  return MONSTERS.find((monster) => monster.name.toLowerCase() === key);
}
