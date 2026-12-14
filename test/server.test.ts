// Drives the built bundle (plugins/dnd-tool/server/index.mjs) over stdio, the way
// Claude Code runs it. `npm test` builds the bundle first.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVER_VERSION } from "../src/server.js";

const bundle = fileURLToPath(new URL("../plugins/dnd-tool/server/index.mjs", import.meta.url));
const manifest = fileURLToPath(
  new URL("../plugins/dnd-tool/.claude-plugin/plugin.json", import.meta.url),
);

interface RollOutput {
  expression: string;
  mode: string;
  total: number;
  breakdown: string;
  terms: Array<{ kind: string; rolls?: number[]; kept?: number[]; dropped?: number[] }>;
  d20?: { natural: number; isNatural20: boolean; isNatural1: boolean };
  reason?: string;
  note?: string;
}

type CallResult = Awaited<ReturnType<Client["callTool"]>>;

function textOf(result: CallResult): string {
  return (result.content ?? []).map((block) => (block.type === "text" ? block.text : "")).join("\n");
}

describe("engine MCP server (built bundle)", () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ name: "dnd-tool-tests", version: "0.0.0" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [bundle] }));
  });

  afterAll(async () => {
    await client.close();
  });

  it("lists the roll tool with input and output schemas", async () => {
    const { tools } = await client.listTools();
    const rollTool = tools.find((tool) => tool.name === "roll");
    expect(rollTool).toBeDefined();
    expect(rollTool?.inputSchema.properties).toHaveProperty("expression");
    expect(rollTool?.outputSchema).toBeDefined();
  });

  it("rolls 4d6kh3 and returns every die", async () => {
    const result = await client.callTool({
      name: "roll",
      arguments: { expression: "4d6kh3", reason: "Strength" },
    });
    expect(result.isError).toBeFalsy();
    const output = result.structuredContent as RollOutput;
    expect(output.total).toBeGreaterThanOrEqual(3);
    expect(output.total).toBeLessThanOrEqual(18);
    expect(output.terms[0]?.rolls).toHaveLength(4);
    expect(output.terms[0]?.kept).toHaveLength(3);
    expect(output.reason).toBe("Strength");
    expect(textOf(result)).toContain("Strength: 4d6kh3 [");
  });

  it("turns advantage into 2d20kh1", async () => {
    const result = await client.callTool({
      name: "roll",
      arguments: { expression: "1d20+5", advantage: true },
    });
    const output = result.structuredContent as RollOutput;
    expect(output.expression).toBe("2d20kh1+5");
    expect(output.mode).toBe("advantage");
    expect(output.d20?.natural).toBeGreaterThanOrEqual(1);
    expect(output.total).toBe((output.d20?.natural ?? 0) + 5);
  });

  it("cancels advantage and disadvantage", async () => {
    const result = await client.callTool({
      name: "roll",
      arguments: { expression: "1d20", advantage: true, disadvantage: true },
    });
    const output = result.structuredContent as RollOutput;
    expect(output.mode).toBe("normal");
    expect(output.expression).toBe("1d20");
    expect(output.note).toMatch(/cancel/);
  });

  it("reports bad notation as a tool error", async () => {
    const result = await client.callTool({ name: "roll", arguments: { expression: "2d6*2" } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("not valid dice notation");
  });
});

describe("version", () => {
  it("matches plugin.json", () => {
    const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
    expect(SERVER_VERSION).toBe(version);
  });
});
