// SRD 5.2.1, "Character Creation", Character Advancement table.
export const ADVANCEMENT: ReadonlyArray<{ level: number; xp: number; proficiencyBonus: number }> = [
  { level: 1, xp: 0, proficiencyBonus: 2 },
  { level: 2, xp: 300, proficiencyBonus: 2 },
  { level: 3, xp: 900, proficiencyBonus: 2 },
  { level: 4, xp: 2_700, proficiencyBonus: 2 },
  { level: 5, xp: 6_500, proficiencyBonus: 3 },
  { level: 6, xp: 14_000, proficiencyBonus: 3 },
  { level: 7, xp: 23_000, proficiencyBonus: 3 },
  { level: 8, xp: 34_000, proficiencyBonus: 3 },
  { level: 9, xp: 48_000, proficiencyBonus: 4 },
  { level: 10, xp: 64_000, proficiencyBonus: 4 },
  { level: 11, xp: 85_000, proficiencyBonus: 4 },
  { level: 12, xp: 100_000, proficiencyBonus: 4 },
  { level: 13, xp: 120_000, proficiencyBonus: 5 },
  { level: 14, xp: 140_000, proficiencyBonus: 5 },
  { level: 15, xp: 165_000, proficiencyBonus: 5 },
  { level: 16, xp: 195_000, proficiencyBonus: 5 },
  { level: 17, xp: 225_000, proficiencyBonus: 6 },
  { level: 18, xp: 265_000, proficiencyBonus: 6 },
  { level: 19, xp: 305_000, proficiencyBonus: 6 },
  { level: 20, xp: 355_000, proficiencyBonus: 6 },
];

export const MAX_LEVEL = 20;

export function proficiencyBonus(level: number): number {
  const row = ADVANCEMENT[level - 1];
  if (row === undefined) {
    throw new RangeError(`Character level must be 1 to ${MAX_LEVEL} (got ${level}).`);
  }
  return row.proficiencyBonus;
}

/** The highest level the given XP total reaches. */
export function levelForXp(xp: number): number {
  let level = 1;
  for (const row of ADVANCEMENT) {
    if (xp >= row.xp) level = row.level;
  }
  return level;
}
