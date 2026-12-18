// Builds the engine and its dice tray, and packs them as an MCP Bundle:
// plugins/dnd-tool/engine.mcpb. The plugin starts that file in Claude Code and
// Cowork; in the Claude desktop app's chat, players open the same file to
// install it as a desktop extension. build/engine/ keeps the unpacked bundle
// for debugging; it is not committed.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { validateManifest } from "@anthropic-ai/mcpb/node";
import { build } from "esbuild";
import { zipSync } from "fflate";

const OUT = "build/engine";
const BUNDLE = "plugins/dnd-tool/engine.mcpb";
// A fixed time makes the same input pack to the same bytes, so the committed
// bundle changes only when the engine does. fflate reads the date in local
// time, so it is built from local fields to give every time zone the same bytes.
const FIXED_TIME = new Date(2026, 0, 1);

const plugin = JSON.parse(readFileSync("plugins/dnd-tool/.claude-plugin/plugin.json", "utf8"));
const attribution = readFileSync("plugins/dnd-tool/README.md", "utf8").match(
  /^This work includes material from the System Reference Document 5\.2\.1.*$/m,
)?.[0];
if (!attribution) throw new Error("SRD attribution not found in plugins/dnd-tool/README.md");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

await build({
  entryPoints: ["src/index.ts"],
  outfile: `${OUT}/server/index.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  legalComments: "eof",
  // CommonJS dependencies bundled into ESM still call require() for Node built-ins.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});

// The dice tray (src/ui/widget) runs in the host's sandboxed iframe, which
// blocks scripts from other origins: everything goes inline into one HTML file.
const tray = await build({
  entryPoints: ["src/ui/widget/main.ts"],
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: true,
  legalComments: "eof",
  write: false,
  logLevel: "warning",
});
const trayScript = tray.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const trayHtml = readFileSync("src/ui/widget/index.html", "utf8").replace("/*__DICE_TRAY_SCRIPT__*/", () => trayScript);
mkdirSync(`${OUT}/server/ui`, { recursive: true });
writeFileSync(`${OUT}/server/ui/dice-tray.html`, trayHtml);
console.log(`  ${OUT}/server/ui/dice-tray.html  ${(trayHtml.length / 1024).toFixed(0)}kb`);

// Manifest version 0.2 is what `mcpb init` writes and every MCPB host reads.
const manifest = {
  manifest_version: "0.2",
  name: plugin.name,
  display_name: "dnd-tool engine",
  version: plugin.version,
  description:
    "Dice, characters and combat for fifth edition (5E) compatible games (2024 rules, SRD 5.2.1). The engine rolls every die and keeps the character sheets.",
  long_description: [
    "The rules engine of dnd-tool: it rolls dice, creates and updates characters, runs combat with SRD monsters and applies the 2024 rules, so the numbers never come from the model.",
    "Saves stay on your computer in `~/.dnd-tool`, shared by chat, Cowork and Claude Code.",
    attribution,
  ].join("\n\n"),
  author: plugin.author,
  homepage: plugin.homepage,
  repository: { type: "git", url: plugin.repository },
  license: plugin.license,
  keywords: plugin.keywords,
  server: {
    type: "node",
    entry_point: "server/index.mjs",
    mcp_config: { command: "node", args: ["${__dirname}/server/index.mjs"] },
  },
  compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=20" } },
};
writeFileSync(`${OUT}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(`${OUT}/LICENSE`, readFileSync("LICENSE"));
if (!validateManifest(`${OUT}/manifest.json`)) throw new Error("engine manifest is not valid");

// Same entry format as `mcpb pack` (Unix permissions in the external attributes).
const entry = (path) => [readFileSync(`${OUT}/${path}`), { os: 3, attrs: 0o644 << 16 }];
const zip = zipSync(
  {
    "manifest.json": entry("manifest.json"),
    "server/index.mjs": entry("server/index.mjs"),
    "server/ui/dice-tray.html": entry("server/ui/dice-tray.html"),
    LICENSE: entry("LICENSE"),
  },
  { level: 9, mtime: FIXED_TIME },
);
writeFileSync(BUNDLE, zip);
console.log(`Packed ${BUNDLE} (${(zip.length / 1024).toFixed(0)} KB)`);
