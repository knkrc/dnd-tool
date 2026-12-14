# dnd-tool

Working name. An open-source Dungeons & Dragons toolkit (2024 rules, SRD 5.2.1) that runs inside [Claude Code](https://claude.com/claude-code) as a plugin.

**Status:** early development. The dice engine works; characters, combat and the AI Dungeon Master mode come next. See [docs/roadmap.md](docs/roadmap.md).

## What it does today

- `/dnd-tool:roll 1d20+5`: rolls dice with the bundled engine and shows every die. Supports `NdM`, modifiers, keep or drop (`4d6kh3`, `2d20kl1`, `4d6dl1`), `d%`, and advantage or disadvantage (`/dnd-tool:roll 1d20+3 adv Stealth`).
- Claude can call the same engine on its own whenever a game needs a roll.
- Results come from `crypto.randomInt` inside the engine, never from the model.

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
| `src/` | TypeScript source of the engine (MCP server) |
| `test/` | Unit tests and an integration test that drives the built engine |
| `docs/` | Decisions, roadmap and research |
| `CLAUDE.md` | Instructions for Claude Code when working on this repository |

## Legal

dnd-tool is an independent, unofficial project. It is not affiliated with, endorsed, sponsored, or approved by Wizards of the Coast. Dungeons & Dragons and D&D are trademarks of Wizards of the Coast LLC.

Rules content bundled with this project will come only from the System Reference Document (SRD 5.1 or SRD 5.2), which Wizards of the Coast publishes under the Creative Commons Attribution 4.0 International license (CC-BY-4.0). The attribution statement will be copied verbatim from the SRD's legal section when that content is added.

## License

MIT, see [LICENSE](LICENSE). SRD content, once added, remains under CC-BY-4.0.
