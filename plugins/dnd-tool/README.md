# dnd-tool (plugin)

This folder is the plugin itself. Claude loads the plugin from this folder only, so keep docs, tests and research outside it.

## Install

In the Claude desktop app, open **Customize > Plugins**, choose **Add marketplace** and enter `knkrc/dnd-tool`, then install **dnd-tool** from the **Discover** tab. The engine runs in Cowork and Claude Code; for chat, open `engine.mcpb` with Claude to install it as a desktop extension.

In Claude Code in a terminal (2.1.275 or later), where the engine needs Node.js 20 or later:

```text
/plugin install dnd-tool --marketplace knkrc/dnd-tool
```

## Contents

| Path | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Plugin manifest |
| `engine.mcpb` | The engine as an MCP Bundle, started through `mcpServers` in `plugin.json`; chat players install the same file as a desktop extension. Built from `src/` by `npm run build`. Do not edit by hand |
| `commands/roll.md` | `/dnd-tool:roll <dice> [adv\|dis] [reason]`: dice rolls through the engine |
| `skills/create-character/SKILL.md` | `/dnd-tool:create-character`: guided character creation in the player's language |
| `skills/dice/SKILL.md` | `/dnd-tool:dice`: picks up dice requests in any language ("zar at", "roll for Stealth") and rolls them with the engine, so the player throws their own dice on the tray |

## Engine tools

They appear in Claude Code as `mcp__plugin_dnd-tool_dnd-tool__<tool>`; in chat they come from the dnd-tool engine extension. Saves live in `~/.dnd-tool/campaigns/`.

In the Claude desktop app, every roll also shows on the dice tray: animated dice and a result card. The player throws their own rolls with its button; the DM's and the monsters' rolls play on their own. The engine still rolls every die; the tray only draws its results.

| Tool | Purpose |
| --- | --- |
| `roll` | Dice rolls the DM makes |
| `player_roll` | Dice the player throws on the dice tray; where no tray is shown, the engine rolls at once |
| `dice_throw` | Used only by the dice tray: rolls the waiting roll once |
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
