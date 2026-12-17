# Roadmap

| Milestone | Content | Status |
| --- | --- | --- |
| M1 Dice engine | MCP server skeleton, dice notation parser and roller, `/dnd-tool:roll` command, unit and integration tests, live check in Claude Code | Done |
| M2a Campaign storage and character core | Campaign saves, character sheets (abilities, Proficiency Bonus, XP), damage and healing, temporary HP, Death Saving Throws, conditions and Exhaustion, Short and Long Rests | Done |
| M2b SRD class and origin data | The 12 classes (Hit Point Die, saving throws, Hit Points, spell slots and Pact Magic), 4 backgrounds, 9 species, leveling up and multiclassing, spell slots on rests, ability checks, skill checks and saving throws | Done |
| M2c Character creation | `create-character` skill in Turkish and English; ability score methods, background increases, class skill choices, languages and Starting Equipment checked by the engine | Done; species traits, feats, class features and Armor Class are not applied yet |
| M3a Combat core | Armor and Armor Class, SRD weapons and weapon attacks, Initiative, turns and rounds, monsters as combatants with AC and Hit Points | Done |
| M3b Monsters and conditions | 10 SRD stat blocks with their attacks, monster conditions, conditions that end at a turn boundary | Done; more stat blocks and monster saving throws later |
| M4 AI Dungeon Master | DM skill and output style with Turkish and English narration, session start summary, session log and recap | Planned |
| M5 SRD data | Import SRD 5.2.1 with the required attribution | Planned |
| M6 Release | Evals with `claude plugin eval`, CI, first tagged release on GitHub | Planned |
| M7 DM assistant | Tools for a human DM at the table | Later |
