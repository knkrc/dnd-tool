// SRD 5.2.1 "Equipment": Armor table and Weapons table.

export type ArmorCategory = "light" | "medium" | "heavy";

export interface ArmorData {
  name: string;
  category: ArmorCategory;
  baseAc: number;
  /** Most Dexterity modifier that counts: null for all of it, 0 for none. */
  dexCap: number | null;
  strength: number | null;
  stealthDisadvantage: boolean;
}

const armor = (
  name: string,
  category: ArmorCategory,
  baseAc: number,
  stealthDisadvantage = false,
  strength: number | null = null,
): ArmorData => ({
  name,
  category,
  baseAc,
  dexCap: category === "light" ? null : category === "medium" ? 2 : 0,
  strength,
  stealthDisadvantage,
});

export const ARMOR: readonly ArmorData[] = [
  armor("Padded Armor", "light", 11, true),
  armor("Leather Armor", "light", 11),
  armor("Studded Leather Armor", "light", 12),
  armor("Hide Armor", "medium", 12),
  armor("Chain Shirt", "medium", 13),
  armor("Scale Mail", "medium", 14, true),
  armor("Breastplate", "medium", 14),
  armor("Half Plate Armor", "medium", 15, true),
  armor("Ring Mail", "heavy", 14, true),
  armor("Chain Mail", "heavy", 16, true, 13),
  armor("Splint Armor", "heavy", 17, true, 15),
  armor("Plate Armor", "heavy", 18, true, 15),
];

/** "Shield: +2" */
export const SHIELD_BONUS = 2;

export type WeaponProperty =
  | "Ammunition"
  | "Finesse"
  | "Heavy"
  | "Light"
  | "Loading"
  | "Reach"
  | "Thrown"
  | "Two-Handed"
  | "Versatile";

export interface WeaponData {
  name: string;
  category: "simple" | "martial";
  kind: "melee" | "ranged";
  /** Damage dice such as "1d8", or a flat number such as "1". */
  damage: string;
  damageType: "Bludgeoning" | "Piercing" | "Slashing";
  properties: readonly WeaponProperty[];
  /** Damage with two hands, for Versatile weapons. */
  versatile: string | null;
  /** Normal and long range in feet, for Thrown and Ammunition weapons. */
  range: readonly [number, number] | null;
  mastery: string;
}

type WeaponRow = [string, string, WeaponData["damageType"], WeaponProperty[], string, string | null, [number, number] | null];

function weapons(category: WeaponData["category"], kind: WeaponData["kind"], rows: WeaponRow[]): WeaponData[] {
  return rows.map(([name, damage, damageType, properties, mastery, versatile, range]) => ({
    name,
    category,
    kind,
    damage,
    damageType,
    properties,
    versatile,
    range,
    mastery,
  }));
}

