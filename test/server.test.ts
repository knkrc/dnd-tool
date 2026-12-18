// Drives the engine bundle that ships in the plugin (plugins/dnd-tool/engine.mcpb)
// the way Claude starts it: unpacks it, runs the command from its manifest and
// points saves at a temporary folder through DND_TOOL_DATA_DIR. `npm test` builds
// the bundle first.
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { EXTENSION_ID, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVER_VERSION } from "../src/server.js";

const mcpbPath = fileURLToPath(new URL("../plugins/dnd-tool/engine.mcpb", import.meta.url));
const pluginJsonPath = fileURLToPath(
  new URL("../plugins/dnd-tool/.claude-plugin/plugin.json", import.meta.url),
);

interface BundleManifest {
  name: string;
  version: string;
  long_description: string;
  server: { mcp_config: { command: string; args: string[]; env?: Record<string, string> } };
}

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
let engineDir: string;
let bundleManifest: BundleManifest;

beforeAll(async () => {
  engineDir = await mkdtemp(join(tmpdir(), "dnd-tool-mcpb-"));
  for (const [path, bytes] of Object.entries(unzipSync(readFileSync(mcpbPath)))) {
    await mkdir(dirname(join(engineDir, path)), { recursive: true });
    await writeFile(join(engineDir, path), bytes);
  }
  bundleManifest = JSON.parse(
    await readFile(join(engineDir, "manifest.json"), "utf8"),
  ) as BundleManifest;
  const { command, args } = bundleManifest.server.mcp_config;
  expect(command).toBe("node");

  dataDir = await mkdtemp(join(tmpdir(), "dnd-tool-engine-"));
  client = new Client({ name: "dnd-tool-tests", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: args.map((arg) => arg.replaceAll("${__dirname}", engineDir)),
      env: { ...getDefaultEnvironment(), DND_TOOL_DATA_DIR: dataDir },
      stderr: "ignore",
    }),
  );
});

afterAll(async () => {
  await client.close();
  await rm(dataDir, { recursive: true, force: true });
  await rm(engineDir, { recursive: true, force: true });
});

