import { handleCampaigns } from "./campaigns.js";

export default {
  async fetch(request) {
    const response = await handleCampaigns(request);
    return response || new Response("Not found", { status: 404 });
  }
};
