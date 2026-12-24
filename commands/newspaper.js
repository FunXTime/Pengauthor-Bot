import { SlashCommandBuilder, MessageFlags } from "discord.js";
import {
  container, text, actionRow, button, emoji
} from "../lib/components.js";
import { getIssues, getKeys } from "../lib/newspaper-db.js";
import { startResponseSession, createResponsesReply } from "../lib/newspaper.js";
import { logger } from "../lib/utils.js";
import config from "../config/index.js";

const EDITOR_URL = "https://cparmies.org/the-army-gazette/?editor";
const MAX_CHOICES = 25;

const count = (amount) => `${amount} response${amount === 1 ? "" : "s"}`;

async function getChoices(interaction) {
  const focused = interaction.options.getFocused(true);
  const query = String(focused.value).toLowerCase().trim();

  if (focused.name === "issue_id") return (await getIssues())
    .filter(([id]) => String(id).startsWith(query))
    .map(([id, total]) => ({ name: `Issue ${id} (${count(total)})`, value: id }));

  const issueId = Number(interaction.options.get("issue_id")?.value);
  if (!Number.isSafeInteger(issueId)) return [];

  return (await getKeys(issueId))
    .filter(([key]) => key && key.length <= 100 && key.toLowerCase().includes(query))
    .map(([key, total]) => {
      const suffix = ` (${count(total)})`;
      const name = key.length + suffix.length > 100
        ? `${key.slice(0, 99 - suffix.length)}…`
        : key;
      return { name: `${name}${suffix}`, value: key };
    });
}

export default {
  data: new SlashCommandBuilder()
    .setName("newspaper")
    .setDescription("Tools for the CPA Newspaper")
    .addSubcommand((subcommand) => subcommand
      .setName("editor")
      .setDescription("Get a direct link to the newspaper editor")
      .addBooleanOption((option) => option
        .setName("ephemeral")
        .setDescription("Optional: Hide the response from others in the chat")
      )
    )
    .addSubcommand((subcommand) => subcommand
      .setName("responses")
      .setDescription("Read the responses submitted to an issue")
      .addIntegerOption((option) => option
        .setName("issue_id")
        .setDescription("Required: The ID of the issue")
        .setRequired(true)
        .setAutocomplete(true)
      )
      .addStringOption((option) => option
        .setName("key")
        .setDescription("Optional: Only show answers to this input")
        .setAutocomplete(true)
      )
      .addBooleanOption((option) => option
        .setName("ephemeral")
        .setDescription("Optional: Hide the response from others in the chat")
      )
    ),
  messageCommands: [ "newspaper", "gazette", "np" ],

  async autocomplete({ interaction }) {
    let choices = [];
    try {
      choices = await getChoices(interaction);
    } catch (error) {
      logger.error(`Newspaper autocomplete failed: ${error.message}`);
    }
    await interaction.respond(choices.slice(0, MAX_CHOICES));
  },

  async execute({ interaction, message, args }) {
    const ephemeral = interaction?.options.getBoolean("ephemeral") ?? false;
    const flags = MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0);
    const respond = (reply) => interaction
      ? interaction.reply(reply)
      : message.reply(reply);
    const subcommand = interaction
      ? interaction.options.getSubcommand()
      : args[0]?.toLowerCase() ?? "editor";

    if (subcommand === "editor") return await respond({
      components: [
        container([
          text(`-# ${EDITOR_URL}`),
          actionRow(
            button({
              label: "Open newspaper editor",
              style: 5,
              url: EDITOR_URL,
              emoji: emoji("Pengauthor")
            })
          )
        ])
      ],
      flags
    });

    let issueId;
    let key;
    if (interaction) {
      issueId = interaction.options.getInteger("issue_id");
      key = interaction.options.getString("key");
    } else if (subcommand === "responses") {
      issueId = /^\d+$/.test(args[1] ?? "") ? Number(args[1]) : null;
      key = args.slice(2).join(" ") || null;
    }

    if (subcommand !== "responses" || !Number.isSafeInteger(issueId)) return await respond({
      components: [
        container(
          text(
            `### Newspaper commands\n`
          + `> \`${config.prefix}newspaper editor\`\n`
          + `> Gets the link to the editor\n\n`
          + `> \`${config.prefix}newspaper responses [issue_id] [key]\`\n`
          + `> Lists an issue's responses; the key is optional`
          )
        )
      ],
      flags
    });

    if (interaction) await interaction.deferReply({ flags });

    const token = await startResponseSession({
      userId: interaction?.user.id ?? message.author.id,
      issueId,
      key
    });
    const reply = createResponsesReply(token);

    if (interaction) return await interaction.editReply({ ...reply, flags });
    return await message.reply(reply);
  }
};
