import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CampaignStore } from "../campaign/store.js";
import { advanceTurn, damageMonster, startCombat, type Combat } from "../combat/combat.js";
import type { DieRoller } from "../dice/roll.js";
import { weaponAttack } from "../rules/attack.js";
import { viewCharacter } from "../rules/character.js";
import { RuleError } from "../rules/errors.js";
import { applyDamage, type DamageOptions } from "../rules/hitpoints.js";
import { rollOutput } from "./dice.js";
import { textBlock, toolError } from "./results.js";

const int = z.number().int();
const campaignId = z.string().describe("Campaign id from campaign_list or campaign_create");
const changes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const combatantStatus = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["character", "monster"]),
  initiative: int,
  ac: int,
  hp: z.object({ max: int, current: int, temp: int }),
  defeated: z.boolean(),
  dying: z.boolean(),
  conditions: z.array(z.string()),
});
const statusOutput = z.object({ round: int, turn: combatantStatus, order: z.array(combatantStatus) });
type Status = z.infer<typeof statusOutput>;

const damageFlags = {
  critical: z.boolean().optional().describe("The damage comes from a Critical Hit"),
  resistance: z.boolean().optional(),
  vulnerability: z.boolean().optional(),
  immunity: z.boolean().optional(),
};

async function activeCombat(store: CampaignStore, campaign: string): Promise<Combat> {
  const combat = await store.getCombat(campaign);
  if (combat === null) throw new RuleError(`No combat is running in ${campaign}; start one with combat_start.`);
  return combat;
}

async function buildStatus(store: CampaignStore, campaign: string, combat: Combat): Promise<Status> {
  const order: Status["order"] = [];
  for (const combatant of combat.combatants) {
    if (combatant.kind === "character") {
      const sheet = viewCharacter(await store.getCharacter(campaign, combatant.id));
      order.push({
        id: combatant.id,
        name: sheet.name,
        kind: "character",
        initiative: combatant.initiative,
        ac: sheet.armorClass,
        hp: sheet.hp,
        defeated: sheet.dead,
        dying: sheet.dying,
        conditions: sheet.conditions,
      });
    } else {
      order.push({
        id: combatant.id,
        name: combatant.name,
        kind: "monster",
        initiative: combatant.initiative,
        ac: combatant.ac ?? 10,
        hp: { max: combatant.hp?.max ?? 1, current: combatant.hp?.current ?? 0, temp: 0 },
        defeated: combatant.defeated,
        dying: false,
        conditions: [],
      });
    }
  }
  const turn = order[combat.turn] ?? order[0];
  if (turn === undefined) throw new RuleError("The combat has no combatants.");
  return { round: combat.round, turn, order };
}

function statusText(status: Status): string {
  const lines = [`Round ${status.round}. Turn: ${status.turn.name}.`];
  for (const entry of status.order) {
    const state = entry.defeated ? "defeated" : entry.dying ? "dying" : `${entry.hp.current}/${entry.hp.max} HP`;
    lines.push(`${entry.initiative} ${entry.name} (${entry.id}): AC ${entry.ac}, ${state}`);
  }
  return lines.join("\n");
}

/** Applies damage to any combatant: a monster in the combat file, or a character sheet. */
async function damageCombatant(
  store: CampaignStore,
  campaign: string,
  combat: Combat,
  target: string,
  amount: number,
  options: DamageOptions,
  source: string | undefined,
): Promise<{ combat: Combat; events: string[] }> {
  const index = combat.combatants.findIndex((entry) => entry.id === target);
  const combatant = combat.combatants[index];
  if (combatant === undefined) throw new RuleError(`No combatant "${target}" in this combat; see combat_status.`);
  if (combatant.kind === "character") {
    const outcome = applyDamage(await store.getCharacter(campaign, combatant.id), amount, options);
    await store.saveCharacter(campaign, outcome.character);
    await store.appendLog(campaign, { tool: "combat_damage", character: combatant.id, amount, source, events: outcome.events });
    return { combat, events: outcome.events };
  }
  const result = damageMonster(combatant, amount, options);
  const next = structuredClone(combat);
  next.combatants[index] = result.combatant;
  await store.saveCombat(campaign, next);
  await store.appendLog(campaign, { tool: "combat_damage", monster: combatant.id, amount, source, events: result.events });
  return { combat: next, events: result.events };
}

