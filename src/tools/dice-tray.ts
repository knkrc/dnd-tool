// The dice tray: an MCP Apps view that shows rolls as dice on screen and lets
// the player throw their own. The engine still rolls every die: player_roll
// only holds a roll until the player presses the button, and dice_throw (which
// only the tray can call) rolls it once. Hosts without MCP Apps get text, and
// player_roll rolls at once there.
import { randomUUID } from "node:crypto";
import {
  getUiCapability,
  registerAppResource,
  RESOURCE_MIME_TYPE,
  RESOURCE_URI_META_KEY,
} from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { diceDisplaySchema, languageInput, previewDice, previewDiceSchema } from "../ui/dice-display.js";
import type { DiceDisplay } from "../ui/display-types.js";
import { textBlock, toolError } from "./results.js";

export const DICE_TRAY_URI = "ui://dnd-tool/dice-tray.html";

/** Tool `_meta` that shows the dice tray with the tool's result. Both keys, for old and new hosts. */
export const DICE_TRAY_META = { ui: { resourceUri: DICE_TRAY_URI }, [RESOURCE_URI_META_KEY]: DICE_TRAY_URI };

interface ToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

interface Throwable {
  input: z.ZodType;
  run: (args: unknown) => Promise<ToolResult>;
  /** Throws when the roll cannot happen, so the model hears it before the player throws. */
  check?: ((args: unknown) => Promise<unknown>) | undefined;
}

interface PendingRoll {
  tool: string;
  args: unknown;
  label: string;
  language?: string | undefined;
  /** Set on the first throw; later throws get the same result. */
  outcome?: Promise<ToolResult>;
}

/** Old rolls are forgotten after this many; their trays then ask for a new roll. */
const PENDING_LIMIT = 200;

const NOT_BUILT = `<!doctype html><meta charset="utf-8"><p style="font:14px system-ui">The dice tray was not built. Run npm run build.</p>`;

function summaryOf(result: ToolResult): string {
  return result.content.map((block) => block.text).join("\n");
}

export class DiceTray {
  private readonly throwables = new Map<string, Throwable>();
  private readonly pending = new Map<string, PendingRoll>();

  constructor(
    private readonly server: McpServer,
    private readonly html: string | undefined,
  ) {}

  /** Lets the player throw this tool's dice through player_roll. */
  addThrowable<S extends z.ZodType>(
    name: string,
    input: S,
    run: (args: z.infer<S>) => Promise<ToolResult>,
    check?: (args: z.infer<S>) => Promise<unknown>,
  ): void {
    this.throwables.set(name, {
      input,
      run: run as (args: unknown) => Promise<ToolResult>,
      check: check as ((args: unknown) => Promise<unknown>) | undefined,
    });
  }

  /** True when the client renders MCP Apps views, so the player can throw on the tray. */
  private trayShown(): boolean {
    const ui = getUiCapability(this.server.server.getClientCapabilities());
    return ui?.mimeTypes?.includes(RESOURCE_MIME_TYPE) ?? false;
  }

