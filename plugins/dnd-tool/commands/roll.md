---
description: Roll dice with the dnd-tool engine, for example 1d20+5, 4d6kh3 or 1d20+3 adv
argument-hint: <dice> [adv|dis] [what the roll is for]
allowed-tools: ["mcp__plugin_dnd-tool_dnd-tool__player_roll"]
---

Let the player roll dice with the dnd-tool engine's `player_roll` tool. Where the app shows the dice tray, the player throws the dice on screen and the engine rolls them then; elsewhere the engine rolls at once. In Claude Code and Cowork the tool comes from this plugin; in chat it comes from the dnd-tool engine desktop extension.

Request: $ARGUMENTS

1. Take the dice expression from the request. If the request is empty, roll 1d20.
2. If the request says "adv", "advantage", "avantaj" or "avantajlı", set `advantage`. If it says "dis", "disadvantage", "dezavantaj" or "dezavantajlı", set `disadvantage`. Pass the remaining words as `reason` when they say what the roll is for.
3. Call `player_roll` once with `tool: "roll"`, those `arguments` and a short `label` in the player's language: the reason, or the expression. Never invent, estimate or change a result.
4. Status `thrown` (the player threw on the dice tray while the call waited) or `rolled` (no tray, the engine rolled at once): answer in the player's language in one short line: the total in bold, then the breakdown. Mention a natural 20 or a natural 1 when the result reports one.
5. Status `waiting`: the player has not thrown yet. Reply with one short line in the player's language and stop. When the player writes again, call `roll_result` with the `rollId` and answer from its result.
6. If the tool returns an error, show its message and one corrected example. If the tool is not available, say that the dnd-tool engine is not running instead of rolling: in chat the player installs it by opening `engine.mcpb` with Claude, and in Claude Code it needs Node.js 20 or later.
