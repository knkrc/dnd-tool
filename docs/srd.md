# SRD 5.2.1 source

Rules and data in this project come only from the System Reference Document 5.2.1, which Wizards of the Coast publishes under CC-BY-4.0.

## Attribution

Every distribution of this project carries this statement, copied verbatim from the SRD's Legal Information section:

> This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

The same section asks for no other attribution to Wizards. Describing the work as "compatible with fifth edition" or "5E compatible" is allowed.

## Source file

| | |
| --- | --- |
| URL | https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf |
| Size | 6,031,375 bytes, 364 pages |
| SHA-256 | `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87` |
| Downloaded | 2026-12-14 |

The PDF and its extracted text stay out of git (`.cache/` is ignored). To recreate them with poppler's `pdftotext`:

```bash
mkdir -p .cache/srd
curl -fL -o .cache/srd/SRD_CC_v5.2.1.pdf https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf
shasum -a 256 .cache/srd/SRD_CC_v5.2.1.pdf
pdftotext .cache/srd/SRD_CC_v5.2.1.pdf .cache/srd/SRD_CC_v5.2.1.flow.txt
pdftotext -layout .cache/srd/SRD_CC_v5.2.1.pdf .cache/srd/SRD_CC_v5.2.1.txt
pdftotext -raw .cache/srd/SRD_CC_v5.2.1.pdf .cache/srd/SRD_CC_v5.2.1.raw.txt
```

`flow.txt` follows the reading order and suits prose; the `-layout` text keeps table columns; the `-raw` text keeps monster stat blocks whole.

## Where each rule comes from

| Code | SRD 5.2.1 section |
| --- | --- |
| `src/tools/dice.ts`: advantage and disadvantage cancel out | Playing the Game: Advantage/Disadvantage |
| `src/rules/abilities.ts` | Character Creation: Ability Scores and Modifiers table |
| `src/rules/advancement.ts` | Character Creation: Character Advancement table |
| `src/rules/hitpoints.ts` | Playing the Game: Damage and Healing (Hit Points, Resistance and Vulnerability, Healing, Dropping to 0 Hit Points, Death Saving Throws, Stabilizing a Character, Temporary Hit Points) |
| `src/rules/rest.ts` | Rules Glossary: Short Rest, Long Rest, Hit Point Dice |
| `src/rules/conditions.ts`, `src/rules/status.ts` | Rules Glossary: condition entries, Exhaustion |
| `src/data/classes.ts` | Classes: Core <Class> Traits tables (primary ability, Hit Point Die, saving throws) and the Spellcasting Ability of each Spellcasting or Pact Magic feature; Character Creation: Level 1 Hit Points by Class and Fixed Hit Points by Class tables |
| `src/rules/spellcasting.ts` | Character Creation: Multiclassing, Spell Slots and the Multiclass Spellcaster table (checked against the Paladin and Ranger tables); Warlock Features table (Pact Magic) |
| `src/rules/spell-slots.ts`, `src/rules/rest.ts` | Spellcasting features: "You regain all expended slots when you finish a Long Rest"; Pact Magic: "when you finish a Short or Long Rest" |
| `src/rules/leveling.ts` | Character Creation: Gaining a Level; Multiclassing: Prerequisites, Hit Points and Hit Point Dice |
| `src/rules/character.ts` (view) | Character Creation: Passive Perception, Spell save DC and Spell attack bonus formulas |
| `src/rules/skills.ts` | Playing the Game: Skills table |
| `src/rules/checks.ts` | Playing the Game: D20 Tests (success when the total equals or exceeds the target number); Rules Glossary: Exhaustion, Poisoned, Restrained, Paralyzed, Petrified, Stunned, Unconscious |
| `src/data/origins.ts` | Character Origins: Background Descriptions (including Equipment); Species Descriptions (size, Speed, Darkvision, Dwarven Toughness); Character Creation: Standard Languages table |
| `src/data/equipment.ts` | Equipment: Armor table; Weapons table |
| `src/rules/armor.ts`, `src/rules/equip.ts` | Character Creation: base Armor Class 10 plus the Dexterity modifier; Equipment: Armor table and Shield; Barbarian and Monk: Unarmored Defense; Core <Class> Traits tables: Armor Training |
| `src/rules/attack.ts` | Character Creation: melee and ranged attack bonus; Playing the Game: natural 20 and natural 1 on attack rolls, Critical Hits, damage can be 0 but not negative; Equipment: Finesse, Thrown and Versatile properties; Core <Class> Traits tables: Weapon Proficiencies |
| `src/data/monsters.ts` | Monsters and Animals: Ghoul, Gnoll Warrior, Goblin Warrior, Kobold Warrior, Ogre, Skeleton, Warrior Infantry, Wolf, Worg, Zombie (read from `pdftotext -raw` output, which keeps two-column stat blocks in order) |
| `src/rules/monster-attack.ts` | Monster stat block attacks; Playing the Game: Critical Hits ("If the attack involves other damage dice ... you also roll those dice twice") |
| `src/combat/combat.ts` | Playing the Game, Combat: Initiative (a Dexterity check, one roll for a group of identical creatures, Disadvantage when surprised); Dropping to 0 Hit Points: Monster Death |
| `src/rules/creation.ts` | Character Creation, Step 3: Standard Array, Random Generation, Ability Score Point Costs table; Step 2 and Background Descriptions: background ability increases; Core <Class> Traits tables: Skill Proficiencies and Starting Equipment |

Tests quote the SRD's own worked examples where it gives one (temporary Hit Points, Resistance and Vulnerability order, massive damage, healing above the maximum, temporary Hit Points not stacking, the Ranger 4 / Sorcerer 3 spell slots).

## Interpretations

Where the SRD text leaves a choice open, the engine does this:

- Gaining a level raises current Hit Points by the same amount as the maximum (the SRD only mentions the maximum).
- The fixed Hit Points per level also get the "minimum of 1" that the SRD states for the rolled value.
- Multiclass spell slots add Paladin and Ranger levels together before halving and rounding up.
- At 0 HP, damage that temporary Hit Points absorb completely doesn't cause a Death Saving Throw failure.
- Regaining Hit Points from 0 removes the Unconscious condition, whatever caused it.
- Weapon proficiency and armor training come from the starting class only; a later class's partial proficiencies are not added.
- Initiative ties go to the higher Initiative bonus, then by name; the GM can reorder them.
- Without armor, the engine uses the best Unarmored Defense the character's classes allow.
- On attack rolls the engine applies Poisoned; other conditions on the attacker are listed for the DM to apply.
- Monster attack damage of several types is applied to the target as one total; the DM handles resistances by type.
- Timed conditions end after a set number of a chosen combatant's turn starts or ends; the DM picks the count that matches the SRD wording.
