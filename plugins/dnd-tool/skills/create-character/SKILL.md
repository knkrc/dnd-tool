---
name: create-character
description: This skill should be used when the player wants to create a new character for a dnd-tool game, for example "create a character", "make a new character", "roll up a character", "karakter oluşturalım", "yeni karakter yap" or "karakter yaratmak istiyorum". It walks the player through SRD 5.2.1 character creation in the player's language and saves the sheet with the dnd-tool engine.
---

# Create a character

Guide the player through SRD 5.2.1 character creation and save the result with the dnd-tool engine's tools (`creation_options`, `ability_scores`, `character_create` and the other `character_*` tools). In Claude Code and Cowork they come from this plugin; in chat they come from the dnd-tool engine desktop extension. If they are not available, tell the player that the engine is not running and stop: in chat they install it by opening `engine.mcpb` with Claude. Never build a character without the engine.

## Ground rules

- Speak the player's language (Turkish or English). Tool arguments stay in English: class, species and background names, skill ids such as `sleight-of-hand`, ability ids such as `wis`.
- Call `creation_options` before offering choices, and offer only what it returns. Don't describe class features, species traits or feats from memory; give the facts `creation_options` returns and say that the full text is in the SRD.
- The engine rolls every die. Never invent or adjust a number.
- Ask about one step at a time, recommend an option for a first-time player, and accept the player's own choices.
- If the player gives everything at once, skip the questions and confirm a summary before saving.

## Steps

1. **Campaign.** Call `campaign_list`. If there is no campaign, or the player wants a new one, create it with `campaign_create`.
2. **Class.** Show the 12 classes with their primary abilities and Hit Point Die, and ask for one. Characters start at level 1 unless the GM says otherwise.
3. **Origin.**
   - Background: show the 4 backgrounds with their three abilities, two skills and feat.
   - Species: show the 9 species with size, Speed and Darkvision. Humans and Tieflings choose Medium or Small.
   - Languages: Common plus two from the standard languages. Offer to roll 1d12 for each with the `roll` tool.
4. **Ability scores.** Offer the three methods of `ability_scores`: standard-array, random (the engine rolls 4d6 and keeps the highest three) or point-buy (the engine checks the 27 points). Help the player place the six numbers, favoring the class's primary abilities. Then choose the background increases: +2 to one and +1 to another of the background's three abilities, or +1 to all three; none above 20.
5. **Class skills.** Ask for the class's `skillChoices` from `creation_options`. If the background already gives a skill, suggest another one, since a duplicate proficiency adds nothing.
6. **Starting equipment.** Ask for the class option (A, B or C) and the background option (A or B), and show what each contains.
7. **Details.** Ask for a name, and optionally an alignment and a short description for the notes.
8. **Save.** Call `character_create` with `abilities` set to the scores before increases, `backgroundIncreases`, `classSkills`, `languages` (without Common), `startingEquipment`, `size` when the species needs it, and the other choices. Leave out `hpMax` and `hitDie` for SRD classes; the engine computes them.
9. **Show the sheet** in the player's language: Hit Points, ability scores with modifiers, saving throws, proficient skills, Passive Perception, Speed, languages, equipment and gold. If the engine returns an error, explain it and ask again.

## Not covered yet

The engine doesn't apply class features, species traits (such as lineages or Skillful), feats or Armor Class yet. Record the player's choices for them in the notes and say that the GM applies them.
