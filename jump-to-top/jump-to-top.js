// @description A link to the very first message of the channel: from the header button, /top, a right click on a channel (PC) or by holding any message (phone)
// @version 1.2.0
// @author Mayu
// @permissions discord-read messages
// @min-sunbird 0.8.9

const PHONE = phoenix.platform === "android" || phoenix.platform === "ios";

/** @param {{ channelId?: string | null, reply?: (text: string) => unknown }} ctx @param {string | null} [picked] a channel right clicked in the list */
async function jump(ctx, picked = null) {
  // The header button on PC doesn't say which channel it was pressed in.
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
    const guild = phoenix.here?.().guildId ?? "@me";
    const seconds = Math.floor(new Date(first.timestamp).getTime() / 1000);
    const who = first.author?.global_name || first.author?.username || "someone";
    const text = `⬆️ [Jump to the first message](https://discord.com/channels/${guild}/${channel}/${first.id}), by ${who} <t:${seconds}:D>`;
    if (PHONE) {
      ctx.reply?.(text);
    } else {
      // On PC a reply is only a toast, where the link can't be clicked: a message only you see instead.
      // From the channel menu, it goes in that channel: Sunbird only knows the open channel by its
      // message box, which channels you can't write in don't have.
      const open = picked ?? phoenix.here?.().channelId ?? channel;
      phoenix.messages.addLocal(open, text, { author: "Jump To Top", guildId: guild === "@me" ? undefined : guild });
    }
  } catch (err) {
    phoenix.log.error("jump:", err);
    phoenix.ui.toast("Couldn't find the first message");
  }
}

phoenix.ui.addHeaderButton({
  icon: "res://ic_mana_arrow_angle_up_left",
  label: "Jump to the first message",
  onPress: jump,
});

phoenix.commands.register({
  name: "top",
  description: "Link to the first message of this channel",
  execute(_args, ctx) {
    return jump(ctx);
  },
});

// On PC, also from the channel list, for channels you can read but can't write in.
phoenix.ui.addMenuAction?.({
  target: "channel",
  label: "Jump to the first message",
  onPress(ctx) {
    return jump(ctx, ctx.channelId ?? null);
  },
});

// Phones don't always show header buttons, and channels you can't write in have no /top: holding
// any message works everywhere.
if (PHONE) {
  phoenix.ui.addMessageAction({
    label: "Jump to the first message",
    icon: "res://ic_mana_arrow_angle_up_left",
    onPress(ctx) {
      return jump(ctx, ctx.channelId ?? null);
    },
  });
}
