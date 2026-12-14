import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CampaignStore } from "../campaign/store.js";
import { CLASSES } from "../data/classes.js";
import { BACKGROUNDS, SPECIES, STANDARD_LANGUAGES } from "../data/origins.js";
import type { DieRoller } from "../dice/roll.js";
import { ABILITIES } from "../rules/abilities.js";
import { abilityScoresSchema, abilitySchema, skillSchema } from "../rules/character.js";
import { POINT_BUY_BUDGET, POINT_BUY_COSTS, STANDARD_ARRAY, pointBuy, rollAbilityScores } from "../rules/creation.js";
import { RuleError } from "../rules/errors.js";
import { rollOutput } from "./dice.js";
import { textBlock, toolError } from "./results.js";

const int = z.number().int();
const abilityNumbers = z.object({ str: int, dex: int, con: int, int: int, wis: int, cha: int });
const equipmentOutput = z.object({ option: z.enum(["A", "B", "C"]), items: z.array(z.string()), gp: int });

const classOutput = z.object({
  name: z.string(),
  hitDie: int,
  primaryAbilities: z.array(abilitySchema),
  primaryAbilityRule: z.enum(["all", "any"]),
  savingThrows: z.array(abilitySchema),
  level1HitPoints: int,
  fixedHitPointsPerLevel: int,
  spellcasting: z.object({ kind: z.enum(["full", "half", "pact"]), ability: abilitySchema }).nullable(),
  skillChoices: z.object({ count: int, from: z.union([z.array(skillSchema), z.literal("any")]) }),
  startingEquipment: z.array(equipmentOutput),
});

const backgroundOutput = z.object({
  name: z.string(),
  abilityScores: z.array(abilitySchema),
  feat: z.string(),
  skills: z.array(skillSchema),
  tool: z.string(),
  equipment: z.array(equipmentOutput),
});

const speciesOutput = z.object({
  name: z.string(),
  sizes: z.array(z.enum(["Medium", "Small"])),
  speed: int,
  darkvision: int,
  hitPointsPerLevel: int,
});

const copyEquipment = (options: readonly { option: "A" | "B" | "C"; items: readonly string[]; gp: number }[]) =>
  options.map((option) => ({ option: option.option, items: [...option.items], gp: option.gp }));

export function registerCreationTools(server: McpServer, store: CampaignStore, roller: DieRoller): void {
  server.registerTool(
    "creation_options",
    {
      title: "Character creation options",
      description:
        "List the SRD 5.2.1 choices for a new character: the 12 classes (Hit Point Die, primary abilities, saving throws, skill choices, Starting Equipment, spellcasting), the 4 backgrounds (ability scores, feat, skills, tool, equipment), the 9 species (size, Speed, Darkvision) and the standard languages, plus the ability score rules. Read it before offering choices to a player instead of answering from memory.",
      inputSchema: z.object({
        topic: z.enum(["classes", "backgrounds", "species", "languages", "all"]).optional(),
      }),
      outputSchema: z.object({
        classes: z.array(classOutput).optional(),
        backgrounds: z.array(backgroundOutput).optional(),
        species: z.array(speciesOutput).optional(),
        languages: z.array(z.object({ language: z.string(), roll: z.array(int) })).optional(),
        rules: z.object({
          standardArray: z.array(int),
          pointBuyCosts: z.record(z.string(), int),
          pointBuyBudget: int,
          backgroundIncreases: z.string(),
          languages: z.string(),
        }),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ topic = "all" }) => {
      const want = (name: string) => topic === "all" || topic === name;
      const structuredContent = {
        ...(want("classes")
          ? {
              classes: CLASSES.map((entry) => ({
                name: entry.name,
                hitDie: entry.hitDie,
                primaryAbilities: [...entry.primaryAbilities],
                primaryAbilityRule: entry.primaryAbilityRule,
                savingThrows: [...entry.savingThrows],
                level1HitPoints: entry.level1HitPoints,
                fixedHitPointsPerLevel: entry.fixedHitPointsPerLevel,
                spellcasting: entry.spellcasting ?? null,
                skillChoices: {
                  count: entry.skillChoices.count,
                  from: entry.skillChoices.from === "any" ? ("any" as const) : [...entry.skillChoices.from],
                },
                startingEquipment: copyEquipment(entry.startingEquipment),
              })),
            }
          : {}),
        ...(want("backgrounds")
          ? {
              backgrounds: BACKGROUNDS.map((entry) => ({
                name: entry.name,
                abilityScores: [...entry.abilityScores],
                feat: entry.feat,
                skills: [...entry.skills],
                tool: entry.tool,
                equipment: copyEquipment(entry.equipment),
              })),
            }
          : {}),
        ...(want("species")
          ? { species: SPECIES.map((entry) => ({ ...entry, sizes: [...entry.sizes] })) }
          : {}),
        ...(want("languages")
          ? { languages: STANDARD_LANGUAGES.map((entry) => ({ language: entry.language, roll: [...entry.roll] })) }
          : {}),
        rules: {
          standardArray: [...STANDARD_ARRAY],
          pointBuyCosts: Object.fromEntries(Object.entries(POINT_BUY_COSTS).map(([score, cost]) => [score, cost])),
          pointBuyBudget: POINT_BUY_BUDGET,
          backgroundIncreases:
            "Increase one of the background's three abilities by 2 and another by 1, or all three by 1; none above 20.",
          languages: "Common plus two languages rolled (1d12) or chosen from the standard languages.",
        },
      };
      return {
        content: [textBlock(`SRD 5.2.1 character creation options (${topic}).`)],
        structuredContent,
      };
    },
  );

  server.registerTool(
    "ability_scores",
    {
      title: "Generate ability scores",
      description:
        "Generate a new character's six ability scores with an SRD 5.2.1 method: standard-array (15, 14, 13, 12, 10, 8), random (the engine rolls 4d6 and keeps the highest three, six times) or point-buy (checks proposed scores of 8 to 15 against the 27-point budget). The player then assigns the numbers to abilities; background increases come after.",
      inputSchema: z.object({
        method: z.enum(["standard-array", "random", "point-buy"]),
        scores: abilityScoresSchema.optional().describe("point-buy only: the proposed scores"),
        campaign: z.string().optional().describe("Campaign id, to record random rolls in its log"),
      }),
      outputSchema: z.object({
        method: z.string(),
        scores: z.array(int),
        rolls: z.array(rollOutput).optional(),
        pointBuy: z.object({ costs: abilityNumbers, spent: int, remaining: int }).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async ({ method, scores, campaign }) => {
      try {
        if (method === "standard-array") {
          return {
            content: [textBlock(`Standard Array: ${STANDARD_ARRAY.join(", ")}.`)],
            structuredContent: { method, scores: [...STANDARD_ARRAY] },
          };
        }
        if (method === "random") {
          const result = rollAbilityScores(roller);
          if (campaign !== undefined) {
            await store.appendLog(campaign, { tool: "ability_scores", method, scores: result.scores });
          }
          return {
            content: [textBlock([`Rolled: ${result.scores.join(", ")}`, ...result.rolls.map((r) => r.breakdown)].join("\n"))],
            structuredContent: { method, scores: result.scores, rolls: result.rolls },
          };
        }
        if (scores === undefined) throw new RuleError("point-buy needs the proposed scores.");
        const cost = pointBuy(scores);
        return {
          content: [textBlock(`Point Cost: ${cost.spent} of ${POINT_BUY_BUDGET} points spent, ${cost.remaining} left.`)],
          structuredContent: { method, scores: ABILITIES.map((ability) => scores[ability]), pointBuy: cost },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
