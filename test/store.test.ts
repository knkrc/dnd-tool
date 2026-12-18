import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CampaignStore, NotFoundError, StoreError } from "../src/campaign/store.js";
import { newCharacter } from "../src/rules/character.js";
import { withHp } from "./helpers.js";

let dataDir: string;
let store: CampaignStore;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "dnd-tool-store-"));
  store = new CampaignStore(dataDir);
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

function build(name: string) {
  return (id: string, at: string) =>
    newCharacter(
      {
        name,
        classes: [{ name: "Rogue", level: 1, hitDie: 8 }],
        abilities: { str: 8, dex: 16, con: 12, int: 12, wis: 10, cha: 14 },
        hpMax: 9,
      },
      id,
      at,
    );
}

describe("CampaignStore", () => {
  it("creates campaigns with unique ids from their names", async () => {
    const first = await store.createCampaign({ name: "Kayıp Maden" });
    const second = await store.createCampaign({ name: "Kayıp Maden" });
    expect([first.id, second.id]).toEqual(["kayip-maden", "kayip-maden-2"]);
    const saved = JSON.parse(await readFile(join(dataDir, "campaigns", "kayip-maden", "campaign.json"), "utf8"));
    expect(saved).toMatchObject({ id: "kayip-maden", name: "Kayıp Maden", edition: "2024" });
    expect((await store.listCampaigns()).map((campaign) => campaign.id).sort()).toEqual([
      "kayip-maden",
      "kayip-maden-2",
    ]);
  });

  it("lists nothing before the first campaign", async () => {
    expect(await store.listCampaigns()).toEqual([]);
  });

  it("reports unknown campaigns and characters", async () => {
    await expect(store.getCampaign("nope")).rejects.toThrow(NotFoundError);
    await store.createCampaign({ name: "Test" });
    await expect(store.getCharacter("test", "nobody")).rejects.toThrow(NotFoundError);
  });

  it("rejects ids that could leave the data folder", async () => {
    await expect(store.getCampaign("../outside")).rejects.toThrow(StoreError);
    await store.createCampaign({ name: "Test" });
    await expect(store.getCharacter("test", "../../x")).rejects.toThrow(StoreError);
  });

  it("creates, saves and lists characters", async () => {
    await store.createCampaign({ name: "Test" });
    const first = await store.createCharacter("test", "Vex", build("Vex"));
    const second = await store.createCharacter("test", "Vex", build("Vex"));
    expect([first.id, second.id]).toEqual(["vex", "vex-2"]);

    await store.saveCharacter("test", withHp(first, 4));
    expect((await store.getCharacter("test", "vex")).hp.current).toBe(4);
    expect((await store.listCharacters("test")).map((character) => character.id)).toEqual(["vex", "vex-2"]);
  });

  it("appends JSON lines to the campaign log", async () => {
    await store.createCampaign({ name: "Test" });
    await store.appendLog("test", { tool: "character_damage", amount: 3 });
    await store.appendLog("test", { tool: "character_heal", amount: 2 });
    const lines = (await readFile(join(dataDir, "campaigns", "test", "log.jsonl"), "utf8")).trim().split("\n");
    expect(lines.map((line) => JSON.parse(line).tool)).toEqual(["character_damage", "character_heal"]);
  });

  it("refuses a save file that was damaged by hand", async () => {
    await store.createCampaign({ name: "Test" });
    await writeFile(join(dataDir, "campaigns", "test", "characters", "broken.json"), "{ not json", "utf8");
    await expect(store.getCharacter("test", "broken")).rejects.toThrow(StoreError);
  });
});
