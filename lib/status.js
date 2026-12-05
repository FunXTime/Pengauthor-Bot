import { ActivityType } from "discord.js";
import config from "../config/index.js";
import { logger } from "./utils.js";

const STATUS_INTERVAL = 12_000;
let rotation = null;

export function startStatusRotation(client) {
  const statuses = config.statusList;
  if (!Array.isArray(statuses) || !statuses.length) {
    return logger.warn("No custom status configured");
  }

  if (rotation) clearInterval(rotation);

  let index = 0;
  const update = () => {
    try {
      client.user.setPresence({
        status: "online",
        activities: [{
          type: ActivityType.Custom,
          name: "Custom Status",
          state: statuses[index]
        }]
      });
    } catch (error) {
      logger.error(`Failed to set status: ${error.message}`);
    }
    index = (index + 1) % statuses.length;
  };

  update();
  if (statuses.length > 1) rotation = setInterval(update, STATUS_INTERVAL);
  logger.info(`Rotating custom status every ${STATUS_INTERVAL / 1000}s (${statuses.length} statuses)`);
}
