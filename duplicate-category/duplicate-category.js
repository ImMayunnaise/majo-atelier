// @description Right click a category to copy it: its channels, their settings and their permissions, placed right under it
// @version 1.0.0
// @author Mayu
// @platform desktop
// @permissions gateway discord-read discord-write
// @min-sunbird 0.8.9

/** Ids of the categories Discord keeps, for the menu, which can't wait. */
let categories = new Set();
let loadedAt = 0;

const unpad = (/** @type {string} */ id) => id.replace(/^0+(?=\d)/, "");

async function loadCategories() {
  if (Date.now() - loadedAt < 5_000) return;
  loadedAt = Date.now();
  try {
    const rows = await phoenix.stores.sql(
      "SELECT k FROM channels WHERE json_extract(CAST(v AS TEXT), '$.type') = 4",
    );
    categories = new Set(rows.map((r) => unpad(String(r.k).split(":")[1] ?? "")));
  } catch (err) {
    phoenix.log.warn("categories:", err);
  }
}

/** What a new channel copies from an old one. @param {any} c */
function copyOf(c) {
  /** @type {Record<string, unknown>} */
  const out = {
    name: c.name,
    type: c.type,
    permission_overwrites: (c.permission_overwrites ?? []).map((/** @type {any} */ o) => ({
      id: o.id,
      type: o.type,
      allow: o.allow,
      deny: o.deny,
    })),
  };
  for (const key of ["topic", "nsfw", "rate_limit_per_user", "bitrate", "user_limit", "rtc_region",
    "video_quality_mode", "default_auto_archive_duration", "default_thread_rate_limit_per_user",
    "available_tags", "default_reaction_emoji", "default_sort_order", "default_forum_layout"]) {
    if (c[key] !== undefined && c[key] !== null) out[key] = c[key];
  }
  if (Array.isArray(out.available_tags)) {
    out.available_tags = out.available_tags.map((/** @type {any} */ t) => ({
      name: t.name,
      moderated: t.moderated,
      emoji_id: t.emoji_id,
      emoji_name: t.emoji_name,
    }));
  }
  return out;
}

/** @param {string} guild @param {string} categoryId */
async function duplicate(guild, categoryId) {
  const res = await phoenix.discord.get(`/guilds/${guild}/channels`);
  if (!res.ok) {
    phoenix.ui.toast(`Couldn't read the channels (error ${res.status})`);
    return;
  }
  /** @type {any[]} */
  const all = res.json();
  const category = all.find((c) => c.id === categoryId);
  if (!category) {
    phoenix.ui.toast("Category not found");
    return;
  }
  const children = all
    .filter((c) => c.parent_id === categoryId)
    .sort((a, b) => a.position - b.position);

  const picked = await phoenix.ui.choose({
    title: `Duplicate "${category.name}"?`,
    message: `A new category with its ${children.length} channel${children.length === 1 ? "" : "s"}, their settings and permissions. Messages are not copied.`,
    options: ["Duplicate", "Cancel"],
  });
  if (picked !== 0) return;

  const made = await phoenix.discord.post(`/guilds/${guild}/channels`, {
    ...copyOf(category),
    name: `${category.name} (copy)`,
  });
  if (!made.ok) {
    phoenix.ui.toast(made.status === 403 ? "You need the Manage Channels permission" : `Couldn't create it (error ${made.status})`);
    return;
  }
  /** @type {{ id: string }} */
  const copy = made.json();

  let failed = 0;
  for (const child of children) {
    // One at a time, so Discord's rate limit stays happy.
    const r = await phoenix.discord.post(`/guilds/${guild}/channels`, { ...copyOf(child), parent_id: copy.id });
    if (!r.ok) {
      failed++;
      phoenix.log.warn(`channel ${child.name}: ${r.status} ${r.text()}`);
    }
    await phoenix.sleep(600);
  }

  // Put the copy right under the original.
  const order = all
    .filter((c) => c.type === 4)
    .sort((a, b) => a.position - b.position)
    .map((c) => c.id);
  order.splice(order.indexOf(categoryId) + 1, 0, copy.id);
  await phoenix.discord.patch(`/guilds/${guild}/channels`, order.map((id, position) => ({ id, position })));

  loadedAt = 0;
  phoenix.ui.toast(failed ? `Copied, but ${failed} channel${failed === 1 ? "" : "s"} couldn't be` : "Category copied");
}

phoenix.ui.addMenuAction?.({
  target: "channel",
  label: "Duplicate category",
  visible(ctx) {
    loadCategories();
    return !!ctx.channelId && categories.has(ctx.channelId);
  },
  async onPress(ctx) {
    const guild = ctx.guildId ?? phoenix.here?.().guildId;
    if (!guild || !ctx.channelId) {
      phoenix.ui.toast("Open the server first");
      return;
    }
    try {
      await duplicate(guild, ctx.channelId);
    } catch (err) {
      phoenix.log.error("duplicate:", err);
      phoenix.ui.toast("Something went wrong while copying");
    }
  },
});

loadCategories();
