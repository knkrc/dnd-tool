// Rolls that wait for the player's throw, kept on disk so that any engine
// process can throw them: Claude may restart the engine, or reach it through
// another connection, between player_roll and the press of the tray's button.
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PreviewDie } from "../ui/display-types.js";

export interface StoredResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface StoredRoll {
  tool: string;
  args: unknown;
  label: string;
  language?: string | undefined;
  /** The dice the tray shows before the throw. */
  preview?: PreviewDie[] | undefined;
  createdAt: string;
  /** Set once the roll was thrown; every later throw gets this result. */
  result?: StoredResult;
}

/** Roll ids are UUIDs; nothing else is ever turned into a file name. */
const ROLL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isRollId = (id: string): boolean => ROLL_ID.test(id);

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A lock this old with no result left behind belongs to an engine that stopped mid-throw. */
const STALE_LOCK_MS = 30_000;

export class RollStore {
  constructor(private readonly dir: string) {}

  private file(id: string, extension: "json" | "lock"): string {
    if (!isRollId(id)) throw new Error(`Not a roll id: ${id}`);
    return join(this.dir, `${id}.${extension}`);
  }

  async save(id: string, roll: StoredRoll): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const file = this.file(id, "json");
    const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporary, JSON.stringify(roll));
    await rename(temporary, file);
  }

  async load(id: string): Promise<StoredRoll | undefined> {
    if (!isRollId(id)) return undefined;
    try {
      return JSON.parse(await readFile(this.file(id, "json"), "utf8")) as StoredRoll;
    } catch {
      return undefined;
    }
  }

  /** True for exactly one caller, across every engine process: the one that throws the roll. */
  async claim(id: string, now = Date.now()): Promise<boolean> {
    await mkdir(this.dir, { recursive: true });
    const lock = this.file(id, "lock");
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const handle = await open(lock, "wx");
        await handle.close();
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
      const stale = await stat(lock).then(
        (info) => now - info.mtimeMs > STALE_LOCK_MS,
        () => false,
      );
      if (!stale || (await this.load(id))?.result !== undefined) return false;
      await rm(lock, { force: true });
    }
    return false;
  }

  /** Rolls made in the last maxAgeMs, newest first. */
  async recent(maxAgeMs: number, now = Date.now()): Promise<Array<{ id: string; roll: StoredRoll }>> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch {
      return [];
    }
    const found: Array<{ id: string; roll: StoredRoll }> = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -".json".length);
      const roll = await this.load(id);
      if (roll !== undefined && now - Date.parse(roll.createdAt) <= maxAgeMs) found.push({ id, roll });
    }
    return found.sort((a, b) => Date.parse(b.roll.createdAt) - Date.parse(a.roll.createdAt));
  }

  /** Forgets rolls older than a week. */
  async prune(now = Date.now()): Promise<void> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch {
      return;
    }
    await Promise.all(
      names.map(async (name) => {
        const file = join(this.dir, name);
        try {
          if (now - (await stat(file)).mtimeMs > WEEK_MS) await rm(file, { force: true });
        } catch {
          // Another engine process may have removed it already.
        }
      }),
    );
  }
}
