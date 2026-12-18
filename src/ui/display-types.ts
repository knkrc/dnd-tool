// What the dice tray shows for one roll. The engine builds it from a tool's
// result (src/ui/dice-display.ts) and the tray only draws it, so the numbers on
// screen are always the engine's. No imports: the tray's browser code uses it too.

export type DisplayGroupKind = "dice" | "check" | "save" | "attack" | "damage" | "death_save";

export interface DisplayDie {
  sides: number;
  value: number;
  /** False for a die that keep or drop rules set aside, such as the lower d20 with Advantage. */
  kept: boolean;
  sign: 1 | -1;
}

export interface DisplayGroup {
  kind: DisplayGroupKind;
  dice: DisplayDie[];
  /** The total minus the kept dice. */
  modifier: number;
  /** Null when the roll fails automatically and no die is rolled. */
  total: number | null;
  /** The engine's breakdown, for example "2d20kh1 [17, (11)] + 5 = 22". */
  breakdown: string | null;
  /** The d20 that decided the roll, when there is one. */
  natural?: number;
  target?: { kind: "dc" | "ac"; value: number };
  /** Check or save passed, attack hit, death save succeeded; null when there was nothing to compare with. */
  success?: boolean | null;
  critical?: boolean;
  /** For example the damage type. */
  note?: string;
}

export interface DiceDisplay {
  /** What the roll is for, in the words the player sees. */
  label: string;
  /** The player's language as a BCP 47 tag (for example "tr"), when Claude gave it; the tray's words follow it. */
  language?: string;
  /** Who rolls: a character or a monster. */
  actor?: string;
  mode: "normal" | "advantage" | "disadvantage";
  groups: DisplayGroup[];
  deathSaves?: { successes: number; failures: number; stable: boolean; dead: boolean };
}

/** The dice shown on the tray before the player throws. */
export interface PreviewDie {
  sides: number;
  count: number;
}
