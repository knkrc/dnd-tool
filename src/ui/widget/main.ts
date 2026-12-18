// The dice tray inside Claude. DM rolls arrive with their result and play at
// once. For a player's roll, Claude's player_roll call waits while the player
// throws: the tray finds that call's roll (dice_pending), shows the button, and
// the engine rolls it (dice_throw); the call then answers Claude with the result.
// If the call stopped waiting first, the tray asks the player to write to
// Claude, which reads the throw with roll_result. The tray sends no messages.
import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import type { DiceDisplay, PreviewDie } from "../display-types.js";
import { renderCard } from "./card.js";
import { DiceCanvas, type TrayDie } from "./dice3d.js";
import { pickStrings, type Strings } from "./i18n.js";

interface ToolResult {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

/** What the tray remembers in a reopened conversation. */
interface SavedView {
  v: 1;
  rollId?: string;
  display?: DiceDisplay;
  shown?: boolean;
}

const MAX_DICE = 40;

const byId = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing`);
  return node as T;
};

const label = byId<HTMLSpanElement>("label");
const who = byId<HTMLSpanElement>("who");
const card = byId<HTMLElement>("card");
const status = byId<HTMLParagraphElement>("status");
const button = byId<HTMLButtonElement>("throw");
const dice = new DiceCanvas(byId<HTMLCanvasElement>("dice"));

/** The app's locale: only the last fallback, since the tray follows the conversation's language. */
let hostLocale: string | undefined = navigator.language;
let t: Strings = pickStrings({ locale: hostLocale });
const app = new App({ name: "dnd-tool dice tray", version: "1" }, {}, { autoResize: true });

function textOf(result: ToolResult): string {
  return (result.content ?? []).map((block) => block.text ?? "").join("\n").trim();
}

function say(text: string, kind: "info" | "error" = "info"): void {
  status.textContent = text;
  status.className = kind === "error" ? "status error" : "status";
  status.hidden = text === "";
}

function heading(display: { label?: string; actor?: string }, mine: boolean): void {
  label.textContent = display.label ?? "";
  who.textContent = mine ? t.yourRoll : (display.actor ?? "");
  who.hidden = who.textContent === "";
}

/** The dice to draw for a result; the d20 that decided it gets a ring on a natural 20 or 1. */
function trayDice(display: DiceDisplay): TrayDie[] {
  const out: TrayDie[] = [];
  display.groups.forEach((group, index) => {
    let marked = false;
    for (const die of group.dice) {
      if (out.length >= MAX_DICE) return;
      const decisive = !marked && die.sides === 20 && die.kept && die.value === group.natural;
      const mark = decisive && die.value === 20 ? "natural20" : decisive && die.value === 1 ? "natural1" : undefined;
      if (mark) marked = true;
      out.push({ sides: die.sides, value: die.value, kept: die.kept, group: index, ...(mark ? { mark } : {}) });
    }
  });
  return out;
}

function previewTray(preview: PreviewDie[]): TrayDie[] {
  const out: TrayDie[] = [];
  for (const entry of preview) {
    for (let i = 0; i < entry.count && out.length < MAX_DICE; i++) {
      out.push({ sides: entry.sides, value: null, kept: true, group: 0 });
    }
  }
  return out.length > 0 ? out : [{ sides: 20, value: null, kept: true, group: 0 }];
}

function saved(): SavedView | null {
  const state = app.getHostContext()?.viewState as SavedView | null | undefined;
  return state?.v === 1 ? state : null;
}

async function save(state: SavedView): Promise<void> {
  const capability = app.getHostCapabilities()?.viewState;
  if (!capability || capability.readOnly) return;
  try {
    await app.setViewState({ ...state });
  } catch {
    // The tray still works; a reopened conversation shows the button or the dice again.
  }
}

function finish(display: DiceDisplay): void {
  renderCard(card, display, t);
  card.hidden = false;
}

/** A roll the DM made: it already has its result. */
async function showRoll(display: DiceDisplay, mine: boolean): Promise<void> {
  heading(display, mine);
  if (saved()?.shown) {
    dice.show(trayDice(display));
    finish(display);
    return;
  }
  await dice.throw(trayDice(display));
  finish(display);
  void save({ v: 1, shown: true });
}

/** The player's roll this tray handles, and whether Claude's call still waits for its throw. */
let activeRoll: string | null = null;
let callWaiting = false;
/** The player pressed the button and the dice are on their way: an answer arriving now is this throw's. */
let throwingHere = false;
let thrownHere: DiceDisplay | null = null;
/** Claude's call answered with the throw. */
let claudeAnswered = false;
let shownRoll: string | null = null;

/** Claude's call ended before the throw: Claude reads it with roll_result when the player writes. */
async function lateThrow(rollId: string, summary: string, result: unknown): Promise<void> {
  if (app.getHostCapabilities()?.updateModelContext) {
    try {
      await app.updateModelContext({
        content: [{ type: "text", text: `dnd-tool: the player threw roll ${rollId}. ${summary}`.trim() }],
        structuredContent: { rollId, result },
      });
    } catch {
      // roll_result still has it.
    }
  }
  say(t.continueHint);
}

/** Shows the button; the engine rolls once, however often it is pressed. */
function offerThrow(rollId: string, preview: PreviewDie[]): void {
  dice.idle(previewTray(preview), 52);
  say(t.waiting);
  button.textContent = t.throw;
  button.hidden = false;
  button.disabled = false;
  const ready = (message: string) => {
    throwingHere = false;
    button.disabled = false;
    button.textContent = t.throw;
    say(message, "error");
  };
  const throwNow = async () => {
    if (button.disabled || button.hidden) return;
    button.disabled = true;
    button.textContent = t.throwing;
    throwingHere = true;
    let result: ToolResult;
    try {
      result = (await app.callServerTool({ name: "dice_throw", arguments: { rollId } })) as ToolResult;
    } catch (error) {
      ready(`${t.failed}: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    if (result.isError) {
      const error = textOf(result);
      if (/no longer waiting/i.test(error)) {
        throwingHere = false;
        button.hidden = true;
        say(t.expired, "error");
        return;
      }
      // The engine keeps a roll's result, so pressing again is safe: it never rolls twice.
      ready(`${t.failed}: ${error}`);
      return;
    }
    const thrown = result.structuredContent ?? {};
    const display = thrown.display as DiceDisplay;
    // Whether Claude's call still waited when the dice came back; its answer may arrive during the animation.
    const live = callWaiting;
    t = pickStrings({ language: display.language, label: display.label, locale: hostLocale });
    button.hidden = true;
    say("");
    thrownHere = display;
    await dice.throw(trayDice(display));
    finish(display);
    throwingHere = false;
    void save({ v: 1, rollId, display });
    if (live || claudeAnswered) say(t.claudeHasIt);
    else await lateThrow(rollId, String(thrown.summary ?? ""), thrown.result);
  };
  button.onclick = () => void throwNow();
  byId<HTMLDivElement>("tray").onclick = (event) => {
    if (event.target !== button) void throwNow();
  };
}

