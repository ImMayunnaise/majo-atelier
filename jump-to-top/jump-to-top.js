// @description A button in the channel header, and /top, that gives you a link to the very first message of the channel
// @version 1.0.1
// @author Mayu
// @permissions discord-read
// @min-sunbird 0.8.9

/** @param {Phoenix.UiContext} ctx */
async function jump(ctx) {
  // The header button on PC doesn't say which channel it was pressed in.
  const channel = ctx.channelId ?? phoenix.here?.().channelId ?? null;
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
    ctx.reply(`⬆️ [Jump to the first message](https://discord.com/channels/${guild}/${channel}/${first.id}), by ${who} <t:${seconds}:D>`);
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
