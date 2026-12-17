# dnd-tool

Working name. An open-source Dungeons & Dragons toolkit (2024 rules, SRD 5.2.1) that runs inside [Claude Code](https://claude.com/claude-code) as a plugin.

**Status:** early development. Dice, campaigns and character sheets work; class data, combat and the AI Dungeon Master mode come next. See [docs/roadmap.md](docs/roadmap.md).

## What it does today

- `/dnd-tool:create-character`: builds a level 1 character step by step in Turkish or English. The engine offers the SRD options, rolls or checks ability scores (Standard Array, 4d6 drop lowest, 27-point buy), applies background increases, checks class skill choices and fills in Starting Equipment.
- `/dnd-tool:roll 1d20+5`: rolls dice with the bundled engine and shows every die. Supports `NdM`, modifiers, keep or drop (`4d6kh3`, `2d20kl1`, `4d6dl1`), `d%`, and advantage or disadvantage (`/dnd-tool:roll 1d20+3 adv Stealth`).
- Campaigns and character sheets: Claude saves them and applies the 2024 rules for damage, healing, temporary Hit Points, Death Saving Throws, conditions, Exhaustion and Short and Long Rests through the engine's tools. Saves live in the plugin's data folder and survive plugin updates.
- SRD classes, backgrounds and species: the engine knows the 12 classes, 4 backgrounds and 9 species of SRD 5.2.1, so it fills in Hit Points, saving throws, skills, Speed and spell slots, levels characters up (including multiclassing) and tracks spell slots and Pact Magic.
- Checks and saving throws: the engine rolls them with the right modifiers, Proficiency Bonus, Exhaustion and condition effects, and compares them with the DC.
- Combat: Armor Class from SRD armor and Shields, weapon attacks with the SRD weapons (Finesse, Versatile, Critical Hits), Initiative, turn order and rounds, and monsters with AC and Hit Points that die at 0.
- Monsters: 10 SRD stat blocks (from Kobold Warrior to Ogre) whose attacks the engine rolls and applies, and conditions that end on their own at the start or end of a turn.
- Dice results and every change to a character come from the engine, never from numbers the model makes up. Each change is also written to the campaign's log.

## Install (after the first release)

Inside Claude Code 2.1.275 or later:

```text
/plugin install dnd-tool --marketplace knkrc/dnd-tool
```

On older versions, add the marketplace first:

```text
/plugin marketplace add knkrc/dnd-tool
/plugin install dnd-tool@dnd-tool
```

Players need Node.js 20 or later.

## Develop

Requires Node.js 20 or later and Claude Code.

```bash
npm install
npm run typecheck
npm test                 # builds the engine, then runs unit and integration tests
claude --plugin-dir ./plugins/dnd-tool
```

`npm run build` bundles `src/` into `plugins/dnd-tool/server/index.mjs`. Commit the bundle together with the source change.

Validate the manifests:

```bash
claude plugin validate ./plugins/dnd-tool --strict
claude plugin validate .
```

## Repository layout

| Path | Purpose |
| --- | --- |
| `.claude-plugin/marketplace.json` | Makes this repository installable as a plugin marketplace |
| `plugins/dnd-tool/` | The plugin: command, MCP config and the bundled engine |
| `src/` | TypeScript source of the engine (MCP server): `dice/`, `rules/`, `campaign/`, `tools/` |
| `test/` | Unit tests and an integration test that drives the built engine |
| `docs/` | Decisions, roadmap and research |
| `CLAUDE.md` | Instructions for Claude Code when working on this repository |

## Legal

dnd-tool is an independent project, compatible with fifth edition (5E). It is not affiliated with or endorsed by Wizards of the Coast.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

[docs/srd.md](docs/srd.md) records the source file and which SRD section each rule comes from.

## License

MIT, see [LICENSE](LICENSE). SRD content, once added, remains under CC-BY-4.0.
