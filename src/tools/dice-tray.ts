// The dice tray: an MCP Apps view that shows rolls as dice on screen and lets
// the player throw their own. The engine still rolls every die. player_roll
// keeps a roll waiting until the player presses the tray's button (dice_throw,
// which only the tray can call) and then answers with the result, so Claude gets
// it as the answer to its own call: hosts need not let the tray send messages.
// If the player takes longer, player_roll answers 'waiting' and Claude reads
// the throw later with roll_result. Hosts without MCP Apps get text, and
// player_roll rolls at once there.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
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
import { RollStore, type StoredResult, type StoredRoll } from "./roll-store.js";

export const DICE_TRAY_URI = "ui://dnd-tool/dice-tray.html";

/** Tool `_meta` that shows the dice tray with the tool's result. Both keys, for old and new hosts. */
export const DICE_TRAY_META = { ui: { resourceUri: DICE_TRAY_URI }, [RESOURCE_URI_META_KEY]: DICE_TRAY_URI };

type ToolResult = StoredResult;

interface Throwable {
  input: z.ZodType;
  run: (args: unknown) => Promise<ToolResult>;
  /** Throws when the roll cannot happen, so the model hears it before the player throws. */
  check?: ((args: unknown) => Promise<unknown>) | undefined;
}

const EXPIRED =
  "This roll is no longer waiting: it is unknown or older than a week. Ask for a new roll.";

/**
 * How long player_roll waits for the player's throw before answering 'waiting'. Hosts
 * usually give a tool call 60 seconds; DND_TOOL_THROW_WAIT_MS changes it (tests use it).
 */
function throwWaitMs(): number {
  const fromEnv = Number(process.env.DND_TOOL_THROW_WAIT_MS);
  return Number.isFinite(fromEnv) && fromEnv >= 0 ? fromEnv : 40_000;
}

/** The tray looks for the roll its call made among the rolls of the last two minutes. */
const PENDING_WINDOW_MS = 120_000;

/** One line per roll on stderr, which Claude Desktop writes to its main.log; tools and ids only, no chat text. */
const note = (text: string) => console.error(`dnd-tool engine: ${text}`);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const NOT_BUILT = `<!doctype html><meta charset="utf-8"><p style="font:14px system-ui">The dice tray was not built. Run npm run build.</p>`;

function summaryOf(result: ToolResult): string {
  return result.content.map((block) => block.text).join("\n");
}

const rollAnswer = z.object({
  status: z.enum(["waiting", "rolled", "thrown"]),
  tool: z.string(),
  label: z.string(),
  language: z.string().optional(),
  rollId: z.string().optional().describe("The roll's id; pass it to roll_result when the status is 'waiting'"),
  preview: previewDiceSchema.optional(),
  result: z.record(z.string(), z.unknown()).optional().describe("The tool's result, once the dice are rolled"),
  display: diceDisplaySchema.optional(),
});

/** The answer for rolled dice: the tool's result, with the label and language the player sees. */
function rolledAnswer(
  status: "rolled" | "thrown",
  roll: Pick<StoredRoll, "tool" | "label" | "language">,
  rollId: string | undefined,
  result: ToolResult,
) {
  if (result.isError) return { content: result.content, isError: true as const };
  const structured = { ...result.structuredContent };
  const display = structured.display as DiceDisplay | undefined;
  const shown = display
    ? { ...display, label: roll.label, ...(roll.language ? { language: roll.language } : {}) }
    : undefined;
  if (shown) structured.display = shown;
  return {
    content: result.content,
    structuredContent: {
      status,
      tool: roll.tool,
      label: roll.label,
      ...(roll.language ? { language: roll.language } : {}),
      ...(rollId ? { rollId } : {}),
      result: structured,
      ...(shown ? { display: shown } : {}),
    },
  };
}

function waitingAnswer(rollId: string, roll: StoredRoll, text: string) {
  return {
    content: [textBlock(text)],
    structuredContent: {
      status: "waiting" as const,
      tool: roll.tool,
      label: roll.label,
      ...(roll.language ? { language: roll.language } : {}),
      rollId,
      ...(roll.preview ? { preview: roll.preview } : {}),
    },
  };
}

