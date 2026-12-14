# Changelog

## 1.7.3 - 2026-12-31

### Performance

- Lighter background checks while you play. The game mode and desktop checks used to scan every running process every 3 to 5 seconds (about 15 ms each time with a Proton game open, measured on a Steam Deck). They now keep their answer while the same compositor runs and do a full check every 30 seconds at most, so a switch between Game Mode and Desktop Mode is still seen right away.
- The Steam account check no longer re-reads Steam's files every 5 seconds: it reads them again only when they change.

## 1.7.2 - 2026-12-29

- Starting before Discord is up no longer writes an error to the Decky log.
- Build tools updated past their security advisories. None of them ship in the plugin.

## 1.7.1 - 2026-12-19

Brings in Steamcord 1.49.10 to 1.56.0, checked on the new Steam client (December 2026) with Decky 4.0.0, and names the device you play on. Replaces 1.7.0, released the same day.

### New from Steamcord
- New look for the Quick Access menu and the expanded view: cards, one row of tabs (Servers, DMs, settings) and a green Call tab while you are in a call. Microphone and headphones now live in the call card.
- Send several photos or videos at once.
- DMs and calls show display names, with a setting to show account names instead. Groups without a name show their members.
- Discord-style status icons everywhere, including streaming and mobile.
- Equibop is used when Vesktop is not installed.

### Fixes from Steamcord
- Faster recovery when Discord quits at startup or the network comes up late (no more long "Initializing").
- Streams nobody watches are closed for real, so their sound stops.
- The automatic Steam to Discord status sync retries quietly instead of showing "Discord did not confirm the status change".
- The sound watcher no longer piles up background processes.
- X and Y were swapped in controller shortcuts on Xbox-style controllers; 8BitDo back paddles work.
- The D-pad and left stick move the captcha pointer.
- The server member list works again after a Discord change, and the sliders use Steamcord's color again after a Steam change.

### Plus
- The device line in the Discord activity follows the device Steamcord runs on: "On Steam Deck" on a Steam Deck, "On PS5 with SteamOS" on a PlayStation 5 running Bazzite, "On SteamOS" on any other device in Game Mode. Under **Show the device I'm playing on**, **Device name** switches to **Custom** to show your own text, such as "On my PS5". Each device keeps its own choice.
- Everything Plus keeps working in the new layout: custom overlay position, server nicknames, language picker, pt-BR, the game status and device lines in the Discord activity.
- The power button moved to the end of the row with your name and status at the top of the Quick Access menu, so turning Discord off is still one press away. It is also in the call card of the expanded view.
- The status sync still waits for a logged-in Discord before it sends anything.
- A game Steam only names once its window shows up (a slow start on a PS5 running Bazzite) now reaches Discord too.

## 1.6.0 - 2026-12-13

Brings in Steamcord 1.49.6 to 1.49.9, plus new Plus features for the Discord activity. Replaces 1.5.0, released the same day.

### New

