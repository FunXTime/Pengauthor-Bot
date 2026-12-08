import { SlashCommandBuilder, MessageFlags } from "discord.js";
import {
  container, emoji, text, media, actionRow, button
} from "../lib/components.js";
import config from "../config/index.js";

const DOWNLOAD_URL = "https://cpa-pengauthor.vercel.app/download";
const MAX_CHOICES = 25;

const normalize = (value = "") => value
  .toLowerCase()
  .normalize("NFKD")
  .replace(/[^\w\s]/g, " ")
  .replace(/\s+/g, " ")
  .trim();

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      previous = current;
    }
  }
  return row[b.length];
}

function scoreName(name, query) {
  const target = normalize(name);
  if (target === query) return 1000;
  if (target.startsWith(query)) return 800 - (target.length - query.length);

  const queryTokens = query.split(" ");
  const targetTokens = target.split(" ");
  if (queryTokens.every(
    (token) => targetTokens.some((word) => word.startsWith(token))
  )) return 600 - (target.length - query.length);
  if (target.includes(query)) return 500 - (target.length - query.length);

  if (query.length >= 4) {
    const allowed = Math.floor(query.length / 4);
    const closest = Math.min(
      distance(target, query),
      ...targetTokens.map((word) => distance(word, query))
    );
    if (closest <= allowed) return 300 - closest * 10;
  }
  return 0;
}

function findThumbnails(query) {
  const normalized = normalize(query);
  if (!normalized) return [];

  const aliases = Object.entries(config.boilerplates)
    .filter(([type, thumbnailName]) => {
      if (!thumbnailName) return false;
      const key = normalize(type);
      return key === normalized
        || (normalized.length >= 3 && key.startsWith(normalized));
    })
    .map(([, thumbnailName]) => normalize(thumbnailName));

  return Object.keys(config.thumbnails)
    .map((name) => ({
      name,
      score: Math.max(
        scoreName(name, normalized),
        ...aliases.map((alias) => scoreName(name, alias) * 0.9)
      )
    }))
    .filter((result) => result.score > 0)
    .sort((a, b) =>
      b.score - a.score
      || a.name.length - b.name.length
      || a.name.localeCompare(b.name)
    );
}

export default {
  data: new SlashCommandBuilder()
    .setName("thumbnail")
    .setDescription("Get a generic thumbnail image for a post type")
    .addStringOption((option) => option
      .setName("thumbnail")
      .setDescription("Required: The name of the thumbnail to get")
      .setAutocomplete(true)
      .setRequired(true)
    )
    .addBooleanOption((option) => option
      .setName("ephemeral")
      .setDescription("Optional: Hide the response from others in the chat")
      .setRequired(false)
    ),
  messageCommands: [ "thumbnail", "thumb", "tn" ],

  async autocomplete({ interaction }) {
    const value = interaction.options.getFocused();
    const names = value.trim()
      ? findThumbnails(value).map((result) => result.name)
      : Object.keys(config.thumbnails);
    return await interaction.respond(
      names.slice(0, MAX_CHOICES).map((name) => ({ name, value: name }))
    );
  },

  async execute({ interaction, message, args }) {
    const ephemeral = interaction?.options.getBoolean("ephemeral") ?? false;
    const query = interaction
      ? interaction.options.getString("thumbnail")?.trim()
      : args.join(" ").trim();
    const flags = MessageFlags.IsComponentsV2 | (ephemeral * MessageFlags.Ephemeral);

    if (!query) {
      const reply = {
        components: [
          container(
            text(
              `${emoji("Error")} **Thumbnail name required!**\n`
            + `Please provide the name of a thumbnail to look up.`
            )
          )
        ],
        flags
      };
      if (interaction) return await interaction.reply(reply);
      return await message.reply(reply);
    }

    const results = findThumbnails(query);

    if (!results.length) {
      const reply = {
        components: [
          container(
            text(
              `${emoji("Error")} **Thumbnail not found!**\n`
            + `No thumbnail resembling \`${query}\` could be found. Try a different name.`
            )
          )
        ],
        flags
      };
      if (interaction) return await interaction.reply(reply);
      return await message.reply(reply);
    }

    const [best, alternative] = results;
    const hint = alternative && best.score < 1000
      ? `-# These are results for _${best.name}_. Did you mean _${alternative.name}_ instead?`
      : null;

    const reply = {
      components: [
        container([
          text(
            `### ${best.name}\n`
          + `Search for \`${best.name.replaceAll(" ", "-")}.png\` in the Media Library and select the first result that appears! Designer name(s) will be automatically added.`
          ),
          media(config.thumbnails[best.name]),
          ...(hint ? [text(hint)] : []),
          actionRow(
            button({
              emoji: emoji("Download"),
              label: "Download image",
              style: 5,
              url: `${DOWNLOAD_URL}/${encodeURIComponent(best.name)}.png`
            })
          )
        ])
      ],
      flags
    };
    if (interaction) return await interaction.reply(reply);
    return await message.reply(reply);
  }
};
