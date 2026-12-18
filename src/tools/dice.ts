import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { roll, type DieRoller, type RollMode } from "../dice/index.js";
import { diceDisplaySchema, inLanguage, languageInput, rollDisplay } from "../ui/dice-display.js";
import { DICE_TRAY_META, type DiceTray } from "./dice-tray.js";
import { textBlock, toolError } from "./results.js";

const sign = z.union([z.literal(1), z.literal(-1)]);

const diceTermOutput = z.object({
  kind: z.literal("dice"),
  notation: z.string(),
  sign,
  sides: z.number().int(),
  rolls: z.array(z.number().int()),
  kept: z.array(z.number().int()),
  dropped: z.array(z.number().int()),
  subtotal: z.number().int(),
});

const constantTermOutput = z.object({
  kind: z.literal("constant"),
  notation: z.string(),
  sign,
  value: z.number().int(),
  subtotal: z.number().int(),
});

const rollInput = z.object({
  expression: z
    .string()
    .min(1)
    .max(200)
    .describe("Dice expression, for example 1d20+5, 2d6+3, 4d6kh3, 8d6 or d%"),
  advantage: z
    .boolean()
    .optional()
    .describe("Roll the expression's single 1d20 twice and keep the higher result"),
  disadvantage: z
    .boolean()
    .optional()
    .describe("Roll the expression's single 1d20 twice and keep the lower result"),
  reason: z
    .string()
    .max(200)
    .optional()
    .describe("What the roll is for, for example 'Stealth check' or 'Longsword damage'"),
  language: languageInput,
});

export const rollOutput = z.object({
  expression: z.string().describe("Canonical notation that was rolled"),
  mode: z.enum(["normal", "advantage", "disadvantage"]),
  total: z.number().int(),
  breakdown: z.string().describe("Every die in order; dropped dice in parentheses"),
  terms: z.array(z.discriminatedUnion("kind", [diceTermOutput, constantTermOutput])),
  d20: z
    .object({ natural: z.number().int(), isNatural20: z.boolean(), isNatural1: z.boolean() })
    .optional()
    .describe("The single d20 that decided the roll, when there is exactly one"),
  reason: z.string().optional(),
  note: z.string().optional(),
});

const ROLL_DESCRIPTION = [
  "Roll dice for a tabletop role-playing game (5E, Dungeons & Dragons) and return every die; apps that show views draw them on an animated dice tray. Requests come in any language, for example 'zar at'.",
  "Use it only for rolls the DM makes. When the player asks for dice, even by asking you to roll ('roll for me', 'zar at'), use player_roll with tool 'roll' so they throw them.",
  "Never invent, estimate or reuse a dice result; call a tool instead.",
  "Notation: NdM (2d6), modifiers (1d20+5), keep or drop (4d6kh3, 2d20kl1, 4d6dl1), d% for 1d100.",
  "For advantage or disadvantage, pass the plain expression (1d20+5) and set the flag.",
].join(" ");

export function registerDiceTools(server: McpServer, roller: DieRoller, tray: DiceTray): void {
  const rollDice = async ({
    expression,
    advantage = false,
    disadvantage = false,
    reason,
    language,
  }: z.infer<typeof rollInput>) => {
    // SRD 5.2.1: with both Advantage and Disadvantage, the roll has neither.
    const cancelled = advantage && disadvantage;
    let mode: RollMode = "normal";
    if (!cancelled && advantage) mode = "advantage";
    if (!cancelled && disadvantage) mode = "disadvantage";

    try {
      const result = roll(expression, { mode, roller });
      const note = cancelled
        ? "Advantage and disadvantage cancel out, so the d20 was rolled once."
        : undefined;
      const lines = [`${reason ? `${reason}: ` : ""}${result.breakdown}`];
      if (result.d20?.isNatural20) lines.push("Natural 20 on the d20.");
      if (result.d20?.isNatural1) lines.push("Natural 1 on the d20.");
      if (note) lines.push(note);
      return {
        content: [textBlock(lines.join("\n"))],
        structuredContent: {
          ...result,
          ...(reason ? { reason } : {}),
          ...(note ? { note } : {}),
          display: inLanguage(rollDisplay(result, reason ?? result.expression), language),
        },
      };
    } catch (error) {
      return toolError(error);
    }
  };

  server.registerTool(
    "roll",
    {
      title: "Roll dice",
      description: ROLL_DESCRIPTION,
      inputSchema: rollInput,
      outputSchema: rollOutput.extend({ display: diceDisplaySchema }),
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: DICE_TRAY_META,
    },
    rollDice,
  );
  tray.addThrowable("roll", rollInput, rollDice);
}
