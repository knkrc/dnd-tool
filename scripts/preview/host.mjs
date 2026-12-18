// Browser side of the dice tray preview: plays the part of Claude. Each scenario
// gets the real tray in a sandboxed iframe, connected through the MCP Apps host
// bridge. Like Claude, the host sends the tool's input first and its result when
// the call answers; a player_roll call answers once the player has thrown. Tool
// calls go to the real engine through /call, or to rolls the engine made in
// advance on the static page.
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const { trayHtml, scenarios, canned } = window.__PREVIEW__;
const list = document.getElementById("scenarios");
const log = document.getElementById("log");
const bridges = [];
const thrown = new Set();
/** Resolves a static player_roll call once its roll is thrown. */
const throwWaiters = new Map();
/** Scenarios with hostErrors play a host that fails the first throw. */
const failedOnce = new Set();
let theme = "light";
let locale = "tr-TR";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failure = (text) => ({ isError: true, content: [{ type: "text", text }] });

async function call(name, args) {
  const response = await fetch("/call", { method: "POST", body: JSON.stringify({ name, arguments: args }) });
  return response.json();
}

/** The static page: answer as the engine did when it made the rolls in advance. */
function cannedCall(name, args, scenario, index) {
  const hostErrors = scenario.hostErrors === true;
  if (name === "dice_pending") {
    const pending = canned.pending[index];
    if (scenario.late || !pending) return failure("Tool not available yet");
    return { content: [], structuredContent: thrown.has(pending.rollId) ? { found: false } : pending };
  }
  if (name !== "dice_throw") return failure(`Not in the static preview: ${name}`);
  const result = canned.throws[args?.rollId];
  if (result === undefined) return failure("This roll is no longer waiting: it is unknown.");
  if (args.peek) {
    if (hostErrors) return failure("Tool not available yet");
    if (!thrown.has(args.rollId)) {
      return { content: [], structuredContent: { ...result.structuredContent, status: "waiting", alreadyThrown: false } };
    }
  } else if (hostErrors && !failedOnce.has(args.rollId)) {
    failedOnce.add(args.rollId);
    throw new Error("The host lost the connection to the engine");
  }
  const done = thrown.has(args.rollId);
  thrown.add(args.rollId);
  throwWaiters.get(args.rollId)?.();
  return { ...result, structuredContent: { ...result.structuredContent, alreadyThrown: done } };
}

/** The tool's answer on the static page: player_roll answers after the throw, or late scenarios after a while. */
async function cannedAnswer(scenario, index) {
  if (scenario.late) {
    await sleep(1500);
    return canned.initial[index];
  }
  const pending = canned.pending[index];
  if (pending) {
    if (!thrown.has(pending.rollId)) await new Promise((resolve) => throwWaiters.set(pending.rollId, resolve));
    await sleep(300);
    return canned.final[index];
  }
  return canned.initial[index];
}

function note(scenario, kind, payload) {
  const entry = document.createElement("li");
  entry.dataset.kind = kind;
  const text = (payload.content ?? []).map((block) => block.text ?? "").join("\n");
  entry.textContent = `[${scenario}] ${kind}: ${text || JSON.stringify(payload)}`;
  log.prepend(entry);
}

function context() {
  return { theme, locale, platform: "desktop", displayMode: "inline", availableDisplayModes: ["inline"], viewState: null };
}

async function mount(scenario, index) {
  const section = document.createElement("section");
  const title = document.createElement("h2");
  title.textContent = scenario.title;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.title = scenario.title;
  section.append(title, frame);
  list.append(section);

  const bridge = new AppBridge(
    null,
    { name: "dnd-tool tray preview", version: "1" },
    { serverTools: {}, updateModelContext: { text: {} }, viewState: { maxBytes: 65536 } },
    { hostContext: context() },
  );
  bridge.oncalltool = async (params) =>
    canned ? cannedCall(params.name, params.arguments, scenario, index) : call(params.name, params.arguments);
  bridge.onupdatemodelcontext = async (params) => {
    note(scenario.title, "model context", params);
    return {};
  };
  bridge.onsetviewstate = async () => ({});
  bridge.onsizechange = ({ height }) => {
    if (height) frame.style.height = `${Math.ceil(height)}px`;
  };
  bridge.oninitialized = async () => {
    await bridge.sendToolInput({ arguments: scenario.arguments });
    const result = canned ? await cannedAnswer(scenario, index) : await call(scenario.tool, scenario.arguments);
    note(scenario.title, "tool answer to Claude", result);
    await bridge.sendToolResult(result);
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  frame.srcdoc = trayHtml;
  bridges.push(bridge);
}

document.getElementById("theme").addEventListener("click", () => {
  theme = theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  for (const bridge of bridges) void bridge.sendHostContextChange({ theme });
});

for (const [index, scenario] of scenarios.entries()) await mount(scenario, index);
document.body.dataset.ready = "true";
