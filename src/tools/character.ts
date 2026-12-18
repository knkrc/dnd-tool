import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CampaignStore } from "../campaign/store.js";
import type { DieRoller } from "../dice/roll.js";
import {
  abilitySchema,
  abilityScoresSchema,
  characterViewSchema,
  hitDieSchema,
  hpSummary,
  newCharacter,
  skillSchema,
  viewCharacter,
  type Character,
  type CharacterView,
} from "../rules/character.js";
import { d20Test } from "../rules/checks.js";
import { LISTED_CONDITIONS } from "../rules/conditions.js";
import { equip } from "../rules/equip.js";
import { RuleError } from "../rules/errors.js";
import { levelUp } from "../rules/leveling.js";
import { changeSpellSlot } from "../rules/spell-slots.js";
import {
  applyDamage,
  assertCanMakeDeathSave,
  deathSavingThrow,
  gainTemporaryHitPoints,
  heal,
  stabilize,
  type Outcome,
} from "../rules/hitpoints.js";
import { longRest, shortRest, type HitDieRoll } from "../rules/rest.js";
import { changeConditions } from "../rules/status.js";
import { updateCharacter } from "../rules/update.js";
import { checkDisplay, deathSaveDisplay, diceDisplaySchema, inLanguage, languageInput } from "../ui/dice-display.js";
import { rollOutput } from "./dice.js";
import { DICE_TRAY_META, type DiceTray } from "./dice-tray.js";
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

