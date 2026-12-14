# Decisions

Taken on 2026-12-14, before development started. Update this file when a decision changes.

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Scope | A shared rules engine first (dice, characters, combat), then an AI Dungeon Master mode where Claude runs the game. A mode that assists a human DM comes later. |
| 2 | Rules | 2024 rules from SRD 5.2.1. Data carries an `edition` field so SRD 5.1 (2014 rules) can be added later. |
| 3 | Languages | Code, docs and README in English. In-game narration in Turkish and English. |
| 4 | Architecture | A Claude Code plugin that bundles a TypeScript MCP server named `engine`. The server is built into one file inside the plugin, so players only need Node.js 20 or later. |
| 5 | MCP SDK | MCP TypeScript SDK v2 (`@modelcontextprotocol/server`), the stable release line. |
| 6 | Dice | Results come from `crypto.randomInt` inside the engine. The model never produces dice results. |
| 7 | Player data | Campaigns live in `${CLAUDE_PLUGIN_DATA}/campaigns/<id>/`: `campaign.json`, `characters/<id>.json` and an append-only `log.jsonl`. That folder survives plugin updates; `${CLAUDE_PLUGIN_ROOT}` does not. The engine takes `--data-dir` or `DND_TOOL_DATA_DIR`, and falls back to `~/.dnd-tool` outside Claude Code. |
| 8 | Distribution | GitHub repository `knkrc/dnd-tool`, installable through its own marketplace manifest. |
| 9 | License | MIT for code. SRD content, once added, stays under CC-BY-4.0 with the attribution the SRD requires. |
| 10 | Name | `dnd-tool` is a working name. The final name should not use Wizards of the Coast trademarks. |
