import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CampaignStore } from "../campaign/store.js";
import type { DieRoller } from "../dice/roll.js";
import {
  abilityScoresSchema,
  characterViewSchema,
  classEntrySchema,
  hitDieSchema,
  hpSummary,
  newCharacter,
  viewCharacter,
  type Character,
  type CharacterView,
} from "../rules/character.js";
import { LISTED_CONDITIONS } from "../rules/conditions.js";
import {
  applyDamage,
  deathSavingThrow,
  gainTemporaryHitPoints,
  heal,
  stabilize,
  type Outcome,
} from "../rules/hitpoints.js";
import { longRest, shortRest, type HitDieRoll } from "../rules/rest.js";
import { changeConditions } from "../rules/status.js";
import { updateCharacter } from "../rules/update.js";
import { textBlock, toolError } from "./results.js";

const campaignId = z.string().describe("Campaign id from campaign_list or campaign_create");
const characterId = z.string().describe("Character id from character_list or character_create");
const amount = z.number().int().min(0).max(10_000);

const outcomeOutput = z.object({ character: characterViewSchema, events: z.array(z.string()) });
const hitDieRollOutput = z.object({
  die: z.number().int(),
  roll: z.number().int(),
  conModifier: z.number().int(),
  total: z.number().int(),
  regained: z.number().int(),
});

const changes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const reads = { readOnlyHint: true, openWorldHint: false };

function headline(view: CharacterView): string {
  const classes = view.classes.map((entry) => `${entry.name} ${entry.level}`).join(" / ");
  let state = hpSummary(view);
  if (view.dead) state = "dead";
  else if (view.dying) state = "dying at 0 HP";
  else if (view.hp.current === 0) state = "Stable at 0 HP";
  return `${view.name} (${classes}): ${state}`;
}

function outcomeResult(character: Character, events: string[]) {
  const view = viewCharacter(character);
  return {
    content: [textBlock([headline(view), ...events].join("\n"))],
    structuredContent: { character: view, events },
  };
}