- **What you are doing in the game** (Plus edition): the game's own Steam status (for example "Exploring Japan" in Forza Horizon 6) shows under the game name in your Discord activity and follows it as it changes. A **Show what I'm doing in the game** switch under Discord status turns it off. Games that send no status show the game name only.
- **In Steamcord's language** (Plus edition): the status follows the language chosen in Steamcord. Steam keeps its own language and English; other languages come from Steam's public Web API, once per game, and go through Steam's own translator, so the values a game fills in (a region, a car) still come out right.
- **On Steam Deck** (Plus edition): a third line says the game runs on a Steam Deck, taken from Steam's own device information. A **Show that I'm playing on the Steam Deck** switch turns it off.
- Steam set to Brazilian Portuguese or Latin American Spanish now picks Portuguese or Spanish for Steamcord's automatic language.
- On a PC, the [SteamGameStatus](https://github.com/K1tsune12/vencord-steam-game-status) Vencord plugin shows the same lines, and stays quiet while the Steam Deck already shows the game.

### Fixes (from Steamcord)

- The Discord play timer no longer counts the time the device spent asleep: after waking up it resumes where it was, also for games found through a launcher.

### Accessibility (from Steamcord)

- In the full chat, up and down go from message to message, and right goes to the message's images, reactions and buttons.
- Screen readers read each message (author, time, reply target, text, attachments) before its controls, and the DM list controls say which conversation they act on.
- Go Live and game audio sharing no longer send the screen reader's speech into the stream.

### Diagnostics (from Steamcord)

- Video diagnostics also record how long the local video relay takes to encode and send each frame.

## 1.4.0 - 2026-12-07

Brings in Steamcord 1.49.2 to 1.49.5, plus fixes from a full audit of the plugin.

### New

- **Stream audio**: a Mute / Unmute stream audio button under each stream's volume slider, in the Quick Access call card and the expanded view. It follows Discord's own stream mute, separate from voice mute.
- **"Started streaming" and "turned on their camera" notifications are clickable**: they offer Watch, or Join and watch, after checking that the stream is still live and that your call has not changed.

### Changes

- The in-game POV overlay hides while the Steam menu or the Quick Access Menu is open, and comes back when both close. Your saved overlay choice is not touched.
- Fullscreen video closes as soon as Discord confirms the stream stopped, instead of about 6 seconds later.
- A new Steam menu entry is placed after Friends & Chat. A position you chose before is kept.
- Discord login state is published before the optional audio and settings requests, and invalid or repeated logins are ignored.
- Windows: the private Vesktop is updated to 1.7.2, and stalled downloads time out.

### Fixes (Plus edition)

- The server and channel lists update who is in each voice channel. They used to keep the list from when the view opened, so after leaving a call you still showed up in the channel. They now reload when you join or leave a call, and every 8 seconds while open.
- Turning Discord off from Steamcord leaves your voice channel first. The call used to be cut by closing Vesktop, so the others kept seeing you in the channel until Discord timed you out, and Discord rejoined that channel the next time it started. The same applies when Vesktop is closed for Desktop Mode.
- With Discord switched off or restarting, Steamcord no longer logs an error every 15 seconds (video visibility), on every push-to-talk press and release, or on every game start and exit (Rich Presence).
- After a Desktop Mode round trip or any Vesktop restart, your microphone settings and stream quality are applied to Discord again. Steamcord 1.49.3 skipped this when the same account logged in again.
- Steam to Discord status sync waits until Discord is logged in. It used to show "Discord did not confirm the status change" while Discord was off or loading, then never retry.
- The voice shortcut is released when the plugin unloads. After an update, a toggle shortcut could mute and unmute at once because the old instance still listened.
- The Vencord client no longer adds three timers on every reconnect attempt, and waits longer between attempts while the backend is away (100 ms up to 2 s).
- Stream and camera notifications show the server nickname, like the rest of Steamcord Plus.
- Fewer idle writes and log lines: the overlay state is rewritten only when it changes, the POV menu monitor sends nothing while menus stay closed, stream mute checks back off after a failure, overlay offset sliders save once per drag, and speaking and typing events are logged at debug level.
- Português (Brasil) for the new stream strings.

## 1.3.0 - 2026-12-04

Brings in Steamcord 1.48.6 to 1.49.1.

### New

- **Conversations**: recent and favorite chats (DMs, group DMs, server channels and threads) in the expanded view's sidebar and in the Quick Access Text tab. DM pins are reused; server favorites and recent visits are kept per Discord account, without message contents.
- Screen readers get names and on/off states for the icon-only controls: mute, deafen, leave call, status, settings, refresh, screenshot, fullscreen and, in the Plus edition, the power button.

### Changes

- Screen sharing that was never configured now defaults to **720p at 30 FPS** instead of 1080p60, which costs much less CPU to encode. A quality you saved before is kept, and higher qualities stay available in Video settings. It applies from the next share.
- Video diagnostics also report the hardware-encoding preference and codec encoding capabilities, without account or device identifiers.

### Fixes (from Steamcord)

- Microphone after Desktop Mode: going to Desktop Mode during a call and coming back could leave Discord listening to the speakers instead of your microphone. Back in Game Mode, Steamcord now checks for this for a few seconds and applies the same repair as **Reload audio devices**. Nothing is moved during a Go Live or a game sound share.
- Fullscreen video closes when you leave or change calls, when the person stops sharing that screen or camera, or when Discord is turned off. The grid closes after its last stream stops. A short backend reconnection no longer closes a live view.
- POV restores in the in-game overlays ignore late frames and events from the previous connection or decoder, so a quick hide and show no longer mixes the old stream into the new one.
- Invalid quality changes no longer partly change the stored setting before being rejected.
- Changing your Discord status works like Discord's own status menu, and Steamcord only shows the new status once Discord confirms it. If it doesn't, you get an error instead of a wrong status.
- Notifications start with the default avatar and switch to the sender's picture only once it has loaded, so missing pictures (Clyde's, for example) no longer show up broken.
- Opening the Steam menu or the Quick Access Menu over fullscreen video shows Steam's top and bottom bars again, without stopping the video.

