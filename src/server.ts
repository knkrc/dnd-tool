import { McpServer } from "@modelcontextprotocol/server";
import { CampaignStore } from "./campaign/store.js";
import { cryptoRoller, type DieRoller } from "./dice/index.js";
import { registerCampaignTools } from "./tools/campaign.js";
import { registerCharacterTools } from "./tools/character.js";
import { registerCombatTools } from "./tools/combat.js";
import { registerCreationTools } from "./tools/creation.js";
import { registerDiceTools } from "./tools/dice.js";

/** Keep in sync with plugins/dnd-tool/.claude-plugin/plugin.json; a test checks it. */
export const SERVER_VERSION = "0.1.0";

export interface ServerOptions {
  /** Folder for campaign saves; the plugin passes ${CLAUDE_PLUGIN_DATA}. */
  dataDir: string;
  roller?: DieRoller;
}

export function createServer(options: ServerOptions): McpServer {
  const roller = options.roller ?? cryptoRoller;
  const server = new McpServer({ name: "dnd-tool-engine", version: SERVER_VERSION });
  const store = new CampaignStore(options.dataDir);
  registerDiceTools(server, roller);
  registerCampaignTools(server, store);
  registerCharacterTools(server, store, roller);
  registerCreationTools(server, store, roller);
  registerCombatTools(server, store, roller);
  return server;
}
