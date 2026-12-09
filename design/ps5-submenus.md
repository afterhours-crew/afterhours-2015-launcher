# PS5 submenus and secondary screens

Extends `console-kit.md` (read that first; nothing it already says is
repeated here). Research of 2026-12-09, 30-minute limit.

## How to read this note

- **Measured**: pixel values read from an official Sony screenshot with a
  canvas script in the browser (image opened directly, nothing saved).
  Official screenshots are 1600 × 900; **1600 px → 1280 × 720 design is × 0.8**
  (same as 1080p ÷ 1.5).
- **Stated**: written in an official PlayStation page.
- **Recalled**: general knowledge of the shipping UI, not checked against a
  frame in this session. Treat as a lead; verify before relying on it.
- **Open**: no usable evidence found; the kit's own choice stays _assumed_.

What failed: the online PS5 User's Guide (`manuals.playstation.net`) now
redirects to a generic help page, so its screenshots are gone; Flickr rate
limited (HTTP 429) after two official images; no video download tool is
installed (and none was installed). All numbers below come from two
official images plus official text. Video frame measurements for questions
2–8 remain to be done (see "Next measurements").

Sources used:

- S1 Official PS5 UX screenshot, Control Center with Activity cards
  (PlayStation Blog, 2020-10-15, "First look: PlayStation 5's next-generation
  user experience"):
  https://live.staticflickr.com/65535/50488259263_7f3e75fabd_h.jpg, from
  https://blog.playstation.com/2020/10/15/first-look-playstation-5s-next-generation-user-experience/
  (video of the same post: https://www.youtube.com/watch?v=7TBPrYJDoDE, not
  watched in this session).
- S2 Official screenshot, Game Base card expanded in the Control Center
  (PlayStation Blog, 2021-09-14, September system update):
  https://live.staticflickr.com/65535/51470639010_d14998bbf1_h.jpg, from
  https://blog.playstation.com/2021/09/14/ps5s-september-system-software-update-launches-globally-tomorrow/
  (eleven more official screenshots are listed in that post; not yet read
  because of the 429).
- S3 PlayStation Support, "How to check or delete notifications on PS5
  consoles": https://www.playstation.com/en-us/support/account/manage-notifications-ps5/
- S4 PlayStation Support, "How to customize the PS5 console control center":
  https://www.playstation.com/en-us/support/games/customize-ps5-control-center/

## 1. Game hub and game options

- The game hub is **full screen, not a panel**: the game's key art fills the
  whole screen behind the hub, the hub is reached by pressing down from the
  game's tile on Home, and it holds activities, news, screenshots and video
  (stated in press coverage of the official reveal, e.g.
  https://gamespot.com/articles/playstation-5s-biggest-ui-changes-how-sony-is-reinventing-its-interface-for-ps5/1100-6483379/).
- Hub structure (recalled): a large **Play** button with a smaller **"…"**
  button beside it, under the game's logo; below them, horizontal rows of
  cards (activities, official news, progress or trophies). As the page
  scrolls down, the art behind it gets darker.
- "…" and the Options button (recalled): a **small popup list anchored to the
  button or tile**, not a side panel. This matches the dropdown that
  `console-kit.md` already describes for Settings.
- Options inside Game Library and Notifications: the Options button opens an
  action list ("Move Games and Apps", "Delete All Notifications"); stated in
  S3 and on the support pages about moving games.
- Width fraction and art opacity: **open**.

## 2. Settings submenus

`console-kit.md` already covers how a page changes, row anatomy, the popup
dropdown and descriptions. Nothing new was measured in this session. Still
**open**: whether a level deeper than category → page → choice enters with a
sideways slide. All the footage seen so far (eMRsCR68tgQ) shows a
**fade-out, then a fade-in with a stagger, and no sideways slide**, and the
previous level is **not** kept visible. Keep that.

## 3. Side panels and expanded cards

Measured on S2 (Game Base card opened from the Control Center):

| What                          | 1600 × 900 frame                                                                 | 1280 × 720 design                    | Confidence           |
| ----------------------------- | -------------------------------------------------------------------------------- | ------------------------------------ | -------------------- |
| Panel left, right             | x 334 – 986                                                                      | x 267 – 789                          | measured             |
| Panel width                   | 652 (0.41 of the screen)                                                         | **522**                              | measured             |
| Panel top, bottom             | y 77 – 752                                                                       | y 62 – 602                           | measured             |
| Panel height                  | 675                                                                              | **540**                              | measured             |
| Horizontal placement          | centre x 660 ≈ the Game Base icon below it (x ≈ 667)                             | centred over its icon                | measured             |
| Background                    | opaque dark slate: rgb(22,25,30) near the top to rgb(35,39,42) lower down        | `#16191E` → `#23272A`, top to bottom | measured             |
| Blur behind                   | none visible: the game shows sharply around the panel                            | no blur                              | measured (one frame) |
| Gap to the Control Center row | the panel ends ~90 px (1600) above the centre of the icon row (icons at y ≈ 840) | ~70 px to the icon centres           | measured, rough      |

- So a Control Center card that opens **grows upwards from the bottom row,
  centred on its own icon**. It is a solid dark card with rounded corners,
  not a full-height side drawer.
- Cards can also be **pinned to the left or right side** of the screen or
  shown as picture-in-picture (stated in reveal coverage; the size of the
  pinned side panel is **open**).
- The "Options panel sliding in from the right" in `console-kit.md` stays the
  kit's model for screen-level option panels; its width is **open**. Use the
  same 522 px card width for consistency until it is measured.
- Entrance duration and easing: **open** (needs video).

## 4. Focus outline

Measured on S1 (the focused Activity card in the Control Center):

| What                             | 1600 frame                                                                                        | 1280 × 720 design                                                   | Confidence                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------- |
| Outline thickness                | 2–3 px                                                                                            | **2 px**                                                            | measured                                 |
| Gap between card art and outline | ~2 px of near-black                                                                               | **~2 px** (outline sits just outside the card)                      | measured                                 |
| Outline colour, brightest edge   | rgb(237,214,200) to rgb(255,251,255)                                                              | near-white                                                          | measured                                 |
| Outline colour, dim edge         | rgb(136,145,151) on the right edge at another height; on the left edge the line is barely visible | grey                                                                | measured                                 |
| Glow outside the outline         | none in this frame: black at 1–2 px outside it                                                    | no glow                                                             | measured                                 |
| Focused card vs the others       | ~366 × 438 vs ~300 × 332 (bottoms aligned)                                                        | **~293 × 350 vs ~240 × 266**; the focused card is bigger and taller | measured, rough (from a half-scale view) |
| Gap to the next card             | ~10 px (outline to the next card)                                                                 | ~8 px                                                               | measured                                 |

- The brightness **varies along the outline** (bright bottom, mid-grey
  right, almost invisible left in one still). This supports the travelling
  light ("shine") in `console-kit.md`: it is a gradient along a thin
  near-white stroke, not a glow halo.
- The label under the focused card ("◯ Resume"-style action hint) appears only
  under the focused card (measured: present under the first card only).

## 5. Toasts and notification centre

- Stated (S3): a pop-up appears **with a PS button icon**, and pressing PS
  expands it. Settings > Notifications has **Allow Pop-Up Notifications,
  Show Preview, Play Sound, Haptic Feedback and Display Time** (how long a
  pop-up stays; the page gives no values), plus per-type "off while playing,
  watching videos or broadcasting".
- Stated (S3): the notification list is in the Control Center, **newest at
  the top**; Square deletes one, Options → "Delete All Notifications"; Do
  Not Disturb hides pop-ups until it is turned off or the user logs out or
  restarts.
- Position (recalled): **top-right**, a dark rounded card with the
  game or user icon at the left and a title plus one line of text. This
  agrees with `console-kit.md`.
- Entrance and exit animation and the default display time: **open**.
- Kit rules from this: give a toast a small PS-glyph hint meaning "press to
  open"; give the launcher a Display Time setting and a "Do not disturb"
  switch if it shows toasts during play.

## 6. Info and help text

- Measured in earlier footage (already in `console-kit.md`): the
  description appears **under the highlighted row only**.
- S1 adds: an **action hint appears under the focused card only**
  (button glyph + verb, e.g. "Resume"), not in a bottom bar.
- No "(i)" button was seen in any source. Use row descriptions and
  focus-only hints; do not add info buttons.

## 7. Progress bars

- S1 (measured, from the card text): activity progress is shown as a
  **large percentage ("33%", "60%") with an outlined "In progress" tag**, not
  as a bar.
- Download and install bars: **open** (colour, thickness). Recalled: thin,
  light bar on a dim track in the Downloads list. Keep the kit's thin bar,
  white fill on a 20 % white track, until it is measured.

## 8. Pickers

- **Open.** No avatar, colour or theme picker frames were reached in this
  session.

## 9. Accent colours

- Measured (S1, S2): the system chrome is **monochrome**: near-white focus
  stroke, white text, dark slate panels (`#16191E`–`#23272A`). No blue
  appeared in either official frame apart from game art.
- Where the console uses blue (switch on, check fill, progress): **open**;
  the kit's blue switch and check stay _assumed_.

## Next measurements (to close the open items)

1. Read the other S2-post images (51469696766, 51470639480, 51468939727,
   51469696561, 51470640095, 51469952393) once Flickr stops returning 429:
   they show Control Center customization, Game Base and the Game Library.
2. Step through `7TBPrYJDoDE` (the official 11-minute UX video) in the
   built-in browser, with screenshots at the moments for the hub, the
   "…" menu, a toast, Downloads and a card opening, to time the entrances.

## Implementation rules

1. Game hub = full-screen page over the game's full-bleed art; not a panel.
2. "…" / Options = a small popup list anchored to the button or tile it came
   from; Circle closes it and focus returns to that button.
3. A Control Center card that opens = a solid dark card, **522 × 540 px**,
   centred horizontally on its icon, bottom edge ~70 px above the icon row,
   background a vertical gradient `#16191E` → `#23272A`, **no backdrop blur**,
   rounded corners.
4. Focus = **2 px near-white stroke, ~2 px outside the item**, no outer glow;
   its brightness varies along the stroke (the travelling shine), with a dim
   edge as low as ~55 % luminance.
5. The focused card in a horizontal strip is larger than its neighbours;
   keep about **8 px** between the focus stroke and the next item.
6. Contextual action hints (glyph + verb) sit **under the focused item only**.
7. Show activity or progress state as a large percentage plus a small
   outlined status tag; reserve bars for downloads and installs.
8. Chrome stays monochrome (white, greys, dark slate); use blue only where
   the kit already marks it _assumed_ until footage shows otherwise.
9. Deeper settings levels replace the page (fade out, then a staggered fade
   in); the previous level is not kept visible and nothing slides sideways.
10. Toasts: top right, dark card, icon left, a PS-glyph "press to open" hint;
    offer Display Time and Do Not Disturb settings; the notification list
    shows the newest first, with Delete and Delete All.
