import { getResponseSession, createResponsesReply } from "../lib/newspaper.js";
import {
  MessageFlags, container, emoji, commandMention, text
} from "../lib/components.js";

export default async function newspaper(interaction) {
  const [, action, token] = interaction.customId.split(":");
  const state = getResponseSession(token);
  const mention = commandMention(interaction.client, "newspaper", "responses");
  const fail = (content) => interaction.reply({
    components: [container(text(`${emoji("Error")} ${content}`))],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
  });

  if (!state) return fail(
    `**Fetch again!**\nThis session has expired. Run the ${mention} command again.`
  );
  if (state.userId !== interaction.user.id) return fail(
    `**This isn't for you!**\nThis session is for <@${state.userId}>. To start your own, use the ${mention} command.`
  );

  if (action === "previous") state.page = Math.max(1, state.page - 1);
  if (action === "next") state.page = Math.min(state.pages.length, state.page + 1);

  await interaction.update(createResponsesReply(token));
}