  /** Registers the tray's view and the player_roll and dice_throw tools; call after addThrowable. */
  register(): void {
    const html = this.html ?? NOT_BUILT;
    registerAppResource(
      this.server,
      "Dice tray",
      DICE_TRAY_URI,
      { description: "Animated dice for dnd-tool rolls, and the button the player throws with." },
      async () => ({ contents: [{ uri: DICE_TRAY_URI, mimeType: RESOURCE_MIME_TYPE, text: html }] }),
    );

    const tools = [...this.throwables.keys()] as [string, ...string[]];
    this.server.registerTool(
      "player_roll",
      {
        title: "Let the player throw the dice",
        description: [
          "Let the player throw their own dice on the dice tray: ability checks, skill checks, saving throws, weapon attacks, Death Saving Throws and any dice the player rolls (tool 'roll').",
          "Use it whenever the player asks for a roll, even when they ask you to roll it, as in 'zar at', 'Gizlilik zarı at' or 'roll for me'.",
          "Pass the tool that makes the roll and exactly the arguments it takes; the engine rolls them when the player throws, so the result is still the engine's.",
          "Give a short label in the player's language, for example 'Gizlilik' or 'Longsword attack', and language, the language the user writes in, so the tray's button and words match the conversation.",
          "Status 'waiting': the tray is on screen. End your turn with at most one short line and describe no outcome; the result arrives as the player's next message.",
          "Status 'rolled': this app shows no tray, so the engine rolled at once and the result is included.",
          "Rolls the DM makes (monsters, NPCs, hidden rolls) use the other tools directly.",
        ].join(" "),
        inputSchema: z.object({
          tool: z.enum(tools).describe("The tool that makes the roll"),
          arguments: z.record(z.string(), z.unknown()).describe("Exactly the arguments that tool takes"),
          label: z.string().min(1).max(80).describe("What the player sees on the tray, in the player's language"),
          language: languageInput,
        }),
        outputSchema: z.object({
          status: z.enum(["waiting", "rolled"]),
          tool: z.string(),
          label: z.string(),
          language: z.string().optional(),
          rollId: z.string().optional().describe("Present while the tray waits for the player"),
          preview: previewDiceSchema.optional(),
          result: z.record(z.string(), z.unknown()).optional().describe("The tool's result when it rolled at once"),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        _meta: DICE_TRAY_META,
      },
      async ({ tool, arguments: rawArgs, label, language }) => {
        const throwable = this.throwables.get(tool);
        if (throwable === undefined) return { content: [textBlock(`Unknown tool "${tool}".`)], isError: true };
        const parsed = throwable.input.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            content: [textBlock(`Invalid arguments for ${tool}:\n${z.prettifyError(parsed.error)}`)],
            isError: true,
          };
        }
        try {
          await throwable.check?.(parsed.data);
        } catch (error) {
          return toolError(error);
        }

        if (!this.trayShown()) {
          const result = await throwable.run(parsed.data);
          if (result.isError) return { content: result.content, isError: true };
          const structured = { ...result.structuredContent };
          const display = structured.display as DiceDisplay | undefined;
          if (display) structured.display = { ...display, label, ...(language ? { language } : {}) };
          return {
            content: result.content,
            structuredContent: {
              status: "rolled" as const,
              tool,
              label,
              ...(language ? { language } : {}),
              result: structured,
            },
          };
        }

        const rollId = randomUUID();
        this.pending.set(rollId, { tool, args: parsed.data, label, language });
        while (this.pending.size > PENDING_LIMIT) {
          const oldest = this.pending.keys().next().value;
          if (oldest === undefined) break;
          this.pending.delete(oldest);
        }
        return {
          content: [
            textBlock(
              `The dice tray is waiting for the player to throw (${label}). End your turn now with at most one short line; the result arrives as the player's next message. Describe no outcome before it arrives.`,
            ),
          ],
          structuredContent: {
            status: "waiting" as const,
            tool,
            label,
            ...(language ? { language } : {}),
            rollId,
            preview: previewDice(tool, parsed.data as Record<string, unknown>),
          },
        };
      },
    );

    this.server.registerTool(
      "dice_throw",
      {
        title: "Throw the waiting dice",
        description:
          "Used by the dice tray when the player presses its button: the engine rolls the waiting roll once, and asking again returns the same result. peek only reports whether the roll was thrown. Not for the model.",
        inputSchema: z.object({
          rollId: z.string().min(1).max(100),
          peek: z.boolean().optional().describe("Report the state without throwing"),
        }),
        outputSchema: z.object({
          status: z.enum(["waiting", "thrown"]),
          rollId: z.string(),
          tool: z.string(),
          label: z.string(),
          alreadyThrown: z.boolean(),
          summary: z.string().optional().describe("The engine's text for the result"),
          result: z.record(z.string(), z.unknown()).optional(),
          display: diceDisplaySchema.optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        _meta: { ui: { visibility: ["app"] } },
      },
      async ({ rollId, peek = false }) => {
        const entry = this.pending.get(rollId);
        if (entry === undefined) {
          return {
            content: [textBlock("This roll is no longer waiting: the engine restarted or the roll is too old. Ask for a new roll.")],
            isError: true,
          };
        }
        const base = { rollId, tool: entry.tool, label: entry.label };
        const alreadyThrown = entry.outcome !== undefined;
        if (peek && !alreadyThrown) {
          return {
            content: [textBlock(`Waiting for the player to throw (${entry.label}).`)],
            structuredContent: { ...base, status: "waiting" as const, alreadyThrown: false },
          };
        }
        const throwable = this.throwables.get(entry.tool);
        if (throwable === undefined) return { content: [textBlock(`Unknown tool "${entry.tool}".`)], isError: true };
        // One shared promise: a double click or a reopened tray gets the same roll, never a second one.
        entry.outcome ??= throwable.run(entry.args);
        const result = await entry.outcome;
        if (result.isError) return { content: result.content, isError: true };
        const structured = result.structuredContent ?? {};
        const display = structured.display as DiceDisplay | undefined;
        return {
          content: result.content,
          structuredContent: {
            ...base,
            status: "thrown" as const,
            alreadyThrown,
            summary: summaryOf(result),
            result: structured,
            ...(display
              ? { display: { ...display, label: entry.label, ...(entry.language ? { language: entry.language } : {}) } }
              : {}),
          },
        };
      },
    );
  }
}
