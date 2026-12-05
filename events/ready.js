import { Events } from "discord.js";
import { logger } from "../lib/utils.js";
import { loadCommands, loadEmojis } from "../lib/components.js";
import { startCronJobs } from "../lib/cron-jobs.js";
import { startStatusRotation } from "../lib/status.js";
import { idleInVoiceChannel } from "../lib/voice.js";

export default {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    logger.event(`Connected to Discord (${client.user.tag})`);
    await loadCommands(client);
    await loadEmojis(client);
    startCronJobs(client);
    startStatusRotation(client);
    await idleInVoiceChannel(client);
  }
};
