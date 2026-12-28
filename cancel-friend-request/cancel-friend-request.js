// @description Right click someone you sent a friend request to and cancel it, without going through the Friends list
// @version 1.0.0
// @author Mayu
// @platform desktop
// @permissions discord-read discord-write
// @min-sunbird 0.8.9

/** People with a friend request from you still waiting. */
let pending = new Set();
let loadedAt = 0;
/** @type {Promise<void> | null} */
let loading = null;

function refresh(force = false) {
  if (loading) return loading;
  if (!force && Date.now() - loadedAt < 10_000) return Promise.resolve();
  loading = (async () => {
    try {
      const res = await phoenix.discord.get("/users/@me/relationships");
      if (!res.ok) return;
      /** @type {{ id: string, type: number }[]} */
      const list = res.json();
      pending = new Set(list.filter((r) => r.type === 4).map((r) => r.id));
      loadedAt = Date.now();
    } catch (err) {
      phoenix.log.warn("relationships:", err);
    } finally {
      loading = null;
    }
  })();
  return loading;
}

phoenix.ui.addMenuAction?.({
  target: "user",
  label: "Cancel friend request",
  danger: true,
  visible(ctx) {
    // The menu can't wait, so it goes by the last list and reads it again for next time.
    refresh();
    return !!ctx.userId && pending.has(ctx.userId);
  },
  async onPress(ctx) {
    const id = ctx.userId;
    if (!id) return;
    const picked = await phoenix.ui.choose({
      title: "Cancel friend request?",
      message: "They won't be told. You can send a new one later.",
      options: ["Cancel request", "Keep it"],
    });
    if (picked !== 0) return;
    try {
      const res = await phoenix.discord.delete(`/users/@me/relationships/${id}`);
      if (res.ok || res.status === 204) {
        pending.delete(id);
        phoenix.ui.toast("Friend request cancelled");
      } else {
        phoenix.ui.toast(`Couldn't cancel it (error ${res.status})`);
      }
    } catch (err) {
      phoenix.log.error("cancel:", err);
      phoenix.ui.toast("Couldn't cancel it");
    }
  },
});

refresh(true);
