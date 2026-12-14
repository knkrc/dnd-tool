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
```

`flow.txt` follows the reading order and suits prose; the `-layout` text keeps table columns.

## Where each rule comes from

| Code | SRD 5.2.1 section |
| --- | --- |
| `src/tools/dice.ts`: advantage and disadvantage cancel out | Playing the Game: Advantage/Disadvantage |
| `src/rules/abilities.ts` | Character Creation: Ability Scores and Modifiers table |
| `src/rules/advancement.ts` | Character Creation: Character Advancement table |
| `src/rules/hitpoints.ts` | Playing the Game: Damage and Healing (Hit Points, Resistance and Vulnerability, Healing, Dropping to 0 Hit Points, Death Saving Throws, Stabilizing a Character, Temporary Hit Points) |
| `src/rules/rest.ts` | Rules Glossary: Short Rest, Long Rest, Hit Point Dice |
| `src/rules/conditions.ts`, `src/rules/status.ts` | Rules Glossary: condition entries, Exhaustion |

Tests quote the SRD's own worked examples where it gives one (temporary Hit Points, Resistance and Vulnerability order, massive damage, healing above the maximum, temporary Hit Points not stacking).
