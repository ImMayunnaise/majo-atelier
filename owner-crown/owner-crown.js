// @description A crown next to the server owner's name, in messages and in the member list, even in big servers where Discord leaves it out
// @version 1.0.1
// @author Mayu
// @permissions gateway discord-read
// @min-sunbird 0.8.9

const settings = phoenix.settings.define({
  messages: {
    type: "switch",
    title: "In messages",
    description: "After the owner's name when they write",
    default: true,
    onChange: () => redraw(),
  },
  members: {
    type: "switch",
    title: "In the member list",
    description: "Turn off if you see two crowns there",
    default: true,
    onChange: () => redraw(),
  },
});

const GOLD = 0xfff0b232;
const CROWN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 18h18v2H3zM3 7l4.5 4L12 4l4.5 7L21 7l-1.6 9H4.6z"/></svg>`;

/** Owner of each server, by its id. @type {Map<string, string | null>} */
const owners = new Map();

const pad = (/** @type {string} */ id) => id.padStart(20, "0");

/** @param {string} guild */
async function loadOwner(guild) {
  if (owners.has(guild)) return;
  try {
    const rows = await phoenix.stores.sql(
      "SELECT json_extract(CAST(v AS TEXT), '$.owner_id') AS o FROM guilds WHERE k = ? LIMIT 1",
      pad(guild),
    );
    const cached = rows[0]?.o;
    if (cached) {
      owners.set(guild, String(cached));
      return;
    }
  } catch (err) {
    phoenix.log.debug("cache:", err);
  }
  try {
    const res = await phoenix.discord.get(`/guilds/${guild}`);
    owners.set(guild, res.ok ? /** @type {{ owner_id?: string }} */ (res.json()).owner_id ?? null : null);
  } catch (err) {
    phoenix.log.warn("guild:", err);
  }
}

/** @param {string} userId */
function crownFor(userId) {
  const here = phoenix.here?.();
  const guild = here?.channelId ? here.guildId : null;
  if (!guild || owners.get(guild) !== userId) return null;
  return { text: "👑", color: GOLD, icons: [{ svg: CROWN, color: GOLD }] };
}

const inMessages = phoenix.ui.addMessageHeaderDecoration?.({
  render: ({ userId }) => (settings.messages ? crownFor(userId) : null),
});
const inMembers = phoenix.ui.addMemberDecoration?.({
  render: ({ userId }) => (settings.members ? crownFor(userId) : null),
});

function redraw() {
  inMessages?.update?.();
  inMembers?.update?.();
}

// Decorations are kept per person, not per server, so they are drawn again when you open another one.
let alive = true;
phoenix.onUnload(() => { alive = false; });
(async () => {
  /** @type {string | null | undefined} */
  let last;
  while (alive) {
    const here = phoenix.here?.();
    // Off a server channel (Home, a DM, a server you just left), nobody gets a crown.
    const guild = here?.channelId ? here.guildId ?? null : null;
    if (guild !== last) {
      const before = last ? owners.get(last) : null;
      last = guild;
      if (guild) await loadOwner(guild);
      const now = guild ? owners.get(guild) : null;
      redraw();
      // Each person's crown is kept until their own redraw, so redraw the two owners by name too.
      for (const id of [before, now]) {
        if (id) {
          inMessages?.update?.(id);
          inMembers?.update?.(id);
        }
      }
    }
    await phoenix.sleep(600);
  }
})();