export const WEAPONS: readonly WeaponData[] = [
  ...weapons("simple", "melee", [
    ["Club", "1d4", "Bludgeoning", ["Light"], "Slow", null, null],
    ["Dagger", "1d4", "Piercing", ["Finesse", "Light", "Thrown"], "Nick", null, [20, 60]],
    ["Greatclub", "1d8", "Bludgeoning", ["Two-Handed"], "Push", null, null],
    ["Handaxe", "1d6", "Slashing", ["Light", "Thrown"], "Vex", null, [20, 60]],
    ["Javelin", "1d6", "Piercing", ["Thrown"], "Slow", null, [30, 120]],
    ["Light Hammer", "1d4", "Bludgeoning", ["Light", "Thrown"], "Nick", null, [20, 60]],
    ["Mace", "1d6", "Bludgeoning", [], "Sap", null, null],
    ["Quarterstaff", "1d6", "Bludgeoning", ["Versatile"], "Topple", "1d8", null],
    ["Sickle", "1d4", "Slashing", ["Light"], "Nick", null, null],
    ["Spear", "1d6", "Piercing", ["Thrown", "Versatile"], "Sap", "1d8", [20, 60]],
  ]),
  ...weapons("simple", "ranged", [
    ["Dart", "1d4", "Piercing", ["Finesse", "Thrown"], "Vex", null, [20, 60]],
    ["Light Crossbow", "1d8", "Piercing", ["Ammunition", "Loading", "Two-Handed"], "Slow", null, [80, 320]],
    ["Shortbow", "1d6", "Piercing", ["Ammunition", "Two-Handed"], "Vex", null, [80, 320]],
    ["Sling", "1d4", "Bludgeoning", ["Ammunition"], "Slow", null, [30, 120]],
  ]),
  ...weapons("martial", "melee", [
    ["Battleaxe", "1d8", "Slashing", ["Versatile"], "Topple", "1d10", null],
    ["Flail", "1d8", "Bludgeoning", [], "Sap", null, null],
    ["Glaive", "1d10", "Slashing", ["Heavy", "Reach", "Two-Handed"], "Graze", null, null],
    ["Greataxe", "1d12", "Slashing", ["Heavy", "Two-Handed"], "Cleave", null, null],
    ["Greatsword", "2d6", "Slashing", ["Heavy", "Two-Handed"], "Graze", null, null],
    ["Halberd", "1d10", "Slashing", ["Heavy", "Reach", "Two-Handed"], "Cleave", null, null],
    ["Lance", "1d10", "Piercing", ["Heavy", "Reach", "Two-Handed"], "Topple", null, null],
    ["Longsword", "1d8", "Slashing", ["Versatile"], "Sap", "1d10", null],
    ["Maul", "2d6", "Bludgeoning", ["Heavy", "Two-Handed"], "Topple", null, null],
    ["Morningstar", "1d8", "Piercing", [], "Sap", null, null],
    ["Pike", "1d10", "Piercing", ["Heavy", "Reach", "Two-Handed"], "Push", null, null],
    ["Rapier", "1d8", "Piercing", ["Finesse"], "Vex", null, null],
    ["Scimitar", "1d6", "Slashing", ["Finesse", "Light"], "Nick", null, null],
    ["Shortsword", "1d6", "Piercing", ["Finesse", "Light"], "Vex", null, null],
    ["Trident", "1d8", "Piercing", ["Thrown", "Versatile"], "Topple", "1d10", [20, 60]],
    ["Warhammer", "1d8", "Bludgeoning", ["Versatile"], "Push", "1d10", null],
    ["War Pick", "1d8", "Piercing", ["Versatile"], "Sap", "1d10", null],
    ["Whip", "1d4", "Slashing", ["Finesse", "Reach"], "Slow", null, null],
  ]),
  ...weapons("martial", "ranged", [
    ["Blowgun", "1", "Piercing", ["Ammunition", "Loading"], "Vex", null, [25, 100]],
    ["Hand Crossbow", "1d6", "Piercing", ["Ammunition", "Light", "Loading"], "Vex", null, [30, 120]],
    ["Heavy Crossbow", "1d10", "Piercing", ["Ammunition", "Heavy", "Loading", "Two-Handed"], "Push", null, [100, 400]],
    ["Longbow", "1d8", "Piercing", ["Ammunition", "Heavy", "Two-Handed"], "Slow", null, [150, 600]],
    ["Musket", "1d12", "Piercing", ["Ammunition", "Loading", "Two-Handed"], "Slow", null, [40, 120]],
    ["Pistol", "1d10", "Piercing", ["Ammunition", "Loading"], "Vex", null, [30, 90]],
  ]),
];

function byName<T extends { name: string }>(entries: readonly T[], name: string): T | undefined {
  const key = name.trim().toLowerCase();
  return entries.find((entry) => entry.name.toLowerCase() === key);
}

export function findArmor(name: string): ArmorData | undefined {
  return byName(ARMOR, name);
}

export function findWeapon(name: string): WeaponData | undefined {
  return byName(WEAPONS, name);
}
