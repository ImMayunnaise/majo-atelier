// @description Since when you and someone are friends, and since when a friend request is waiting. On PC right click them, on a phone it's on their profile
// @version 1.0.0
// @author Mayu
// @permissions discord-read
// @min-sunbird 0.8.9

const PHONE = phoenix.platform === "android" || phoenix.platform === "ios";

const settings = phoenix.settings.define({
  format: {
    type: "select",
    title: "Date format",
    options: [
      { value: "long", label: "March 3, 2024" },
      { value: "dmy", label: "03/03/2024 (day first)" },
      { value: "mdy", label: "03/03/2024 (month first)" },
    ],
    default: "long",
  },
  age: {
    type: "switch",
    title: "Show how long ago",
    description: "Adds \"2 years, 3 months\" after the date",
    default: true,
  },
});

/** @typedef {{ id: string, type: number, since?: string }} Relationship */

/** @type {Map<string, Relationship>} */
let known = new Map();
let loadedAt = 0;
/** @type {Promise<void> | null} */
let loading = null;

/** Discord's list of friends, requests and blocks, read again after a minute. */
function refresh(force = false) {
  if (loading) return loading;
  if (!force && Date.now() - loadedAt < 60_000) return Promise.resolve();
  loading = (async () => {
    try {
      const res = await phoenix.discord.get("/users/@me/relationships");
      if (!res.ok) return;
      /** @type {Relationship[]} */
      const list = res.json();
      known = new Map(list.map((r) => [r.id, r]));
      loadedAt = Date.now();
    } catch (err) {
      phoenix.log.warn("relationships:", err);
    } finally {
      loading = null;
    }
  })();
  return loading;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];

/** @param {Date} d */
function formatDate(d) {
  const day = d.getDate(), month = d.getMonth(), year = d.getFullYear();
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  if (settings.format === "dmy") return `${two(day)}/${two(month + 1)}/${year}`;
  if (settings.format === "mdy") return `${two(month + 1)}/${two(day)}/${year}`;
  return `${MONTHS[month]} ${day}, ${year}`;
}

/** "2 years, 3 months", "5 days", "today". @param {Date} from */
function howLong(from) {
  const now = new Date();
  let months = (now.getFullYear() - from.getFullYear()) * 12 + now.getMonth() - from.getMonth();
  if (now.getDate() < from.getDate()) months--;
  const plural = (/** @type {number} */ n, /** @type {string} */ word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (months >= 12) {
    const years = Math.floor(months / 12), rest = months % 12;
    return rest ? `${plural(years, "year")}, ${plural(rest, "month")}` : plural(years, "year");
  }
  if (months >= 1) return plural(months, "month");
  const days = Math.floor((now.getTime() - from.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  return plural(days, "day");
}

/** The line for this person, or null when there is nothing to say. @param {string} userId */
function describe(userId) {
  const rel = known.get(userId);
  if (!rel || !rel.since) return null;
  const since = new Date(rel.since);
  if (isNaN(since.getTime())) return null;
  const date = formatDate(since);
  const ago = settings.age ? ` (${howLong(since)})` : "";
  switch (rel.type) {
    case 1: return { short: `Since ${date}${ago}`, long: `Friends since ${date}${ago}` };
    case 3: return { short: `Request received ${date}${ago}`, long: `They sent you a friend request on ${date}${ago}` };
    case 4: return { short: `Request sent ${date}${ago}`, long: `You sent them a friend request on ${date}${ago}` };
    default: return null;
  }
}

if (PHONE) {
  // A section on the profile's main tab.
  phoenix.ui.addProfileSection({
    title: "Friendship",
    async render(ctx) {
      if (!ctx.userId || ctx.userId === ctx.currentUserId) return null;
      await refresh();
      if (!known.has(ctx.userId)) await refresh(true);
      return describe(ctx.userId)?.long ?? null;
    },
  });
} else {
  // Desktop has no profile sections: a row in the menu on a person, whose submenu says the date.
  phoenix.ui.addMenuAction?.({
    target: "user",
    label: "Friendship",
    visible(ctx) {
      refresh();
      return !!ctx.userId && describe(ctx.userId) !== null;
    },
    children: [{
      label: "…",
      onPress(ctx) {
        const line = ctx.userId ? describe(ctx.userId) : null;
        if (line) phoenix.ui.toast(line.long);
      },
    }],
    relabel(ctx) {
      const line = ctx.userId ? describe(ctx.userId) : null;
      return line ? [line.short] : [];
    },
  });
}

refresh(true);
