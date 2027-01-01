// @description Go to the very first message of a channel: right click the channel (PC), hold any message (phone) or type /top. Works in channels you can't write in
// @version 2.0.0
// @author Mayu
// @permissions discord-read gateway messages
// @min-sunbird 0.9.0

const PHONE = phoenix.platform === "android" || phoenix.platform === "ios";
const pad = (/** @type {string} */ id) => id.padStart(20, "0");

/** The server a channel is in, from Discord's cache; "@me" for DMs. @param {string} channel */
async function guildOf(channel) {
  try {
    const rows = await phoenix.stores.sql("SELECT k FROM channels WHERE k GLOB '*:' || ? LIMIT 1", pad(channel));
    const guild = String(rows[0]?.k ?? "").split(":")[0].replace(/^0+/, "");
    if (guild) return guild;
    if (rows.length) return "@me";
  } catch (err) {
    phoenix.log.debug("guild:", err);
  }
  return phoenix.here?.().guildId ?? "@me";
}

/** @param {{ channelId?: string | null, reply?: (text: string) => unknown }} ctx @param {string | null} [picked] */
async function jump(ctx, picked = null) {
  const channel = picked ?? ctx.channelId ?? phoenix.here?.().channelId ?? null;
  if (!channel) {
    phoenix.ui.toast("Open a channel first");
    return;
  }
  try {
    // "after" the smallest id gives the oldest message there is.
    const res = await phoenix.discord.get(`/channels/${channel}/messages?after=1&limit=1`);
    if (!res.ok) {
      phoenix.ui.toast(res.status === 403 ? "You can't read this channel's history" : `Couldn't look (error ${res.status})`);
      return;
    }
    /** @type {Phoenix.Message[]} */
    const list = res.json();
    const first = list[0];
    if (!first) {
      phoenix.ui.toast("This channel has no messages yet");
      return;
    }
    const guild = await guildOf(channel);

    // On PC, Discord goes straight there.
    if (!PHONE && phoenix.ui.openUrl) {
      try {
        phoenix.ui.openUrl(`discord://-/channels/${guild}/${channel}/${first.id}`);
        return;
      } catch (err) {
        phoenix.log.debug("open:", err);
      }
    }

    const seconds = Math.floor(new Date(first.timestamp).getTime() / 1000);
    const who = first.author?.global_name || first.author?.username || "someone";
    const text = `⬆️ [Jump to the first message](https://discord.com/channels/${guild}/${channel}/${first.id}), by ${who} <t:${seconds}:D>`;
    if (PHONE && ctx.reply) {
      ctx.reply(text);
    } else {
      phoenix.messages.addLocal(channel, text, { author: "First Message", guildId: guild === "@me" ? undefined : guild });
    }
  } catch (err) {
    phoenix.log.error("jump:", err);
    phoenix.ui.toast("Couldn't find the first message");
  }
}

phoenix.commands.register({
  name: "top",
  description: "Go to the first message of this channel",
  execute(_args, ctx) {
    return jump(ctx);
  },
});

// PC: from the channel list, which also reaches channels you can't write in. The header button is
// Sunbird's own Jump To Top plugin.
phoenix.ui.addMenuAction?.({
  target: "channel",
  label: "Jump to the first message",
  onPress(ctx) {
    return jump(ctx, ctx.channelId ?? null);
  },
});

// Phone: hold any message of the channel.
if (PHONE) {
  phoenix.ui.addMessageAction({
    label: "Jump to the first message",
    icon: "res://ic_mana_arrow_angle_up_left",
    onPress(ctx) {
      return jump(ctx, ctx.channelId ?? null);
    },
  });
}