export function registerCharacterTools(
  server: McpServer,
  store: CampaignStore,
  roller: DieRoller,
  tray: DiceTray,
): void {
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
        "Create a player character sheet in a campaign (2024 rules, SRD 5.2.1). For the 12 SRD classes the engine fills in the Hit Point Die, saving throw proficiencies, spell slots and, when hpMax is left out, the Hit Point maximum. The SRD backgrounds (Acolyte, Criminal, Sage, Soldier) add their skills and origin feat; the SRD species set size, Speed, Darkvision and Dwarven Toughness. The engine checks and applies backgroundIncreases (then abilities are the scores before the increases), checks classSkills against the starting class's list, adds Common to the languages, and fills in equipment and gold from lettered startingEquipment choices. Call creation_options for the choices. Use English class, species and background names.",
      inputSchema: z.object({
        campaign: campaignId,
        name: z.string().min(1).max(100),
        classes: z
          .array(
            z.object({
              name: z.string().min(1).max(50).describe("Class name, for example 'Fighter'"),
              level: z.number().int().min(1).max(20),
              hitDie: hitDieSchema.optional().describe("Only for classes outside the SRD"),
              subclass: z.string().max(80).optional(),
            }),
          )
          .min(1)
          .max(12)
          .describe("Class levels, starting class first, for example [{ name: 'Fighter', level: 3 }]"),
        abilities: abilityScoresSchema.describe(
          "Ability scores, 1 to 30; the scores before increases when backgroundIncreases is given",
        ),
        backgroundIncreases: z
          .object({
            str: z.number().int().min(1).max(2).optional(),
            dex: z.number().int().min(1).max(2).optional(),
            con: z.number().int().min(1).max(2).optional(),
            int: z.number().int().min(1).max(2).optional(),
            wis: z.number().int().min(1).max(2).optional(),
            cha: z.number().int().min(1).max(2).optional(),
          })
          .optional()
          .describe("For example { wis: 2, int: 1 } or { int: 1, wis: 1, cha: 1 }"),
        hpMax: z.number().int().min(1).max(999).optional().describe("Leave out to compute it for SRD classes"),
        species: z.string().max(100).optional(),
        size: z.enum(["Medium", "Small"]).optional().describe("Needed for species that can be either"),
        background: z.string().max(100).optional(),
        classSkills: z.array(skillSchema).optional().describe("The starting class's Skill Proficiencies choice"),
        skills: z.array(skillSchema).optional().describe("Other skill proficiencies, for example from a species trait"),
        languages: z.array(z.string().max(50)).optional().describe("Languages besides Common"),
        startingEquipment: z
          .object({ class: z.enum(["A", "B", "C"]).optional(), background: z.enum(["A", "B"]).optional() })
          .optional(),
        equipment: z.array(z.string().max(120)).optional().describe("Other equipment"),
        gp: z.number().int().min(0).max(100_000).optional().describe("Gold pieces besides Starting Equipment"),
        alignment: z.string().max(40).optional(),
        savingThrows: z.array(abilitySchema).optional().describe("Only for a starting class outside the SRD"),
        feats: z.array(z.string().max(100)).optional(),
        speed: z.number().int().min(0).max(200).optional().describe("Only for species outside the SRD"),
        darkvision: z.number().int().min(0).max(300).optional(),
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
              backgroundIncreases: input.backgroundIncreases,
              hpMax: input.hpMax,
              species: input.species,
              size: input.size,
              background: input.background,
              classSkills: input.classSkills,
              skills: input.skills,
              languages: input.languages,
              startingEquipment: input.startingEquipment,
              equipment: input.equipment,
              gp: input.gp,
              alignment: input.alignment,
              savingThrows: input.savingThrows,
              feats: input.feats,
              speed: input.speed,
              darkvision: input.darkvision,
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

  const deathSaveInput = z.object({ campaign: campaignId, character: characterId, language: languageInput });
  const deathSave = async ({ campaign, character, language }: z.infer<typeof deathSaveInput>) => {
    try {
      let roll = 0;
      const outcome = await commit("character_death_save", campaign, character, (sheet) => {
        const result = deathSavingThrow(sheet, roller);
        roll = result.roll;
        return result;
      });
      const result = outcomeResult(outcome.character, outcome.events);
      const display = inLanguage(
        deathSaveDisplay(roll, result.structuredContent.character, "Death Saving Throw"),
        language,
      );
      return { ...result, structuredContent: { ...result.structuredContent, roll, display } };
    } catch (error) {
      return toolError(error);
    }
  };
  server.registerTool(
    "character_death_save",
    {
      title: "Roll a Death Saving Throw",
      description:
        "Roll a Death Saving Throw for a character at 0 HP with the engine's d20: 10 or higher succeeds, a natural 1 counts as two failures, a natural 20 restores 1 Hit Point. Three successes make the character Stable; three failures kill. When the player rolls it themselves, use player_roll with this tool so they throw the die.",
      inputSchema: deathSaveInput,
      outputSchema: outcomeOutput.extend({ roll: z.number().int(), display: diceDisplaySchema }),
      annotations: changes,
      _meta: DICE_TRAY_META,
    },
    deathSave,
  );
  tray.addThrowable("character_death_save", deathSaveInput, deathSave, async ({ campaign, character }) =>
    assertCanMakeDeathSave(await store.getCharacter(campaign, character)),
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
        "Finish a Short Rest (spend Hit Point Dice: each die plus the Constitution modifier, at least 1 HP per die, larger dice first; Pact Magic slots return) or a Long Rest (all Hit Points, spent Hit Point Dice and spell slots back, temporary Hit Points end, Exhaustion drops by 1). Both need at least 1 HP. Other class features that recharge on a rest are not tracked yet.",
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

  server.registerTool(
    "character_level_up",
    {
      title: "Level up a character",
      description:
        "Add one level in a class (2024 rules). The engine rolls the Hit Die or uses the class's fixed value, adds the Constitution modifier (minimum 1) and Dwarven Toughness, and updates Hit Point Dice, Proficiency Bonus and spell slots. A level in a new class checks the multiclassing prerequisite (13+ in the primary abilities). Class features are not applied; read them in the class's features table.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        class: z.string().min(1).max(50).describe("Class to gain a level in, for example 'Wizard'"),
        hitPoints: z.enum(["fixed", "roll"]).describe("Take the fixed value or roll the Hit Die"),
        hitDie: hitDieSchema.optional().describe("Only for a new class outside the SRD"),
      }),
      outputSchema: outcomeOutput.extend({
        hitPointsGained: z.number().int(),
        roll: z.number().int().nullable(),
      }),
      annotations: changes,
    },
    async ({ campaign, character, class: className, hitPoints, hitDie }) => {
      try {
        const gained = { hitPoints: 0, roll: null as number | null };
        const outcome = await commit(
          "character_level_up",
          campaign,
          character,
          (sheet) => {
            const result = levelUp(sheet, className, hitPoints, roller, hitDie);
            gained.hitPoints = result.hitPointsGained;
            gained.roll = result.roll;
            return result;
          },
          { class: className, hitPoints },
        );
        const result = outcomeResult(outcome.character, outcome.events);
        return {
          ...result,
          structuredContent: { ...result.structuredContent, hitPointsGained: gained.hitPoints, roll: gained.roll },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_spell_slot",
    {
      title: "Expend or regain a spell slot",
      description:
        "Expend a spell slot when a character casts a spell with one, or regain one through a feature. Slots per level follow the class tables and the Multiclass Spellcaster table. Warlock Pact Magic slots are separate: set pact. Long Rests restore all slots; Short Rests restore Pact Magic slots.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        action: z.enum(["expend", "regain"]),
        level: z.number().int().min(1).max(9).optional().describe("Spell slot level; not needed with pact"),
        pact: z.boolean().optional().describe("Use a Warlock Pact Magic slot"),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, action, level, pact }) => {
      try {
        if (!pact && level === undefined) {
          throw new RuleError("Give the spell slot level (1 to 9), or set pact for a Pact Magic slot.");
        }
        const outcome = await commit(
          "character_spell_slot",
          campaign,
          character,
          (sheet) => changeSpellSlot(sheet, action, level ?? 0, pact ?? false),
          { action, level, pact },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "character_equip",
    {
      title: "Change armor and shield",
      description:
        "Put on or take off armor (SRD armor names, or 'none') and a Shield, or set an AC bonus or a fixed AC for things outside the SRD. Returns the new Armor Class with its breakdown: armor base plus Dexterity (up to 2 for medium armor, none for heavy), Unarmored Defense for Barbarians and Monks, +2 for a Shield.",
      inputSchema: z.object({
        campaign: campaignId,
        character: characterId,
        armor: z.string().max(60).optional().describe("For example 'Chain Mail', or 'none'"),
        shield: z.boolean().optional(),
        acBonus: z.number().int().min(-10).max(10).optional(),
        acOverride: z.number().int().min(0).max(40).nullable().optional().describe("null removes the override"),
      }),
      outputSchema: outcomeOutput,
      annotations: changes,
    },
    async ({ campaign, character, armor, shield, acBonus, acOverride }) => {
      try {
        const outcome = await commit(
          "character_equip",
          campaign,
          character,
          (sheet) => equip(sheet, { armor, shield, acBonus, acOverride }),
          { armor, shield, acBonus, acOverride },
        );
        return outcomeResult(outcome.character, outcome.events);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  const int = z.number().int();
  const checkInput = z.object({
    campaign: campaignId,
    character: characterId,
    kind: z.enum(["ability", "save", "skill"]),
    ability: abilitySchema.optional().describe("Needed for ability checks and saves; overrides a skill's usual ability"),
    skill: skillSchema.optional(),
    dc: z.number().int().min(1).max(40).optional(),
    advantage: z.boolean().optional(),
    disadvantage: z.boolean().optional(),
    bonus: z.number().int().min(-20).max(20).optional().describe("Situational modifier"),
    reason: z.string().max(200).optional(),
    language: languageInput,
  });
  const check = async (input: z.infer<typeof checkInput>) => {
    try {
      const sheet = await store.getCharacter(input.campaign, input.character);
      const result = d20Test(sheet, input, roller);
      await store.appendLog(input.campaign, {
        tool: "character_check",
        character: input.character,
        test: result.test,
        total: result.total,
        dc: result.dc,
        success: result.success,
        reason: input.reason,
      });
      const lines = [`${sheet.name}: ${result.test}${input.reason ? ` (${input.reason})` : ""}`];
      if (result.roll !== null) lines.push(result.roll.breakdown);
      if (result.success !== null) {
        lines.push(`${result.success ? "Success" : "Failure"} against DC ${result.dc}.`);
      }
      lines.push(...result.notes);
      return {
        content: [textBlock(lines.join("\n"))],
        structuredContent: {
          character: sheet.id,
          ...result,
          ...(input.reason ? { reason: input.reason } : {}),
          display: inLanguage(checkDisplay(input.kind, result, sheet.name, input.reason ?? result.test), input.language),
        },
      };
    } catch (error) {
      return toolError(error);
    }
  };
  server.registerTool(
    "character_check",
    {
      title: "Roll a character's check or saving throw",
      description:
        "Roll an ability check, skill check or saving throw for a character with the engine's d20. Adds the ability modifier, the Proficiency Bonus when proficient, and the Exhaustion penalty. Applies Poisoned (Disadvantage on ability checks), Restrained (Disadvantage on Dexterity saves), and Paralyzed, Petrified, Stunned or Unconscious (automatic failure on Strength and Dexterity saves). With a DC it reports success when the total equals or exceeds it. Use it instead of the roll tool whenever a character makes a check or save; when the player rolls it themselves, use player_roll with this tool so they throw the die.",
      inputSchema: checkInput,
      outputSchema: z.object({
        character: z.string(),
        test: z.string(),
        ability: abilitySchema,
        skill: skillSchema.nullable(),
        proficient: z.boolean(),
        modifiers: z.object({ ability: int, proficiency: int, exhaustion: int, bonus: int }),
        automaticFailure: z.boolean(),
        total: int.nullable(),
        dc: int.nullable(),
        success: z.boolean().nullable(),
        roll: rollOutput.nullable(),
        notes: z.array(z.string()),
        reason: z.string().optional(),
        display: diceDisplaySchema,
      }),
      annotations: changes,
      _meta: DICE_TRAY_META,
    },
    check,
  );
  tray.addThrowable("character_check", checkInput, check, ({ campaign, character }) =>
    store.getCharacter(campaign, character),
  );
}
