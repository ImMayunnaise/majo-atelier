// @description When someone posts a link to a Discord message, shows that message under it like a forward: who wrote it, its text, its picture, its files and its embeds
// @version 1.1.1
// @author Mayu
// @permissions gateway discord
// @min-sunbird 0.8.9

const settings = phoenix.settings.define({
  max: {
    type: "select",
    title: "Previews per message",
    options: [{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }],
    default: "2",
  },
  length: {
    type: "select",
    title: "Longest text",
    options: [
      { value: "300", label: "Short" },
      { value: "1000", label: "Medium" },
      { value: "4000", label: "Whole message" },
    ],
    default: "1000",
  },
  picture: {
    type: "switch",
    title: "Show its picture",
    description: "The first image or GIF of the linked message",
    default: true,
  },
  embeds: {
    type: "switch",
    title: "Show its embeds",
    description: "Link previews, YouTube videos and bot embeds of the linked message",
    default: true,
  },
});

const LINK = /https?:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/channels\/(\d+|@me)\/(\d+)\/(\d+)/g;
/** Marks the embeds this plugin adds, in their url. */
const MARK = "majo-preview";
const pad = (/** @type {string} */ id) => id.padStart(20, "0");

/** Linked messages already looked up, `null` when they can't be read. @type {Map<string, Phoenix.Message | null>} */
const found = new Map();
/** Lookups on their way, so one message is asked for once. @type {Map<string, Promise<Phoenix.Message | null>>} */
const asking = new Map();
/** Our own requests, which our response hook leaves alone. */
const ours = new Set();

/** @param {string} channel @param {string} id @returns {Promise<Phoenix.Message | null>} */
function lookUp(channel, id) {
  if (found.has(id)) return Promise.resolve(found.get(id) ?? null);
  const pending = asking.get(id);
  if (pending) return pending;
  const job = (async () => {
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
      ours.add(id);
      try {
        const res = await phoenix.discord.get(`/channels/${channel}/messages?around=${id}&limit=1`);
        if (res.ok) msg = /** @type {Phoenix.Message[]} */ (res.json()).find((m) => m.id === id) ?? null;
      } catch (err) {
        phoenix.log.debug("fetch:", err);
      } finally {
        ours.delete(id);
      }
    }
    found.set(id, msg);
    asking.delete(id);
    return msg;
  })();
  asking.set(id, job);
  return job;
}

/** The links in a message worth a preview. @param {Phoenix.Message} m */
function linksIn(m) {
  if (!m?.content || !m.content.includes("/channels/")) return [];
  /** @type {{ guild: string, channel: string, id: string }[]} */
  const out = [];
  for (const [, guild, channel, id] of m.content.matchAll(LINK)) {
    if (id === m.id || out.some((l) => l.id === id)) continue;
    out.push({ guild, channel, id });
    if (out.length >= Number(settings.max)) break;
  }
  return out;
}

const IMAGE = /\.(png|jpe?g|gif|webp|avif)$/i;

/** The embeds that show `t`, like a forwarded message. @param {Phoenix.Message} t @param {string} guild @returns {any[]} */
function embedsFor(t, guild) {
  const max = Number(settings.length);
  const content = t.content ?? "";
  const text = content.length > max ? content.slice(0, max - 1) + "…" : content;
  const files = t.attachments ?? [];
  const picture = settings.picture
    ? files.find((f) => String(f.content_type ?? "").startsWith("image/") || IMAGE.test(f.filename ?? ""))
    : undefined;
  const others = files.filter((f) => f !== picture);
  const avatar = t.author?.avatar
    ? `https://cdn.discordapp.com/avatars/${t.author.id}/${t.author.avatar}.png?size=64`
    : undefined;

  /** @type {any} */
  const main = {
    type: "rich",
    // Not a message link: Discord draws those as its own little chip instead of the preview.
    url: `https://${MARK}.invalid/${guild}/${t.channel_id}/${t.id}`,
    color: 0x8a76f2,
    author: { name: t.author?.global_name || t.author?.username || "someone", icon_url: avatar },
    timestamp: t.timestamp,
  };
  if (text) main.description = text;
  if (picture) {
    main.image = { url: picture.url, proxy_url: picture.proxy_url, width: picture.width, height: picture.height };
  }
  if (others.length) {
    main.fields = [{
      name: `📎 ${others.length} file${others.length === 1 ? "" : "s"}`,
      value: others.slice(0, 5).map((f) => `[${f.filename}](${f.url})`).join("\n"),
    }];
  }
  if (t.sticker_items?.length) main.footer = { text: `Sticker: ${t.sticker_items.map((s) => s.name).join(", ")}` };
  const list = [main];
  if (settings.embeds) list.push(...(t.embeds ?? []).slice(0, 4).map((e, i) => copyEmbed(e, t.id, i)));
  return list;
}

