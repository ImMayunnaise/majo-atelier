// @description A little ghost next to people in your DMs: you haven't answered their last message, or they haven't answered yours
// @version 1.1.0
// @author Mayu
// @permissions gateway discord-read
// @min-sunbird 0.8.9

const settings = phoenix.settings.define({
  mine: {
    type: "switch",
    title: "When you haven't answered",
    description: "A pale ghost: their message is the last one",
    default: true,
    onChange: () => redraw(),
  },
  theirs: {
    type: "switch",
    title: "When they haven't answered you",
    description: "A pink ghost: your message is the last one",
    default: false,
    onChange: () => redraw(),
  },
  hours: {
    type: "select",
    title: "Wait before showing it",
    options: [{ value: "0", label: "Right away" }, { value: "1", label: "1 hour" }, { value: "6", label: "6 hours" }, { value: "12", label: "12 hours" }, { value: "24", label: "1 day" }, { value: "48", label: "2 days" }, { value: "72", label: "3 days" }],
    default: "12",
    onChange: () => redraw(),
  },
  forget: {
    type: "select",
    title: "Forget conversations older than",
    description: "A chat that ended weeks ago isn't ghosting anymore",
    options: [{ value: "3", label: "3 days" }, { value: "7", label: "1 week" }, { value: "14", label: "2 weeks" }, { value: "30", label: "1 month" }, { value: "0", label: "Never" }],
    default: "7",
    onChange: () => redraw(),
  },
  dms: {
    type: "select",
    title: "Recent DMs to check at startup",
    description: "Only the DMs Discord didn't already keep are asked for, one by one",
    options: [{ value: "10", label: "10" }, { value: "25", label: "25" }, { value: "50", label: "50" }],
    default: "25",
  },
});

const PALE = 0xffc9d3e6;
const PINK = 0xffe294c4;
const GHOST = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2a8 8 0 0 0-8 8v11l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2 2.7 2V10a8 8 0 0 0-8-8zm-3 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>`;

/** @typedef {{ channel: string, lastId: string, by: string }} Dm */

/** The last message of each DM, by the other person's id. @type {Map<string, Dm>} */
const dms = new Map();
/** DM channel id to the other person's id. @type {Map<string, string>} */
const people = new Map();
/** @type {string | null} */
let me = null;

const pad = (/** @type {string} */ id) => id.padStart(20, "0");
const unpad = (/** @type {string} */ id) => id.replace(/^0+(?=\d)/, "");
/** When a snowflake was made, in ms. @param {string} id */
const madeAt = (id) => Number((BigInt(id) >> 22n) + 1420070400000n);

/** @param {string} userId */
function ghostFor(userId) {
  const dm = dms.get(userId);
  if (!dm || !me) return null;
  const age = Date.now() - madeAt(dm.lastId);
  if (age < Number(settings.hours) * 3_600_000) return null;
  const forget = Number(settings.forget);
  if (forget && age > forget * 86_400_000) return null;
  if (dm.by === userId && settings.mine) {
    return { text: "👻", color: PALE, icons: [{ svg: GHOST, color: PALE }] };
  }
  if (dm.by === me && settings.theirs) {
    return { text: "👻", color: PINK, icons: [{ svg: GHOST, color: PINK }] };
  }
  return null;
}

const decoration = phoenix.ui.addMemberDecoration?.({ render: ({ userId }) => ghostFor(userId) });

/** @param {string} [userId] */
function redraw(userId) {
  decoration?.update?.(userId);
}

/** Who wrote the newest message Discord keeps for this DM, if it is `lastId`. @param {string} channel @param {string} lastId */
async function cachedAuthor(channel, lastId) {
  try {
    const rows = await phoenix.stores.sql(
      "SELECT json_extract(CAST(v AS TEXT), '$.author.id') AS a FROM messages WHERE k = ? LIMIT 1",
      `${pad(channel)}:${pad(lastId)}`,
    );
    const a = rows[0]?.a;
    return a ? String(a) : null;
  } catch {
    return null;
  }
}

async function load() {
  me = phoenix.here?.().userId ?? (await phoenix.discord.me())?.id ?? null;
  const res = await phoenix.discord.get("/users/@me/channels");
  if (!res.ok) return;
  /** @type {{ id: string, type: number, last_message_id?: string | null, recipients?: { id: string }[] }[]} */
  const list = res.json();
  const recent = list
    .filter((c) => c.type === 1 && c.last_message_id && c.recipients?.length === 1)
    .sort((a, b) => (BigInt(b.last_message_id ?? "0") > BigInt(a.last_message_id ?? "0") ? 1 : -1))
    .slice(0, Number(settings.dms));
  /** @type {Record<string, Dm>} */
  const saved = phoenix.storage.get("dms") ?? {};
  for (const c of recent) {
    const other = c.recipients?.[0]?.id;
    const lastId = c.last_message_id;
    if (!other || !lastId) continue;
    people.set(c.id, other);
    let by = saved[other]?.lastId === lastId ? saved[other].by : await cachedAuthor(c.id, lastId);
    if (!by) {
      // Not kept anywhere: ask Discord for that one message, gently.
      const got = await phoenix.discord.get(`/channels/${c.id}/messages?limit=1`);
      if (got.ok) by = /** @type {Phoenix.Message[]} */ (got.json())[0]?.author?.id ?? null;
      await phoenix.sleep(400);
    }
    if (by) dms.set(other, { channel: c.id, lastId, by });
  }
  save();
  redraw();
}

function save() {
  /** @type {Record<string, Dm>} */
  const out = {};
  for (const [user, dm] of dms) out[user] = dm;
  phoenix.storage.set("dms", out);
}

/** The other person of a one-to-one DM, or null for anything else. @param {string} channel */
async function partnerOf(channel) {
  /** @type {any} */
  let c = null;
  try {
    const rows = await phoenix.stores.sql(
      "SELECT CAST(v AS TEXT) AS v FROM channels WHERE k = ? LIMIT 1",
      `${pad("0")}:${pad(channel)}`,
    );
    if (rows[0]?.v) c = JSON.parse(String(rows[0].v));
  } catch {}
  if (!c) {
    const res = await phoenix.discord.get(`/channels/${channel}`);
    if (res.ok) c = res.json();
  }
  if (!c || c.type !== 1) return null;
  const id = c.recipients?.[0]?.id ?? c.recipient_ids?.[0];
  return id ? unpad(String(id)) : null;
}

phoenix.on(phoenix.gateway.messageCreate, async (m) => {
  if (m.guild_id) return;
  let other = people.get(m.channel_id);
  if (!other) {
    other = (await partnerOf(m.channel_id)) ?? undefined;
    if (!other) return;
    people.set(m.channel_id, other);
  }
  dms.set(other, { channel: m.channel_id, lastId: m.id, by: m.author.id });
  save();
  redraw(other);
});

// The wait before a ghost shows runs out on its own, so look again now and then.
let alive = true;
phoenix.onUnload(() => { alive = false; });
(async () => {
  try {
    await load();
  } catch (err) {
    phoenix.log.warn("load:", err);
  }
  while (alive) {
    await phoenix.sleep(10 * 60_000);
    redraw();
  }
})();
