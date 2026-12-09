# Design

`tokens.json` is the launcher's design system token file. `scripts/tokens.mjs`
turns it into `src/lib/styles/tokens.css`, so every color, radius, size and
type style is a CSS custom property or a `.t-<style>` class. Change tokens
there, never in components, then run `pnpm tokens`.

The screens follow the graphite boards of the "Preservation Launcher" canvas:
Garage (H1), Profile (G1b), Cars (H2), Save data (H3), Edit driver (H4),
World (H5), Host (H6), Logs (H7), the log viewer (H8), Settings (H9) and the
first run (H10). The rules, which apply to every screen:

- **Graphite, not glass.** Panels are opaque `graphite` with a
  `graphite-edge` border and one drop shadow, no blur and no highlight.
  Inside a panel, `graphite-raised` fills fields, chips, empty states and the
  selected row. Every view but the Garage dims the backdrop heavily; the
  header's pills and the Profile tabs are flat graphite.
- **Two text levels per panel.** Titles (`panel-title`, 18px; a view's
  title is `view-title`, 26px), then body at 16px/1.5 and secondary text
  at 14px in `ink-soft`. No text uses the faint grey; `ink-faint` is for
  disabled controls only.
- **Sentence case** for labels, titles, buttons and navigation, with little
  letter-spacing. Only event-type tags are uppercase.
- **Say what is coming, the same way everywhere.** Anything planned but not
  usable yet stays in view, marked "Coming in a future update" in the
  `upcoming` violet with a clock icon, never colour alone: the `Upcoming`
  pill where the feature will be (a row, a panel heading), the compact clock
  on a step or tab that cannot be picked yet (the Map
  tab), and one coming note (`ViewNote`) on a view whose main content is
  not here yet or that has several upcoming items. The note says what is
  coming as a short noun phrase; what already works sits beside it. Things
  with no plan are not shown.
- **Help behind an info button** (`InfoButton`): an ⓘ with an accessible
  name and a tooltip that opens on hover and on focus, instead of a sentence
  under every control.
- **Empty states are one line** (`EmptyLine`), such as "No driving stats
  yet". Rarely used sections wait behind a "Show more" row (`ShowMore`):
  SpeedList, more log sources, raw save tables, build details.
- **Numbers** sit right-aligned with tabular figures (`t-num`, `t-big`).
  Identical cars share a row: "Volvo 242 (1975) × 4".
- **Layout:** 24px panel padding, running text kept to about 65 characters
  a line, and single columns for World, Settings and Edit driver.
- **Personal info is impossible to miss.** A source that holds it (EA
  Desktop logs, game crash dumps, protocol recordings, the save's identity)
  carries the amber `PiiBadge` with an icon and the words "Personal info",
  plus a line saying what it holds; never colour alone. Such sources are
  never folded away, start unchecked in a report, and Logs warns "Check
  before you share". "Hide my user name" (on by default) puts %USERNAME% in
  place of the Windows user name in everything the launcher copies
  (`src/lib/state/privacy.ts`).
- One accent button per screen: Play, Connect or Next, in the game logo's
  blue (`play`). The Afterhours mark keeps its own orange (`brand`).
- **Window buttons stay apart from the profile.** Minimize, Maximize (Restore
  while maximized) and Close sit at the far right of the header after a
  divider, never inside the profile pill, with the Windows glyphs, square
  hovers and a red Close (`window-close`). They share the profile's row and
  centre line, so they wrap with it at the narrowest window.
- Color means event type or status, and a status is always a word plus a dot.
- All text is DM Sans. Every target is at least 38px tall with a visible
  focus ring, so the launcher works with a gamepad.
- Voice: like a crew member texting you. Short, plain, specific. A disabled
  Play says why.

`app-icon-1024.png` is the source for the generated `src-tauri/icons`.

## Console home (branch `feature/console-dashboard`)

The window opens on a console-style home built for several games, from the
"Afterhours launcher, console-dashboard style" canvas (boards E, F and G on
its Many games page). Need for Speed (2015) is the only real game; the
browser preview's `?sample` adds three example games, one per other state,
so the rail and the library can be checked with several.

- **Two levels.** Home (`#/home`), Library (`#/library`) and Settings belong
  to the launcher and use `TopBar`: Games and Library on the left; the update
  notice, Settings, the driver and the time on the right. Every other view is
  a tab of the selected game's hub and keeps `Header`, with a back button and
  the game's name in place of the wordmark. Settings is no longer a game tab.
- **The rail.** One tile per game (`GameRail`), the selected one larger with
  its name and world beside it, then the Library tile. Arrow keys, Home and
  End move along it as one tab stop; pressing the selected tile opens its
  hub. A tile that needs attention carries a dot; its state is in the tile's
  accessible name, never colour alone.
- **The hero.** The selected game's state line (sentence case, a word plus a
  dot), its name, one sentence and one button. A ready game's button is the
  launch bar's Play, with the same label, reason and spinner. A game that is
  not found sends the player to Settings; example games never start anything.
- **Right now.** Four cards from the session and the active save: server,
  REP level, bank, last session. Each opens the tab it summarizes.
- **Backdrop.** The selected game's art, shaded from the left where the title
  sits, with a glow in the game's colour (`tint`). A game without art is a
  tinted floor.
- **Library.** Every game as a square tile with its name and state, filtered
  by state (All, Ready, Needs an update, Not found, Coming). Picking one
  selects it on the rail.

Game records and their words live in `src/lib/state/games.ts` and are
tested in `games.test.ts`.