/** Claude's player_roll call started: find its roll, so the player throws while the call waits. */
async function fromInput(args: Record<string, unknown> | undefined): Promise<void> {
  if (!args || typeof args.tool !== "string" || typeof args.label !== "string" || activeRoll !== null) return;
  const rollLabel = args.label;
  t = pickStrings({
    language: typeof args.language === "string" ? args.language : undefined,
    label: rollLabel,
    locale: hostLocale,
  });
  heading({ label: rollLabel }, true);
  dice.idle(previewTray([]), 52);
  say(t.preparing);
  for (let attempt = 0; attempt < 30 && activeRoll === null; attempt++) {
    try {
      const pending = (await app.callServerTool({ name: "dice_pending", arguments: { label: rollLabel } })) as ToolResult;
      const found = pending.isError ? undefined : pending.structuredContent;
      if (found?.found === true && typeof found.rollId === "string") {
        if (activeRoll !== null) return;
        activeRoll = found.rollId;
        callWaiting = true;
        offerThrow(found.rollId, (found.preview as PreviewDie[] | undefined) ?? []);
        return;
      }
    } catch {
      // The host may still be connecting the tray.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

/** player_roll or roll_result answered: the roll was thrown, or Claude stopped waiting for it. */
async function playerRoll(rollId: string, data: Record<string, unknown>, display: DiceDisplay | undefined): Promise<void> {
  const sameRoll = activeRoll === rollId;
  callWaiting = false;
  if (data.status === "thrown") {
    if (sameRoll && (thrownHere || throwingHere)) {
      claudeAnswered = true;
      if (thrownHere && !throwingHere) say(t.claudeHasIt);
      return;
    }
    activeRoll = rollId;
    button.hidden = true;
    if (display) await showRoll(display, true);
    say(t.claudeHasIt);
    return;
  }
  if (sameRoll) {
    if (thrownHere) await lateThrow(rollId, "", undefined);
    return;
  }
  activeRoll = rollId;
  heading({ label: typeof data.label === "string" ? data.label : "" }, true);
  const remembered = saved();
  if (remembered?.rollId === rollId && remembered.display) {
    dice.show(trayDice(remembered.display));
    finish(remembered.display);
    return;
  }
  // A roll thrown since (a reopened conversation) shows its dice; any other answer leaves the button on.
  try {
    const peek = (await app.callServerTool({ name: "dice_throw", arguments: { rollId, peek: true } })) as ToolResult;
    const thrown = peek.isError ? undefined : peek.structuredContent;
    if (thrown?.status === "thrown" && thrown.display) {
      dice.show(trayDice(thrown.display as DiceDisplay));
      finish(thrown.display as DiceDisplay);
      return;
    }
  } catch {
    // The host may still be connecting the tray; the button works once it has.
  }
  offerThrow(rollId, (data.preview as PreviewDie[] | undefined) ?? []);
}

async function handle(result: ToolResult): Promise<void> {
  if (result.isError) {
    if (activeRoll === null) dice.idle(previewTray([]));
    say(textOf(result), "error");
    return;
  }
  const data = result.structuredContent ?? {};
  const inner = data.result as Record<string, unknown> | undefined;
  const display = (data.display ?? inner?.display) as DiceDisplay | undefined;
  t = pickStrings({
    language: display?.language ?? (typeof data.language === "string" ? data.language : undefined),
    label: display?.label ?? (typeof data.label === "string" ? data.label : undefined),
    locale: hostLocale,
  });
  if (typeof data.rollId === "string" && (data.status === "waiting" || data.status === "thrown")) {
    return playerRoll(data.rollId, data, display);
  }
  if (!display) {
    say(textOf(result));
    return;
  }
  const key = JSON.stringify(display);
  if (shownRoll === key) return;
  shownRoll = key;
  await showRoll(display, data.status === "rolled");
}

function applyContext(context: McpUiHostContext | undefined): void {
  if (!context) return;
  if (context.theme) applyDocumentTheme(context.theme);
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
  if (context.locale) hostLocale = context.locale;
}

let connected = false;
let queued: ToolResult | null = null;
let queuedInput: Record<string, unknown> | null = null;
app.ontoolinput = (params) => {
  if (connected) void fromInput(params.arguments);
  else queuedInput = params.arguments ?? {};
};
app.ontoolresult = (result) => {
  if (connected) void handle(result as ToolResult);
  else queued = result as ToolResult;
};
app.onhostcontextchanged = (context) => applyContext(context as McpUiHostContext);

void (async () => {
  dice.idle([{ sides: 20, value: null, kept: true, group: 0 }]);
  await app.connect();
  connected = true;
  applyContext(app.getHostContext());
  if (queuedInput) void fromInput(queuedInput);
  if (queued) await handle(queued);
})();
