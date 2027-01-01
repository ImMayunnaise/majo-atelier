// @description When someone posts a link to a Discord message, shows that message under it like a forward: who wrote it, its text, its picture, its files and its embeds
// @version 1.4.3
// @author Mayu
// @permissions gateway discord links
// @min-sunbird 0.9.0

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
/** Messages with links that just came through the gateway, by id. @type {Map<string, Phoenix.Message>} */
const recent = new Map();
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

/** A message that is nothing but links: Discord draws those as its own chip and shows no embeds. @param {Phoenix.Message} m */
const onlyLinks = (m) => !(m.content ?? "").replace(LINK, "").trim();

/**
 * What a message built with components holds (bots' "Components V2" layouts): their text,
 * pictures and files, since such messages have no content or embeds of their own.
 * @param {any} t
 */
function partsOf(t) {
  /** @type {string[]} */
  const text = [];
  /** @type {{ url: string, proxy_url?: string, width?: number, height?: number }[]} */
  const pictures = [];
  /** @type {{ filename: string, url: string }[]} */
  const files = [];
  const walk = (/** @type {any[]} */ list) => {
    for (const c of list ?? []) {
      if (!c || typeof c !== "object") continue;
      if (c.type === 10 && c.content) text.push(String(c.content));
      if (c.type === 11 && c.media?.url) pictures.push(c.media);
      if (c.type === 12) for (const item of c.items ?? []) if (item.media?.url) pictures.push(item.media);
      if (c.type === 13 && c.file?.url) files.push({ filename: c.file.url.split("/").pop()?.split("?")[0] ?? "file", url: c.file.url });
      if (c.components) walk(c.components);
      if (c.accessory) walk([c.accessory]);
    }
  };
  walk(t.components);
  return { text: text.join("\n"), pictures, files };
}

const IMAGE = /\.(png|jpe?g|gif|webp|avif)$/i;

/** The embeds that show `t`, like a forwarded message. @param {Phoenix.Message} t @param {string} guild @returns {any[]} */
function embedsFor(t, guild) {
  const max = Number(settings.length);
  const parts = partsOf(t);
  const content = [t.content ?? "", parts.text].filter(Boolean).join("\n");
  const text = content.length > max ? content.slice(0, max - 1) + "…" : content;
  /** @type {any[]} */
  const files = [...(t.attachments ?? []), ...parts.files];
  /** @type {any} */
  let picture = settings.picture
    ? files.find((f) => String(f.content_type ?? "").startsWith("image/") || IMAGE.test(f.filename ?? ""))
    : undefined;
  if (!picture && settings.picture && parts.pictures[0]) picture = parts.pictures[0];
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
  if (e.fields?.length) card.fields = e.fields.slice(0, 25);
  return card;
}