describe("engine MCP server (engine.mcpb)", () => {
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
        "dice_pending",
        "dice_throw",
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
        "player_roll",
        "roll",
        "roll_result",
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

const DICE_TRAY = "ui://dnd-tool/dice-tray.html";

interface TrayRoll {
  status: string;
  rollId?: string;
  label: string;
  alreadyThrown?: boolean;
  preview?: Array<{ sides: number; count: number }>;
  result?: { total?: number };
  language?: string;
  display?: {
    label: string;
    language?: string;
    groups: Array<{ dice: unknown[]; total: number | null; modifier: number }>;
  };
}

describe("dice tray", () => {
  /** A client like the Claude desktop app, which shows MCP Apps views. */
  let tray: Client;
  /** A second engine process on the same saves, as when Claude restarts the engine or opens another connection. */
  let other: Client;
  const throwDice = async (rollId: string, peek = false) =>
    (await tray.callTool({ name: "dice_throw", arguments: { rollId, peek } })).structuredContent as unknown as TrayRoll;

  /** waitMs: how long the engine's player_roll waits for the throw before answering 'waiting'. */
  const connectTray = async (name: string, waitMs?: number) => {
    const connected = new Client(
      { name, version: "0.0.0" },
      { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } },
    );
    await connected.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(engineDir, "server", "index.mjs")],
        env: {
          ...getDefaultEnvironment(),
          DND_TOOL_DATA_DIR: dataDir,
          ...(waitMs === undefined ? {} : { DND_TOOL_THROW_WAIT_MS: String(waitMs) }),
        },
        stderr: "ignore",
      }),
    );
    return connected;
  };
  const askToRoll = async (by: Client) => {
    const asked = await by.callTool({
      name: "player_roll",
      arguments: { tool: "roll", arguments: { expression: "1d20+3" }, label: "Algı", language: "tr" },
    });
    return (asked.structuredContent as unknown as TrayRoll).rollId ?? "";
  };
  const throwOn = async (by: Client, rollId: string) =>
    (await by.callTool({ name: "dice_throw", arguments: { rollId } })).structuredContent as unknown as TrayRoll;

  beforeAll(async () => {
    // tray stops waiting for the throw at once, like a call that timed out; other waits as in Claude.
    tray = await connectTray("dnd-tool-tests-tray", 200);
    other = await connectTray("dnd-tool-tests-other-process");
  });

  afterAll(async () => {
    await tray.close();
    await other.close();
  });

  it("shows the tray with every rolling tool and hides dice_throw from the model", async () => {
    const { tools } = await client.listTools();
    const ui = (name: string) => (tools.find((tool) => tool.name === name)?._meta as { ui?: Record<string, unknown> } | undefined)?.ui;
    for (const name of ["roll", "character_check", "character_attack", "character_death_save", "monster_attack", "player_roll"]) {
      expect(ui(name)?.resourceUri, name).toBe(DICE_TRAY);
    }
    expect(ui("dice_throw")?.visibility).toEqual(["app"]);
    expect(ui("dice_pending")?.visibility).toEqual(["app"]);
    expect(ui("roll_result")).toBeUndefined();
  });

  it("serves the tray as one HTML file with nothing loaded from elsewhere", async () => {
    const { resources } = await client.listResources();
    expect(resources.find((resource) => resource.uri === DICE_TRAY)?.mimeType).toBe(RESOURCE_MIME_TYPE);
    const { contents } = await client.readResource({ uri: DICE_TRAY });
    const page = contents[0];
    expect(page?.mimeType).toBe(RESOURCE_MIME_TYPE);
    const html = page !== undefined && "text" in page ? page.text : "";
    expect(html).toContain('<canvas id="dice"');
    expect(html).not.toMatch(/<(script|link|img|iframe)[^>]+(src|href)=/i);
    expect(html.length).toBeLessThan(400_000);
  });

  it("puts a DM roll's dice on the tray", async () => {
    const result = await client.callTool({
      name: "roll",
      arguments: { expression: "2d6+3", reason: "Hasar", language: "tr" },
    });
    const rolled = result.structuredContent as unknown as RollOutput & { display: NonNullable<TrayRoll["display"]> };
    expect(rolled.display.label).toBe("Hasar");
    expect(rolled.display.language).toBe("tr");
    expect(rolled.display.groups[0]?.dice).toHaveLength(2);
    expect(rolled.display.groups[0]).toMatchObject({ total: rolled.total, modifier: 3 });
  });

  it("rolls a player's roll at once where no tray is shown", async () => {
    const result = await client.callTool({
      name: "player_roll",
      arguments: { tool: "roll", arguments: { expression: "1d20+5" }, label: "Gizlilik" },
    });
    const rolled = result.structuredContent as unknown as TrayRoll;
    expect(rolled.status).toBe("rolled");
    expect(rolled.rollId).toBeUndefined();
    expect(rolled.result?.total).toBeGreaterThanOrEqual(6);
    expect(rolled.result?.total).toBeLessThanOrEqual(25);
  });

  it("holds a player's roll until the tray throws it, and throws it only once", async () => {
    const asked = await tray.callTool({
      name: "player_roll",
      arguments: { tool: "roll", arguments: { expression: "1d20+5", advantage: true }, label: "Gizlilik", language: "tr" },
    });
    const waiting = asked.structuredContent as unknown as TrayRoll;
    expect(waiting).toMatchObject({
      status: "waiting",
      label: "Gizlilik",
      language: "tr",
      preview: [{ sides: 20, count: 2 }],
    });
    expect(textOf(asked)).toContain("End your turn");
    const rollId = waiting.rollId ?? "";

    expect((await throwDice(rollId, true)).status).toBe("waiting");
    // A double click: both requests get the one roll the engine made.
    const [first, second] = await Promise.all([throwDice(rollId), throwDice(rollId)]);
    expect(first?.status).toBe("thrown");
    expect(second?.result?.total).toBe(first?.result?.total);
    expect([first, second].filter((roll) => roll?.alreadyThrown === false)).toHaveLength(1);
    expect(first?.display?.label).toBe("Gizlilik");
    expect(first?.display?.language).toBe("tr");
    expect(first?.display?.groups[0]?.dice).toHaveLength(2);

    const again = await throwDice(rollId);
    expect(again).toMatchObject({ status: "thrown", alreadyThrown: true });
    expect(again.result?.total).toBe(first?.result?.total);
    expect((await throwDice(rollId, true)).status).toBe("thrown");
  });

  it("answers Claude's call with the throw the player makes while it waits", async () => {
    const call = other.callTool({
      name: "player_roll",
      arguments: { tool: "roll", arguments: { expression: "2d6+1" }, label: "Hasar zarı", language: "tr" },
    });
    let rollId = "";
    for (let attempt = 0; attempt < 40 && rollId === ""; attempt++) {
      const pending = await tray.callTool({ name: "dice_pending", arguments: { label: "Hasar zarı" } });
      const found = pending.structuredContent as { found: boolean; rollId?: string; preview?: unknown };
      if (found.found) {
        rollId = found.rollId ?? "";
        expect(found.preview).toEqual([{ sides: 6, count: 2 }]);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    expect(rollId).not.toBe("");
    const thrown = await throwOn(tray, rollId);
    const answer = (await call).structuredContent as unknown as TrayRoll;
    expect(answer).toMatchObject({ status: "thrown", rollId, label: "Hasar zarı", language: "tr" });
    expect(answer.result?.total).toBe(thrown.result?.total);
    expect(answer.display?.groups[0]?.dice).toHaveLength(2);
  });

  it("lets Claude read a throw that came after its call stopped waiting", async () => {
    const rollId = await askToRoll(tray);
    const before = await tray.callTool({ name: "roll_result", arguments: { rollId } });
    expect((before.structuredContent as unknown as TrayRoll).status).toBe("waiting");
    expect(textOf(before)).toContain("has not thrown yet");
    const thrown = await throwOn(tray, rollId);
    const after = (await tray.callTool({ name: "roll_result", arguments: { rollId } })).structuredContent as unknown as TrayRoll;
    expect(after).toMatchObject({ status: "thrown", rollId, label: "Algı" });
    expect(after.result?.total).toBe(thrown.result?.total);
    const none = await tray.callTool({ name: "dice_pending", arguments: { label: "No such roll" } });
    expect(none.structuredContent).toEqual({ found: false });
  });

  it("throws a roll that another engine process holds, and only once", async () => {
    const rollId = await askToRoll(tray);
    const thrown = await throwOn(other, rollId);
    expect(thrown).toMatchObject({ status: "thrown", alreadyThrown: false, label: "Algı" });
    const again = await throwOn(tray, rollId);
    expect(again).toMatchObject({ status: "thrown", alreadyThrown: true });
    expect(again.result?.total).toBe(thrown.result?.total);
  });

  it("throws once when two engine processes are asked at the same time", async () => {
    const rollId = await askToRoll(tray);
    const both = await Promise.all([throwOn(tray, rollId), throwOn(other, rollId)]);
    expect(both[0]?.result?.total).toBe(both[1]?.result?.total);
    expect(both.filter((roll) => roll.alreadyThrown === false)).toHaveLength(1);
  });

  it("refuses roll ids that are not roll ids", async () => {
    const result = await tray.callTool({ name: "dice_throw", arguments: { rollId: "../../campaigns/tray" } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("no longer waiting");
  });

  it("throws a character's check with the engine's rules", async () => {
    await tray.callTool({ name: "campaign_create", arguments: { name: "Tray" } });
    await tray.callTool({
      name: "character_create",
      arguments: {
        campaign: "tray",
        name: "Kaya",
        classes: [{ name: "Fighter", level: 1 }],
        abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
      },
    });
    const asked = await tray.callTool({
      name: "player_roll",
      arguments: {
        tool: "character_check",
        arguments: { campaign: "tray", character: "kaya", kind: "save", ability: "str", dc: 10 },
        label: "Kuvvet kurtarma zarı",
      },
    });
    const rollId = (asked.structuredContent as unknown as TrayRoll).rollId ?? "";
    const thrown = await throwDice(rollId);
    const check = thrown.result as unknown as { total: number; success: boolean; dc: number };
    expect(check.dc).toBe(10);
    expect(check.success).toBe(check.total >= 10);
    expect(thrown.display?.groups[0]?.total).toBe(check.total);
  });

  it("refuses a roll that cannot happen before the tray shows it", async () => {
    const invalid = await tray.callTool({
      name: "player_roll",
      arguments: { tool: "character_check", arguments: { campaign: "tray" }, label: "x" },
    });
    expect(invalid.isError).toBe(true);
    expect(textOf(invalid)).toContain("Invalid arguments for character_check");

    const missing = await tray.callTool({
      name: "player_roll",
      arguments: {
        tool: "character_check",
        arguments: { campaign: "tray", character: "nobody", kind: "save", ability: "dex" },
        label: "x",
      },
    });
    expect(missing.isError).toBe(true);

    const healthy = await tray.callTool({
      name: "player_roll",
      arguments: { tool: "character_death_save", arguments: { campaign: "tray", character: "kaya" }, label: "x" },
    });
    expect(healthy.isError).toBe(true);
    expect(textOf(healthy)).toContain("only at 0 HP");

    const expired = await tray.callTool({ name: "dice_throw", arguments: { rollId: "not-a-roll" } });
    expect(expired.isError).toBe(true);
    expect(textOf(expired)).toContain("no longer waiting");
  });
});

describe("instructions", () => {
  it("tells the model to roll with the engine, and who throws which dice", () => {
    const instructions = client.getInstructions() ?? "";
    expect(instructions).toContain("Never roll with code");
    expect(instructions).toContain("player_roll");
    expect(instructions).toContain("zar at");
    expect(instructions).toContain("pass language");
    expect(instructions).toContain("roll_result");
  });
});

describe("plugin and bundle", () => {
  const plugin = JSON.parse(readFileSync(pluginJsonPath, "utf8")) as {
    name: string;
    version: string;
    mcpServers: unknown;
  };

  it("keeps one version in plugin.json, the bundle manifest and the server", () => {
    expect(bundleManifest.version).toBe(plugin.version);
    expect(SERVER_VERSION).toBe(plugin.version);
  });

  it("starts the engine from the bundle", () => {
    expect(plugin.mcpServers).toBe("./engine.mcpb");
    // Claude Code names the server after the bundle, so tools appear as
    // mcp__plugin_dnd-tool_dnd-tool__<tool>; commands pre-allow them by that name.
    expect(bundleManifest.name).toBe(plugin.name);
  });

  it("saves outside the bundle unless told otherwise", () => {
    // The default (~/.dnd-tool) is shared by chat, Cowork and Claude Code.
    expect(bundleManifest.server.mcp_config.env).toBeUndefined();
    expect(bundleManifest.server.mcp_config.args.join(" ")).not.toContain("--data-dir");
  });

  it("carries the dice tray", async () => {
    const html = await readFile(join(engineDir, "server", "ui", "dice-tray.html"), "utf8");
    expect(html).toContain('<canvas id="dice"');
  });

  it("carries the license and the SRD attribution", async () => {
    await expect(readFile(join(engineDir, "LICENSE"), "utf8")).resolves.toContain("MIT License");
    expect(bundleManifest.long_description).toContain(
      "This work includes material from the System Reference Document 5.2.1",
    );
  });

  it("writes saves to DND_TOOL_DATA_DIR", async () => {
    // The tests above created campaigns through the engine started with that variable.
    const result = await client.callTool({ name: "campaign_list", arguments: {} });
    expect(result.isError).toBeFalsy();
    const saved = await readFile(join(dataDir, "campaigns", "rules", "campaign.json"), "utf8");
    expect(JSON.parse(saved)).toMatchObject({ id: "rules" });
  });
});
