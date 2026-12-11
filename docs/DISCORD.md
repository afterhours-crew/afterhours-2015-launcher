# Discord presence

Each game shows its own Discord presence; the launcher has none of its own. A
game says what the player is doing, and the launcher shows it on the running
Discord desktop client, under the game's own Discord application, only while
the player has let that game share. No bot, access token, OAuth login or
webview network permission is used.

## How a game gets one

- **Its Discord application**: `discord` in `games/games.json`, the
  application's id as a string (`null` for none). Discord shows the
  application's name as the game being played; pictures are uploaded to it
  and named by key. Need for Speed's is `1565749588378259597`, with the
  picture `afterhours`.
- **What it shows**: the game's backend takes its handle,
  `crate::presence::handle(app, ID)`, and calls `show(Activity)` or
  `clear()`. An activity has a first line (`details`), an optional second
  line (`state`), an optional start time Discord counts up from, and the
  keys and texts of a large and a small picture. Discord's limits are
  checked before anything is sent (`Activity::check`): each line 2 to 128
  characters, pictures by key, a start not in the future. `shared()` says
  whether the player lets the game share, so it need not work anything out
  while it may not.
- **The player's choice**: off by default, one switch per game. The game
  places the shared `PresenceRow` in its settings with its own description
  of what it shares; the launcher keeps every game's choice in its settings
  (`discord`, by game id) and applies it at once.

## Games apart

The core (`src-tauri/src/presence/`) runs one helper process per game that
has something to show, each connected as that game's application. Two games
running at once show two activities and never replace each other's: Discord
keeps an activity per connection. A game's handle reaches only its own; the
core decides what each helper shows from that game's request and the
player's choice for that game alone. Nothing connects to Discord until a game
may share and has something to show; switching a game off clears its
activity, and exiting the launcher clears every game's.

## Need for Speed

`games/nfs16/backend/presence.rs` reads only the canonical local
`status --json` command, with the selected local data folder, every five
seconds while the player lets the game share (a ten-second deadline and a
1 MiB output bound). It never queries a selected remote server, inspects game
processes itself or infers gameplay from a screen. A relay game has a local
canonical session and follows the same path.

Only fixed text is published, with the `afterhours` picture: getting the game
ready, starting the game, driving in Ventura Bay (playing solo, or hosting
for friends), hosting a server, ending the session; with no session, nothing.
The time counts up from when the session began doing what it does. No
driver, account or session id, network address, token, path, mod pack, car,
reward or story objective is sent. Failed or unknown reads show nothing.
Changing the data folder invalidates a read under way. An earlier launcher's
opt-in (`discord_presence` in the game's settings) is moved into the
launcher's setting once and not written again.

## Package and lifecycle

[`discord-presence` 3.2.0](https://docs.rs/discord-presence/3.2.0/discord_presence/)
(MIT) owns platform discovery, native IPC and activity encoding. Its synchronous
handshake, command reply and shutdown can block. The same launcher executable
therefore has a private `--afterhours-presence <application id>` mode, entered
before any Tauri or server initialization. It receives one JSON line per
update over stdin (at most 4 KiB, checked again before Discord sees it).

The parent bounds command replies to three seconds, retains only the latest
desired activity per game and backs off failed starts from one to thirty
seconds. It checks helper health every two seconds. A helper waiting thirty
seconds without a ready Discord connection is restarted. Changes are
deduplicated and coalesced over fifteen seconds (Discord takes five updates in
twenty); a new Discord connection republishes the latest.

On opt-out or exit a helper gets a best-effort clear, then is terminated and
reaped within a bounded grace period; exit waits at most one second for all
of them. A separate bounded stdin reader exits on parent EOF even if a library
call has stalled. Discord disappearance or errors never block Play.

The package's IPC parser and reconnect behavior are upstream code. Process
isolation bounds their effect on launcher responsiveness; it does not establish
correct handling of every malformed Discord frame. No custom Discord transport
is maintained here. Sources inspected 2026-10-30:
[package source](https://docs.rs/crate/discord-presence/3.2.0/source/),
[Discord RPC](https://docs.discord.com/developers/topics/rpc).

## Verification

Automated coverage: Discord's limits on an activity, the exact payload, two
games' presences kept apart, nothing shown without the player's choice, every
listed application id, Need for Speed's local and legacy status mapping and
its constant texts, the elapsed time, the settings move and round trip,
deduplication, rate interval and reconnect generation, bounded helper input,
real child pipe replies, malformed and silent helpers, kill and reap, opt-out
and restart. A test of the actual launcher executable enters helper mode and
exits on Stop or parent EOF without creating a Discord client or window. No
automated test publishes activity to an account.

Desktop acceptance remains manual: switch a game on with Discord open and
inspect the card, name and picture; start and close a local game and a relay
game; restart Discord; switch it off; close and reopen the launcher; kill the
launcher. Confirm absent or offline Discord leaves launch and shutdown working.
Windows automated results do not establish Linux or macOS desktop behavior.

## Recent activity identity

A correct live card does not establish correct recent activity history. Discord
documents Rich Presence and automatic game detection as independent systems:
[Game claiming requirements](https://docs.discord.com/developers/platform/claim-your-game).
A reported history entry pointed to the unrelated **AfterHours** game.
Executable-name detection is a hypothesis, not a confirmed cause.

Windows installers and portable ZIPs package the GUI as
`Afterhours2015Launcher.exe` and the verified server bytes as
`Afterhours2015Server.exe`. Server resolution prefers that exact name beside the
launcher and falls back to the existing `Afterhours.exe` name for old packages.
The presence helper follows the current launcher executable automatically.
No application ID, server pin, version, Discord setting or save location changes.
Keep both binaries together in a new folder, with the portable marker and notices.
The upstream archive still supplies `Afterhours.exe`; its hashes and provenance
remain intact when staging it under the distribution name. The installer keeps
the existing product name and application identifier. Tauri's NSIS migration
handles the main executable rename and shortcut targets. The Windows installer
CI checks migration from the published v0.5.0 format with synthetic settings and
save bytes; see [RELEASING.md](../RELEASING.md). This does not establish that an
upgrade has been exercised on every existing installation.

Check the live title/artwork and subsequent activity history after a new session.
Existing history is historical: an old incorrect tile remaining is not evidence
that the new session was also misidentified. Record whether the unrelated entry's
last-played time advances. No tester should need to disable another game's
detection for this check.

On 2026-10-30 the owner tested portable GUI ef2b55f with these names and reported
that NFS updated while the unrelated AfterHours entry stayed old (30 seconds
versus 17 minutes in the supplied screenshot). The owner accepted correct live
presence with no fresh wrong history entry; a separate Afterhours 2015 history
entry is not required. This is one owner observation, not a guarantee about
Discord's matching algorithm, other clients or future history retention.
