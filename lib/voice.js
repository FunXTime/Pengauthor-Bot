import { joinVoiceChannel, entersState, VoiceConnectionStatus } from "@discordjs/voice";
import config from "../config/index.js";
import { logger } from "./utils.js";

const RETRY_DELAY = 60_000;

export async function idleInVoiceChannel(client) {
  if (!config.idleVoiceChannelId) return;

  let channel;
  try {
    channel = await client.channels.fetch(config.idleVoiceChannelId);
  } catch (error) {
    return logger.error(`Idle voice channel not found (${config.idleVoiceChannelId})`);
  }

  if (!channel?.isVoiceBased()) return logger.error(
    `Idle voice channel is not actually a voice channel (${config.idleVoiceChannelId})`
  );

  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: false
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
    logger.info(`Idling in voice channel (🔊 ${channel.name})`);
  } catch (error) {
    connection.destroy();
    return logger.error(`Failed to join idle voice channel: ${error.message}`);
  }

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000)
      ]);
    } catch {
      connection.destroy();
      logger.warn("Disconnected from idle voice channel; rejoining in a minute…");
      setTimeout(
        () => idleInVoiceChannel(client).catch((error) => {
          logger.error(error.stack || error.message);
        }),
        RETRY_DELAY
      );
    }
  });
}