export class DiceTray {
  private readonly throwables = new Map<string, Throwable>();
  /** Throws under way in this process; the result itself is kept in the roll store. */
  private readonly running = new Map<string, Promise<{ result: ToolResult; here: boolean }>>();
  private readonly rolls: RollStore;

  /** dataDir: waiting rolls are kept in its rolls/ folder, shared by every engine process. */
  constructor(
    private readonly server: McpServer,
    private readonly html: string | undefined,
    dataDir: string,
  ) {
    this.rolls = new RollStore(join(dataDir, "rolls"));
  }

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

  /**
   * Throws a waiting roll exactly once, even when several engine processes are asked:
   * the one that claims the roll runs the tool and saves the result; the others wait for it.
   */
  private async throwOnce(rollId: string, roll: StoredRoll): Promise<{ result: ToolResult; here: boolean }> {
    if (await this.rolls.claim(rollId)) {
      const throwable = this.throwables.get(roll.tool);
      let result: ToolResult;
      try {
        result = throwable
          ? await throwable.run(roll.args)
          : { content: [textBlock(`Unknown tool "${roll.tool}".`)], isError: true };
      } catch (error) {
        result = { content: [textBlock(error instanceof Error ? error.message : String(error))], isError: true };
      }
      await this.rolls.save(rollId, { ...roll, result });
      return { result, here: true };
    }
    for (let attempt = 0; attempt < 50; attempt++) {
      await sleep(100);
      const saved = await this.rolls.load(rollId);
      if (saved?.result !== undefined) return { result: saved.result, here: false };
    }
    return { result: { content: [textBlock("The dice are still being thrown. Try again.")], isError: true }, here: false };
  }

  /** The roll's result once the player threw it, from this process or another; undefined after ms. */
  private async waitForThrow(rollId: string, ms: number): Promise<ToolResult | undefined> {
    const until = Date.now() + ms;
    for (;;) {
      const running = this.running.get(rollId);
      if (running) return (await running).result;
      const saved = await this.rolls.load(rollId);
      if (saved?.result !== undefined) return saved.result;
      const left = until - Date.now();
      if (left <= 0) return undefined;
      await sleep(Math.min(250, left));
    }
  }

