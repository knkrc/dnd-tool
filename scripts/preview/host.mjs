// Browser side of the dice tray preview: plays the part of Claude. Each scenario
// gets the real tray in a sandboxed iframe, connected through the MCP Apps host
// bridge; tool calls go to the real engine through /call.
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const { trayHtml, scenarios, canned } = window.__PREVIEW__;
const thrown = new Set();
const list = document.getElementById("scenarios");
const log = document.getElementById("log");
const bridges = [];
let theme = "light";
let locale = "tr-TR";

async function call(name, args) {
  if (canned) return cannedCall(name, args);
  const response = await fetch("/call", { method: "POST", body: JSON.stringify({ name, arguments: args }) });
  return response.json();
}

/** The static page: the engine made every roll in advance; answer as dice_throw would. */
function cannedCall(name, args) {
  const result = canned.throws[args?.rollId];
  if (name !== "dice_throw" || result === undefined) {
    return { isError: true, content: [{ type: "text", text: `Not in the static preview: ${name}` }] };
  }
  const done = thrown.has(args.rollId);
  if (args.peek && !done) {
    return { content: [], structuredContent: { ...result.structuredContent, status: "waiting", alreadyThrown: false } };
  }
  thrown.add(args.rollId);
  return { ...result, structuredContent: { ...result.structuredContent, alreadyThrown: done } };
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

async function mount(scenario) {
  const section = document.createElement("section");
  const title = document.createElement("h2");
  title.textContent = scenario.title;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.title = scenario.title;
  section.append(title, frame);
  list.append(section);

  const result = canned ? canned.initial[scenarios.indexOf(scenario)] : await call(scenario.tool, scenario.arguments);
  const bridge = new AppBridge(
    null,
    { name: "dnd-tool tray preview", version: "1" },
    { serverTools: {}, message: { text: {} }, updateModelContext: { text: {} }, viewState: { maxBytes: 65536 } },
    { hostContext: context() },
  );
  bridge.oncalltool = (params) => call(params.name, params.arguments);
  bridge.onmessage = async (params) => {
    note(scenario.title, "message", params);
    return {};
  };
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

for (const scenario of scenarios) await mount(scenario);
document.body.dataset.ready = "true";
