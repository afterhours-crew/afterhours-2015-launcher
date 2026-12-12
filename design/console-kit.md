# Console component kit

Components that look and behave like the PS5 system UI, for the launcher's
console design language. They live in `src/lib/console/`; the test page is
`#/kit` (browser preview: `pnpm dev`, then `http://localhost:1420/#/kit`).

## Sources

Behaviour and looks come from footage of the real console UI (2026-12-09):

- PlayStation Support, "PS5 - Recommended Settings" (YouTube `eMRsCR68tgQ`):
  settings pages, category menu, option list with check marks, dropdown
  popup, slider, choice cards, OK button, key hints.
- YourSixStudios, "How to Enter Wifi Password On PS5" (YouTube `7NDusfDiEow`):
  on-screen keyboard, "Hide Password" switch, Options side panel, progress
  panel with Cancel, section headers, row values.
- Digital Foundry, "PlayStation 5 User Interface Tour" (YouTube
  `ljAMpxifs4g`): overall layout (only partly captured; ads).
- PlayStation support, "What are the button functions on PS5 consoles?":
  the directional buttons move the highlight, Cross selects, Circle cancels.

No public PS5 design specification exists; sizes were measured from 1080p
frames and scaled to the launcher's 1280 × 720 design. Where the footage did
not show a state (a switch turned on, a focused button), the kit's choice is
marked below as _assumed_.

## Input model (as on the console)

| Console                                                                       | Keyboard          | Mouse                     |
| ----------------------------------------------------------------------------- | ----------------- | ------------------------- |
| Directional buttons: move the highlight to the nearest item in that direction | Arrow keys        | Hover moves the highlight |
| Cross: select                                                                 | Enter, Space      | Click                     |
| Circle: back, close, cancel                                                   | Escape, Backspace | The ◯ hint                |
| Options: options menu                                                         | O                 | The options hint          |
| Triangle: screen's extra action                                               | T                 | The △ hint                |

- There is always exactly one highlighted item; it never disappears.
- Opening an overlay (dropdown, dialog, keyboard, options) traps the
  highlight inside it; Circle closes it and the highlight returns to the
  item that opened it.
- Left/right on a slider changes its value instead of moving away.

## Components

