# dnd-tool

Working name. An open-source, fifth edition (5E) compatible toolkit (2024 rules, SRD 5.2.1) that runs inside the Claude desktop app as an optional plugin: turn it on when you want to play. There is no separate app, server or account.

**Status:** early development. Dice, characters, combat and SRD monsters work; the AI Dungeon Master mode comes next. See [docs/roadmap.md](docs/roadmap.md).

## What it does today

- `/dnd-tool:create-character`: builds a level 1 character step by step in Turkish or English. The engine offers the SRD options, rolls or checks ability scores (Standard Array, 4d6 drop lowest, 27-point buy), applies background increases, checks class skill choices and fills in Starting Equipment.
- Dice tray: in the Claude desktop app, rolls appear as animated 3D dice with a result card, in the language of the conversation (Turkish or English). The player throws their own checks, saves, attacks and dice with a button; the DM's and the monsters' rolls play on their own. The engine still makes every roll.
- `/dnd-tool:roll 1d20+5`: the player rolls dice with the bundled engine and sees every die. Supports `NdM`, modifiers, keep or drop (`4d6kh3`, `2d20kl1`, `4d6dl1`), `d%`, and advantage or disadvantage (`/dnd-tool:roll 1d20+3 adv Stealth`).
- Campaigns and character sheets: Claude saves them and applies the 2024 rules for damage, healing, temporary Hit Points, Death Saving Throws, conditions, Exhaustion and Short and Long Rests through the engine's tools. Saves stay on your computer in `~/.dnd-tool`, shared by chat, Cowork and Claude Code, and survive updates.
- SRD classes, backgrounds and species: the engine knows the 12 classes, 4 backgrounds and 9 species of SRD 5.2.1, so it fills in Hit Points, saving throws, skills, Speed and spell slots, levels characters up (including multiclassing) and tracks spell slots and Pact Magic.
- Checks and saving throws: the engine rolls them with the right modifiers, Proficiency Bonus, Exhaustion and condition effects, and compares them with the DC.
- Combat: Armor Class from SRD armor and Shields, weapon attacks with the SRD weapons (Finesse, Versatile, Critical Hits), Initiative, turn order and rounds, and monsters with AC and Hit Points that die at 0.
- Monsters: 10 SRD stat blocks (from Kobold Warrior to Ogre) whose attacks the engine rolls and applies, and conditions that end on their own at the start or end of a turn.
- Dice results and every change to a character come from the engine, never from numbers the model makes up. Each change is also written to the campaign's log.

## Install (after the first release)

dnd-tool is made for the Claude desktop app. Claude on the web and on mobile is not supported.

1. **Plugin:** open **Customize > Plugins**, choose **Add marketplace** and enter `knkrc/dnd-tool`, then install **dnd-tool** from the **Discover** tab. Its skills and commands work in chat, Cowork and Claude Code; its engine runs in Cowork and Claude Code. The skills are what make Claude roll with the engine when you say "zar at" or "roll for Stealth".
2. **Engine for chat:** plugins don't start local engines in chat, so chat gets the engine as a desktop extension. Download [`plugins/dnd-tool/engine.mcpb`](plugins/dnd-tool/engine.mcpb) and double-click it (or open it with Claude): Claude shows an install dialog. Claude for macOS and Windows ships Node.js, so nothing else is needed. If Claude says the engine isn't installed, or rolls dice some other way, the extension isn't running: install it from that dialog, check that it is turned on in Claude's extension settings, and start a new chat.

To stop playing, turn the plugin and the extension off; your saves stay.

In Claude Code in a terminal (2.1.275 or later), where the engine needs Node.js 20 or later:

```text
/plugin install dnd-tool --marketplace knkrc/dnd-tool
```

On older versions, add the marketplace first:

```text
/plugin marketplace add knkrc/dnd-tool
/plugin install dnd-tool@dnd-tool
```

## Develop

Requires Node.js 20 or later and Claude Code.

```bash
npm install
npm run typecheck
npm test                 # builds the engine, then runs unit and integration tests
claude --plugin-dir ./plugins/dnd-tool
```

Preview the dice tray in a browser with `npm run preview:tray` (then open http://127.0.0.1:5178), or write a page that needs no server with `node scripts/preview-tray.mjs --static` (`build/preview/index.html`). Both use the built engine.

`npm run build` bundles `src/` and packs it into `plugins/dnd-tool/engine.mcpb`, the MCP Bundle the plugin starts (the unpacked copy is in `build/engine/`). The same source always packs to the same bytes; commit the bundle together with the source change. To try the engine in the desktop app's chat, open `plugins/dnd-tool/engine.mcpb` with Claude.

Validate the manifests:

```bash
claude plugin validate ./plugins/dnd-tool --strict
claude plugin validate .
npx mcpb info plugins/dnd-tool/engine.mcpb
```

## Repository layout

| Path | Purpose |
| --- | --- |
| `.claude-plugin/marketplace.json` | Makes this repository installable as a plugin marketplace |
| `plugins/dnd-tool/` | The plugin: skills, commands and the engine bundle (`engine.mcpb`) |
| `scripts/build.mjs` | Builds the engine and packs `engine.mcpb` |
| `src/` | TypeScript source of the engine (MCP server): `dice/`, `rules/`, `campaign/`, `combat/`, `tools/`, and the dice tray in `ui/` |
| `test/` | Unit tests and an integration test that drives the built engine |
| `docs/` | Decisions, roadmap and research |
| `CLAUDE.md` | Instructions for Claude Code when working on this repository |

## Legal

dnd-tool is an independent project, compatible with fifth edition (5E). It is not affiliated with or endorsed by Wizards of the Coast.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

[docs/srd.md](docs/srd.md) records the source file and which SRD section each rule comes from.

## License

MIT, see [LICENSE](LICENSE). SRD content, once added, remains under CC-BY-4.0.
