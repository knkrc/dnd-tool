// Expending and regaining spell slots. Maxima come from src/rules/spellcasting.ts.
import type { Character } from "./character.js";
import { RuleError } from "./errors.js";
import { assertAlive, type Outcome } from "./hitpoints.js";
import { pactMagicSlots, spellSlotMaxima } from "./spellcasting.js";

export type SlotAction = "expend" | "regain";

function normalized(used: readonly number[]): number[] {
  return Array.from({ length: 9 }, (_, index) => used[index] ?? 0);
}

export function changeSpellSlot(
  character: Character,
  action: SlotAction,
  level: number,
  pact = false,
): Outcome {
  assertAlive(character);
  const next = structuredClone(character);

  if (pact) {
    const slots = pactMagicSlots(next.classes);
    if (slots === undefined) throw new RuleError(`${next.name} has no Pact Magic spell slots.`);
    if (action === "expend") {
      if (next.pactSlotsUsed >= slots.slots) {
        throw new RuleError(`${next.name} has no Pact Magic slots left (${slots.slots} of ${slots.slots} used).`);
      }
      next.pactSlotsUsed += 1;
    } else {
      if (next.pactSlotsUsed === 0) throw new RuleError(`${next.name} has no expended Pact Magic slots.`);
      next.pactSlotsUsed -= 1;
    }
    const left = slots.slots - next.pactSlotsUsed;
    const verb = action === "expend" ? "Expends" : "Regains";
    return {
      character: next,
      events: [`${verb} a level ${slots.slotLevel} Pact Magic slot (${left} of ${slots.slots} left).`],
    };
  }

  if (!Number.isInteger(level) || level < 1 || level > 9) {
    throw new RuleError(`Spell slot level must be 1 to 9 (got ${level}).`);
  }
  const max = spellSlotMaxima(next.classes)[level - 1] ?? 0;
  if (max === 0) {
    const hint = pactMagicSlots(next.classes) ? " Use pact for Pact Magic slots." : "";
    throw new RuleError(`${next.name} has no level ${level} spell slots.${hint}`);
  }
  const used = normalized(next.spellSlotsUsed);
  const current = used[level - 1] ?? 0;
  if (action === "expend" && current >= max) {
    throw new RuleError(`${next.name} has no level ${level} spell slots left (${max} of ${max} used).`);
  }
  if (action === "regain" && current === 0) {
    throw new RuleError(`${next.name} has no expended level ${level} spell slots.`);
  }
  used[level - 1] = current + (action === "expend" ? 1 : -1);
  next.spellSlotsUsed = used;
  const left = max - (used[level - 1] ?? 0);
  const verb = action === "expend" ? "Expends" : "Regains";
  return { character: next, events: [`${verb} a level ${level} spell slot (${left} of ${max} left).`] };
}
