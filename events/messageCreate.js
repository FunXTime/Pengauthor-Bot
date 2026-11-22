import { Events } from "discord.js";
import config from "../config/index.js";
import { logger } from "../lib/utils.js";
import {
  MessageFlags, container, text, emoji, commandMention
} from "../lib/components.js";

export default {
  name: Events.MessageCreate,

  async execute(message) {
    if (message.author.bot) return;

    const prefix = config.prefix;
    const botId = message.client.user.id;
    const mention = `<@${botId}>`;

    if (new RegExp(`^<@!?${botId}>$`).test(message.content.trim())) {
      const help = !config.usingDevOverrides
        ? commandMention(message.client, "help")
        : commandMention(message.client, "try-help");
      return await message.reply({
        components: [
          container(
            text(
              `${emoji("Pengauthor")} **Hey, <@${message.author.id}>!**\n`
            + (
              !config.usingDevOverrides
                ? `I'm Pengauthor, the bot that helps the Media Department.\n`
                : `I'm Pengauthor Experimental Bot, the bot used for testing stuff before it gets deployed onto the primary Pengauthor Bot.\n`
            )
            + `Use ${help} or \`${prefix}help\` to see what I can do!`
            )
          )
        ],
        flags: MessageFlags.IsComponentsV2
      }).catch((error) => {
        logger.error(error.stack || error.message);
      });
    }

    let content;
    if (
      message.content.startsWith(prefix)
    ) content = message.content.slice(prefix.length);
    else if (
      message.content.startsWith(mention)
    ) content = message.content.slice(mention.length);
    else return;

    const args = content.trim().split(/\s+/);
    const commandName = args.shift()?.toLowerCase();
    if (!commandName) return;
    const command = [...message.client.commands.values()]
      .find((command) => command.messageCommands?.includes(commandName));
    if (!command) return;

    logger.event(`Message command issued: ${commandName} (${message.id})`);

    try {
      await command.execute({ message, args });
    } catch (error) {
      logger.error(error.stack || error.message);
      await message.reply({
        components: [
          container(
            text(
              `${emoji("Error")} **Oh no, an unexpected error!** You might want to report this to Fun X Time.\n`
            + `-# **Details:** \`${error.message}\``
            )
          )
        ],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => {});
    }
  }
};
