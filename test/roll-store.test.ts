import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isRollId, RollStore, type StoredRoll } from "../src/tools/roll-store.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const roll: StoredRoll = { tool: "roll", args: { expression: "1d20" }, label: "Gizlilik", createdAt: "2026-12-18T00:00:00.000Z" };

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "dnd-tool-rolls-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("waiting rolls on disk", () => {
  it("keeps a roll and its result for any engine process", async () => {
    const store = new RollStore(dir);
    await store.save(ID, roll);
    expect(await new RollStore(dir).load(ID)).toEqual(roll);
    const result = { content: [{ type: "text" as const, text: "1d20 [7] = 7" }] };
    await store.save(ID, { ...roll, result });
    expect((await new RollStore(dir).load(ID))?.result).toEqual(result);
  });

  it("lets exactly one caller throw a roll", async () => {
    const claims = await Promise.all([new RollStore(dir).claim(ID), new RollStore(dir).claim(ID), new RollStore(dir).claim(ID)]);
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("frees a lock left by an engine that stopped mid-throw, but never one with a result", async () => {
    const store = new RollStore(dir);
    await store.save(ID, roll);
    expect(await store.claim(ID)).toBe(true);
    const later = Date.now() + 60_000;
    expect(await store.claim(ID, later)).toBe(true);
    await store.save(ID, { ...roll, result: { content: [{ type: "text", text: "done" }] } });
    expect(await store.claim(ID, later + 60_000)).toBe(false);
  });

  it("never turns anything but a roll id into a file name", async () => {
    const store = new RollStore(dir);
    expect(isRollId(ID)).toBe(true);
    expect(isRollId("../../etc/passwd")).toBe(false);
    expect(await store.load("../campaigns/x")).toBeUndefined();
    await expect(store.save("../escape", roll)).rejects.toThrow("Not a roll id");
    await expect(store.claim("a/b")).rejects.toThrow("Not a roll id");
  });

  it("forgets rolls older than a week", async () => {
    const store = new RollStore(dir);
    await store.save(ID, roll);
    const old = join(dir, "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a.json");
    await writeFile(old, "{}");
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await utimes(old, tenDaysAgo, tenDaysAgo);
    await store.prune();
    expect(await readdir(dir)).toEqual([`${ID}.json`]);
  });
});
