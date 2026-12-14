import { levelForXp } from "./advancement.js";
import { hpSummary, totalLevel, type Character } from "./character.js";
import type { Outcome } from "./hitpoints.js";

export interface CharacterUpdate {
  name?: string | undefined;
  notes?: string | undefined;
  addXp?: number | undefined;
  hpMax?: number | undefined;
}

export function updateCharacter(character: Character, update: CharacterUpdate): Outcome {
  const next = structuredClone(character);
  const events: string[] = [];
  if (update.name !== undefined && update.name !== next.name) {
    events.push(`Renamed from ${next.name} to ${update.name}.`);
    next.name = update.name;
  }
  if (update.notes !== undefined) {
    next.notes = update.notes;
    events.push(`Notes updated.`);
  }
  if (update.addXp !== undefined && update.addXp > 0) {
    next.xp += update.addXp;
    events.push(`Gains ${update.addXp} XP (total ${next.xp}).`);
    const reachable = levelForXp(next.xp);
    if (reachable > totalLevel(next)) {
      events.push(`Has enough XP for level ${reachable}; leveling up is not automated yet.`);
    }
  }
  if (update.hpMax !== undefined && update.hpMax !== next.hp.max) {
    next.hp.max = update.hpMax;
    next.hp.current = Math.min(next.hp.current, update.hpMax);
    events.push(`Hit Point maximum set to ${update.hpMax} (${hpSummary(next)}).`);
  }
  if (events.length === 0) events.push(`No change.`);
  return { character: next, events };
}
