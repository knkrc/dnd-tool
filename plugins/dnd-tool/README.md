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
| `.mcp.json` | Starts the bundled engine as the `engine` MCP server, with saves in `${CLAUDE_PLUGIN_DATA}` |
| `server/index.mjs` | The engine, built from `src/` by `npm run build`. Do not edit by hand |
| `commands/roll.md` | `/dnd-tool:roll <dice> [adv\|dis] [reason]`: dice rolls through the engine |
| `skills/create-character/SKILL.md` | `/dnd-tool:create-character`: guided character creation in the player's language |

## Engine tools

They appear in Claude Code as `mcp__plugin_dnd-tool_engine__<tool>`.

| Tool | Purpose |
| --- | --- |
| `roll` | Dice rolls |
| `campaign_create`, `campaign_list` | Campaigns |
| `creation_options`, `ability_scores` | SRD choices and ability score methods for new characters |
| `character_create`, `character_get`, `character_list`, `character_update` | Character sheets and XP |
| `character_level_up` | Leveling up and multiclassing |
| `character_check` | Ability checks, skill checks and saving throws |
| `character_damage`, `character_heal`, `character_temp_hp` | Hit Points |
| `character_death_save`, `character_stabilize` | Characters at 0 HP |
| `character_conditions` | Conditions and Exhaustion |
| `character_spell_slot` | Spell slots and Pact Magic |
| `character_rest` | Short and Long Rests |
| `character_equip` | Armor, Shield and Armor Class |
| `character_attack` | Weapon attacks |
| `combat_start`, `combat_status`, `combat_next_turn`, `combat_damage`, `combat_end` | Initiative, turns and monsters in combat |
| `combat_condition` | Conditions in combat, with optional turn-based durations |
| `monster_stats`, `monster_attack` | SRD stat blocks and monster attacks |

Add when needed: `agents/`, `hooks/hooks.json` (commands reference plugin files through `${CLAUDE_PLUGIN_ROOT}`), `output-styles/`.

## Legal

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
