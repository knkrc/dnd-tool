import { findArmor } from "../data/equipment.js";
import { formatModifier } from "./abilities.js";
import { armorClass } from "./armor.js";
import type { Character } from "./character.js";
import { RuleError } from "./errors.js";
import type { Outcome } from "./hitpoints.js";

export interface EquipChange {
  /** SRD armor name, or "none" to take armor off. */
  armor?: string | undefined;
  shield?: boolean | undefined;
  acBonus?: number | undefined;
  /** A fixed AC, for armor or features outside the SRD; null removes it. */
  acOverride?: number | null | undefined;
}

export function equip(character: Character, change: EquipChange): Outcome {
  const next = structuredClone(character);
  const events: string[] = [];
  if (change.acOverride === null) {
    delete next.acOverride;
    events.push("AC override removed.");
  } else if (change.acOverride !== undefined) {
    next.acOverride = change.acOverride;
    events.push(`AC set to ${change.acOverride}.`);
  }
  if (change.armor !== undefined) {
    if (change.armor.trim().toLowerCase() === "none") {
      delete next.armor;
      events.push("Takes off armor.");
    } else {
      const data = findArmor(change.armor);
      if (data === undefined && next.acOverride === undefined) {
        throw new RuleError(`"${change.armor}" is not SRD armor; give acOverride for armor outside the SRD.`);
      }
      next.armor = data?.name ?? change.armor;
      events.push(`Wears ${next.armor}.`);
    }
  }
  if (change.shield !== undefined && change.shield !== next.shield) {
    next.shield = change.shield;
    events.push(change.shield ? "Takes up a Shield." : "Puts the Shield away.");
  }
  if (change.acBonus !== undefined && change.acBonus !== next.acBonus) {
    next.acBonus = change.acBonus;
    events.push(`AC bonus ${formatModifier(change.acBonus)}.`);
  }
  const ac = armorClass(next);
  events.push(`Armor Class: ${ac.breakdown}.`, ...ac.notes);
  return { character: next, events };
}