### Plus edition

- The Conversations button shows once in the Quick Access Text tab; upstream 1.49.1 drew it twice.
- The screen-reader name of a fullscreen tile uses the same server nickname shown on screen.
- Português (Brasil) covers the new Conversations, status and accessibility strings.

## 1.2.0 - 2026-11-29

Brings in Steamcord 1.48.1 to 1.48.5.

### New

- DMs come before Servers in the Quick Access panel and in the expanded view. A **Servers first** switch in General puts Servers back on the left.
- **Open links in the external browser** (General) now works in Game Mode: it opens the browser set as default on the desktop instead of Steam's own.
- **Show names** for the POV tiles in the in-game overlays.

### Changes

- Server nicknames: Steamcord now ships the same feature the Plus edition introduced. The two are merged into one: the nickname is looked up in the server's member list and, as before, read from the voice state too, so it shows up in more cases. The **Names** choice (server nickname, display name or username) stays under In-game overlays ▸ voice overlay.
- Português (Brasil): about 140 strings that were still in European Portuguese (ecrã, câmara, utilizador, guardar…) are now in Brazilian Portuguese.

### Fixes (from Steamcord)

- Chat Mix keeps the mixed volume when a device snapshot misses the output, and reacts sooner to game audio changes.
- Fullscreen video and the video grid fill the screen instead of inheriting the Steam modal offset.
- Discord stores are recovered when Vencord's finder fails, so the server list and voice states load; the Steam menu keeps its focus.
- Stay awake also covers sharing your own stream, and automatic sleep is held too.
- Local services are hardened: session keys on local routes, private overlay state files.

### Updates

- The in-plugin updater now only installs the built release archive and checks its SHA-256 checksum, published next to it as `Steamcord.zip.sha256`.

## 1.1.0 — 2026-11-24

Brings in Steamcord 1.47.0 and 1.48.0.

### New

- Switch between Discord accounts. Settings → Account lists the accounts saved on the device, with Switch and Remove for each one. Add an account shows a QR code to scan with the Discord app on your phone, in Game Mode.
- A power button in the voice toolbar, next to Disconnect, turns the Discord session off after a confirmation. The same control stays in Settings → Account.

### Changes

- Settings are split into six categories: Account, Status, Sound, Alerts, Video and General. The last one opened is remembered. The Language setting is under General.

## 1.0.0 — 2026-11-23

First Steamcord Plus release, based on Steamcord 1.46.1.

### New

- The voice overlay, its join and leave lines and the voice panel show each person's server nickname, falling back to their display name and then their username. A "Names shown" overlay setting switches between the three.
- A Custom overlay position, next to the eight presets, with horizontal and vertical offsets from 0 to 100% of the free screen space.
- A Language setting that overrides the SteamOS language. Português (Brasil) now covers the Discord session strings that were still in English.

### Fixes

- The voice overlay and the Steam performance overlay (FPS counter) show together in Game Mode. gamescope draws a single external overlay window, so the two used to hide each other; the voice overlay now uses gamescope's notification layer.
- The overlay redraws when the backend writes a new state instead of polling every 300 ms, so the speaking ring follows the voice without that delay.
- A repository without a published release no longer makes the update check retry every 30 seconds.

### Changes

- Installs as a separate Decky plugin named Steamcord Plus. Run it or Steamcord, not both.

Earlier history is in the upstream project's changelog.
