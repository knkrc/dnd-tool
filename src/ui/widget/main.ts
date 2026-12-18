// The dice tray inside Claude. DM rolls arrive with their result and roll at
// once; a player's roll (player_roll) waits for the button, then asks the
// engine to roll it (dice_throw) and sends the result to the chat.
import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import type { DiceDisplay, PreviewDie } from "../display-types.js";
import { renderCard, summaryLine } from "./card.js";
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

async function tellClaude(display: DiceDisplay, summary: string, result: unknown, rollId: string): Promise<void> {
  const host = app.getHostCapabilities();
  let line = t.rolled(summaryLine(display, t));
  if (host?.updateModelContext) {
    try {
      await app.updateModelContext({
        content: [{ type: "text", text: `dnd-tool roll ${rollId}: ${summary}` }],
        structuredContent: { rollId, result },
      });
    } catch {
      line += `\n\n${summary}`;
    }
  } else {
    line += `\n\n${summary}`;
  }
  try {
    await app.sendMessage({ role: "user", content: [{ type: "text", text: line }] });
    say(t.sent);
  } catch {
    say(t.sendFailed, "error");
  }
}

/** A player's roll: dice rest on the tray until the player throws them. */
async function waitForThrow(data: Record<string, unknown>): Promise<void> {
  const rollId = String(data.rollId);
  heading({ label: typeof data.label === "string" ? data.label : "" }, true);
  const remembered = saved();
  if (remembered?.rollId === rollId && remembered.display) {
    dice.show(trayDice(remembered.display));
    finish(remembered.display);
    say(t.sent);
    return;
  }
  try {
    const peek = (await app.callServerTool({ name: "dice_throw", arguments: { rollId, peek: true } })) as ToolResult;
    if (peek.isError) {
      dice.idle(previewTray([]));
      say(t.expired, "error");
      return;
    }
    const thrown = peek.structuredContent;
    if (thrown?.status === "thrown" && thrown.display) {
      const display = thrown.display as DiceDisplay;
      dice.show(trayDice(display));
      finish(display);
      say(t.sent);
      return;
    }
  } catch {
    // Offer the button anyway; the throw reports any problem.
  }
  dice.idle(previewTray((data.preview as PreviewDie[] | undefined) ?? []), 52);
  say(t.waiting);
  button.textContent = t.throw;
  button.hidden = false;
  button.disabled = false;
  const throwNow = async () => {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = t.throwing;
    try {
      const result = (await app.callServerTool({ name: "dice_throw", arguments: { rollId } })) as ToolResult;
      if (result.isError) {
        const error = textOf(result);
        button.hidden = true;
        say(`${t.failed}: ${error}`, "error");
        await app.sendMessage({ role: "user", content: [{ type: "text", text: t.throwFailed(error) }] }).catch(() => undefined);
        return;
      }
      const thrown = result.structuredContent ?? {};
      const display = thrown.display as DiceDisplay;
      t = pickStrings({ language: display.language, label: display.label, locale: hostLocale });
      button.hidden = true;
      say("");
      await dice.throw(trayDice(display));
      finish(display);
      void save({ v: 1, rollId, display });
      if (thrown.alreadyThrown !== true) {
        await tellClaude(display, String(thrown.summary ?? ""), thrown.result, rollId);
      } else {
        say(t.sent);
      }
    } catch (error) {
      button.disabled = false;
      button.textContent = t.throw;
      say(`${t.failed}: ${error instanceof Error ? error.message : String(error)}`, "error");
    }
  };
  button.onclick = () => void throwNow();
  byId<HTMLDivElement>("tray").onclick = (event) => {
    if (event.target !== button) void throwNow();
  };
}

async function handle(result: ToolResult): Promise<void> {
  if (result.isError) {
    dice.idle(previewTray([]));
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
  if (data.status === "waiting" && typeof data.rollId === "string") return waitForThrow(data);
  if (!display) {
    say(textOf(result));
    return;
  }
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
  if (queued) await handle(queued);
})();
