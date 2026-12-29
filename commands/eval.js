import { inspect } from "node:util";
import * as discord from "discord.js";
import config from "../config/index.js";
import {
  logger, getAutocompleteOptions, sendAutocomplete, toEST
} from "../lib/utils.js";
import {
  MessageFlags, container, section, text, thumbnail, media, separator,
  actionRow, button, emoji, timestamp, commandMention
} from "../lib/components.js";
import * as db from "../lib/supabase.js";
import * as notes from "../lib/notes.js";
import * as scheduling from "../lib/scheduling.js";
import * as wordpress from "../lib/wordpress/index.js";

const OWNER_ID = "731060940354879508";
const MAX_OUTPUT = 3500;
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function cleanCode(input = "") {
  const code = input.trim();
  const block = code.match(/^```(?:(?:js|javascript)\b)?([\s\S]*?)```$/i);
  if (block) return block[1].trim();
  return code.match(/^`([^`]*)`$/)?.[1].trim() ?? code;
}

function redact(value) {
  return [config.token, config.supabase.secretKey]
    .filter(Boolean)
    .reduce((result, secret) => result.replaceAll(secret, "[REDACTED]"), value);
}

async function run(code, { client, interaction, message }) {
  const user = interaction?.user ?? message.author;
  const channel = interaction?.channel ?? message.channel;
  const guild = interaction?.guild ?? message.guild;

  let fn;
  try {
    fn = eval(`(async () => (\n${code.replace(/;+\s*$/, "")}\n))`);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    fn = eval(`(async () => {\n${code}\n})`);
  }
  return await fn();
}

export default {
  data: new discord.SlashCommandBuilder()
    .setName("eval")
    .setDescription("Owner only: Run Discord.js code")
    .addStringOption((option) => option
      .setName("code")
      .setDescription("Required: The JavaScript code to run")
      .setRequired(true)
    )
    .addBooleanOption((option) => option
      .setName("ephemeral")
      .setDescription("Optional: Hide the response from others in the chat")
      .setRequired(false)
    ),
  messageCommands: [ "eval" ],

  async execute({ interaction, message }) {
    const userId = interaction?.user.id ?? message.author.id;
    const ephemeral = interaction?.options.getBoolean("ephemeral") ?? false;
    const flags = MessageFlags.IsComponentsV2
      | (ephemeral ? MessageFlags.Ephemeral : 0);
    const notice = (content, extraFlags = 0) => {
      const reply = {
        components: [ container(text(content)) ],
        flags: flags | extraFlags
      };
      return interaction ? interaction.reply(reply) : message.reply(reply);
    };

    if (userId !== OWNER_ID) return await notice(
      `${emoji("Error")} \nYou are not him, bro. Only **Fun X Time** can use this command.`,
      interaction ? MessageFlags.Ephemeral : 0
    );

    const code = cleanCode(
      interaction
        ? interaction.options.getString("code")
        : message.content.replace(
          new RegExp(`^(?:${escapeRegex(config.prefix)}|<@!?${message.client.user.id}>)\\s*eval`, "i"),
          ""
        )
    );
    if (!code) return await notice(
      `${emoji("Error")} **Code required!**\nPlease provide some code to run.`
    );

    if (interaction) await interaction.deferReply({ flags });

    const start = Date.now();
    let output;
    let failed = false;
    try {
      const result = await run(code, {
        client: interaction?.client ?? message.client,
        interaction,
        message
      });
      output = typeof result === "string" ? result : inspect(result, { depth: 1 });
    } catch (error) {
      failed = true;
      output = error?.stack ?? inspect(error);
      logger.error(`Eval failed: ${redact(output)}`);
    }
    const milliseconds = Date.now() - start;
    output = redact(output);

    const truncated = output.length > MAX_OUTPUT;
    const shown = output.slice(0, MAX_OUTPUT).replaceAll("```", "`\u200b``");
    const components = [
      text(
        `${emoji(failed ? "Error" : "Success")} **${failed ? "Eval failed!" : "Eval complete!"}** \`${milliseconds}\` ms\n`
      + `\`\`\`js\n${shown}\n\`\`\``
      )
    ];
    const files = [];
    if (truncated) {
      files.push(new discord.AttachmentBuilder(Buffer.from(output), { name: "output.txt" }));
      components.push({
        type: discord.ComponentType.File,
        file: { url: "attachment://output.txt" }
      });
    }

    const reply = {
      components: [ container(components) ],
      files,
      flags,
      allowedMentions: { parse: [] }
    };
    if (interaction) return await interaction.editReply(reply);
    return await message.reply(reply).catch(() => message.channel.send(reply));
  }
};