export function registerCharacterTools(server: McpServer, store: CampaignStore, roller: DieRoller): void {
  /** Loads a character, applies a rule, saves the result and logs the change. */
  async function commit(
    tool: string,
    campaign: string,
    id: string,
    apply: (character: Character) => Outcome,
    details: Record<string, unknown> = {},
  ): Promise<Outcome> {
    const current = await store.getCharacter(campaign, id);
    const outcome = apply(current);
    const saved = await store.saveCharacter(campaign, outcome.character);
    await store.appendLog(campaign, { tool, character: id, ...details, events: outcome.events });
    return { character: saved, events: outcome.events };
  }

  server.registerTool(
    "character_create",
    {
      title: "Create a character",
      description:
        "Create a player character sheet in a campaign (2024 rules, SRD 5.2.1). Give each class with its level and Hit Point Die, the six ability scores and the Hit Point maximum. Returns the sheet with level, modifiers, Proficiency Bonus and Hit Point Dice.",
      inputSchema: z.object({
        campaign: campaignId,
        name: z.string().min(1).max(100),
        classes: z
          .array(classEntrySchema)
          .min(1)
          .max(12)
          .describe("Class levels, for example [{ name: 'Fighter', level: 3, hitDie: 10 }]"),
        abilities: abilityScoresSchema.describe("Final ability scores, 1 to 30"),
        hpMax: z.number().int().min(1).max(999).describe("Hit Point maximum"),
        species: z.string().max(100).optional(),
        background: z.string().max(100).optional(),
        xp: z.number().int().min(0).optional(),
        notes: z.string().max(4000).optional(),
      }),
      outputSchema: z.object({ character: characterViewSchema }),
      annotations: changes,
    },
    async (input) => {
      try {
        const character = await store.createCharacter(input.campaign, input.name, (id, at) =>
          newCharacter(
            {
              name: input.name,
              classes: input.classes,
              abilities: input.abilities,
              hpMax: input.hpMax,
              species: input.species,
              background: input.background,
              xp: input.xp,
              notes: input.notes,
            },
            id,
            at,
          ),
        );
        await store.appendLog(input.campaign, { tool: "character_create", character: character.id });
        const view = viewCharacter(character);
        return {
          content: [textBlock(`Created ${headline(view)}, id ${view.id}.`)],
          structuredContent: { character: view },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_get",
    {
      title: "Read a character sheet",
      description:
        "Read a character sheet with derived values: level, ability modifiers, Proficiency Bonus, Bloodied, dying, Hit Point Dice and the level the XP reaches.",
      inputSchema: z.object({ campaign: campaignId, character: characterId }),
      outputSchema: z.object({ character: characterViewSchema }),
      annotations: reads,
    },
    async ({ campaign, character }) => {
      try {
        const view = viewCharacter(await store.getCharacter(campaign, character));
        return { content: [textBlock(headline(view))], structuredContent: { character: view } };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_list",
    {
      title: "List characters",
      description: "List the characters in a campaign with their ids, levels and Hit Points.",
      inputSchema: z.object({ campaign: campaignId }),
      outputSchema: z.object({
        campaign: z.string(),
        characters: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            level: z.number().int(),
            classes: z.string(),
            hp: z.object({ max: z.number().int(), current: z.number().int(), temp: z.number().int() }),
            dying: z.boolean(),
            dead: z.boolean(),
          }),
        ),
      }),
      annotations: reads,
    },
    async ({ campaign }) => {
      try {
        const views = (await store.listCharacters(campaign)).map(viewCharacter);
        const characters = views.map((view) => ({
          id: view.id,
          name: view.name,
          level: view.level,
          classes: view.classes.map((entry) => `${entry.name} ${entry.level}`).join(" / "),
          hp: view.hp,
          dying: view.dying,
          dead: view.dead,
        }));
        const text =
          views.length === 0
            ? `No characters in ${campaign} yet.`
            : views.map((view) => `${view.id}: ${headline(view)}`).join("\n");
        return { content: [textBlock(text)], structuredContent: { campaign, characters } };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_damage",
    {
      title: "Damage a character",
      description:
        "Apply damage to a character with the 2024 rules: Immunity, then Resistance (halved, round down), then Vulnerability (doubled); temporary Hit Points first; dropping to 0 HP and Unconscious; instant death from massive damage; Death Saving Throw failures for damage taken at 0 HP. Roll the damage with the roll tool first and pass the total after bonuses and penalties.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        amount: amount.describe("Damage total after bonuses and penalties"),
        critical: z.boolean().optional().describe("The damage comes from a Critical Hit"),
        resistance: z.boolean().optional(),
        vulnerability: z.boolean().optional(),
        immunity: z.boolean().optional(),
        source: z.string().max(200).optional().describe("For the log, for example 'Goblin scimitar'"),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, amount: damage, critical, resistance, vulnerability, immunity, source }) => {
      try {
        const outcome = await commit(
          "character_damage",
          campaign,
          character,
          (sheet) => applyDamage(sheet, damage, { critical, resistance, vulnerability, immunity }),
          { amount: damage, source },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_heal",
    {
      title: "Heal a character",
      description:
        "Restore Hit Points, never above the maximum. Healing a character at 0 HP ends Unconscious and resets Death Saving Throws. The dead cannot be healed.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        amount: amount.describe("Hit Points restored, rolled with the roll tool when dice are involved"),
        source: z.string().max(200).optional(),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, amount: healing, source }) => {
      try {
        const outcome = await commit("character_heal", campaign, character, (sheet) => heal(sheet, healing), {
          amount: healing,
          source,
        });
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_temp_hp",
    {
      title: "Give temporary Hit Points",
      description:
        "Give temporary Hit Points. They don't stack: the higher value is kept unless replace is true. They don't wake a character at 0 HP.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        amount,
        replace: z.boolean().optional().describe("Take the new value even if it is lower"),
        source: z.string().max(200).optional(),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, amount: temp, replace, source }) => {
      try {
        const outcome = await commit(
          "character_temp_hp",
          campaign,
          character,
          (sheet) => gainTemporaryHitPoints(sheet, temp, replace ?? false),
          { amount: temp, source },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_conditions",
    {
      title: "Change conditions",
      description:
        "Add or remove conditions (Blinded, Charmed, Deafened, Frightened, Grappled, Incapacitated, Invisible, Paralyzed, Petrified, Poisoned, Prone, Restrained, Stunned, Unconscious) and change the Exhaustion level: each level gives -2 to D20 Tests and -5 feet of Speed, and level 6 is death.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        add: z.array(z.enum(LISTED_CONDITIONS)).optional(),
        remove: z.array(z.enum(LISTED_CONDITIONS)).optional(),
        exhaustionChange: z
          .number()
          .int()
          .min(-6)
          .max(6)
          .optional()
          .describe("Exhaustion levels to add (positive) or remove (negative)"),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, add, remove, exhaustionChange }) => {
      try {
        const outcome = await commit(
          "character_conditions",
          campaign,
          character,
          (sheet) => changeConditions(sheet, { add, remove, exhaustionChange }),
          { add, remove, exhaustionChange },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_death_save",
    {
      title: "Roll a Death Saving Throw",
      description:
        "Roll a Death Saving Throw for a character at 0 HP with the engine's d20: 10 or higher succeeds, a natural 1 counts as two failures, a natural 20 restores 1 Hit Point. Three successes make the character Stable; three failures kill.",
      inputSchema: z.object({ campaign: campaignId, character: characterId }),
      outputSchema: outcomeOutput.extend({ roll: z.number().int() }),
      annotations: changes,
    },
    async ({ campaign, character }) => {
      try {
        let roll = 0;
        const outcome = await commit("character_death_save", campaign, character, (sheet) => {
          const result = deathSavingThrow(sheet, roller);
          roll = result.roll;
          return result;
        });
        const result = outcomeResult(outcome.character, outcome.events);
        return { ...result, structuredContent: { ...result.structuredContent, roll } };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_stabilize",
    {
      title: "Stabilize a character",
      description:
        "Make a character at 0 HP Stable, for example after a successful DC 10 Wisdom (Medicine) check: no more Death Saving Throws, still Unconscious.",
      inputSchema: z.object({ campaign: campaignId, character: characterId }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character }) => {
      try {
        const outcome = await commit("character_stabilize", campaign, character, stabilize);
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_rest",
    {
      title: "Finish a rest",
      description:
        "Finish a Short Rest (spend Hit Point Dice: each die plus the Constitution modifier, at least 1 HP per die, larger dice first) or a Long Rest (all Hit Points and spent Hit Point Dice back, temporary Hit Points end, Exhaustion drops by 1). Both need at least 1 HP. Spell slots and class features are not tracked yet.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        type: z.enum(["short", "long"]),
        hitDice: z
          .number()
          .int()
          .min(0)
          .max(20)
          .optional()
          .describe("Short Rest only: how many Hit Point Dice to spend"),
        die: hitDieSchema.optional().describe("Short Rest only: spend only this die size"),
      }),
      outputSchema: outcomeOutput.extend({ rolls: z.array(hitDieRollOutput) }),
      annotations: changes,
    },
    async ({ campaign, character, type, hitDice, die }) => {
      try {
        let rolls: HitDieRoll[] = [];
        const outcome = await commit(
          "character_rest",
          campaign,
          character,
          (sheet) => {
            if (type === "long") return longRest(sheet);
            const result = shortRest(sheet, hitDice ?? 0, roller, die);
            rolls = result.rolls;
            return result;
          },
          { type, hitDice, die },
        );
        const result = outcomeResult(outcome.character, outcome.events);
        return { ...result, structuredContent: { ...result.structuredContent, rolls } };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_update",
    {
      title: "Update a character",
      description:
        "Award XP, rename a character, edit notes, or change the Hit Point maximum. Reports when the XP reaches a new level; leveling up itself is not automated yet.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        addXp: z.number().int().min(0).max(1_000_000).optional(),
        name: z.string().min(1).max(100).optional(),
        notes: z.string().max(4000).optional(),
        hpMax: z.number().int().min(1).max(999).optional(),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, addXp, name, notes, hpMax }) => {
      try {
        const outcome = await commit(
          "character_update",
          campaign,
          character,
          (sheet) => updateCharacter(sheet, { addXp, name, notes, hpMax }),
          { addXp, name, hpMax },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
