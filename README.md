# Majo Atelier

Mayu's plugins and themes for [Sunbird](https://sunbird.tools), the client mod for Discord Phoenix.
They need Sunbird 0.8.6 or newer, and 0.9.0 for the newest ones.

> I don't speak English, so I make these plugins, READMEs and posts with the help of an AI. I test
> everything myself before each release, and all the code is open here for anyone to check.

| Plugin | What it does | Kind | Works on |
|---|---|---|---|
| [Server Roles](server-roles) | Every role of a server, its permissions and members, and the roles with risky permissions | `.wasm` | 🖥️ PC · 📱 Phone |
| [Timezones](timezones) | Give someone a timezone: their local time shows next to their name | `.js` | 🖥️ PC · 📱 Phone |
| [Text Moods](text-moods) | Talk in a mood: UwU, Shy, Neko, Tsundere, Yandere or Mommy, in French or English | `.js` | 🖥️ PC · 📱 Phone |
| [Elaina Sky](elaina-sky) | For the Elaina themes: Ashen Wanderer's accent follows the sky, Skyward's message effects follow the server you're in | `.js` | 🖥️ PC |
| [Owner Crown](owner-crown) | A crown next to the server owner's name, in messages and in the member list | `.js` | 🖥️ PC · 📱 Phone |
| [First Message](first-message) | Go to the very first message of a channel: right click the channel (PC), hold any message (phone) or `/top` | `.js` | 🖥️ PC · 📱 Phone |
| [Cancel Friend Request](cancel-friend-request) | Right click someone to cancel the friend request you sent them | `.js` | 🖥️ PC |
| [Ghosted](ghosted) | A little ghost next to DMs you haven't answered, or that haven't answered you | `.js` | 🖥️ PC · 📱 Phone |
| [Message Link Embeds](message-link-embeds) | Links to Discord messages show that message under them, like a forward: author, text, picture, files and embeds | `.js` | 🖥️ PC · 📱 Phone |
| [Message Colors](message-colors) | Color swatches on messages with a color code (`#ff66aa`, `rgb()`, `hsl()`): click or tap one to copy its code | `.wasm` | 🖥️ PC · 📱 Phone |
| [Duplicate Category](duplicate-category) | Right click a category to copy it with its channels, settings and permissions | `.js` | 🖥️ PC |
| [Open In App](open-in-app) | Right click a message with a Spotify, Steam, Epic Games or TIDAL link to open it in the app | `.js` | 🖥️ PC |
| [Clip Upload Mobile](clip-upload-mobile) | Send an MP4 as a Discord clip from your phone, with the clip button or `/clip` | `.js` | 📱 Phone |

On a phone, the right click menus don't exist: Server Roles, Timezones, Message Link Embeds
and First Message are in the menu you get by holding a message instead.

### Good to know

- **Server Roles**: right click a server on PC, or hold a message in it on a phone. Pick a role to see
  its permissions and who has it. On PC, the **Risky permissions** tab lists the roles that can change,
  delete or moderate things. Big servers only send Discord the members you've seen (online list,
  messages, voice), so the member counts can be lower than the real ones.
- **Timezones**: right click someone on PC, or hold one of their messages on a phone, then **Set
  timezone**. Daylight saving time is handled for you. In the settings you can use a 12-hour clock, hide
  the time in messages and list everyone you gave a timezone. To take one off, open the same menu and
  pick **Remove timezone**. Only you see these times.
- **Text Moods**: pick a mood with the heart button in the message box (a palette on a phone). It stays
  on and changes every message you send until you pick **Off**, and everyone sees the changed text.
  Links, mentions, emojis and code are left alone. The settings have the intensity (1 to 3) and the
  language (Auto, French or English).
- **Cancel Friend Request**: the row only shows on people with a request from you still waiting. If you
  just sent it, wait about ten seconds and open the menu twice. They aren't told.
- **Message Link Embeds**: when a message is *only* a link, Discord draws its own little chip and
  shows no embeds, so the preview shows as text under it. Text added under a message can't be
  clicked: right click the message (hold it on a phone) and pick **Open a link from the preview**
  (**Copy a link from the preview** on a phone). Bot messages built with Components V2 are shown
  too. Mentions show people's usernames, not their server nicknames.
- **Owner Crown**: on PC, Sunbird knows which server is open from its message box. On Home, or in a
  channel you can't write in, it can still think you're on the last server until you open a DM or a
  channel you can write in, so the crown can stay there a moment.