/** `m` with the previews of the messages it links, if they are all known by now. @template {Phoenix.Message} M @param {M} m @returns {M | null} */
function withPreviews(m) {
  const links = linksIn(m);
  if (!links.length || onlyLinks(m)) return null;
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
    recent.set(m.id, m);
    if (recent.size > 200) recent.delete(recent.keys().next().value ?? "");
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

/** The preview as text, for under a message that is only a link. @param {Phoenix.Message} t */
function textPreview(t) {
  const who = t.author?.global_name || t.author?.username || "someone";
  const max = Number(settings.length);
  const parts = partsOf(t);
  const content = [t.content ?? "", parts.text].filter(Boolean).join("\n");
  const body = content.length > max ? content.slice(0, max - 1) + "…" : content;
  const seconds = Math.floor(new Date(t.timestamp).getTime() / 1000);
  const lines = [`**${who}** · <t:${seconds}:R>`];
  if (body) lines.push(...body.split("\n"));
  for (const f of [...(t.attachments ?? []), ...parts.files].slice(0, 5)) lines.push(`📎 [${f.filename}](${f.url})`);
  for (const p of parts.pictures.slice(0, 3)) lines.push(`🖼️ [picture](${p.url})`);
  // A message that is all embeds shows them whatever the setting: they are all it says.
  const embedsShown = settings.embeds || !content.trim() ? t.embeds ?? [] : [];
  let budget = max;
  for (const e of embedsShown.slice(0, 2)) {
    if (e.author?.name) lines.push(e.author.name);
    const what = e.title || (e.description ? "" : e.provider?.name || e.url);
    if (what) lines.push(`🔗 ${e.url ? `[**${what}**](${e.url})` : `**${what}**`}`);
    const said = [];
    if (e.description) said.push(String(e.description));
    for (const f of (e.fields ?? []).slice(0, 25)) said.push(`**${f.name}**: ${f.value}`);
    if (e.footer?.text) said.push(`*${e.footer.text}*`);
    let block = said.join("\n");
    if (block.length > budget) block = budget > 1 ? block.slice(0, budget - 1).trimEnd() + "…" : "";
    budget -= block.length;
    if (block) lines.push(...block.split("\n"));
  }
  return lines.map((l) => `> ${l}`).join("\n");
}

/** The message under which an accessory is drawn: Sunbird gives only its id. @param {string} id */
async function messageById(id) {
  const known = recent.get(id);
  if (known) return known;
  // A new message can be drawn a moment before Phoenix keeps it.
  for (let tries = 0; tries < 4; tries++) {
    try {
      const rows = await phoenix.stores.sql(
        "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k = (SELECT k FROM messages WHERE k GLOB '*:' || ? LIMIT 1)",
        pad(id),
      );
      if (rows[0]?.v) return /** @type {Phoenix.GatewayMessage} */ (JSON.parse(String(rows[0].v)));
    } catch (err) {
      phoenix.log.debug("cached:", err);
      return null;
    }
    await phoenix.sleep(500);
  }
  return null;
}

const PHONE = phoenix.platform === "android" || phoenix.platform === "ios";

// Under each message with a link: a text preview when the message is only that link, and for
// messages Phoenix drew from its own cache, a nudge so they get their embeds too.
const seen = new Set();
phoenix.ui.addMessageAccessory({
  placement: "content",
  async render(ctx) {
    const m = /** @type {Phoenix.GatewayMessage | null} */ (ctx.message ?? (await messageById(ctx.messageId)));
    if (!m) return null;
    const links = linksIn(m);
    if (!links.length) return null;
    if (onlyLinks(m)) {
      const shown = [];
      for (const l of links) {
        const t = await lookUp(l.channel, l.id);
        if (t) shown.push(textPreview(t));
      }
      if (!shown.length) return null;
      const text = shown.join("\n");
      return PHONE
        ? { text: text.replace(/<t:(\d+):R>/g, (_, sec) => new Date(Number(sec) * 1000).toISOString().slice(0, 10)).replace(/^> /gm, "").replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"), color: 0xff9aa4b5 }
        : { text, color: 0xff9aa4b5, markup: true };
    }
    if (seen.has(m.id) || (m.embeds ?? []).some((e) => String(e.url ?? "").includes(MARK))) return null;
    seen.add(m.id);
    const here = phoenix.here?.();
    if (!m.guild_id && here?.channelId === m.channel_id && here.guildId) m.guild_id = here.guildId;
    await previewLater(m).catch((err) => phoenix.log.debug("cached:", err));
    return null;
  },
});

/** Every link the previews of `m` show: its files, its text's links and its embeds. @param {Phoenix.Message} m */
async function previewLinks(m) {
  /** @type {{ label: string, url: string }[]} */
  const out = [];
  const add = (/** @type {string} */ label, /** @type {string | undefined} */ url) => {
    if (url && /^https?:\/\//.test(url) && !url.includes(MARK) && !out.some((o) => o.url === url)) {
      out.push({ label: label.length > 60 ? label.slice(0, 59) + "…" : label, url });
    }
  };
  for (const l of linksIn(m)) {
    const t = await lookUp(l.channel, l.id);
    if (!t) continue;
    const parts = partsOf(t);
    for (const f of [...(t.attachments ?? []), ...parts.files]) add(`📎 ${f.filename}`, f.url);
    for (const p of parts.pictures) add(`🖼️ ${p.url.split("/").pop()?.split("?")[0] ?? "picture"}`, p.url);
    for (const [url] of parts.text.matchAll(/https?:\/\/[^\s<>()]+/g)) add(`🔗 ${url}`, url);
    for (const [url] of (t.content ?? "").matchAll(/https?:\/\/[^\s<>()]+/g)) add(`🔗 ${url}`, url);
    for (const e of t.embeds ?? []) add(`🔗 ${e.title || e.provider?.name || e.url}`, e.url);
  }
  return out;
}

phoenix.ui.addMessageAction({
  label: PHONE ? "Copy a link from the preview" : "Open a link from the preview",
  icon: "res://ic_mana_link_plus",
  async visible(ctx) {
    const m = ctx.message ?? (await messageById(ctx.messageId));
    return !!m && linksIn(m).length > 0 && (await previewLinks(m)).length > 0;
  },
  async onPress(ctx) {
    const m = ctx.message ?? (await messageById(ctx.messageId));
    if (!m) return;
    const links = await previewLinks(m);
    if (!links.length) {
      phoenix.ui.toast("No link in the preview");
      return;
    }
    let pick = 0;
    if (links.length > 1) {
      pick = await phoenix.ui.choose({ title: "Which link?", options: links.map((l) => l.label) });
      if (pick < 0) return;
    }
    const url = links[pick].url;
    if (!PHONE && phoenix.ui.openUrl) {
      try {
        phoenix.ui.openUrl(url);
        return;
      } catch (err) {
        phoenix.log.warn("open:", err);
      }
    }
    phoenix.ui.copy(url);
    phoenix.ui.toast("Link copied");
  },
});
