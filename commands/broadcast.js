import {
  SlashCommandBuilder, MessageFlags, AttachmentBuilder
} from "discord.js";
import config from "../config/index.js";
import {
  container, text, media, emoji
} from "../lib/components.js";
import { logger } from "../lib/utils.js";

const SEND_DELAY = 700;
const MAX_MESSAGE_LENGTH = 3500;
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function getDestinations(target, user) {
  if (target === "self") return [{ user }];
  const destinations = [];
  const seen = new Set();

  for (const [ownerId, threadId] of Object.entries(config.threadMappings)) {
    if (seen.has(threadId)) continue;
    seen.add(threadId);
    destinations.push({ channelId: threadId, ownerId });
  }
  if (target === "random") {
    return [destinations[Math.floor(Math.random() * destinations.length)]]
      .filter(Boolean);
  }
  if (target === "all") {
    for (const channelId of [config.channels.reporters, config.channels.editors]) {
      if (channelId && !seen.has(channelId)) {
        seen.add(channelId);
        destinations.push({ channelId });
      }
    }
  }
  return destinations;
}

function createBroadcast({ body, ownerId, mentionReporter, hasImage, imageName }) {
  const parts = [];
  if (mentionReporter && ownerId) parts.push(text(`-# <@${ownerId}>`));
  parts.push(text(`### ${emoji("Broadcast")} Broadcast from the Editors`));
  parts.push(text(body));
  if (hasImage) parts.push(media(`attachment://${imageName}`));
  return container(parts);
}