- **First Message** (formerly Jump To Top, renamed since Sunbird 0.9.0 has its own Jump To Top with a
  header button on PC): on PC, right click a channel and Discord goes straight to its first message; on
  a phone, hold any message of the channel and tap the link that shows. Both work in channels you
  can't write in. `/top` works everywhere you can write.
- **Duplicate Category** needs the Manage Channels permission. The copy goes right under the original,
  with "(copy)" after its name. Messages are not copied. Channels are made one by one, so a big category
  takes a few seconds.
- **Open In App**: right click the message, then **Open in the app**. The row only shows when there is a
  link it knows, and the app has to be installed. With several links in one
  message, it opens the first one of each app.
- **Message Colors** shows up to 6 colors per message, after the name on PC and after the time on a
  phone. When someone sends several messages in a row, Discord only shows the name on the first one:
  the swatches of the next ones go under the text on PC, and in the left margin on a phone. On a
  phone, more than 3 colors go in a row under the text, and tapping it copies them all.
- **Clip Upload Mobile**: tap the clip button in the message box, or type `/clip` to add a title, then
  pick a video. It is sent right away. This is the phone version of Sunbird's own Clip Upload, which
  only works on PC.
  The video has to be an MP4 (H.264 video, AAC audio) of 16 MiB or less, the most the phone's file
  picker hands over, and within your own Discord upload limit.

### How Ghosted decides

Ghosted looks at the **last message** of each DM with one person:

- 👻 **pale ghost**: their message is the last one, so you haven't answered yet.
- 👻 **pink ghost** (off by default): your message is the last one, so they haven't answered you.

In its settings you choose how long to wait before the ghost shows (12 hours by default) and when
an old conversation stops counting (after a week by default), so a chat that simply ended doesn't
keep a ghost forever. Sunbird draws the ghost wherever that person's name is listed, so you can
also see it next to them in a server's member list. Group DMs never get one.

## Preview

**Server Roles**

![The roles of a server](server-roles/screenshots/roles.png)

![The roles with risky permissions](server-roles/screenshots/risky.png)

<p>
<img src="server-roles/screenshots/phone-roles.jpg" width="240" alt="The roles of a server on a phone">
<img src="server-roles/screenshots/phone-role.jpg" width="240" alt="The permissions of a role on a phone">
</p>

**Timezones**

![A local time next to a name](timezones/screenshots/result.png)

![Picking a timezone on PC](timezones/screenshots/picker.png)

<img src="timezones/screenshots/phone-result.jpg" width="480" alt="A local time after a message's time on a phone">

**Text Moods**

![Messages in several moods](text-moods/screenshots/examples.png)

![The mood button on PC](text-moods/screenshots/button.png)

<p>
<img src="text-moods/screenshots/phone-button.jpg" width="360" alt="The mood button on a phone">
<img src="text-moods/screenshots/phone-picker.jpg" width="240" alt="Picking a mood on a phone">
</p>

**Elaina Sky**

![Elaina Sky](elaina-sky/screenshots/settings.png)

**Owner Crown**

![Owner Crown in a message on PC](owner-crown/screenshots/pc-message.png) ![Owner Crown in the member list on PC](owner-crown/screenshots/pc-members.png)

![Owner Crown in the member list on a phone](owner-crown/screenshots/phone-members.png)

**First Message**

![First Message](first-message/screenshots/link.png)

**Cancel Friend Request**

![Cancel Friend Request](cancel-friend-request/screenshots/menu.png)

**Ghosted**

![Ghosted](ghosted/screenshots/dm-list.png)

**Message Link Embeds**

![Message Link Embeds](message-link-embeds/screenshots/previews.png)

**Message Colors**

![Message Colors on PC](message-colors/screenshots/pc.png)

<img src="message-colors/screenshots/phone.jpg" width="480" alt="Message Colors on a phone">

**Duplicate Category**

![Duplicate Category menu](duplicate-category/screenshots/menu.png) ![The copied category](duplicate-category/screenshots/copy.png)

## Install

**As a plugin repository (recommended):** in **Sunbird > Plugins**, open
**Plugin Repositories**, press **Add repository** and type `ImMayunnaise/majo-atelier`. Every
plugin here then shows in the catalog, ready to install.

To get a new release: open Sunbird's settings, go to **Updater > Sunbird update**, press
**Check for updates**, then **Apply**. Your plugins from this repository update at the same time.

**From a file:** download the plugin's `.wasm` or `.js` from [Releases](../../releases), then in
Discord open **Sunbird > Plugins**, press **+ File** and pick it.

**From a link** (`.js` plugins): press **+ URL** and paste the plugin's raw link, for example
`https://raw.githubusercontent.com/ImMayunnaise/majo-atelier/main/timezones/timezones.js`.

