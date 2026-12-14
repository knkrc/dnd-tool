# dnd-tool (plugin)

This folder is the Claude Code plugin itself. Claude Code loads the plugin from this folder only, so keep docs, tests and research outside it.

## Install

Inside Claude Code 2.1.275 or later:

```text
/plugin install dnd-tool --marketplace knkrc/dnd-tool
```

Players need Node.js 20 or later: the engine runs as a local MCP server.

## Contents

| Path | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Plugin manifest |
| `.mcp.json` | Starts the bundled engine as the `engine` MCP server |
| `server/index.mjs` | The engine, built from `src/` by `npm run build`. Do not edit by hand |
| `commands/roll.md` | `/dnd-tool:roll <dice> [adv\|dis] [reason]`: dice rolls through the engine |

The engine's tools appear in Claude Code as `mcp__plugin_dnd-tool_engine__<tool>`.

Add when needed: `skills/`, `agents/`, `hooks/hooks.json` (commands reference plugin files through `${CLAUDE_PLUGIN_ROOT}`), `output-styles/`.
