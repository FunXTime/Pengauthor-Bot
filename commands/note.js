import { SlashCommandBuilder, MessageFlags, ButtonStyle } from "discord.js";
import { container, text, actionRow, button, emoji } from "../lib/components.js";
import { sendAutocomplete } from "../lib/utils.js";
import { createShortLink, resolveCode, listNotes, renameCode } from "../lib/notes.js";

const SITE_URL = "https://cpa-pengauthor.vercel.app";
const SUBCOMMANDS = ["create", "get", "rename"];

function noteUrl(code) {
  return `${SITE_URL}/note/${encodeURIComponent(code)}`;
}

function extractCode(input) {
  const match = input.match(/^\[(.+?)\]/);
  return (match ? match[1] : input).trim();
}

function cut(value, max, end) {
  return value.length > max
    ? `${value.slice(0, max - 1)}${end || `…\n\n-# **(${value.length - max} characters not shown)**`}`
    : value;
}

export default {
  data: new SlashCommandBuilder()
    .setName("note")
    .setDescription("Create, update, or read notes and instructions on Pengauthor")
    .addSubcommand((subcommand) => subcommand
      .setName("create")
      .setDescription("Create a note and get a shareable link")
      .addStringOption((option) => option
        .setName("title")
        .setDescription("The title of the note")
        .setRequired(true)
      )
      .addStringOption((option) => option
        .setName("text")
        .setDescription("The content of the note; supports markdown")
        .setRequired(true)
      )
      .addBooleanOption((option) => option
        .setName("ephemeral")
        .setDescription("Optional: Hide the response from others in the chat")
      )
    )
    .addSubcommand((subcommand) => subcommand
      .setName("get")
      .setDescription("Read a note by its code")
      .addStringOption((option) => option
        .setName("code")
        .setDescription("The note's code or title")
        .setRequired(true)
        .setAutocomplete(true)
      )
      .addBooleanOption((option) => option
        .setName("ephemeral")
        .setDescription("Optional: Hide the response from others in the chat")
      )
    )
    .addSubcommand((subcommand) => subcommand
      .setName("rename")
      .setDescription("Change the code of an existing note")
      .addStringOption((option) => option
        .setName("code")
        .setDescription("The note to rename (code or name)")
        .setRequired(true)
        .setAutocomplete(true)
      )
      .addStringOption((option) => option
        .setName("new_code")
        .setDescription("The new code for the note; no length limitations")
        .setRequired(true)
        .setMinLength(4)
      )
      .addBooleanOption((option) => option
        .setName("ephemeral")
        .setDescription("Optional: Hide the response from others in the chat")
      )
    ),
  messageCommands: [ "note", "notes", "n" ],

  async autocomplete({ interaction }) {
    const focused = interaction.options.getFocused(true);
    if (focused.name !== "code") return;
    const notes = await listNotes(["code", "note"]);
    const options = {};
    for (const { code, note } of notes) {
      const name = cut(`[${code}] ${note.title}`, 50, "…");
      options[name] = name;
    }
    await sendAutocomplete(interaction, options);
  },

  async execute({ interaction, message, args }) {
    let subcommand, title, body, code, newCode, author, ephemeral = false;

    if (interaction) {
      subcommand = interaction.options.getSubcommand();
      ephemeral = interaction.options.getBoolean("ephemeral") ?? false;
      author = interaction.member?.displayName ?? interaction.user.username;
      if (subcommand === "create") {
        title = interaction.options.getString("title");
        body = interaction.options.getString("text");
      } else code = extractCode(interaction.options.getString("code"));
    } else if (message) {
      author = message.member?.displayName ?? message.author.username;
      const first = args[0]?.toLowerCase();
      if (SUBCOMMANDS.includes(first)) {
        subcommand = first;
        if (subcommand === "get") code = args[1];
        if (subcommand === "rename") [code, newCode] = [args[1], args[2]];
        if (subcommand === "create") {
          const match = message.content.match(/^\S+\s+create\s+([\s\S]*)$/i);
          const raw = match?.[1] ?? "";
          const separator = raw.indexOf("|");
          if (separator !== -1) {
            title = raw.slice(0, separator);
            body = raw.slice(separator + 1);
          }
        }
      } else if (args[0]) {
        subcommand = "get";
        code = args[0];
      }
    }

    const flags = MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0);

    async function send(content, linkCode) {
      const components = [text(content)];
      if (linkCode) components.push(actionRow(button({
        label: "View note on dashboard",
        emoji: emoji("Pengauthor"),
        style: ButtonStyle.Link,
        url: noteUrl(linkCode)
      })));
      const reply = { components: [container(components)], flags };
      if (interaction) await interaction.reply(reply);
      else await message.reply(reply);
    }

    if (subcommand === "create") {
      title = title?.trim();
      body = body?.trim();
      if (!title || !body) return send(
        `**Create a note:** \`!note create [title] | [text]\``
      );

      const { code: createdCode, note } = await createShortLink({
        title, author, content: body, date: new Date().toISOString()
      });
      return send(
        `${emoji("Success")} **Note created: ${note.title}!**\n`
      + `Note code: \`${createdCode}\`\n`
      + `Customize the code using the \`rename\` argument.`,
        createdCode
      );
    }

    else if (subcommand === "get") {
      if (!code) return send("**Read a note:** `!note get [code]`");

      const note = await resolveCode(code);
      if (!note) return send(
        `${emoji("Error")} No note with the code \`${code}\` exists, or it has expired.`
      );
      else send(
        `### ${cut(note.title, 100, "…")}\n`
      + `_By ${cut(note.author, 50, "…")}_\n`
      + `\n`
      + `${cut(note.content, 3750)}`,
        code
      );
    }

    else if (subcommand === "rename") {
      if (!code || !newCode) return send(
        `**Rename a note by code:** \`!note rename [current_code] [new_code]\``
      );

      const result = await renameCode(code, newCode);
      if (result.error === "NOT_FOUND") return send(
        `${emoji("Error")} No note with the code \`${code}\` exists, or it has expired.`
      );
      if (result.error === "TAKEN") return send(
        `${emoji("Error")} The code \`${newCode}\` is already used by another note.`
      );
      return send(
        `${emoji("Success")} **Note code changed!**\n`
      + `**\`${code}\`** 🡢 **\`${newCode}\`**`,
        newCode
      );
    }

    else send(
      `### Manage Notes\n`
    + `> \`!note create [title] | [text]\`\n`
    + `> Creates a note with the given title and multi-line text \n`
    + `\n`
    + `> \`!note get [code]\`\n`
    + `> Gets the content of a note using the given code \n`
    + `\n`
    + `\`!note rename [code] [new_code]\`\n`
    + `> Customizes the code of a note (no spaces!) \n`
    + `-# Please don't tamper with others' notes without asking first!`
    );
  }
};
