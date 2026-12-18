# dnd-tool

Open-source, fifth edition (5E) compatible toolkit (2024 rules, SRD 5.2.1): a plugin for the Claude desktop app (chat, Cowork and Claude Code) with a bundled TypeScript MCP server. It is an optional extension that players turn on for fun, never a separate app. Decisions: `docs/decisions.md`. Roadmap: `docs/roadmap.md`. SRD source and rule references: `docs/srd.md`. Market research (Turkish): `docs/research/`.

## Layout

- `.claude-plugin/marketplace.json`: repository-level marketplace that lists `./plugins/dnd-tool`.
- `plugins/dnd-tool/`: the plugin. Claude loads the plugin from this folder only; keep docs, tests and research outside it.
- `plugins/dnd-tool/skills/`: skills such as `create-character` and `dice`; they tell Claude to use the engine (`creation_options`, `player_roll`) instead of answering from memory. In chat, a skill's description is what makes Claude reach for the engine: the extension's `instructions` alone did not stop Claude from making up dice.
- `plugins/dnd-tool/engine.mcpb`: the engine as an MCP Bundle (a zip of `manifest.json`, `server/index.mjs` and `LICENSE`), started through `"mcpServers": "./engine.mcpb"` in `plugin.json`. `scripts/build.mjs` bundles `src/` with esbuild, writes the manifest from `plugin.json` and packs it with a fixed timestamp, so the file changes only when the engine does. Never edit it by hand; commit it together with the source change. `build/engine/` holds the unpacked copy and is not committed.
- `src/dice/`: notation parser and roller. `src/data/`: SRD class, background and species data. `src/rules/`: pure rule functions (a sheet in, a new sheet and events out). `src/campaign/`: JSON storage. `src/combat/`: Initiative, turns and monster combatants (saved as `combat.json` in the campaign folder). `src/tools/`: MCP tool registration. `src/server.ts` wires them together; `src/index.ts` is the stdio entry point.
- `src/ui/`: the dice tray, an MCP Apps view. `display-types.ts` is shared with the browser code; `dice-display.ts` builds what the tray shows from the engine's results; `widget/` is the browser code (pure geometry in `geometry.ts`, the canvas in `dice3d.ts`, the result card, Turkish and English words), bundled by `scripts/build.mjs` into one HTML file in the bundle (`server/ui/dice-tray.html`). `src/tools/dice-tray.ts` registers the view and the `player_roll` and `dice_throw` tools.
- `scripts/preview-tray.mjs`: plays the host in a browser with the real engine (`npm run preview:tray`, or `--static` for `build/preview/index.html`, which needs no server).
- `test/`: Vitest unit tests, plus `test/server.test.ts`, which unpacks `engine.mcpb`, starts it with the command from its manifest and drives it through the MCP client SDK with a temporary data folder.

## Commands

- `npm run typecheck` (engine and tray, two tsconfigs), `npm test` (builds first), `npm run build`
- Load the plugin from disk: `claude --plugin-dir ./plugins/dnd-tool`. Inside a running session, `/reload-plugins` reloads plugins.
- Headless check that the engine starts: `claude -p "Reply OK" --plugin-dir ./plugins/dnd-tool --output-format stream-json --verbose`; the init event lists `plugin:dnd-tool:dnd-tool` as connected.
- Live check (uses your Claude account, about one cent with Haiku): `DND_TOOL_DATA_DIR=<temporary folder> claude -p "/dnd-tool:roll 1d20+5 adv Stealth" --plugin-dir ./plugins/dnd-tool --model haiku --output-format stream-json --verbose`. Claude Code passes its environment to the engine, so live checks never touch real saves in `~/.dnd-tool`.
- Inspect the bundle: `npx mcpb info plugins/dnd-tool/engine.mcpb`, `npx mcpb validate build/engine/manifest.json`. To try it in the desktop app's chat, open `plugins/dnd-tool/engine.mcpb` with Claude.
- Validate: `claude plugin validate ./plugins/dnd-tool --strict` and `claude plugin validate .`
- Plugin directory readiness: `claude plugin validate ./plugins/dnd-tool --profile directory`
- Release tag: `claude plugin tag ./plugins/dnd-tool` creates `{name}--v{version}`.
- `version` lives in `plugins/dnd-tool/.claude-plugin/plugin.json` and `SERVER_VERSION` in `src/server.ts` (a test keeps them equal); the marketplace entry does not repeat it.

## Rules

- Content: bundle only SRD 5.2.1 material (CC-BY-4.0), plus SRD 5.1 if 2014 rules are added. Never copy text from other Wizards of the Coast books, D&D Beyond, or 5etools. Keep the verbatim attribution from `docs/srd.md` in both READMEs and add no other attribution to Wizards; "5E compatible" wording is allowed.
- Rules come from the SRD text in `.cache/srd/` (`docs/srd.md` explains how to recreate it), not from memory. Record the SRD section in `docs/srd.md`, and test with the SRD's worked example when it gives one.
- Code: never copy code from other D&D projects. The closest ones are AGPL-3.0, CC BY-NC-SA, proprietary or unlicensed.
- Mechanics: dice results and state changes (HP, spell slots, conditions, XP) must come from the engine, never from numbers the model makes up. The engine reports facts (for example a natural 20); skills apply judgment.
- Dice tray: tools that roll carry `_meta.ui.resourceUri`. The tray only draws the `display` the engine built and never rolls. A player's own roll goes through `player_roll`, which holds it until the player presses the button; `dice_throw` (hidden from the model with `visibility: ["app"]`) rolls it once, and asking again returns the same result. Where the client does not advertise the MCP Apps UI capability, `player_roll` rolls at once. Rolling tools and `player_roll` take `language`, the language the user writes in: the tray's button and words follow it, then the label's language, then the app's locale. The engine's `instructions` tell the model to roll only with the engine and to use `player_roll` for the player's own dice; keep them when changing tools. The tray's iframe loads nothing from other origins: keep it self-contained. Claude Desktop caches views: after installing a new bundle, quit Claude fully (Cmd+Q).
- Where it runs: the plugin's skills and commands work in chat, Cowork and Claude Code, but plugins start local MCP servers only in Cowork and Claude Code. In chat, players install the same `engine.mcpb` as a desktop extension. Keep everything opt-in: no hooks that run in every session.
- Player data: campaigns live in `~/.dnd-tool/campaigns/<id>/`, shared by chat, Cowork and Claude Code; the engine also takes `--data-dir` or `DND_TOOL_DATA_DIR`. Never write to `${CLAUDE_PLUGIN_ROOT}`; it is replaced on plugin updates.
- Languages: code, docs and tool output in English; narration follows the player's language (Turkish and English).
- MCP tools appear in Claude Code as `mcp__plugin_dnd-tool_dnd-tool__<tool>`: Claude Code names the server after the bundle's `name`. Pre-allow specific tools in command frontmatter, not wildcards. In skill and command text, name tools by their short names (`roll`, `character_create`), because in chat the same tools come from the desktop extension.
- Claude Code hands the model a tool's `structuredContent` (as JSON), not its text `content`, so everything the model needs must be in `structuredContent`. MCP tools load on demand through ToolSearch, so tool names and descriptions must be easy to find.
- MCP SDK: v2 (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`). TypeScript 6+ needs `"types": ["node"]` in tsconfig.
- Output styles: do not set `force-for-plugin: true`. It applies the style automatically whenever the plugin is enabled, which would turn every session, coding included, into narration.
- Hooks: prefer `node` (players already need it for the engine) over `bun`.
