# Roadmap

| Milestone | Content | Status |
| --- | --- | --- |
| M1 Dice engine | MCP server skeleton, dice notation parser and roller, `/dnd-tool:roll` command, unit and integration tests, live check in Claude Code | Done |
| M2a Campaign storage and character core | Campaign saves, character sheets (abilities, Proficiency Bonus, XP), damage and healing, temporary HP, Death Saving Throws, conditions and Exhaustion, Short and Long Rests | Done |
| M2b SRD class and origin data | The 12 classes (Hit Point Die, saving throws, Hit Points, spell slots and Pact Magic), 4 backgrounds, 9 species, leveling up and multiclassing, spell slots on rests, ability checks, skill checks and saving throws | Done |
| M2c Character creation | `create-character` skill in Turkish and English; ability score methods, background increases, class skill choices, languages and Starting Equipment checked by the engine | Done; species traits, feats, class features and Armor Class are not applied yet |
| M3a Combat core | Armor and Armor Class, SRD weapons and weapon attacks, Initiative, turns and rounds, monsters as combatants with AC and Hit Points | Done |
| M3b Monsters and conditions | 10 SRD stat blocks with their attacks, monster conditions, conditions that end at a turn boundary | Done; more stat blocks and monster saving throws later |
| Desktop app | The plugin targets the Claude desktop app: the engine ships as an MCP Bundle inside the plugin (Cowork and Claude Code) and installs as a desktop extension for chat; saves move to `~/.dnd-tool`, shared by all three | Done in Claude Code; chat and Cowork still to be tried in the app |
| Dice tray | Animated d4 to d20 and d100 with a result card in Turkish and English; the player throws their own checks, saves, attacks, death saves and dice; DM and monster rolls play on their own; a browser preview with the real engine | Done. In the Claude desktop app's chat (0.2.1, 2026-12-18) a DM roll shows animated dice and the result card. 0.2.2 makes the tray follow the conversation's language and tells Claude to use `player_roll` when the player asks for a roll; in the app, Claude then used `player_roll`, but the tray lost the waiting roll. 0.2.3 keeps waiting rolls on disk for every engine process and keeps the button through host errors; the throw then worked in the app, but Claude refuses messages from MCP Apps in chat. 0.2.4: `player_roll` waits while the player throws and answers Claude with the result; a late throw is read with `roll_result` |
| M4 AI Dungeon Master | A DM skill the player starts (no hooks, no forced output style), Turkish and English narration, a campaign summary when a game starts, session log and recap | Planned |
| M5 SRD data | Import SRD 5.2.1 with the required attribution | Planned |
| M6 Release | Evals with `claude plugin eval`, CI, first tagged release on GitHub with `engine.mcpb` attached | Planned |
| M7 DM assistant | Tools for a human DM at the table | Later |