  /** Registers the tray's view and its tools (player_roll, roll_result, dice_throw, dice_pending); call after addThrowable. */
  register(): void {
    void this.rolls.prune();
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
          "Where the app shows the tray, the call waits while the player throws and answers status 'thrown' with the result: continue the scene from it.",
          "Status 'waiting': the player has not thrown yet. End your turn with one short line; when the player writes again, call roll_result with the rollId.",
          "Status 'rolled': this app shows no tray, so the engine rolled at once.",
          "Rolls the DM makes (monsters, NPCs, hidden rolls) use the other tools directly.",
        ].join(" "),
        inputSchema: z.object({
          tool: z.enum(tools).describe("The tool that makes the roll"),
          arguments: z.record(z.string(), z.unknown()).describe("Exactly the arguments that tool takes"),
          label: z.string().min(1).max(80).describe("What the player sees on the tray, in the player's language"),
          language: languageInput,
        }),
        outputSchema: rollAnswer,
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
          note(`player_roll ${tool}: no tray in this app, rolled at once`);
          return rolledAnswer("rolled", { tool, label, language }, undefined, await throwable.run(parsed.data));
        }

        const rollId = randomUUID();
        const roll: StoredRoll = {
          tool,
          args: parsed.data,
          label,
          language,
          preview: previewDice(tool, parsed.data as Record<string, unknown>),
          createdAt: new Date().toISOString(),
        };
        await this.rolls.save(rollId, roll);
        note(`player_roll ${tool}: waiting for the throw, roll ${rollId}`);
        const result = await this.waitForThrow(rollId, throwWaitMs());
        if (result !== undefined) {
          note(`player_roll ${rollId}: thrown, the result goes back to Claude`);
          return rolledAnswer("thrown", roll, rollId, result);
        }
        note(`player_roll ${rollId}: not thrown yet, Claude reads it later with roll_result`);
        return waitingAnswer(
          rollId,
          roll,
          `The player has not thrown yet (${label}); the dice tray still waits for them. End your turn with one short line. When the player writes again, call roll_result with rollId ${rollId} and continue from its result. Describe no outcome before that.`,
        );
      },
    );

    this.server.registerTool(
      "roll_result",
      {
        title: "Read the player's throw",
        description:
          "Read a roll the player threw on the dice tray after player_roll answered 'waiting'. When the player writes again after such a roll (for example 'attım' or 'rolled'), call it with that rollId before you narrate. It never rolls: a roll still waiting stays waiting.",
        inputSchema: z.object({ rollId: z.string().min(1).max(100) }),
        outputSchema: rollAnswer,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ rollId }) => {
        const roll = await this.rolls.load(rollId);
        if (roll === undefined) return { content: [textBlock(EXPIRED)], isError: true };
        if (roll.result === undefined) {
          return waitingAnswer(
            rollId,
            roll,
            `The player has not thrown yet (${roll.label}). Ask them to press the dice tray's button, then call roll_result again.`,
          );
        }
        return rolledAnswer("thrown", roll, rollId, roll.result);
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
        const entry = await this.rolls.load(rollId);
        if (entry === undefined) {
          note(`dice_throw ${peek ? "peek" : "throw"} for an unknown roll ${rollId.slice(0, 40)}`);
          return { content: [textBlock(EXPIRED)], isError: true };
        }
        const base = { rollId, tool: entry.tool, label: entry.label };
        if (peek && entry.result === undefined) {
          note(`dice_throw peek ${rollId}: still waiting`);
          return {
            content: [textBlock(`Waiting for the player to throw (${entry.label}).`)],
            structuredContent: { ...base, status: "waiting" as const, alreadyThrown: false },
          };
        }
        // One throw per roll: a double click, a reopened tray or another engine process gets the same result.
        const first = entry.result === undefined && !this.running.has(rollId);
        let outcome = entry.result !== undefined ? Promise.resolve({ result: entry.result, here: false }) : this.running.get(rollId);
        if (outcome === undefined) {
          outcome = this.throwOnce(rollId, entry);
          this.running.set(rollId, outcome);
          void outcome.finally(() => this.running.delete(rollId));
        }
        const { result, here } = await outcome;
        const alreadyThrown = !(first && here);
        note(`dice_throw ${peek ? "peek" : "throw"} ${rollId}: ${result.isError ? "error" : alreadyThrown ? "already thrown" : "thrown"}`);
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

    this.server.registerTool(
      "dice_pending",
      {
        title: "Find the roll the tray's call is making",
        description:
          "Used by the dice tray while Claude's player_roll call waits for the throw: returns that call's roll, so the tray can show its button. Not for the model.",
        inputSchema: z.object({ label: z.string().max(80).optional() }),
        outputSchema: z.object({
          found: z.boolean(),
          rollId: z.string().optional(),
          label: z.string().optional(),
          language: z.string().optional(),
          preview: previewDiceSchema.optional(),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
        _meta: { ui: { visibility: ["app"] } },
      },
      async ({ label }) => {
        const waiting = (await this.rolls.recent(PENDING_WINDOW_MS)).find(
          ({ roll }) => roll.result === undefined && (label === undefined || roll.label === label),
        );
        if (waiting === undefined) {
          return { content: [textBlock("No roll is waiting.")], structuredContent: { found: false } };
        }
        const { id, roll } = waiting;
        return {
          content: [textBlock(`Roll ${id} is waiting (${roll.label}).`)],
          structuredContent: {
            found: true,
            rollId: id,
            label: roll.label,
            ...(roll.language ? { language: roll.language } : {}),
            ...(roll.preview ? { preview: roll.preview } : {}),
          },
        };
      },
    );
  }
}
