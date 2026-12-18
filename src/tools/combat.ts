import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CampaignStore } from "../campaign/store.js";
import {
  advanceTurn,
  conditionStillImposed,
  damageMonster,
  effectSchema,
  passTurnBoundaries,
  startCombat,
  type Combat,
  type MonsterGroup,
  type TimedEffect,
} from "../combat/combat.js";
import { MONSTERS, findMonster } from "../data/monsters.js";
import { roll, type DieRoller } from "../dice/roll.js";
import { weaponAttack } from "../rules/attack.js";
import { viewCharacter } from "../rules/character.js";
import { LISTED_CONDITIONS, conditionName, type ListedCondition } from "../rules/conditions.js";
import { RuleError } from "../rules/errors.js";
import { applyDamage, assertAlive, type DamageOptions } from "../rules/hitpoints.js";
import { monsterAttack } from "../rules/monster-attack.js";
import { changeConditions } from "../rules/status.js";
import { findWeapon } from "../data/equipment.js";
import { attackDisplay, diceDisplaySchema, inLanguage, languageInput, monsterAttackDisplay } from "../ui/dice-display.js";
import { rollOutput } from "./dice.js";
import { DICE_TRAY_META, type DiceTray } from "./dice-tray.js";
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
  monster: z.string().nullable().describe("SRD stat block, for monster_attack"),
});
const statusOutput = z.object({
  round: int,
  turn: combatantStatus,
  order: z.array(combatantStatus),
  effects: z.array(effectSchema).describe("Conditions that end at a turn boundary"),
});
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
        monster: null,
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
        conditions: combatant.conditions,
        monster: combatant.monster,
      });
    }
  }
  const turn = order[combat.turn] ?? order[0];
  if (turn === undefined) throw new RuleError("The combat has no combatants.");
  return { round: combat.round, turn, order, effects: combat.effects };
}

