// Drives the built bundle (plugins/dnd-tool/server/index.mjs) over stdio, the way
// Claude Code runs it. `npm test` builds the bundle first.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

interface SheetOutput {
  character: {
    id: string;
    level: number;
    proficiencyBonus: number;
    hp: { max: number; current: number; temp: number };
    conditions: string[];
    dying: boolean;
  };
  events?: string[];
  roll?: number;
}

type CallResult = Awaited<ReturnType<Client["callTool"]>>;

function textOf(result: CallResult): string {
  return (result.content ?? []).map((block) => (block.type === "text" ? block.text : "")).join("\n");
}

let client: Client;
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "dnd-tool-engine-"));
  client = new Client({ name: "dnd-tool-tests", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [bundle, "--data-dir", dataDir] }),
  );
});

afterAll(async () => {
  await client.close();
  await rm(dataDir, { recursive: true, force: true });
});

describe("engine MCP server (built bundle)", () => {
  it("lists every engine tool", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      [
        "ability_scores",
        "campaign_create",
        "campaign_list",
        "combat_condition",
        "combat_damage",
        "combat_end",
        "combat_next_turn",
        "combat_start",
        "combat_status",
        "creation_options",
        "character_attack",
        "character_check",
        "character_conditions",
        "character_create",
        "character_damage",
        "character_death_save",
        "character_equip",
        "character_get",
        "character_heal",
        "character_level_up",
        "character_list",
        "character_rest",
        "character_spell_slot",
        "character_stabilize",
        "character_temp_hp",
        "character_update",
        "monster_attack",
        "monster_stats",
        "roll",
      ].sort(),
    );
    const rollTool = tools.find((tool) => tool.name === "roll");
    expect(rollTool?.inputSchema.properties).toHaveProperty("expression");
    expect(rollTool?.outputSchema).toBeDefined();
  });
});

