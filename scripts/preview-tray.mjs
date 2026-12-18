// Shows the dice tray in a browser the way Claude shows it: npm run preview:tray,
// then open http://127.0.0.1:5178. The page plays the host; every tool call goes
// to the built engine, which saves to a temporary folder deleted on exit.
// With --static it writes build/preview/index.html instead: the engine makes
// every roll in advance (each tray's throw included) and no server is needed.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { EXTENSION_ID, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { build } from "esbuild";

const PORT = Number(process.env.PORT ?? 5178);
const engine = "build/engine/server/index.mjs";
const trayFile = "build/engine/server/ui/dice-tray.html";
if (!existsSync(engine) || !existsSync(trayFile)) {
  console.error("Run npm run build first.");
  process.exit(1);
}

const dataDir = mkdtempSync(join(tmpdir(), "dnd-tool-tray-preview-"));
const client = new Client(
  { name: "dnd-tool tray preview", version: "1" },
  { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } },
);
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [engine],
    env: { ...getDefaultEnvironment(), DND_TOOL_DATA_DIR: dataDir },
  }),
);

// A small table: a Fighter, a Wizard at 0 HP and a goblin.
const setup = [
  ["campaign_create", { name: "Preview" }],
  ["character_create", { campaign: "preview", name: "Kaya", classes: [{ name: "Fighter", level: 3 }], abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 } }],
  ["character_create", { campaign: "preview", name: "Lira", classes: [{ name: "Wizard", level: 1 }], abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 } }],
  ["character_damage", { campaign: "preview", character: "lira", amount: 7 }],
  ["combat_start", { campaign: "preview", characters: ["kaya"], monsters: [{ srd: "Goblin Warrior", count: 1 }] }],
];
for (const [name, args] of setup) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) console.error(`setup ${name}:`, result.content?.[0]?.text);
}

const scenarios = [
  { title: "Oyuncu zarı: Gizlilik, avantajlı", tool: "player_roll", arguments: { tool: "roll", arguments: { expression: "1d20+5", advantage: true }, label: "Gizlilik", language: "tr" } },
  { title: "Claude beklemeyi bıraktı: geç atış, ilk atışta bağlantı hatası", late: true, hostErrors: true, tool: "player_roll", arguments: { tool: "roll", arguments: { expression: "1d20+4" }, label: "Gizlilik", language: "tr" } },
  { title: "Oyuncu saldırısı", tool: "player_roll", arguments: { tool: "character_attack", arguments: { campaign: "preview", character: "kaya", weapon: "Longsword", target: "goblin-warrior" }, label: "Uzun kılıç saldırısı", language: "tr" } },
  { title: "Oyuncu ölüm kurtarma zarı", tool: "player_roll", arguments: { tool: "character_death_save", arguments: { campaign: "preview", character: "lira" }, label: "Ölüm kurtarma zarı", language: "tr" } },
  { title: "DM zarı: bütün zar türleri", tool: "roll", arguments: { expression: "1d4+1d6+1d8+1d10+1d12+1d20+1d100", reason: "Bütün zarlar", language: "tr" } },
  { title: "Player roll in English", tool: "player_roll", arguments: { tool: "roll", arguments: { expression: "1d20+2" }, label: "Perception", language: "en" } },
  { title: "DM zarı: Ateş topu", tool: "roll", arguments: { expression: "8d6", reason: "Ateş topu", language: "tr" } },
  { title: "Canavar saldırısı", tool: "monster_attack", arguments: { campaign: "preview", attacker: "goblin-warrior", attack: "Scimitar", target: "kaya", language: "tr" } },
];

const STATIC = process.argv.includes("--static");
/**
 * For the static page the engine makes every roll in advance, as in Claude: a player_roll
 * call waits while the tray finds its roll (dice_pending) and throws it, then answers.
 * Late scenarios use an engine that stops waiting at once, as when the player is slow.
 */
