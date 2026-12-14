---
description: Roll dice with the dnd-tool engine, for example 1d20+5, 4d6kh3 or 1d20+3 adv
argument-hint: <dice> [adv|dis] [what the roll is for]
allowed-tools: ["mcp__plugin_dnd-tool_engine__roll"]
---

Roll dice for the player with the `roll` tool of the dnd-tool engine (`mcp__plugin_dnd-tool_engine__roll`).

Request: $ARGUMENTS

1. Take the dice expression from the request. If the request is empty, roll 1d20.
2. If the request says "adv", "advantage", "avantaj" or "avantajlı", set `advantage`. If it says "dis", "disadvantage", "dezavantaj" or "dezavantajlı", set `disadvantage`. Pass the remaining words as `reason` when they say what the roll is for.
3. Call the tool once. Never invent, estimate or change a result.
4. Answer in the language the player has been using, in one short line: the total in bold, then the breakdown the tool returned. Mention a natural 20 or a natural 1 when the tool reports one.
5. If the tool returns an error, show its message and one corrected example. If the tool is not available, say that the dnd-tool engine is not running (it needs Node.js 20 or later) instead of rolling.
