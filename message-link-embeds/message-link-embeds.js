// @description When someone posts a link to a Discord message, shows who wrote it and what it says right under it
// @version 1.0.1
// @author Mayu
// @permissions gateway discord-read
// @min-sunbird 0.8.9

const PHONE = phoenix.platform === "android" || phoenix.platform === "ios";

const settings = phoenix.settings.define({
  length: {
    type: "select",
    title: "Longest preview",
    options: [{ value: "120", label: "Short" }, { value: "280", label: "Medium" }, { value: "600", label: "Long" }],
    default: "280",
  },
  max: {
    type: "select",
    title: "Previews per message",
    options: [{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "4", label: "4" }],
    default: "2",
  },
});

const LINK = /https?:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/channels\/(\d+|@me)\/(\d+)\/(\d+)/g;
const MUTED = 0xff9aa4b5;

const pad = (/** @type {string} */ id) => id.padStart(20, "0");

/** Linked messages already looked up, `null` when they can't be read. @type {Map<string, Phoenix.Message | null>} */
const found = new Map();

/** @param {string} channel @param {string} id */
async function fetchMessage(channel, id) {
  if (found.has(id)) return found.get(id) ?? null;
  /** @type {Phoenix.Message | null} */
  let msg = null;
  try {
    const rows = await phoenix.stores.sql(
      "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k = ? LIMIT 1",
      `${pad(channel)}:${pad(id)}`,
    );
    if (rows[0]?.v) msg = JSON.parse(String(rows[0].v));
  } catch {}
  if (!msg) {
    try {
      const res = await phoenix.discord.get(`/channels/${channel}/messages?around=${id}&limit=1`);
      if (res.ok) msg = /** @type {Phoenix.Message[]} */ (res.json()).find((m) => m.id === id) ?? null;
    } catch (err) {
      phoenix.log.debug("fetch:", err);
    }
  }
  found.set(id, msg);
  return msg;
}

/** @param {string} text @param {number} max */
function cut(text, max) {
  const flat = text.trim();
  return flat.length > max ? flat.slice(0, max - 1).trimEnd() + "…" : flat;
}

/** What else the message holds, like "📎 2 files". @param {Phoenix.Message} m */
function extras(m) {
  const parts = [];
  const files = m.attachments?.length ?? 0;
  if (files) parts.push(`📎 ${files} file${files === 1 ? "" : "s"}`);
  const embeds = m.embeds?.length ?? 0;
  if (embeds && !m.content) parts.push(`🔗 ${embeds} embed${embeds === 1 ? "" : "s"}`);
  if (m.sticker_items?.length) parts.push("🏷️ sticker");
  return parts.join(" · ");
}

/** @param {Phoenix.Message} m */
function preview(m) {
  const who = m.author?.global_name || m.author?.username || "someone";
  const body = cut(m.content ?? "", Number(settings.length));
  const more = extras(m);
  if (PHONE) {
    const flat = body.replace(/\s*\n\s*/g, " ");
    return `↪ ${who}: ${flat || more || "(no text)"}${flat && more ? `  ${more}` : ""}`;
  }
  const seconds = Math.floor(new Date(m.timestamp).getTime() / 1000);
  const lines = [`**${who}** · <t:${seconds}:R>`];
  if (body) lines.push(...body.split("\n"));
  if (more) lines.push(more);
  return lines.map((l) => `> ${l}`).join("\n");
}

/** The text of the message the accessory is drawn under: Sunbird gives only its id. @param {string} id */
async function ownText(id) {
  try {
    const rows = await phoenix.stores.sql(
      "SELECT json_extract(CAST(v AS TEXT), '$.content') AS c FROM messages WHERE k = (SELECT k FROM messages WHERE k GLOB '*:' || ? LIMIT 1)",
      pad(id),
    );
    const c = rows[0]?.c;
    return c ? String(c) : null;
  } catch (err) {
    phoenix.log.debug("own text:", err);
    return null;
  }
}

phoenix.ui.addMessageAccessory({
  placement: "content",
  async render(ctx) {
    const content = ctx.message?.content ?? (await ownText(ctx.messageId));
    if (!content || !content.includes("/channels/")) return null;
    const out = [];
    for (const [, , channel, id] of content.matchAll(LINK)) {
      if (id === ctx.messageId) continue;
      if (out.length >= Number(settings.max)) break;
      const m = await fetchMessage(channel, id);
      if (m) out.push(preview(m));
    }
    if (!out.length) return null;
    return { text: out.join("\n"), color: MUTED, markup: !PHONE };
  },
});
