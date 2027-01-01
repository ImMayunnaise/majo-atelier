// @description Right click a message with a Spotify, Steam, Epic Games or TIDAL link to open it in the app instead of the browser
// @version 1.0.0
// @author Mayu
// @platform desktop
// @permissions links gateway
// @min-sunbird 0.9.0

const pad = (/** @type {string} */ id) => id.padStart(20, "0");

/**
 * The app link for a web link, or null when no app takes it.
 * @param {string} raw @returns {{ app: string, url: string } | null}
 */
function appLink(raw) {
  const m0 = raw.match(/^https?:\/\/([^/?#:]+)(?::\d+)?([^?#]*)/i);
  if (!m0) return null;
  const host = m0[1].toLowerCase().replace(/^www\./, "");
  const path = m0[2] || "/";
  const href = raw;

  if (host === "open.spotify.com") {
    const m = path.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show|user)\/([A-Za-z0-9._-]+)/);
    if (m) return { app: "Spotify", url: `spotify:${m[1]}:${m[2]}` };
  }
  if (host === "store.steampowered.com" || host === "steamcommunity.com" || host === "help.steampowered.com") {
    return { app: "Steam", url: `steam://openurl/${href}` };
  }
  if (host === "store.epicgames.com") {
    const m = path.match(/^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?(p|bundles)\/([^/?#]+)/);
    if (m) return { app: "Epic Games", url: `com.epicgames.launcher://store/${m[1]}/${m[2]}` };
  }
  if (host === "tidal.com" || host === "listen.tidal.com") {
    const m = path.match(/^\/(?:browse\/)?(track|album|playlist|artist|video|mix)\/([A-Za-z0-9-]+)/);
    if (m) return { app: "TIDAL", url: `tidal://${m[1]}/${m[2]}` };
  }
  return null;
}

/** Every link in a message, its embeds and what it forwards. @param {any} msg */
function linksOf(msg) {
  const texts = [msg?.content ?? ""];
  for (const e of msg?.embeds ?? []) texts.push(e?.url ?? "", e?.description ?? "");
  for (const s of msg?.message_snapshots ?? []) {
    texts.push(s?.message?.content ?? "");
    for (const e of s?.message?.embeds ?? []) texts.push(e?.url ?? "");
  }
  const seen = new Set();
  /** @type {{ app: string, url: string, web: string }[]} */
  const found = [];
  for (const text of texts) {
    for (const [web] of String(text).matchAll(/https?:\/\/[^\s<>()"'`]+/g)) {
      const clean = web.replace(/[.,!?*_~|>]+$/, "");
      const link = appLink(clean);
      if (link && !seen.has(link.url)) {
        seen.add(link.url);
        found.push({ ...link, web: clean });
      }
    }
  }
  return found;
}

/** The message, from the menu or Discord's cache. @param {Phoenix.MessageContext} ctx */
async function messageOf(ctx) {
  if (ctx.message) return ctx.message;
  try {
    const rows = ctx.channelId
      ? await phoenix.stores.sql("SELECT CAST(v AS TEXT) AS v FROM messages WHERE k = ? LIMIT 1",
          `${pad(ctx.channelId)}:${pad(ctx.messageId)}`)
      : await phoenix.stores.sql(
          "SELECT CAST(v AS TEXT) AS v FROM messages WHERE k = (SELECT k FROM messages WHERE k GLOB '*:' || ? LIMIT 1)",
          pad(ctx.messageId));
    if (rows[0]?.v) return JSON.parse(String(rows[0].v));
  } catch (err) {
    phoenix.log.debug("message:", err);
  }
  return null;
}

/** @param {{ app: string, url: string }} link */
function open(link) {
  try {
    phoenix.ui.openUrl?.(link.url);
  } catch (err) {
    phoenix.log.warn("open:", String(err));
    phoenix.ui.toast(`Couldn't open ${link.app}. Is it installed?`);
  }
}

/** A short name for a link in the menu. @param {{ app: string, web: string }} link */
function label(link) {
  const path = link.web.replace(/^https?:\/\/[^/]+/, "").replace(/[?#].*$/, "");
  const short = path.length > 40 ? `${path.slice(0, 39)}…` : path;
  return `${link.app}: ${short || "/"}`;
}

if (!phoenix.ui.openUrl) {
  phoenix.log.warn("This Sunbird can't open links yet, so Open In App does nothing");
} else {
  phoenix.ui.addMessageAction({
    label: "Open in the app",
    icon: "res://ic_mana_link_external_small",
    async visible(ctx) {
      return linksOf(await messageOf(ctx)).length > 0;
    },
    async onPress(ctx) {
      const links = linksOf(await messageOf(ctx));
      if (links.length === 0) return phoenix.ui.toast("No Spotify, Steam, Epic Games or TIDAL link here");
      if (links.length === 1) return open(links[0]);
      // Several links: open the first of each app, and say which.
      const firsts = [...new Map(links.map((l) => [l.app, l])).values()];
      for (const link of firsts) open(link);
      if (links.length > firsts.length) {
        phoenix.ui.toast(`Opened ${firsts.map(label).join(", ")}. Right click the link itself for the others.`);
      }
    },
  });
}
