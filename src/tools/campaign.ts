import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { campaignSchema, type Campaign, type CampaignStore } from "../campaign/store.js";
import { textBlock, toolError } from "./results.js";

const campaignOutput = campaignSchema.extend({
  path: z.string().describe("Folder that holds this campaign's saves"),
});

export function registerCampaignTools(server: McpServer, store: CampaignStore): void {
  const withPath = (campaign: Campaign) => ({ ...campaign, path: store.campaignPath(campaign.id) });

  server.registerTool(
    "campaign_create",
    {
      title: "Create a campaign",
      description:
        "Create a new campaign that holds characters and game state. Returns the campaign id that every character tool needs, and the folder where it is saved.",
      inputSchema: z.object({
        name: z.string().min(1).max(100).describe("Campaign name, in any language"),
        description: z.string().max(2000).optional(),
      }),
      outputSchema: z.object({ campaign: campaignOutput }),
    },
    async ({ name, description }) => {
      try {
        const campaign = withPath(await store.createCampaign({ name, description }));
        return {
          content: [
            textBlock(`Created campaign "${campaign.name}" (id: ${campaign.id}) in ${campaign.path}.`),
          ],
          structuredContent: { campaign },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "campaign_list",
    {
      title: "List campaigns",
      description: "List saved campaigns, most recently played first, with their ids.",
      inputSchema: z.object({}),
      outputSchema: z.object({ dataDir: z.string(), campaigns: z.array(campaignOutput) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const campaigns = (await store.listCampaigns()).map(withPath);
        const text =
          campaigns.length === 0
            ? `No campaigns yet. Saves go to ${store.dataDir}.`
            : campaigns.map((campaign) => `${campaign.id}: ${campaign.name}`).join("\n");
        return {
          content: [textBlock(text)],
          structuredContent: { dataDir: store.dataDir, campaigns },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