/**
 * One of the linked message's own embeds, redrawn as a plain card: videos and link previews
 * need data the client only has for the original message.
 * @param {any} e @param {string} id @param {number} i
 */
function copyEmbed(e, id, i) {
  /** @type {any} */
  const card = {
    type: "rich",
    url: `https://${MARK}.invalid/embed/${id}/${i}`,
    color: e.color ?? 0x8a76f2,
  };
  if (e.title) card.title = e.title;
  if (e.description) card.description = String(e.description).slice(0, 1000);
  if (e.author?.name) card.author = { name: e.author.name, icon_url: e.author.icon_url };
  const link = e.url && !String(e.url).includes(MARK) ? String(e.url) : null;
  if (link) {
    // The card's link sits in its text, since its own url only marks it as ours.
    card.description = `${card.description ? card.description + "\n" : ""}${link}`;
  }
  const picture = e.image ?? e.thumbnail;
  if (picture?.url) card.image = { url: picture.url, proxy_url: picture.proxy_url, width: picture.width, height: picture.height };
  const by = e.provider?.name ?? e.footer?.text;
  if (by) card.footer = { text: by };
  if (e.fields?.length) card.fields = e.fields.slice(0, 6);
  return card;
}

/** `m` with the previews of the messages it links, if they are all known by now. @template {Phoenix.Message} M @param {M} m @returns {M | null} */
function withPreviews(m) {
  const links = linksIn(m);
  if (!links.length) return null;
  const extra = [];
  for (const l of links) {
    if (!found.has(l.id)) return null;
    const t = found.get(l.id);
    if (t) extra.push(...embedsFor(t, l.guild));
  }
  if (!extra.length) return null;
  const own = (m.embeds ?? []).filter((e) => !String(e.url ?? "").includes(MARK));
  return { ...m, embeds: [...own, ...extra].slice(0, 10) };
}

/** Looks the linked messages up, then hands the client the message again with its previews. @param {Phoenix.GatewayMessage} m */
async function previewLater(m) {
  await Promise.all(linksIn(m).map((l) => lookUp(l.channel, l.id)));
  const done = withPreviews(m);
  if (done) phoenix.enqueue(phoenix.gateway.messageUpdate, done);
}

/** New and edited messages: previews right away when known, a moment later when not. */
/** @type {Phoenix.Hooks<Phoenix.GatewayMessage>} */
const live = {
  before(m) {
    if (!linksIn(m).length) return;
    const done = withPreviews(m);
    if (done) return done;
    previewLater(m).catch((err) => phoenix.log.warn("preview:", err));
  },
};
phoenix.hook(phoenix.gateway.messageCreate, live);
phoenix.hook(phoenix.gateway.messageUpdate, live);

// Messages loaded when you open a channel or scroll come from the API, not the gateway.
phoenix.discord.onResponse({ method: "GET", pathPrefix: "/channels/", pathSuffix: "/messages" }, async (res) => {
  if (res.status !== 200) return;
  /** @type {Phoenix.Message[] | null} */
  const list = res.json();
  if (!Array.isArray(list)) return;
  if (list.length === 1 && ours.has(list[0].id)) return;
  const wanted = list.flatMap(linksIn);
  if (!wanted.length) return;
  // The answer waits 4 seconds at most, so only a few are looked up here.
  await Promise.all(wanted.slice(0, 8).map((l) => lookUp(l.channel, l.id)));
  let changed = false;
  const out = list.map((m) => {
    const done = withPreviews(m);
    if (done) changed = true;
    return done ?? m;
  });
  return changed ? { body: out } : undefined;
});

// Messages Phoenix drew from its own cache came through neither path above. They still get drawn,
// so each one with a link is looked at once and handed to the client again with its previews.
const seen = new Set();
phoenix.ui.addMessageAccessory({
  placement: "content",
  async render(ctx) {
    if (seen.has(ctx.messageId)) return null;
    seen.add(ctx.messageId);
    try {
      const rows = await phoenix.stores.sql(
        "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k = (SELECT k FROM messages WHERE k GLOB '*:' || ? LIMIT 1)",
        pad(ctx.messageId),
      );
      if (!rows[0]?.v) return null;
      /** @type {Phoenix.GatewayMessage} */
      const m = JSON.parse(String(rows[0].v));
      if (!linksIn(m).length || (m.embeds ?? []).some((e) => String(e.url ?? "").includes(MARK))) return null;
      const here = phoenix.here?.();
      if (!m.guild_id && here?.channelId === m.channel_id && here.guildId) m.guild_id = here.guildId;
      await previewLater(m);
    } catch (err) {
      phoenix.log.debug("cached:", err);
    }
    return null;
  },
});