| Component     | Looks                                                                                     | Behaves                                                                                |
| ------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Row`         | 20 px label, optional 14 px grey description, grey value right, thin divider              | Cross opens or runs it                                                                 |
| `PictureRow`  | Small square picture, the name, one grey line under it; no card; two to a row             | Cross opens or runs it                                                                 |
| `SwitchRow`   | Row with a small pill switch; off: outline, knob left; on: blue, knob right (_assumed_)   | Cross flips it; dim when it cannot be chosen                                           |
| `CheckRow`    | Square box, ✓ when checked (_assumed_ blue fill)                                          | Cross flips it                                                                         |
| `OptionList`  | Rows; the chosen one has ✓ at its left                                                    | Cross chooses; one at a time                                                           |
| `Select`      | Row showing the current value                                                             | Cross opens a popup list beside it, ✓ on the current value; Cross picks, Circle closes |
| `Slider`      | Row with a thin track, filled part and round knob                                         | Left/right step the value while highlighted                                            |
| `TextField`   | Row showing the text, or dots for a password                                              | Cross opens the on-screen keyboard; typing on a real keyboard works too                |
| `Keyboard`    | Dark panel: text box, 10-column keys, Shift, ABC / @#:, space, delete, Done               | Arrows move over keys, Cross types; Done or Circle closes                              |
| `SideMenu`    | Categories, dim unless open; focus: filled box                                            | Highlighting a category shows its page beside it                                       |
| `Button`      | Rounded, translucent; highlighted: white with dark text (_assumed_)                       | Cross presses it                                                                       |
| `ChoiceCards` | Large cards with icon, label, ✓ when chosen, details under the highlighted one            | Cross chooses                                                                          |
| `Dialog`      | Centred dark panel, title, text, buttons                                                  | Traps the highlight; Circle cancels                                                    |
| `OptionsMenu` | Panel sliding in from the right with rows                                                 | Opens with Options; Circle closes                                                      |
| `.ps-side`    | The right-edge panel's shell (the Options menu, a mod's details), with `.ps-scrim.light`  | Slides in from the right; Circle or a click beside it closes                           |
| `Progress`    | Centred panel with steps and a line of text, "◯ Cancel" under it                          | Circle cancels                                                                         |
| `Bar`         | Thin track that fills from the left; a light travels along it while the size is not known | Read out as progress; no keys                                                          |
| `Toast`       | Small card at the top right                                                               | Goes away by itself                                                                    |
| `Hints`       | Button glyph and label, bottom right                                                      | Each hint is also a mouse button                                                       |

## Motion and sound (measured)

Measured by reading the pixels of "PS5 - Recommended Settings" frame by frame
(30 fps): a per-frame change log over the whole video, contact sheets of
each transition, and edge brightness of a resting highlight sampled every
0.2 s.

| What                     | Console                                                                                                                    | Kit                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Highlight leaves an item | Gone within one frame (≤ 33 ms)                                                                                            | No transition on leaving                                                                                               |
| Highlight arrives        | Box fades in over ~150 ms after a short delay; a glint runs along its border                                               | 150 ms fade after 50 ms; one 450 ms glint lap                                                                          |
| Highlight rests          | Light keeps travelling round the border: bottom and right edges swing between luminance ~60 and ~92 over ~4 s              | Conic light round the border, 4 s a lap                                                                                |
| Row with a description   | Description shows only while highlighted: the row grows (~150–200 ms) as the old one shrinks and the list slides (~100 ms) | Description folds open 180 ms, closes 100 ms                                                                           |
| Page change              | Content fades out ~130 ms; background crossfades ~300 ms; title, then rows fade in top first; highlight ~200 ms later      | Out 120 ms; rows rise 8 px and fade in, 28 ms apart                                                                    |
| Typical move             | 8–9 frames (~0.27 s) of change in the change log                                                                           | —                                                                                                                      |
| Background               | Slow floating light particles (Power Options screen)                                                                       | Drifting particles, 14–26 s loops                                                                                      |
| Sound                    | "Short, sharp cues" on moves (press coverage of the PS5 menus)                                                             | Synthesised: tick on move, rising pair on select, falling pair on back, soft click on switches; off switch on the page |

Microinteractions the footage cannot show at 30 fps are the kit's own and
_assumed_: a dip when a button is pressed (buttons only; rows and fields
do not press in), the check mark drawing itself, the switch
knob stretching and overshooting, the dropdown growing out of the current
value, the dialog's scale-in, a typed character popping in, the slider knob
growing while it is adjusted, and a short nudge plus a dull knock when there
is nothing further in that direction.

## Portraits and activities

`Avatar` displays a local picture or draws a circular identicon from a seed and a palette colour.
`AvatarPicker` opens the system file picker and returns a square PNG thumbnail. `PortraitRail`
accepts keyed items, a portrait snippet, a highlighted ID and a confirmation callback.
Directional focus moves the highlighted portrait to the center. A press confirms it.
The launcher uses the same rail for its profile chooser and its picture choices.
The portrait proportions and travel follow the [PS5 user chooser](https://www.youtube.com/watch?v=7TBPrYJDoDE&t=83s).

`Timeline` takes ordered items with IDs, labels, status text, completion and current-step
markers. Its rows take keyboard or controller focus for reading. A screen can request
initial focus on the current step. The game supplies its status words. The vertical order
draws on the [PlayStation Game Help layout](https://blog.playstation.com/2023/09/13/ps5-update-rolls-out-globally-with-new-accessibility-audio-and-social-feature-enhancements/).
The portrait rail and timeline can be tried under Choices in the component kit.

The player page uses a portrait header and the kit's Overview and Games tabs. The Games
tab groups each title with its save information, adapting the console's per-game activity
list. [PS5 profile and Games tab reference](https://www.tomsguide.com/how-to/how-to-show-play-time-on-ps5)