export function registerCombatTools(server: McpServer, store: CampaignStore, roller: DieRoller): void {
  server.registerTool(
    "combat_start",
    {
      title: "Start a combat",
      description:
        "Start a combat in a campaign. The engine rolls Initiative for every combatant: a Dexterity check for each character (with Exhaustion and conditions), and one roll per group of identical monsters, with Disadvantage for the surprised. Returns the turn order; monsters get ids such as goblin-1.",
      inputSchema: z.object({
        campaign: campaignId,
        characters: z.array(z.string()).optional().describe("Character ids"),
        monsters: z
          .array(
            z.object({
              name: z.string().min(1).max(60),
              count: z.number().int().min(1).max(20).optional(),
              ac: z.number().int().min(1).max(40),
              hpMax: z.number().int().min(1).max(1000),
              initiativeBonus: z.number().int().min(-10).max(20).optional(),
            }),
          )
          .optional(),
        surprised: z.array(z.string()).optional().describe("Character ids or monster names that are surprised"),
        replace: z.boolean().optional().describe("End a running combat and start a new one"),
      }),
      outputSchema: statusOutput.extend({
        initiativeRolls: z.array(z.object({ ids: z.array(z.string()), name: z.string(), breakdown: z.string(), total: int })),
      }),
      annotations: changes,
    },
    async ({ campaign, characters = [], monsters = [], surprised = [], replace }) => {
      try {
        if ((await store.getCombat(campaign)) !== null && !replace) {
          throw new RuleError(`A combat is already running in ${campaign}; use combat_status, or set replace.`);
        }
        const sheets = [];
        for (const id of characters) sheets.push(await store.getCharacter(campaign, id));
        const { combat, rolls } = startCombat(sheets, monsters, surprised, roller, new Date().toISOString());
        await store.saveCombat(campaign, combat);
        await store.appendLog(campaign, { tool: "combat_start", initiative: rolls.map((r) => ({ name: r.name, total: r.total })) });
        const status = await buildStatus(store, campaign, combat);
        return {
          content: [textBlock(`${rolls.map((r) => `${r.name}: ${r.breakdown}`).join("\n")}\n${statusText(status)}`)],
          structuredContent: { ...status, initiativeRolls: rolls },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "combat_status",
    {
      title: "Show the combat",
      description: "Show the running combat: round, whose turn it is, and every combatant's Initiative, AC, Hit Points and state.",
      inputSchema: z.object({ campaign: campaignId }),
      outputSchema: statusOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ campaign }) => {
      try {
        const status = await buildStatus(store, campaign, await activeCombat(store, campaign));
        return { content: [textBlock(statusText(status))], structuredContent: status };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "combat_next_turn",
    {
      title: "Next turn",
      description:
        "End the current turn and move to the next combatant in Initiative order, skipping defeated monsters and dead characters; a new round starts after the last combatant. Reminds when a dying character must roll a Death Saving Throw.",
      inputSchema: z.object({ campaign: campaignId }),
      outputSchema: statusOutput.extend({ newRound: z.boolean(), reminders: z.array(z.string()) }),
      annotations: changes,
    },
    async ({ campaign }) => {
      try {
        const combat = await activeCombat(store, campaign);
        const before = await buildStatus(store, campaign, combat);
        const out = new Set(before.order.filter((entry) => entry.defeated).map((entry) => entry.id));
        const { combat: next, newRound } = advanceTurn(combat, (combatant) => out.has(combatant.id));
        await store.saveCombat(campaign, next);
        const status = await buildStatus(store, campaign, next);
        const reminders: string[] = [];
        if (newRound) reminders.push(`Round ${status.round} begins.`);
        if (status.turn.dying) {
          reminders.push(`${status.turn.name} is dying: roll a Death Saving Throw with character_death_save.`);
        }
        return {
          content: [textBlock([...reminders, statusText(status)].join("\n"))],
          structuredContent: { ...status, newRound, reminders },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "combat_damage",
    {
      title: "Damage a combatant",
      description:
        "Apply damage to a combatant by id: a monster loses Hit Points and dies at 0; a character goes through the full character damage rules. Pass damage that was already rolled.",
      inputSchema: z.object({
        campaign: campaignId,
        target: z.string().describe("Combatant id from combat_status"),
        amount: z.number().int().min(0).max(10_000),
        ...damageFlags,
        source: z.string().max(200).optional(),
      }),
      outputSchema: statusOutput.extend({ target: z.string(), events: z.array(z.string()) }),
      annotations: changes,
    },
    async ({ campaign, target, amount, critical, resistance, vulnerability, immunity, source }) => {
      try {
        const combat = await activeCombat(store, campaign);
        const result = await damageCombatant(store, campaign, combat, target, amount, { critical, resistance, vulnerability, immunity }, source);
        const status = await buildStatus(store, campaign, result.combat);
        return {
          content: [textBlock([...result.events, statusText(status)].join("\n"))],
          structuredContent: { ...status, target, events: result.events },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "combat_end",
    {
      title: "End the combat",
      description: "End the running combat and report who was defeated and who is still standing.",
      inputSchema: z.object({ campaign: campaignId }),
      outputSchema: z.object({ rounds: int, defeated: z.array(z.string()), standing: z.array(z.string()) }),
      annotations: changes,
    },
    async ({ campaign }) => {
      try {
        const status = await buildStatus(store, campaign, await activeCombat(store, campaign));
        const defeated = status.order.filter((entry) => entry.defeated).map((entry) => entry.name);
        const standing = status.order.filter((entry) => !entry.defeated).map((entry) => entry.name);
        await store.endCombat(campaign);
        await store.appendLog(campaign, { tool: "combat_end", rounds: status.round, defeated, standing });
        return {
          content: [textBlock(`Combat over after ${status.round} rounds. Defeated: ${defeated.join(", ") || "none"}.`)],
          structuredContent: { rounds: status.round, defeated, standing },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_attack",
    {
      title: "Make a weapon attack",
      description:
        "Make a weapon attack for a character with an SRD weapon: the engine rolls the attack (Strength for melee, Dexterity for ranged, the better one for Finesse, plus the Proficiency Bonus when proficient), applies natural 20 and natural 1, and rolls damage (dice twice on a Critical Hit; Versatile with twoHanded). Give target, a combatant id in the running combat, to use its AC and apply the damage on a hit; or give targetAc.",
      inputSchema: z.object({
        campaign: campaignId,
        character: z.string().describe("Attacking character's id"),
        weapon: z.string().min(1).max(40).describe("SRD weapon name, for example 'Longsword'"),
        target: z.string().optional().describe("Combatant id in the running combat"),
        targetAc: z.number().int().min(1).max(40).optional(),
        ability: z.enum(["str", "dex"]).optional().describe("Finesse weapons only"),
        twoHanded: z.boolean().optional().describe("Versatile weapons wielded with two hands"),
        advantage: z.boolean().optional(),
        disadvantage: z.boolean().optional(),
        proficient: z.boolean().optional().describe("Override the proficiency from the starting class"),
        attackBonus: z.number().int().min(-10).max(10).optional(),
        damageBonus: z.number().int().min(-10).max(20).optional(),
      }),
      outputSchema: z.object({
        attacker: z.string(),
        target: z.string().nullable(),
        weapon: z.string(),
        ability: z.enum(["str", "dex"]),
        proficient: z.boolean(),
        attack: rollOutput,
        natural: int,
        critical: z.boolean(),
        hit: z.boolean().nullable(),
        targetAc: int.nullable(),
        damage: rollOutput.nullable(),
        damageTotal: int,
        damageType: z.string(),
        notes: z.array(z.string()),
        applied: z.array(z.string()),
      }),
      annotations: changes,
    },
    async (input) => {
      try {
        const sheet = await store.getCharacter(input.campaign, input.character);
        let targetAc = input.targetAc;
        let combat: Combat | null = null;
        if (input.target !== undefined) {
          combat = await activeCombat(store, input.campaign);
          const status = await buildStatus(store, input.campaign, combat);
          const entry = status.order.find((candidate) => candidate.id === input.target);
          if (entry === undefined) throw new RuleError(`No combatant "${input.target}" in this combat; see combat_status.`);
          if (entry.defeated) throw new RuleError(`${entry.name} is already defeated.`);
          targetAc = entry.ac;
        }
        const result = weaponAttack(sheet, { ...input, targetAc }, roller);
        let applied: string[] = [];
        if (combat !== null && input.target !== undefined && result.hit === true) {
          const damage = await damageCombatant(
            store,
            input.campaign,
            combat,
            input.target,
            result.damageTotal,
            { critical: result.critical },
            `${sheet.name}'s ${result.weapon}`,
          );
          applied = damage.events;
        }
        await store.appendLog(input.campaign, {
          tool: "character_attack",
          character: sheet.id,
          weapon: result.weapon,
          target: input.target,
          attack: result.attack.total,
          hit: result.hit,
          damage: result.damageTotal,
        });
        const verdict = result.hit === null ? "" : result.hit ? (result.critical ? " Critical Hit!" : " Hit.") : " Miss.";
        const lines = [`${sheet.name} attacks with ${result.weapon}: ${result.attack.breakdown}.${verdict}`];
        if (result.damage !== null) lines.push(`Damage: ${result.damage.breakdown} ${result.damageType}.`);
        lines.push(...result.notes, ...applied);
        return {
          content: [textBlock(lines.join("\n"))],
          structuredContent: { attacker: sheet.id, target: input.target ?? null, ...result, applied },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
