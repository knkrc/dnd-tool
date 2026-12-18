---
name: dice
description: This skill should be used when the user asks for a dice roll, check, saving throw, attack or damage roll in a tabletop role-playing game, in any language, for example "zar at", "Gizlilik zarı at", "Algı kontrolü", "saldırı zarı at", "hasarı at", "1d20+5 at", "roll a d20", "roll for Stealth", "make a Perception check" or "roll damage". It rolls with the dnd-tool engine, never with code or made-up numbers, and lets the player throw their own dice on the dice tray.
---

# Dice

Every die comes from the dnd-tool engine's tools. Never roll with code, a shell, a calculator or a number you choose, and never repeat or change a result the engine gave. If the engine's tools are not available, tell the player that the dnd-tool engine is not running and stop: in chat they install it by opening `engine.mcpb` with Claude.

## Who rolls

- The player's own roll: `player_roll`. This covers any dice the player asks for, even when they ask you to roll ("zar at", "roll for me"), and their checks, saving throws, attacks, damage and Death Saving Throws. Pass `tool` (the tool that makes the roll), its `arguments`, a short `label` in the player's language and `language`, the language the user writes in (`tr`, `en`).
- The DM's roll (monsters, NPCs, secret rolls): `roll`, `monster_attack` or the other tools directly, with `language` too.

## Reading the request

- In Turkish, "Gizlilik" is Stealth: "Gizlilik zarı" asks for a Stealth check, never to keep a roll secret. Other skills: Akrobasi (Acrobatics), Hayvan Terbiyesi (Animal Handling), Arkana (Arcana), Atletizm (Athletics), Aldatma (Deception), Tarih (History), Sezgi (Insight), Gözdağı (Intimidation), Araştırma (Investigation), Tıp (Medicine), Doğa (Nature), Algı (Perception), Performans (Performance), İkna (Persuasion), Din (Religion), El Çabukluğu (Sleight of Hand), Hayatta Kalma (Survival). Abilities: Kuvvet (Strength), Çeviklik (Dexterity), Dayanıklılık (Constitution), Zeka (Intelligence), Bilgelik (Wisdom), Karizma (Charisma).
- "Avantajlı" is Advantage and "dezavantajlı" is Disadvantage: set `advantage` or `disadvantage`.
- Tool arguments stay in English: skill ids such as `stealth` or `sleight-of-hand`, ability ids such as `dex`.
- When the player has a character in a campaign (the conversation names one, or `campaign_list` and `character_list` show it), roll their checks and saves with `character_check` and their weapon attacks with `character_attack` through `player_roll`, so the modifiers come from the sheet.
- Otherwise use tool `roll`. Its arguments are `expression` (for example `1d20` for a check, `1d20+5` with a modifier the player gave, `2d6+3` for damage), `reason`, and `advantage` or `disadvantage`. Don't hold the roll back to ask for a modifier.
- A full call looks like this: `player_roll` with `{ "tool": "roll", "arguments": { "expression": "1d20", "reason": "Gizlilik" }, "label": "Gizlilik", "language": "tr" }`.

## After the call

- Status `thrown`: the call waited while the player threw on the dice tray, and the result is in the answer. Continue the scene from it.
- Status `waiting`: the player has not thrown yet. Reply with one short line in the player's language, for example "Zarını at!", and end your turn. When the player writes again (for example "attım"), call `roll_result` with the `rollId` first, then continue from its result.
- Status `rolled` (this app shows no tray): give the total and the engine's breakdown in one line, then continue.
- The DM's rolls also show on the tray; describe what happens in a sentence or two.
- Mention a natural 20 or a natural 1 when the engine reports one.
