import { findClass } from "../data/classes.js";

interface ClassLevel {
  name: string;
  level: number;
}

/**
 * SRD 5.2.1 "Character Creation", Multiclass Spellcaster table: slots per spell level
 * (index 0 is level 1) for spellcasting levels 1 to 20. Single-class Paladin and Ranger
 * tables equal this table at half their level, rounded up.
 */
export const SPELL_SLOTS_BY_CASTER_LEVEL: ReadonlyArray<readonly number[]> = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** SRD 5.2.1 Warlock Features table: Pact Magic slots and their level by Warlock level. */
export const PACT_MAGIC_TABLE: ReadonlyArray<{ slots: number; slotLevel: number }> = [
  { slots: 1, slotLevel: 1 },
  { slots: 2, slotLevel: 1 },
  { slots: 2, slotLevel: 2 },
  { slots: 2, slotLevel: 2 },
  { slots: 2, slotLevel: 3 },
  { slots: 2, slotLevel: 3 },
  { slots: 2, slotLevel: 4 },
  { slots: 2, slotLevel: 4 },
  { slots: 2, slotLevel: 5 },
  { slots: 2, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
];

/**
 * Multiclassing, Spell Slots: all levels in Bard, Cleric, Druid, Sorcerer and Wizard,
 * plus half the levels in Paladin and Ranger, rounded up. Warlock levels don't count.
 */
export function spellcastingLevel(classes: readonly ClassLevel[]): number {
  let full = 0;
  let half = 0;
  for (const entry of classes) {
    const kind = findClass(entry.name)?.spellcasting?.kind;
    if (kind === "full") full += entry.level;
    if (kind === "half") half += entry.level;
  }
  return full + Math.ceil(half / 2);
}

/** Maximum spell slots per spell level; index 0 is level 1. Empty for non-casters. */
export function spellSlotMaxima(classes: readonly ClassLevel[]): number[] {
  const level = Math.min(spellcastingLevel(classes), SPELL_SLOTS_BY_CASTER_LEVEL.length);
  return level === 0 ? [] : [...(SPELL_SLOTS_BY_CASTER_LEVEL[level - 1] ?? [])];
}

/** Pact Magic slots from Warlock levels, if any. */
export function pactMagicSlots(
  classes: readonly ClassLevel[],
): { slots: number; slotLevel: number } | undefined {
  const warlockLevels = classes
    .filter((entry) => findClass(entry.name)?.spellcasting?.kind === "pact")
    .reduce((sum, entry) => sum + entry.level, 0);
  if (warlockLevels === 0) return undefined;
  return PACT_MAGIC_TABLE[Math.min(warlockLevels, PACT_MAGIC_TABLE.length) - 1];
}