To update a plugin installed from a file or link, install the new one the same way: it replaces the old one.

Plugins installed from a file show as unverified: that's normal. The source of each one is in its
folder, so you can read exactly what it does.

## Themes

| Theme | Works on |
|---|---|
| [Elaina - Ashen Wanderer](themes/elaina-ashen-wanderer.theme.css): a sunset city that follows the time of day, shooting stars for new messages, mentions and DMs, stardust under the mouse | 🖥️ PC |
| [Elaina - Skyward](themes/elaina-skyward): Elaina on her broom above a snowy valley: wind in her hair and cape, falling snow, mist, gusts, birds, and light and weather that follow the time of day | 🖥️ PC |
| [Elaina - Skyward (phone)](themes/elaina-skyward-phone.theme.css): icy night blue, sky blue text and the pink of Elaina's ribbon | 📱 Phone |

### Before you start (PC themes)

Both PC themes draw an animated background with the **shader-background** plugin.

1. In **Sunbird > Plugins**, install **shader-background** from the catalog
   ([source](https://github.com/sunbird-tools/plugins)).
2. When Sunbird asks to **Allow native code** for it, click **Allow**. It runs a small program that
   draws the background.
3. Restart Discord.

> **No background?** shader-background asks again after each of its updates. Open its page in
> **Sunbird > Plugins**: if it says *the user hasn't allowed this library yet*, restart Discord
> (quit it from the tray too) and click **Allow native code** when asked. It may take a couple of
> restarts.

### Elaina - Ashen Wanderer

1. In **Sunbird > Themes**, click the **import from a link** button (the cloud with a +).
2. Paste this link:
   `https://raw.githubusercontent.com/ImMayunnaise/majo-atelier/main/themes/elaina-ashen-wanderer.theme.css`
3. Turn the theme on. Its settings (time of day, brightness, shooting stars, colors…) are under its ⚙️.

Its picture is inside the file, so this is all it needs. With **Auto-update themes** on, it updates
itself when a new version comes out. Optional: [Elaina Sky](elaina-sky) makes its accent follow the
sky (gold at sunset, violet at dusk, blue at night, pink at dawn).

Background art: "イレイナ" by RH (TouhouRH),
[pixiv.net/artworks/78104901](https://www.pixiv.net/artworks/78104901), all credit to them.

### Elaina - Skyward

1. In **Sunbird > Themes**, click the **import from a link** button (the cloud with a +).
2. Paste this link to the theme's ZIP (the theme and its three pictures):
   `https://github.com/ImMayunnaise/majo-atelier/releases/latest/download/elaina-skyward.zip`
3. Turn the theme on. Its settings are under its ⚙️: snow, mist, wind and gusts, birds, the
   frosted glass behind the chat and lists, the time of day, framing and colors.

Themes imported as a ZIP don't update themselves: import the link again for a new version.
Optional: with [Elaina Sky](elaina-sky), its message effects come only from the server you have
open (set the theme's **New messages** to *server*).

It ships the [Nunito](https://github.com/googlefonts/nunito) font (SIL Open Font License) in place of
Discord's font, with real bold and italics.

Wallpaper by [夜莺Night](https://steamcommunity.com/sharedfiles/filedetails/?id=3302695207)
(Wallpaper Engine), art by あずーる Azure, shared here with 夜莺Night's permission.

### Elaina - Skyward (phone)

Phones only take a theme's colors: no picture, no animation.

1. In **Sunbird > Themes** on your phone, import this link:
   `https://raw.githubusercontent.com/ImMayunnaise/majo-atelier/main/themes/elaina-skyward-phone.theme.css`
2. Turn it on. It updates itself when a new version comes out.

<p>
<img src="themes/screenshots/phone-chat.jpg" width="240" alt="A chat with the phone theme">
<img src="themes/screenshots/phone-channels.jpg" width="240" alt="The channel list with the phone theme">
<img src="themes/screenshots/phone-members.jpg" width="240" alt="The member list with the phone theme">
</p>

## Build

The `.js` plugins need no build. The `.wasm` ones need the Rust toolchain in
`rust-toolchain.toml`, binaryen's `wasm-opt`, and `plugin-pack` from the Sunbird commit pinned in
`Cargo.toml`:

```sh
cargo install --locked --git https://github.com/sunbird-tools/sunbird --rev b0b1c56af6d7c29420aead0377376f0e408c689f plugin-pack
plugin-pack server-roles/ --out dist
```

Publishing a release on GitHub builds the `.wasm` plugins and attaches them, with the `.js` ones,
to it (see `.github/workflows/release.yml`).

## License

MIT
