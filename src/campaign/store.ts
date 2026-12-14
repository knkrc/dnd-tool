// Campaign storage: one folder per campaign under <dataDir>/campaigns/<id>/ with
// campaign.json, characters/<id>.json and an append-only log.jsonl.
import { randomBytes } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { combatSchema, type Combat } from "../combat/combat.js";
import { characterSchema, type Character } from "../rules/character.js";
import { ID_PATTERN, slugify } from "./slug.js";

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreError";
  }
}

export const campaignSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().max(2000).optional(),
  edition: z.literal("2024"),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Campaign = z.infer<typeof campaignSchema>;

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && "code" in error ? String(error.code) : undefined;
}

function assertId(id: string, what: string): void {
  if (!ID_PATTERN.test(id)) {
    throw new StoreError(`"${id}" is not a valid ${what} id (lowercase letters, digits and dashes).`);
  }
}

async function readJson<T>(file: string, schema: z.ZodType<T>, missing: string): Promise<T> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") throw new NotFoundError(missing);
    throw error;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new StoreError(`${file} is not valid JSON.`);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new StoreError(`${file} does not match the expected format: ${parsed.error.message}`);
  }
  return parsed.data;
}

function serialize(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Writes to a temporary file first, so a crash never leaves a half-written save. */
async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  const temporary = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temporary, serialize(data), "utf8");
  await rename(temporary, file);
}

function now(): string {
  return new Date().toISOString();
}

export class CampaignStore {
  constructor(readonly dataDir: string) {}

  campaignPath(id: string): string {
    assertId(id, "campaign");
    return join(this.dataDir, "campaigns", id);
  }

  private characterFile(campaignId: string, characterId: string): string {
    assertId(characterId, "character");
    return join(this.campaignPath(campaignId), "characters", `${characterId}.json`);
  }

  async createCampaign(input: { name: string; description?: string | undefined }): Promise<Campaign> {
    const parent = join(this.dataDir, "campaigns");
    await mkdir(parent, { recursive: true });
    const base = slugify(input.name);
    for (let attempt = 1; attempt < 1000; attempt++) {
      const id = attempt === 1 ? base : `${base}-${attempt}`;
      try {
        await mkdir(join(parent, id));
      } catch (error) {
        if (errorCode(error) === "EEXIST") continue;
        throw error;
      }
      const at = now();
      const campaign = campaignSchema.parse({
        schemaVersion: 1,
        id,
        name: input.name,
        description: input.description,
        edition: "2024",
        createdAt: at,
        updatedAt: at,
      });
      await mkdir(join(parent, id, "characters"));
      await writeJsonAtomic(join(parent, id, "campaign.json"), campaign);
      return campaign;
    }
    throw new StoreError(`Too many campaigns are named like "${input.name}".`);
  }

  async getCampaign(id: string): Promise<Campaign> {
    return readJson(
      join(this.campaignPath(id), "campaign.json"),
      campaignSchema,
      `No campaign "${id}". Use campaign_list to see the campaigns.`,
    );
  }

  async listCampaigns(): Promise<Campaign[]> {
    let entries;
    try {
      entries = await readdir(join(this.dataDir, "campaigns"), { withFileTypes: true });
    } catch (error) {
      if (errorCode(error) === "ENOENT") return [];
      throw error;
    }
    const campaigns: Campaign[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !ID_PATTERN.test(entry.name)) continue;
      try {
        campaigns.push(await this.getCampaign(entry.name));
      } catch (error) {
        if (error instanceof NotFoundError || error instanceof StoreError) continue;
        throw error;
      }
    }
    return campaigns.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private async touchCampaign(id: string): Promise<void> {
    const campaign = await this.getCampaign(id);
    await writeJsonAtomic(join(this.campaignPath(id), "campaign.json"), {
      ...campaign,
      updatedAt: now(),
    });
  }

  /** Creates a character with a new id based on its name; `build` receives the id. */
  async createCharacter(
    campaignId: string,
    name: string,
    build: (id: string, at: string) => Character,
  ): Promise<Character> {
    await this.getCampaign(campaignId);
    const folder = join(this.campaignPath(campaignId), "characters");
    await mkdir(folder, { recursive: true });
    const base = slugify(name);
    for (let attempt = 1; attempt < 1000; attempt++) {
      const id = attempt === 1 ? base : `${base}-${attempt}`;
      const character = characterSchema.parse(build(id, now()));
      try {
        await writeFile(join(folder, `${id}.json`), serialize(character), { encoding: "utf8", flag: "wx" });
      } catch (error) {
        if (errorCode(error) === "EEXIST") continue;
        throw error;
      }
      await this.touchCampaign(campaignId);
      return character;
    }
    throw new StoreError(`Too many characters are named like "${name}".`);
  }

  async getCharacter(campaignId: string, characterId: string): Promise<Character> {
    await this.getCampaign(campaignId);
    return readJson(
      this.characterFile(campaignId, characterId),
      characterSchema,
      `No character "${characterId}" in campaign "${campaignId}". Use character_list to see the characters.`,
    );
  }

  async saveCharacter(campaignId: string, character: Character): Promise<Character> {
    const saved = characterSchema.parse({ ...character, updatedAt: now() });
    await writeJsonAtomic(this.characterFile(campaignId, saved.id), saved);
    await this.touchCampaign(campaignId);
    return saved;
  }

  async listCharacters(campaignId: string): Promise<Character[]> {
    await this.getCampaign(campaignId);
    const folder = join(this.campaignPath(campaignId), "characters");
    let names: string[];
    try {
      names = await readdir(folder);
    } catch (error) {
      if (errorCode(error) === "ENOENT") return [];
      throw error;
    }
    const characters: Character[] = [];
    for (const file of names) {
      const id = file.endsWith(".json") ? file.slice(0, -".json".length) : "";
      if (!ID_PATTERN.test(id)) continue;
      characters.push(await this.getCharacter(campaignId, id));
    }
    return characters.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  /** The campaign's active combat, or null when there is none. */
  async getCombat(campaignId: string): Promise<Combat | null> {
    await this.getCampaign(campaignId);
    try {
      return await readJson(join(this.campaignPath(campaignId), "combat.json"), combatSchema, "");
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  async saveCombat(campaignId: string, combat: Combat): Promise<void> {
    await writeJsonAtomic(join(this.campaignPath(campaignId), "combat.json"), combatSchema.parse(combat));
  }

  async endCombat(campaignId: string): Promise<void> {
    await rm(join(this.campaignPath(campaignId), "combat.json"), { force: true });
  }

  /** Appends one JSON line to the campaign's log, for example every HP change. */
  async appendLog(campaignId: string, entry: Record<string, unknown>): Promise<void> {
    const line = JSON.stringify({ at: now(), ...entry });
    await appendFile(join(this.campaignPath(campaignId), "log.jsonl"), `${line}\n`, "utf8");
  }
}