/** Adds or removes a condition on a combatant: on the character sheet, or on the monster. */
async function setCondition(
  store: CampaignStore,
  campaign: string,
  combat: Combat,
  target: string,
  condition: ListedCondition,
  present: boolean,
): Promise<{ combat: Combat; events: string[] }> {
  const index = combat.combatants.findIndex((entry) => entry.id === target);
  const combatant = combat.combatants[index];
  if (combatant === undefined) throw new RuleError(`No combatant "${target}" in this combat; see combat_status.`);
  if (combatant.kind === "character") {
    const outcome = changeConditions(
      await store.getCharacter(campaign, combatant.id),
      present ? { add: [condition] } : { remove: [condition] },
    );
    await store.saveCharacter(campaign, outcome.character);
    return { combat, events: outcome.events.map((event) => `${combatant.name}: ${event}`) };
  }
  const next = structuredClone(combat);
  const monster = next.combatants[index];
  if (monster === undefined) return { combat, events: [] };
  const has = monster.conditions.includes(condition);
  if (present && !has) monster.conditions.push(condition);
  if (!present && has) monster.conditions = monster.conditions.filter((entry) => entry !== condition);
  const events =
    present === has
      ? [`${monster.name} is ${present ? "already" : "not"} ${conditionName(condition)}.`]
      : [`${monster.name}: ${present ? "now" : "no longer"} ${conditionName(condition)}.`];
  return { combat: next, events };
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

export function registerCombatTools(
  server: McpServer,
  store: CampaignStore,
  roller: DieRoller,
  tray: DiceTray,
): void {
  server.registerTool(
    "combat_start",
    {
      title: "Start a combat",
      description:
        "Start a combat in a campaign. The engine rolls Initiative for every combatant: a Dexterity check for each character (with Exhaustion and conditions), and one roll per group of identical monsters, with Disadvantage for the surprised. Monsters come from an SRD stat block (srd, see monster_stats; then monster_attack works) or from your own name, ac and hpMax. Returns the turn order; monsters get ids such as goblin-warrior-1.",
      inputSchema: z.object({
        campaign: campaignId,
        characters: z.array(z.string()).optional().describe("Character ids"),
        monsters: z
          .array(
            z.object({
              srd: z.string().max(60).optional().describe("SRD stat block name, for example 'Goblin Warrior'"),
              hp: z.enum(["average", "roll"]).optional().describe("SRD monsters: average Hit Points (default) or rolled"),
              name: z.string().min(1).max(60).optional().describe("Custom monsters; also renames an SRD monster"),
              count: z.number().int().min(1).max(20).optional(),
              ac: z.number().int().min(1).max(40).optional(),
              hpMax: z.number().int().min(1).max(1000).optional(),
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
        const groups: MonsterGroup[] = monsters.map((entry) => {
          const count = entry.count ?? 1;
          if (entry.srd !== undefined) {
            const data = findMonster(entry.srd);
            if (data === undefined) {
              throw new RuleError(`"${entry.srd}" is not in the SRD stat blocks; see monster_stats.`);
            }
            const hpMax =
              entry.hp === "roll"
                ? Array.from({ length: count }, () => Math.max(1, roll(data.hpDice, { roller }).total))
                : data.hp;
            return {
              name: entry.name ?? data.name,
              count,
              ac: data.ac,
              hpMax,
              initiativeBonus: data.initiative,
              monster: data.name,
            };
          }
          if (entry.name === undefined || entry.ac === undefined || entry.hpMax === undefined) {
            throw new RuleError("A custom monster needs name, ac and hpMax; or give srd for an SRD stat block.");
          }
          return { name: entry.name, count, ac: entry.ac, hpMax: entry.hpMax, initiativeBonus: entry.initiativeBonus };
        });
        const { combat, rolls } = startCombat(sheets, groups, surprised, roller, new Date().toISOString());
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
        const advanced = advanceTurn(combat, (combatant) => out.has(combatant.id));
        const newRound = advanced.newRound;
        const startedId = advanced.combat.combatants[advanced.combat.turn]?.id ?? "";
        let { combat: next, expired } = passTurnBoundaries(advanced.combat, before.turn.id, startedId);
        const reminders: string[] = [];
        for (const effect of expired) {
          if (conditionStillImposed(next, effect)) continue;
          const result = await setCondition(store, campaign, next, effect.target, effect.condition, false);
          next = result.combat;
          reminders.push(`${conditionName(effect.condition)} ends (${effect.ends} of ${effect.of}'s turn). ${result.events.join(" ")}`);
        }
        await store.saveCombat(campaign, next);
        const status = await buildStatus(store, campaign, next);
        if (newRound) reminders.unshift(`Round ${status.round} begins.`);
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

  const attackInput = z.object({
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
    language: languageInput,
  });
  const attack = async (input: z.infer<typeof attackInput>) => {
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
        structuredContent: {
          attacker: sheet.id,
          target: input.target ?? null,
          ...result,
          applied,
          display: inLanguage(attackDisplay(result, sheet.name, result.weapon), input.language),
        },
      };
    } catch (error) {
      return toolError(error);
    }
  };
  server.registerTool(
    "character_attack",
    {
      title: "Make a weapon attack",
      description:
        "Make a weapon attack for a character with an SRD weapon: the engine rolls the attack (Strength for melee, Dexterity for ranged, the better one for Finesse, plus the Proficiency Bonus when proficient), applies natural 20 and natural 1, and rolls damage (dice twice on a Critical Hit; Versatile with twoHanded). Give target, a combatant id in the running combat, to use its AC and apply the damage on a hit; or give targetAc. When the player makes the attack themselves, use player_roll with this tool so they throw the dice.",
      inputSchema: attackInput,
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
        display: diceDisplaySchema,
      }),
      annotations: changes,
      _meta: DICE_TRAY_META,
    },
    attack,
  );
  tray.addThrowable("character_attack", attackInput, attack, async (input) => {
    assertAlive(await store.getCharacter(input.campaign, input.character));
    if (findWeapon(input.weapon) === undefined) throw new RuleError(`"${input.weapon}" is not an SRD 5.2.1 weapon.`);
    if (input.target !== undefined) {
      const combat = await activeCombat(store, input.campaign);
      const status = await buildStatus(store, input.campaign, combat);
      const entry = status.order.find((candidate) => candidate.id === input.target);
      if (entry === undefined) throw new RuleError(`No combatant "${input.target}" in this combat; see combat_status.`);
      if (entry.defeated) throw new RuleError(`${entry.name} is already defeated.`);
    }
  });

  server.registerTool(
    "monster_attack",
    {
      title: "Make a monster attack",
      description:
        "Make an attack from a monster's SRD stat block in the running combat. The engine rolls the attack with the listed bonus (Disadvantage when the monster is Poisoned), applies natural 20 and natural 1, rolls the damage (dice twice on a Critical Hit, plus extra damage such as a Ghoul's Necrotic, or a goblin's extra die with Advantage), and applies it to the target on a hit. Effects such as knocking a target Prone are returned for the DM to apply with combat_condition. For a Multiattack, call it once per attack.",
      inputSchema: z.object({
        campaign: campaignId,
        attacker: z.string().describe("Monster combatant id, for example goblin-warrior-1"),
        attack: z.string().min(1).max(60).describe("Attack name from the stat block, for example 'Scimitar'"),
        target: z.string().optional().describe("Combatant id; its AC is used and the damage applied on a hit"),
        targetAc: z.number().int().min(1).max(40).optional(),
        advantage: z.boolean().optional(),
        disadvantage: z.boolean().optional(),
        language: languageInput,
      }),
      outputSchema: z.object({
        attacker: z.string(),
        target: z.string().nullable(),
        monster: z.string(),
        attack: z.string(),
        roll: rollOutput,
        natural: int,
        critical: z.boolean(),
        hit: z.boolean().nullable(),
        targetAc: int.nullable(),
        damage: z.array(z.object({ roll: rollOutput, damageType: z.string(), total: int })),
        damageTotal: int,
        effect: z.string().nullable(),
        notes: z.array(z.string()),
        applied: z.array(z.string()),
        display: diceDisplaySchema,
      }),
      annotations: changes,
      _meta: DICE_TRAY_META,
    },
    async (input) => {
      try {
        const combat = await activeCombat(store, input.campaign);
        const attacker = combat.combatants.find((entry) => entry.id === input.attacker);
        if (attacker === undefined || attacker.kind !== "monster") {
          throw new RuleError(`"${input.attacker}" is not a monster in this combat; see combat_status.`);
        }
        if (attacker.defeated) throw new RuleError(`${attacker.name} is defeated.`);
        const data = attacker.monster === null ? undefined : findMonster(attacker.monster);
        if (data === undefined) {
          throw new RuleError(`${attacker.name} has no SRD stat block; roll its attacks with the roll tool.`);
        }
        let targetAc = input.targetAc;
        if (input.target !== undefined) {
          const status = await buildStatus(store, input.campaign, combat);
          const entry = status.order.find((candidate) => candidate.id === input.target);
          if (entry === undefined) throw new RuleError(`No combatant "${input.target}" in this combat; see combat_status.`);
          targetAc = entry.ac;
        }
        const result = monsterAttack(
          data,
          input.attack,
          {
            targetAc,
            advantage: input.advantage,
            disadvantage: input.disadvantage,
            poisoned: attacker.conditions.includes("poisoned"),
          },
          roller,
        );
        let applied: string[] = [];
        if (input.target !== undefined && result.hit === true) {
          const damage = await damageCombatant(
            store,
            input.campaign,
            combat,
            input.target,
            result.damageTotal,
            { critical: result.critical },
            `${attacker.name}'s ${result.attack}`,
          );
          applied = damage.events;
        }
        await store.appendLog(input.campaign, {
          tool: "monster_attack",
          monster: attacker.id,
          attack: result.attack,
          target: input.target,
          roll: result.roll.total,
          hit: result.hit,
          damage: result.damageTotal,
        });
        const verdict = result.hit === null ? "" : result.hit ? (result.critical ? " Critical Hit!" : " Hit.") : " Miss.";
        const lines = [`${attacker.name} uses ${result.attack}: ${result.roll.breakdown}.${verdict}`];
        for (const part of result.damage) lines.push(`${part.roll.breakdown} ${part.damageType}`);
        if (result.effect !== null) lines.push(`Effect: ${result.effect}`);
        lines.push(...result.notes, ...applied);
        return {
          content: [textBlock(lines.join("\n"))],
          structuredContent: {
            attacker: attacker.id,
            target: input.target ?? null,
            ...result,
            applied,
            display: inLanguage(monsterAttackDisplay(result, attacker.name, result.attack), input.language),
          },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "combat_condition",
    {
      title: "Set a condition in combat",
      description:
        "Add or remove a condition on any combatant (characters keep it on their sheet, monsters in the combat). To make it end by itself, give ends ('start' or 'end'), of (whose turn; default the target) and turns (how many of those turn boundaries; default 1). The Ghoul Claw's 'Paralyzed until the end of its next turn' is ends 'end', of the target, turns 1.",
      inputSchema: z.object({
        campaign: campaignId,
        target: z.string().describe("Combatant id"),
        condition: z.enum(LISTED_CONDITIONS),
        action: z.enum(["add", "remove"]).optional().describe("Default add"),
        ends: z.enum(["start", "end"]).optional(),
        of: z.string().optional().describe("Combatant id whose turn ends the condition"),
        turns: z.number().int().min(1).max(100).optional(),
      }),
      outputSchema: statusOutput.extend({ events: z.array(z.string()) }),
      annotations: changes,
    },
    async ({ campaign, target, condition, action = "add", ends, of, turns }) => {
      try {
        let combat = await activeCombat(store, campaign);
        const owner = of ?? target;
        if (ends !== undefined && !combat.combatants.some((entry) => entry.id === owner)) {
          throw new RuleError(`No combatant "${owner}" in this combat; see combat_status.`);
        }
        const result = await setCondition(store, campaign, combat, target, condition, action === "add");
        combat = structuredClone(result.combat);
        const events = [...result.events];
        if (action === "remove") {
          combat.effects = combat.effects.filter((effect) => !(effect.target === target && effect.condition === condition));
        } else if (ends !== undefined) {
          const effect: TimedEffect = {
            id: randomUUID().slice(0, 8),
            target,
            condition,
            ends,
            of: owner,
            turns: turns ?? 1,
          };
          combat.effects.push(effect);
          events.push(`${conditionName(condition)} ends at the ${ends} of ${owner}'s turn, after ${effect.turns} such turn(s).`);
        }
        await store.saveCombat(campaign, combat);
        await store.appendLog(campaign, { tool: "combat_condition", target, condition, action, ends, of: owner, turns });
        const status = await buildStatus(store, campaign, combat);
        return {
          content: [textBlock([...events, statusText(status)].join("\n"))],
          structuredContent: { ...status, events },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "monster_stats",
    {
      title: "SRD monster stat blocks",
      description:
        "Without a name, list the SRD 5.2.1 stat blocks the engine knows, with CR and XP. With a name, return the full stat block: AC, Initiative, Hit Points, Speed, ability scores and saves, senses, languages, traits, attacks and bonus actions. Use it to build encounters instead of answering from memory.",
      inputSchema: z.object({ name: z.string().max(60).optional() }),
      outputSchema: z.object({
        monsters: z
          .array(z.object({ name: z.string(), cr: z.string(), xp: int, sizeAndType: z.string() }))
          .optional(),
        monster: z.record(z.string(), z.unknown()).optional(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      try {
        if (name === undefined) {
          const monsters = MONSTERS.map((monster) => ({
            name: monster.name,
            cr: monster.cr,
            xp: monster.xp,
            sizeAndType: monster.sizeAndType,
          }));
          return {
            content: [textBlock(monsters.map((m) => `${m.name} (CR ${m.cr}, ${m.xp} XP)`).join("\n"))],
            structuredContent: { monsters },
          };
        }
        const data = findMonster(name);
        if (data === undefined) throw new RuleError(`"${name}" is not in the SRD stat blocks; call monster_stats without a name.`);
        return {
          content: [textBlock(`${data.name}: AC ${data.ac}, HP ${data.hp} (${data.hpDice}), CR ${data.cr}.`)],
          structuredContent: { monster: { ...data } },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
