# Decisions

Taken on 2026-12-14, before development started; decisions 11 and 12 were added on 2026-12-17, when the desktop app became the target. Update this file when a decision changes.

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Scope | A shared rules engine first (dice, characters, combat), then an AI Dungeon Master mode where Claude runs the game. A mode that assists a human DM comes later. |
| 2 | Rules | 2024 rules from SRD 5.2.1. Data carries an `edition` field so SRD 5.1 (2014 rules) can be added later. |
| 3 | Languages | Code, docs and README in English. In-game narration in Turkish and English. |
| 4 | Architecture | A plugin for the Claude desktop app with skills and commands, plus a TypeScript MCP server (the engine). The engine is built into one file and packed as an MCP Bundle, `engine.mcpb`, inside the plugin. |
| 5 | MCP SDK | MCP TypeScript SDK v2 (`@modelcontextprotocol/server`), the stable release line. |
| 6 | Dice | Results come from `crypto.randomInt` inside the engine. The model never produces dice results. |
| 7 | Player data | Campaigns live in `~/.dnd-tool/campaigns/<id>/`: `campaign.json`, `characters/<id>.json` and an append-only `log.jsonl`. Chat, Cowork and Claude Code share this folder, so a campaign started in one continues in the others, and it survives updates and uninstalls. The engine also takes `--data-dir` or `DND_TOOL_DATA_DIR`. Nothing is written to `${CLAUDE_PLUGIN_ROOT}`, which is replaced on updates. |
| 8 | Distribution | GitHub repository `knkrc/dnd-tool`, installable through its own marketplace manifest: in the desktop app under Customize > Plugins, in Claude Code with `/plugin install`. |
| 9 | License | MIT for code. SRD content, once added, stays under CC-BY-4.0 with the attribution the SRD requires. |
| 10 | Name | `dnd-tool` is a working name. The final name should not use Wizards of the Coast trademarks. |
| 11 | Where it runs | Inside the Claude desktop app only (chat, Cowork and Code), as an optional extension the player turns on for fun: no separate app, no hosted server, no account. Claude on the web and on mobile is out of scope. |
| 12 | Packaging | One bundle, two uses. The plugin starts `engine.mcpb` in Cowork and Claude Code. Plugins don't start local MCP servers in chat, so chat players open the same file to install it as a desktop extension; Claude for macOS and Windows ships Node.js, so they install nothing else. Claude Code in a terminal needs Node.js 20 or later. The bundle is packed with a fixed timestamp, so it changes only when the engine does. Everything stays opt-in: no hooks that run in every session, no forced output style. |
| 13 | Dice tray | Rolls show as animated dice and a result card in an MCP Apps view inside Claude. Players throw their own rolls with a button; the DM's and the monsters' rolls play on their own. The engine still rolls: the tray holds a player's roll until the button is pressed and then asks the engine to roll it once. Decided on 2026-12-17. |
