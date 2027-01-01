// @description Send a video as a Discord clip from your phone: tap the clip button in the message box or type /clip, then pick an MP4
// @version 1.0.0
// @author Mayu
// @platform mobile
// @permissions discord http file-picker
// @min-sunbird 0.9.0

// Phone version of Sunbird's own Clip Upload, which only works on PC. Same steps as Discord's
// uploader: reserve an upload, put the file there, then post the message that uses it.

const MP4 = "video/mp4";
const LARGEST_MIB = 16; // what the phone's document picker hands over at most
// Discord's clip box: 24-byte size, "uuid", then the clip UUID. Discord's uploader puts it at the end.
const CLIP_UUID = [0xa1, 0xc8, 0x52, 0x99, 0x33, 0x46, 0x4d, 0xb8, 0x88, 0xf0, 0x83, 0xf5, 0x7a, 0x75, 0xa5, 0xef];
const MARKER = new Uint8Array([0, 0, 0, 0x18, 0x75, 0x75, 0x69, 0x64, ...CLIP_UUID]);

let busy = false;

/** Whether the bytes start with an MP4 `ftyp` box. @param {Uint8Array} b */
function isMp4(b) {
  if (b.length < 16) return false;
  const size = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) !== "ftyp" || size > b.length || size < 16) return false;
  for (let at = 8; at + 4 <= size; at += 4) {
    if (at === 12) continue; // the version word
    const brand = String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
    if (/^(iso|mp4)/.test(brand) || brand === "avc1" || brand === "M4V ") return true;
  }
  return false;
}

/** @param {Uint8Array} b @param {number} at */
const isClipBox = (b, at) => CLIP_UUID.every((v, i) => b[at + i] === v);

/** The file with Discord's clip box at its end, like Discord's own uploader. @param {Uint8Array} b */
function stamp(b) {
  let at = 0;
  let end = b.length;
  while (at + 8 <= b.length) {
    const size = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
    const kind = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
    if (size === 0) {
      if (kind === "uuid" && isClipBox(b, at + 8)) end = at;
      else if (/^[\x21-\x7e]{4}$/.test(kind)) {
        // A box running to the end would swallow the marker, so give it its real size.
        const len = b.length - at;
        b[at] = len >>> 24; b[at + 1] = (len >>> 16) & 255; b[at + 2] = (len >>> 8) & 255; b[at + 3] = len & 255;
      }
      break;
    }
    let len = size, head = 8;
    if (size === 1) {
      if (at + 16 > b.length) break;
      len = 0;
      for (let i = 8; i < 16; i++) len = len * 256 + b[at + i];
      head = 16;
    }
    if (len < head || at + len > b.length) break;
    if (kind === "uuid" && isClipBox(b, at + head)) {
      if (at + len === b.length && len === 24 && head === 8) return b; // already stamped
      if (at + len === b.length) end = at;
      else return b;
      break;
    }
    at += len;
  }
  const out = new Uint8Array(end + MARKER.length);
  out.set(b.subarray(0, end));
  out.set(MARKER, end);
  return out;
}

/** Why Discord refused, in plain words. @param {Phoenix.FetchResponse} res */
function why(res) {
  let body = null;
  try { body = res.json(); } catch {}
  const code = /** @type {any} */ (body)?.code;
  if (code === 50174) return "Discord says this is not a valid clip. It needs H.264 video with AAC audio";
  if (code === 40005) return "The video is over your upload size limit";
  if (code === 50001 || code === 50013) return "You can't send files in this channel";
  return `Discord refused the clip (${/** @type {any} */ (body)?.message ?? res.status})`;
}

/** @param {string | null} channel @param {string} title @param {(t: string) => void} say */
async function sendClip(channel, title, say) {
  if (!channel) return say("Open a channel first");
  if (busy) return say("A clip is still uploading");
  if (!phoenix.pickFile) return say("Your Sunbird is too old for the file picker, update it");
  const file = await phoenix.pickFile();
  if (!file) return;
  if (!isMp4(file.data)) return say(`${file.filename} is not an MP4 video`);
  if (file.data.length > LARGEST_MIB << 20) return say(`${file.filename} is over ${LARGEST_MIB} MiB`);
  busy = true;
  let slot = null;
  try {
    const me = (await phoenix.discord.me())?.id;
    if (!me) return say("Discord has not signed in yet");
    const data = stamp(file.data);
    const filename = /\.mp4$/i.test(file.filename) ? file.filename : `${file.filename}.mp4`;
    const reserved = await phoenix.discord.post(`/channels/${channel}/attachments`, {
      files: [{ filename, file_size: data.length, is_clip: true, original_content_type: MP4 }],
    });
    if (!reserved.ok) return say(why(reserved));
    slot = /** @type {any} */ (reserved.json())?.attachments?.[0];
    if (!slot?.upload_url) return say("Discord gave the clip no place to upload to");
    phoenix.ui.toast(`Uploading ${filename}`);
    const put = await phoenix.fetch(slot.upload_url, { method: "PUT", headers: { "Content-Type": MP4 }, body: data });
    // The error would quote the upload URL, so it is never shown.
    if (!put.ok) return say(`The upload failed (${put.status}), so nothing was sent`);
    const sent = await phoenix.discord.post(`/channels/${channel}/messages`, {
      content: "",
      attachments: [{
        id: "0",
        filename,
        uploaded_filename: slot.upload_filename,
        ...(title ? { title } : {}),
        is_clip: true,
        clip_created_at: new Date().toISOString(),
        clip_participant_ids: [me],
      }],
    });
    if (!sent.ok) return say(why(sent));
    slot = null;
  } catch (err) {
    phoenix.log.warn("clip:", String(err));
    say("Something went wrong, check whether the clip was sent before trying again");
  } finally {
    busy = false;
    // An upload no message uses is ours to delete.
    if (slot?.upload_filename) {
      phoenix.discord.delete(`/attachments/${encodeURIComponent(slot.upload_filename)}`).catch(() => {});
    }
  }
}

const toast = (/** @type {string} */ t) => phoenix.ui.toast(t);

phoenix.commands.register({
  name: "clip",
  description: "Pick an MP4 and send it as a clip",
  icon: "res://ic_mana_clips",
  options: [{ name: "title", description: "A title for the clip (optional)", type: "text", maxLength: 100 }],
  execute(_args, ctx) {
    const title = String(ctx.options?.title ?? "").trim();
    sendClip(ctx.channelId, title, toast);
  },
});

phoenix.ui.addComposerButton({
  icon: "res://ic_mana_clips",
  label: "Send a clip",
  onPress(ctx) {
    sendClip(ctx.channelId, "", toast);
  },
});
