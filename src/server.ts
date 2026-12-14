import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { DiceNotationError, cryptoRoller, roll, type DieRoller, type RollMode } from "./dice/index.js";

/** Keep in sync with plugins/dnd-tool/.claude-plugin/plugin.json; a test checks it. */
export const SERVER_VERSION = "0.1.0";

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
});

const rollOutput = z.object({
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
  "Roll dice for a Dungeons & Dragons game and return every die.",
  "Use it for every roll: attacks, ability checks, saving throws, damage, initiative, ability scores.",
  "Never invent, estimate or reuse a dice result; call this tool instead.",
  "Notation: NdM (2d6), modifiers (1d20+5), keep or drop (4d6kh3, 2d20kl1, 4d6dl1), d% for 1d100.",
  "For advantage or disadvantage, pass the plain expression (1d20+5) and set the flag.",
].join(" ");

export function createServer(roller: DieRoller = cryptoRoller): McpServer {
  const server = new McpServer({ name: "dnd-tool-engine", version: SERVER_VERSION });

  server.registerTool(
    "roll",
    {
      title: "Roll dice",
      description: ROLL_DESCRIPTION,
      inputSchema: rollInput,
      outputSchema: rollOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ expression, advantage = false, disadvantage = false, reason }) => {
      // Rules: with both advantage and disadvantage, the roll has neither.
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
          content: [{ type: "text" as const, text: lines.join("\n") }],
          structuredContent: {
            ...result,
            ...(reason ? { reason } : {}),
            ...(note ? { note } : {}),
          },
        };
      } catch (error) {
        if (error instanceof DiceNotationError) {
          return { content: [{ type: "text" as const, text: error.message }], isError: true as const };
        }
        throw error;
      }
    },
  );

  return server;
}
