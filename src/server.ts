import { McpServer } from "@modelcontextprotocol/server";
import { CampaignStore } from "./campaign/store.js";
import { cryptoRoller, type DieRoller } from "./dice/index.js";
import { registerCampaignTools } from "./tools/campaign.js";
import { registerCharacterTools } from "./tools/character.js";
import { registerCombatTools } from "./tools/combat.js";
import { registerCreationTools } from "./tools/creation.js";
import { registerDiceTools } from "./tools/dice.js";
import { DiceTray } from "./tools/dice-tray.js";

/** Keep in sync with plugins/dnd-tool/.claude-plugin/plugin.json; a test checks it. */
export const SERVER_VERSION = "0.2.4";

/**
 * Sent to the host at connection; Claude adds it to the model's instructions. Without it, a
 * model in a chat with many tools may roll with code instead of looking up the engine's tools.
 */
export const ENGINE_INSTRUCTIONS = [
  "dnd-tool engine: dice, character sheets and combat for fifth edition (5E) compatible tabletop games (2024 rules, SRD 5.2.1).",
  "Whenever the user plays a tabletop role-playing game or asks for a dice roll in any language (for example \"zar at\", \"Gizlilik zarı\" or \"roll a d20\"), roll with these tools. Never roll with code, a shell or numbers you choose.",
  "Dice the player rolls (their checks, saving throws, attacks, Death Saving Throws, or any dice they ask for, even when they ask you to roll, as in \"zar at\" or \"roll for me\"): player_roll, so they throw the dice themselves. Where the app shows the dice tray, the call waits while the player throws and answers with the result: continue the scene from it. If it answers 'waiting', end your turn; when the player writes again, call roll_result with that rollId first.",
  "Dice the DM rolls (monsters, NPCs, hidden rolls): roll, monster_attack and the other tools; the tray shows them too.",
  "With every roll, pass language: the language the user writes in, as a BCP 47 tag such as \"tr\" or \"en\", so the tray's button and words match the conversation.",
  "Characters, campaigns and combat are kept by the engine: read and change them with its tools instead of tracking numbers yourself.",
].join("\n");

export interface ServerOptions {
  /** Folder for campaign saves: ~/.dnd-tool unless --data-dir or DND_TOOL_DATA_DIR says otherwise. */
  dataDir: string;
  roller?: DieRoller;
  /** The dice tray's HTML (build/engine/server/ui/dice-tray.html); without it the tray shows a "not built" note. */
  diceTrayHtml?: string;
}

export function createServer(options: ServerOptions): McpServer {
  const roller = options.roller ?? cryptoRoller;
  const server = new McpServer(
    { name: "dnd-tool-engine", version: SERVER_VERSION },
    { instructions: ENGINE_INSTRUCTIONS },
  );
  const store = new CampaignStore(options.dataDir);
  const tray = new DiceTray(server, options.diceTrayHtml, options.dataDir);
  registerDiceTools(server, roller, tray);
  registerCampaignTools(server, store);
  registerCharacterTools(server, store, roller, tray);
  registerCreationTools(server, store, roller);
  registerCombatTools(server, store, roller, tray);
  tray.register();
  return server;
}