describe("roll", () => {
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

describe("campaigns and characters", () => {
  it("creates a campaign and a character, then takes the character to 0 HP", async () => {
    const created = await client.callTool({ name: "campaign_create", arguments: { name: "Kayıp Maden" } });
    const campaign = (created.structuredContent as { campaign: { id: string; path: string } }).campaign;
    expect(campaign.id).toBe("kayip-maden");
    expect(campaign.path).toBe(join(dataDir, "campaigns", "kayip-maden"));

    const sheet = await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "kayip-maden",
        name: "Aria",
        classes: [{ name: "Fighter", level: 3, hitDie: 10 }],
        abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
        hpMax: 28,
      },
    });
    expect(sheet.isError).toBeFalsy();
    const aria = (sheet.structuredContent as SheetOutput).character;
    expect(aria).toMatchObject({ id: "aria", level: 3, proficiencyBonus: 2 });

    const hit = await client.callTool({
      name: "character_damage",
      arguments: { campaign: "kayip-maden", character: "aria", amount: 30, source: "Ogre" },
    });
    const after = hit.structuredContent as SheetOutput;
    expect(after.character.hp.current).toBe(0);
    expect(after.character.dying).toBe(true);
    expect(after.character.conditions).toContain("unconscious");

    const file = join(dataDir, "campaigns", "kayip-maden", "characters", "aria.json");
    expect(JSON.parse(await readFile(file, "utf8")).hp.current).toBe(0);
    const log = await readFile(join(dataDir, "campaigns", "kayip-maden", "log.jsonl"), "utf8");
    expect(log).toContain('"source":"Ogre"');

    const save = await client.callTool({
      name: "character_death_save",
      arguments: { campaign: "kayip-maden", character: "aria" },
    });
    expect(save.isError).toBeFalsy();
    const roll = (save.structuredContent as SheetOutput).roll ?? 0;
    expect(roll).toBeGreaterThanOrEqual(1);
    expect(roll).toBeLessThanOrEqual(20);
  });

  it("builds an SRD Wizard, rolls a check, spends a slot and levels up", async () => {
    await client.callTool({ name: "campaign_create", arguments: { name: "Akademi" } });
    const created = await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "akademi",
        name: "Mira",
        classes: [{ name: "Wizard", level: 3 }],
        abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
        background: "Sage",
        species: "Elf",
      },
    });
    expect(created.isError).toBeFalsy();
    const mira = (created.structuredContent as { character: Record<string, unknown> }).character;
    expect(mira).toMatchObject({
      hp: { max: 17, current: 17, temp: 0 },
      skills: ["arcana", "history"],
      darkvision: 60,
      savingThrows: ["int", "wis"],
    });

    const check = await client.callTool({
      name: "character_check",
      arguments: { campaign: "akademi", character: "mira", kind: "skill", skill: "arcana", dc: 10 },
    });
    const result = check.structuredContent as { test: string; modifiers: { proficiency: number }; total: number };
    expect(result.test).toBe("Intelligence (Arcana) check");
    expect(result.modifiers.proficiency).toBe(2);
    expect(result.total).toBeGreaterThanOrEqual(6);

    const slot = await client.callTool({
      name: "character_spell_slot",
      arguments: { campaign: "akademi", character: "mira", action: "expend", level: 2 },
    });
    expect((slot.structuredContent as SheetOutput).events).toEqual(["Expends a level 2 spell slot (1 of 2 left)."]);

    const up = await client.callTool({
      name: "character_level_up",
      arguments: { campaign: "akademi", character: "mira", class: "Wizard", hitPoints: "fixed" },
    });
    expect((up.structuredContent as { hitPointsGained: number }).hitPointsGained).toBe(5);
  });

  it("offers creation options, rolls ability scores and creates a character from choices", async () => {
    const options = await client.callTool({ name: "creation_options", arguments: { topic: "classes" } });
    const classes = (options.structuredContent as { classes: Array<{ name: string }> }).classes;
    expect(classes).toHaveLength(12);

    const rolled = await client.callTool({ name: "ability_scores", arguments: { method: "random" } });
    const scores = (rolled.structuredContent as { scores: number[] }).scores;
    expect(scores).toHaveLength(6);
    for (const score of scores) {
      expect(score).toBeGreaterThanOrEqual(3);
      expect(score).toBeLessThanOrEqual(18);
    }

    await client.callTool({ name: "campaign_create", arguments: { name: "Origins" } });
    const created = await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "origins",
        name: "Vex",
        classes: [{ name: "Rogue", level: 1 }],
        abilities: { str: 8, dex: 15, con: 13, int: 12, wis: 10, cha: 14 },
        background: "Criminal",
        backgroundIncreases: { dex: 2, con: 1 },
        species: "Halfling",
        classSkills: ["acrobatics", "deception", "perception", "persuasion"],
        languages: ["Halfling", "Elvish"],
        startingEquipment: { class: "A", background: "B" },
      },
    });
    expect(created.isError).toBeFalsy();
    const vex = (created.structuredContent as { character: Record<string, unknown> }).character;
    expect(vex).toMatchObject({
      abilities: { dex: 17, con: 14 },
      size: "Small",
      languages: ["Common", "Halfling", "Elvish"],
      coins: { gp: 58 },
      hp: { max: 10 },
    });
  });

  it("runs a combat: Initiative, an attack on a monster, turns and the end", async () => {
    await client.callTool({ name: "campaign_create", arguments: { name: "Arena" } });
    await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "arena",
        name: "Aria",
        classes: [{ name: "Fighter", level: 3 }],
        abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
        startingEquipment: { class: "A" },
      },
    });
    const started = await client.callTool({
      name: "combat_start",
      arguments: {
        campaign: "arena",
        characters: ["aria"],
        monsters: [{ name: "Goblin", count: 2, ac: 15, hpMax: 7, initiativeBonus: 2 }],
      },
    });
    expect(started.isError).toBeFalsy();
    const status = started.structuredContent as { order: Array<{ id: string; ac: number }> };
    expect(status.order.map((entry) => entry.id).sort()).toEqual(["aria", "goblin-1", "goblin-2"]);
    expect(status.order.find((entry) => entry.id === "aria")?.ac).toBe(16);

    const attack = await client.callTool({
      name: "character_attack",
      arguments: { campaign: "arena", character: "aria", weapon: "Greatsword", target: "goblin-1" },
    });
    expect(attack.isError).toBeFalsy();
    const result = attack.structuredContent as { targetAc: number; hit: boolean; applied: string[] };
    expect(result.targetAc).toBe(15);
    expect(result.applied.length > 0).toBe(result.hit);

    const turn = await client.callTool({ name: "combat_next_turn", arguments: { campaign: "arena" } });
    expect((turn.structuredContent as { round: number }).round).toBeGreaterThanOrEqual(1);

    const hit = await client.callTool({
      name: "combat_damage",
      arguments: { campaign: "arena", target: "goblin-2", amount: 7 },
    });
    expect((hit.structuredContent as { events: string[] }).events).toContain(
      "Goblin 2 drops to 0 HP and dies (a GM may treat a monster like a character instead).",
    );

    const ended = await client.callTool({ name: "combat_end", arguments: { campaign: "arena" } });
    expect((ended.structuredContent as { defeated: string[] }).defeated).toContain("Goblin 2");
    const again = await client.callTool({ name: "combat_status", arguments: { campaign: "arena" } });
    expect(again.isError).toBe(true);
  });

  it("fights SRD monsters: stat blocks, monster attacks and conditions that end on a turn", async () => {
    const list = await client.callTool({ name: "monster_stats", arguments: {} });
    expect((list.structuredContent as { monsters: unknown[] }).monsters).toHaveLength(10);

    await client.callTool({ name: "campaign_create", arguments: { name: "Crypt" } });
    await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "crypt",
        name: "Bram",
        classes: [{ name: "Fighter", level: 1 }],
        abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
      },
    });
    const started = await client.callTool({
      name: "combat_start",
      arguments: { campaign: "crypt", characters: ["bram"], monsters: [{ srd: "Ghoul" }] },
    });
    const ghoul = (started.structuredContent as { order: Array<{ id: string; ac: number; monster: string | null }> }).order.find(
      (entry) => entry.monster === "Ghoul",
    );
    expect(ghoul).toMatchObject({ id: "ghoul", ac: 12 });

    const bite = await client.callTool({
      name: "monster_attack",
      arguments: { campaign: "crypt", attacker: "ghoul", attack: "Bite", target: "bram" },
    });
    expect(bite.isError).toBeFalsy();
    const result = bite.structuredContent as { targetAc: number; hit: boolean; applied: string[] };
    expect(result.targetAc).toBe(11);
    expect(result.applied.length > 0).toBe(result.hit);

    const paralyzed = await client.callTool({
      name: "combat_condition",
      arguments: { campaign: "crypt", target: "bram", condition: "paralyzed", ends: "end", of: "bram" },
    });
    expect((paralyzed.structuredContent as { effects: unknown[] }).effects).toHaveLength(1);

    let reminders: string[] = [];
    for (let step = 0; step < 2 && !reminders.some((line) => line.startsWith("Paralyzed ends")); step++) {
      const turn = await client.callTool({ name: "combat_next_turn", arguments: { campaign: "crypt" } });
      reminders = (turn.structuredContent as { reminders: string[] }).reminders;
    }
    expect(reminders.some((line) => line.startsWith("Paralyzed ends"))).toBe(true);
    const sheet = await client.callTool({ name: "character_get", arguments: { campaign: "crypt", character: "bram" } });
    expect((sheet.structuredContent as { character: { conditions: string[] } }).character.conditions).not.toContain(
      "paralyzed",
    );
    await client.callTool({ name: "combat_end", arguments: { campaign: "crypt" } });
  });

  it("reports an unknown campaign as a tool error", async () => {
    const result = await client.callTool({
      name: "character_get",
      arguments: { campaign: "nope", character: "aria" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('No campaign "nope"');
  });

  it("reports a rule violation as a tool error", async () => {
    await client.callTool({ name: "campaign_create", arguments: { name: "Rules" } });
    await client.callTool({
      name: "character_create",
      arguments: {
        campaign: "rules",
        name: "Bo",
        classes: [{ name: "Wizard", level: 1, hitDie: 6 }],
        abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
        hpMax: 7,
      },
    });
    const result = await client.callTool({
      name: "character_death_save",
      arguments: { campaign: "rules", character: "bo" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("only at 0 HP");
  });
});

describe("version", () => {
  it("matches plugin.json", () => {
    const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
    expect(SERVER_VERSION).toBe(version);
  });
});