const canned = { initial: [], pending: [], final: [], throws: {} };
if (STATIC) {
  const late = new Client(
    { name: "dnd-tool tray preview (late)", version: "1" },
    { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } },
  );
  await late.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [engine],
      env: { ...getDefaultEnvironment(), DND_TOOL_DATA_DIR: dataDir, DND_TOOL_THROW_WAIT_MS: "0" },
    }),
  );
  for (const scenario of scenarios) {
    if (scenario.tool !== "player_roll") {
      canned.initial.push(await client.callTool({ name: scenario.tool, arguments: scenario.arguments }));
      canned.pending.push(null);
      canned.final.push(null);
      continue;
    }
    if (scenario.late) {
      const waiting = await late.callTool({ name: scenario.tool, arguments: scenario.arguments });
      canned.initial.push(waiting);
      canned.pending.push(null);
      canned.final.push(null);
      const rollId = waiting.structuredContent?.rollId;
      if (typeof rollId === "string") canned.throws[rollId] = await late.callTool({ name: "dice_throw", arguments: { rollId } });
      continue;
    }
    const answer = client.callTool({ name: scenario.tool, arguments: scenario.arguments });
    let pending = null;
    for (let attempt = 0; attempt < 100 && pending === null; attempt++) {
      const found = (await client.callTool({ name: "dice_pending", arguments: { label: scenario.arguments.label } })).structuredContent;
      if (found?.found) pending = found;
      else await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (pending === null) throw new Error(`No waiting roll for ${scenario.title}`);
    canned.throws[pending.rollId] = await client.callTool({ name: "dice_throw", arguments: { rollId: pending.rollId } });
    canned.initial.push(null);
    canned.pending.push(pending);
    canned.final.push(await answer);
  }
  await late.close();
}

const host = await build({
  entryPoints: ["scripts/preview/host.mjs"],
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  write: false,
  logLevel: "warning",
});
const page = `<!doctype html>
<html lang="tr" data-theme="light">
<head>
<meta charset="utf-8">
<title>dnd-tool dice tray preview</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; font: 14px/1.5 system-ui, sans-serif; background: #faf9f5; color: #1f1e1d; }
:root[data-theme="dark"] body { background: #262624; color: #ecebe8; }
header { display: flex; gap: 12px; align-items: center; padding: 12px 24px; border-bottom: 1px solid rgba(127,127,127,.25); }
main { display: grid; grid-template-columns: 680px 1fr; gap: 24px; padding: 16px 24px; }
h1 { font-size: 16px; margin: 0; }
h2 { font-size: 13px; font-weight: 500; opacity: .7; margin: 18px 0 6px; }
iframe { display: block; width: 680px; height: 220px; border: 0; }
#log { list-style: none; margin: 0; padding: 0; font-size: 12px; }
#log li { padding: 6px 0; border-bottom: 1px solid rgba(127,127,127,.2); white-space: pre-wrap; }
</style>
</head>
<body>
<header><h1>Dice tray preview</h1><button id="theme" type="button">Light / dark</button></header>
<main><div id="scenarios"></div><div><h2>Messages to Claude</h2><ul id="log"></ul></div></main>
<script>window.__PREVIEW__ = ${JSON.stringify({ trayHtml: readFileSync(trayFile, "utf8"), scenarios, canned: STATIC ? canned : null }).replace(/</g, "\\u003c")};</script>
<script type="module">${host.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>`;

if (STATIC) {
  mkdirSync("build/preview", { recursive: true });
  writeFileSync("build/preview/index.html", page);
  console.log("Wrote build/preview/index.html");
  await client.close();
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
}

const server = createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/call") {
    let body = "";
    for await (const chunk of request) body += chunk;
    let result;
    try {
      const { name, arguments: args } = JSON.parse(body);
      result = await client.callTool({ name, arguments: args });
    } catch (error) {
      result = { isError: true, content: [{ type: "text", text: String(error) }] };
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(result));
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(page);
});
server.listen(PORT, "127.0.0.1", () => console.log(`Dice tray preview: http://127.0.0.1:${PORT}`));

const stop = async () => {
  server.close();
  await client.close().catch(() => undefined);
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
