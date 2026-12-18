// Entry point of the bundled engine: an MCP server on stdio.
// stdout carries the protocol, so never log there; use stderr.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.js";

/** --data-dir, then DND_TOOL_DATA_DIR, then ~/.dnd-tool. */
function resolveDataDir(): string {
  const { values } = parseArgs({ options: { "data-dir": { type: "string" } }, strict: false });
  const fromArgs = values["data-dir"];
  const candidate = typeof fromArgs === "string" ? fromArgs : process.env.DND_TOOL_DATA_DIR;
  // A literal "${...}" means the host did not expand a variable; never create a folder with that name.
  if (candidate && !candidate.includes("${")) return candidate;
  if (candidate) console.error(`dnd-tool engine: ignoring unexpanded data dir "${candidate}".`);
  return join(homedir(), ".dnd-tool");
}

/** The dice tray's view sits next to this bundle (see scripts/build.mjs). */
function readDiceTray(): string | undefined {
  try {
    return readFileSync(new URL("./ui/dice-tray.html", import.meta.url), "utf8");
  } catch {
    console.error("dnd-tool engine: ui/dice-tray.html is missing; the dice tray shows a note instead.");
    return undefined;
  }
}

await createServer({ dataDir: resolveDataDir(), diceTrayHtml: readDiceTray() }).connect(new StdioServerTransport());