export default {
  data: new SlashCommandBuilder()
    .setName("broadcast")
    .setDescription("For Reporting Heads: Broadcast a message to a group of chats")
    .addStringOption((option) => option
      .setName("target")
      .setDescription("Required: Who should receive the broadcast")
      .addChoices(
        { name: "All reporter threads", value: "threads" },
        { name: "All reporter threads, #reporters, #editors", value: "all" },
        { name: "A random thread", value: "random" },
        { name: "Just yourself", value: "self" }
      )
      .setRequired(true)
    )
    .addStringOption((option) => option
      .setName("message")
      .setDescription("Required: The text to broadcast")
      .setMaxLength(MAX_MESSAGE_LENGTH)
      .setRequired(true)
    )
    .addAttachmentOption((option) => option
      .setName("image")
      .setDescription("Optional: An image to show under the message")
      .setRequired(false)
    )
    .addBooleanOption((option) => option
      .setName("mention-reporter")
      .setDescription("Optional: Mention the reporter whose thread receives the broadcast")
      .setRequired(false)
    ),
  messageCommands: [ "broadcast", "broad", "bcast" ],

  async execute({ interaction, message, args }) {
    const client = interaction?.client || message.client;
    const user = interaction?.user || message.author;
    const flags = MessageFlags.IsComponentsV2;
    const respond = (payload, ephemeral = false) => {
      const reply = {
        ...payload,
        flags: flags | (ephemeral ? MessageFlags.Ephemeral : 0)
      };
      return interaction ? interaction.reply(reply) : message.reply(reply);
    };
    const errorReply = (title, detail, ephemeral = false) => respond({
      components: [
        container(text(`${emoji("Error")} **${title}**\n${detail}`))
      ]
    }, ephemeral);
    const guild = interaction?.guild || message.guild;
    const member = await guild.members.fetch(user.id);
    if (!member.roles.cache.has(config.reportingHeadsRole)) return await errorReply(
      "You can't do that!", "Only Reporting Heads can send broadcasts.", true
    );

    let target;
    let body;
    let attachment = null;
    let mentionReporter = false;

        if (interaction) {
      target = interaction.options.getString("target");
      body = interaction.options.getString("message").trim();
      attachment = interaction.options.getAttachment("image");
      mentionReporter = interaction.options.getBoolean("mention-reporter") ?? false;
    } else {
      target = "all";
      const prefixPattern = new RegExp(
        `^(?:${escapeRegex(config.prefix)}|<@!?${client.user.id}>\\s*)\\S+\\s*`
      );
      body = message.content.replace(prefixPattern, "").trim();
      attachment = message.attachments.find(
        (file) => file.contentType?.startsWith("image/")
      ) || null;
    }

    if (!body) return await errorReply(
      "Message required!",
      "Please provide something to broadcast.",
      true
    );
    if (body.length > MAX_MESSAGE_LENGTH) return await errorReply(
      "Message too long!",
      `Broadcasts can be at most ${MAX_MESSAGE_LENGTH} characters long. The message you provided was **${body.length}** characters long! That's a lot.`,
      true
    );
    if (attachment && !attachment.contentType?.startsWith("image/")) return await errorReply(
      "Invalid attachment!",
      "The attachment you provided isn't an image file. It must have an image file format.",
      true
    );

    const destinations = await getDestinations(target, user);
    if (!destinations.length) return await errorReply(
      "Nobody to send to!",
      "No destinations are configured for that target. How peaceful.",
      true
    );

    let imageBuffer = null;
    let imageName = null;
    if (attachment) {
      const response = await fetch(attachment.url);
      if (!response.ok) return await errorReply(
        "Image unavailable!",
        "The attached image could not be downloaded. Please try again!"
      );
      imageBuffer = Buffer.from(await response.arrayBuffer());
      const extension = attachment.name?.match(/\.[a-z0-9]+$/i)?.[0] || ".png";
      imageName = `broadcast${extension.toLowerCase()}`;
    }

    const estimate = Math.max(1, Math.ceil((destinations.length * SEND_DELAY) / 1000));
    let progress = null;
    if (interaction) {
      await interaction.deferReply({ flags });
    }
    else {
      progress = await message.reply({
        components: [
          container(
            text(
              `${emoji("Broadcast")} **Broadcasting to ${destinations.length} chat${destinations.length === 1 ? "" : "s"}!**\n`
            + `It should take about **${estimate} second${estimate === 1 ? "" : "s"}** in ideal condition…`
            )
          )
        ],
        flags
      });
    }

    let delivered = 0;
    let failed = 0;
    const acknowledgedEmoji = emoji("Acknowledge");
    const acknowledged = acknowledgedEmoji
      ? `${acknowledgedEmoji.name}:${acknowledgedEmoji.id}`
      : null;

    for (const [index, destination] of destinations.entries()) {
      try {
        const channel = destination.user
          ? await destination.user.createDM()
          : await client.channels.fetch(destination.channelId);
        if (!channel) throw new Error("Channel not found");
        if (channel.isThread?.() && channel.archived) {
          await channel.setArchived(false).catch(() => {});
        }
        const personalizedBody = body.replaceAll(
          "{reporter}",
          destination.ownerId ? `<@${destination.ownerId}>` : ""
        );
        const sent = await channel.send({
          components: [
            createBroadcast({
              body: personalizedBody,
              ownerId: destination.ownerId,
              mentionReporter,
              hasImage: Boolean(imageBuffer),
              imageName
            })
          ],
          files: imageBuffer ? [new AttachmentBuilder(imageBuffer, { name: imageName })] : [],
          flags
        });
        delivered++;
        if (acknowledged && !destination.user) await sent.react(acknowledged).catch(
          (error) => logger.warn(`Failed to react to broadcast in ${destination.channelId}: ${error.message}`)
        );
      } catch (error) {
        failed++;
        logger.error(
          `Broadcast failed for ${destination.channelId || `DM (${user.id})`}: ${error.message}`
        );
      }
      if (index < destinations.length - 1) await sleep(SEND_DELAY);
    }

    logger.info(`Broadcast finished (${delivered} delivered, ${failed} failed)`);

    const result = {
      components: [
        container(
          text(
            delivered
              ? `${emoji("Success")} **Broadcast sent!** It was delivered to ${delivered} chat${delivered === 1 ? "" : "s"}.`
              : `${emoji("Error")} **Broadcast failed!** It could not be delivered to any chat.`
          + (failed && delivered ? `\n-# ${failed} chat${failed === 1 ? "" : "s"} could not be reached. Check the logs.` : "")
          )
        )
      ],
      flags
    };

    if (interaction) return await interaction.editReply(result);
    return await progress.edit(result);
  }
};
