# Mobile design (plan, 2026-12-07)

Status: all six phases built (2026-12-07); Dropbox sign-in from the installed app still to check on the iPhone. Reference device: **iPhone 16** (393 × 852 pt, 3× screen, Dynamic Island). Must also work from 360 pt (small Android, iPhone SE at 375) to 440 pt (Pro Max). Reasons in `docs/decisions/005-mobile-layout.md`.

## What happens today on an iPhone 16

Measured in the preview at 393 × 852:

- **The page is 561 px wide.** The header's button row (year, arrows, Exercise library, Assessments, Backup, Plan training cycle) doesn't wrap, so Safari zooms the whole page out and the year grid's right edge is cut off.
- **The day panel starts 4,330 px down**, under all twelve months. Logging a session means scrolling past the whole year, every time.
- **Inputs are 13 px.** iOS Safari zooms the page in when a field under 16 px gets focus, and every sets / reps / kg field does.
- **Controls are 36 px (and 28 px for small ones)**, below the 44 pt touch target Apple recommends.
- **Hover styles stick** after a tap on iOS, and nothing needs hover to work, but the day cell stays "hovered" grey.
- **Multi-day selection needs Cmd/Ctrl or Shift**, which a phone doesn't have.
- **No safe areas.** `viewport-fit=cover` isn't set, so the Dynamic Island and the home indicator are handled by Safari's letterboxing rather than by the layout.
- **Storage risk:** Safari wipes `localStorage` for a site that hasn't been opened in 7 days, unless the site has been added to the Home Screen. On a phone, "data stays in the browser" isn't safe without Home Screen install or Dropbox sync.

## Principles

1. **Logging is the phone's main job.** The brief's success test ("logging takes under 10 seconds") matters most at the gym or the crag. The phone opens on **today, ready to log**.
2. **The year still reads at a glance**, without scrolling, as its own view.
3. **Same components, same rules.** Plans and logs stay two faces of one card; DayPanel, SessionCard, ExerciseList, GroupNav and ClimbList are reused, not forked. The phone layout is CSS plus one new view component (the month), not a second app.
4. **Native first**, as now: `<dialog>` for sheets, `<button>`, native selects (they open the iOS picker wheel), `inputmode` for the right keyboard.
5. **Layout by width, sizes by pointer.** Width decides the arrangement (phone below `sm` 36rem). `pointer: coarse` decides touch sizes, so an iPad or a touch laptop also gets 44 pt targets without the phone layout.

## Layout on iPhone 16 (portrait)

Two views, switched in the top bar: **Month** (default) and **Year**.

### Month view (home)

```
┌───────────────────────────────┐  ← safe area top (59 pt, Dynamic Island)
│ ‹  December 2026  ›   Year ⋯  │  top bar, sticky, 52 pt
├───────────────────────────────┤
│  M   T   W   T   F   S   S    │  weekday initials (caption)
│ ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐  │
│ │ 1││ 2││ 3││ 4││ 5││ 6││ 7│  │  7 × 48 pt cells, 4 pt gaps
│ └──┘└──┘└──┘└──┘└──┘└──┘└──┘  │  (same cell styles as the year grid:
│  …   4 to 6 week rows …       │   fill = done, bar = planned,
│                               │   ring = today / shown day)
├───────────────────────────────┤
│ Monday · Week 50              │  day header: becomes sticky under the
│ 7 December 2026      ‹  ›     │  top bar once the month scrolls away
├───────────────────────────────┤
│ LOGGING                       │
│ [Training][Climbing][Assess.] │  DayPanel, unchanged structure:
│ Finger training               │  sections, cards, add box, drafts
│ ■ Strength                 >  │
│ ■ Endurance                >  │
│ …                             │
└───────────────────────────────┘  ← safe area bottom (34 pt)
```

- **Cells**: (393 − 2 × 16 padding − 6 × 4 gaps) / 7 ≈ **48 pt**, so day numbers stay at the existing 34 % of the cell (16 pt) and every cell is a full touch target. Only the month's real weeks show (4 to 6 rows), no blank 6th row. Neighbouring months' days stay blank, as on desktop.
- **Month and day in one scroll**: the month grid sits on top, the selected day's panel below it, one page scroll. Tapping a day shows it below (no navigation, no animation), like clicking a day on desktop. The day panel has no header of its own (removed 2026-12-08, after a sticky header with the date, Today and ‹ › to step days): the ringed cell in the grid says which day it is. Sticky headers: the top bar sticks only over the month (or year): it sits with the grid in `.phone-top`, so when the day panel reaches the top it pushes the bar away, and each section's head ("Logging" or "Planning", or Back and a draft's category) sticks to the top of the screen while its section scrolls, with the Training / Climbing / Assessment tabs (`.tab-bar` in `GroupNav`) stuck under it (`.panel.compact` in `global.css`; added 2026-12-09). While picking days the bar sticks over the whole page as before (`.phone-top` turns into `display: contents`) and the bulk panel's header sticks under it.
- **Drafts get room**: opening a draft (an activity in the add box, Log session on a plan, Edit) scrolls the draft's top to just under the sticky day header. The keyboard covers the bottom; `scroll-padding` keeps focused fields visible.
- **Month change**: ‹ › in the top bar, plus a horizontal swipe on the grid (pointer events, no library; nothing on reduced motion beyond the instant swap). The title "December 2026" is a button that opens the Year view.
- **Today button**: when the shown day isn't today, a "Today" text button appears in the top bar.
- **Top bar**: ‹ title ›, "Year" (switch view), and **⋯ More** (see below). The year `display` heading becomes `heading` size on the phone; it's a bar title now, not a page title.

### Year view

```
┌───────────────────────────────┐
│ ‹  2026  ›           Month ⋯  │
├───────────────────────────────┤
│  JAN        FEB        MAR    │  3 columns × 4 rows of mini months
│ ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   │  ≈ 14 pt cells, 2 pt gaps,
│ ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   │  no day numbers
│  …                            │
│  OCT        NOV        DEC    │
│ ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   ▪▪▪▪▪▪▪   │
└───────────────────────────────┘
```

- Fits the whole year on one iPhone 16 screen: three months across (≈ 112 pt each), four rows of about 120 pt, under 500 pt in all. This is the brief's "see the year at a glance", on the phone.
- Same meaning as the desktop grid: solid fill = done (diagonal split for several types), planned bar (2 pt here) = planned, today ringed. No numbers: they would fall under the 12 px floor. While selecting days (phase 5) the bulk panel shows only in the month view.
- **Each month is one button** (days are too small to tap), named for screen readers with its summary ("December 2026: 14 days logged, 3 planned"). Tapping it opens the Month view on that month.
- Month labels as `overline`, horizontal above each month (the vertical label is a desktop space saver).

### More menu (⋯)

The header's four buttons move into a small sheet (`<dialog>` from the bottom, full width rows of 44 pt):

- Plan training cycle (primary action, first)
- Exercise library
- Assessments
- Backup, with the sync state after it ("· Synced", "· Choose a copy" in danger colour)

The ⋯ button carries a small danger dot when sync needs attention (conflict or error), with the state in its accessible name ("More, sync problem").

### Dialogs become full-screen sheets

Below `sm`, every dialog (Cycle, Library, Assessments, Backup, More) is a sheet:

- Full width, full height (`100dvh`) for Cycle, Library, Assessments, Backup; content height for More. Slides up from the bottom (`dur-slow`, none on reduced motion).
- Sticky header: title and Close (44 pt). Sticky footer for the primary actions (Apply cycle, Export), padded by the bottom safe area.
- **Cycle dialog**: the one-week table (weekdays down, Finger training and Conditioning across) doesn't fit 393 pt. On the phone each weekday becomes a block: weekday heading, then "Finger training · Strength" with its picks, then "Conditioning" with its picks, stacked. Start date and weeks fields go one per row (already partly done at `sm`).
- **Library**: exercises become rows of name, then sets / reps / kg on a second line.

### Multi-day selection on touch

- **Long-press a day** (500 ms, in Month view) starts selection with that day picked, like iOS Photos; a "Select" text button in the top bar does the same without long-press.
- While selecting: tap toggles a day; the top bar shows "N selected" with Done; swiping to another month keeps the picks.
- The **selection bar** sits above the home indicator: count, Delete planned, and **Plan or log…** which opens the Bulk panel as a full-screen sheet (the same `BulkPanel`). On the phone the bulk panel replaces the day panel below the grid, same as desktop's side panel swap, so the sheet isn't strictly needed; decide once built (see open points).
- Shift-range has no touch equivalent; long-press a second day while selecting picks the range from the last picked day.

### Landscape (852 × 393)

Height is the limit. Below 30rem tall and wider than tall: Month grid on the left (cells sized to the height), day panel on the right, like the desktop split. Year view: 6 × 2 mini months. As a Home Screen app the manifest asks for portrait, so landscape matters only in Safari.

## Touch and iOS details

| Topic | Rule |
| --- | --- |
| Touch targets | Under `pointer: coarse`: `size-control` 2.25 → 2.75rem (44 pt), `size-control-sm` 1.75 → 2.25rem, number fields at least 2.75rem tall. Icon buttons keep their visual size but get a 44 pt hit area. |
| Field text | Inputs and selects at 16 px on touch, so iOS never zooms on focus. New role `field` (body-sm on desktop, 1rem/1.3 on coarse pointers). |
| Keyboard and jumps | Nothing opens the on-screen keyboard by itself: `focusTo` (`src/lib/focus.ts`) skips text fields on touch-only screens and focuses other elements without scrolling. The month grid is always six rows high and the top bar's month title has a fixed width (`size-bar-title`), so "Logging", the arrows and the panel stay in place while browsing (2026-12-08). The day panel is at least a full screen tall below the top bar (`100lvh` minus `--sticky-top`) and has no scroll anchoring, so a shorter tab, day or draft never pulls the page back and "Logging" stays at the height the user scrolled it to. |
| Double tap | `touch-action: manipulation` on `html`: no double-tap zoom (quick taps on days and steppers zoomed the page), pinch zoom kept for accessibility. No `user-scalable=no`. |
| Focus | No focus rings on touch-only screens (`hover: none` and `pointer: coarse`, end of `global.css`): outlines go and fields keep their normal border. Mouse and keyboard keep them. |
| Keyboards | `inputmode="numeric"` for sets, reps, tries, weeks; `inputmode="decimal"` for kg and RPE (comma or dot already parse); `enterkeyhint="next"` within an exercise, `"done"` on the last field; `type="search"` on Find a route. Replace the remaining `type="number"` fields (ExerciseList, CycleDialog weeks) with text + `inputmode`, as kg already is, to avoid the iOS spinner quirks. |
| Hover | All `:hover` styles inside `@media (hover: hover)`, so taps don't leave cells grey. Pressed (`:active`) stays for touch; `-webkit-tap-highlight-color: transparent` since our own pressed state replaces it. |
| Safe areas | `viewport-fit=cover` in the viewport meta. Top bar padded by `env(safe-area-inset-top)`, page sides by `env(safe-area-inset-left/right)` (landscape), selection bar, toast and sheet footers by `env(safe-area-inset-bottom)`. |
| Viewport units | `dvh` for sheets (follows Safari's moving toolbars), `svh` where a height must not jump. |
| Scrolling | `overscroll-behavior: contain` on sheets so the page behind doesn't scroll. No custom scroll containers on the main page: one page scroll keeps Safari's toolbar collapse and tap-status-bar-to-top working. |
| Toast | Full width minus 16 pt margins, above the selection bar and the home indicator. |
| Long-press | `-webkit-touch-callout: none` and `user-select: none` on day cells, so long-press doesn't open the iOS callout. |

## Home Screen app

- `public/manifest.webmanifest`: name "Training log", `display: standalone`, `orientation: portrait`, `start_url` and `scope` set to `./` (relative, so it also works locally), background and theme colours from the `bg` tokens.
- `apple-touch-icon` 180 × 180 PNG (from `favicon.svg`), `theme-color` meta for light and dark, `apple-mobile-web-app-status-bar-style: default` (content under the status bar is handled by the safe area).
- `navigator.storage.persist()` on start.
- **Storage is separate**: a Home Screen app on iOS has its own storage, apart from Safari. Data logged in Safari doesn't show in the installed app. The Backup dialog should say so, and Dropbox sync bridges it.
- **Dropbox sign-in from the installed app** must be tested on a real iPhone: the OAuth redirect can come back in Safari instead of the app, which would sign in Safari's copy. If it does, sign-in from standalone needs a different return path (open question).
- **Offline at the crag**: a small hand-written service worker (no plugin) that caches the built app shell, so the app opens without signal. Logs save to `localStorage` and sync when online, as now. Optional phase; it's the one part that adds moving pieces.

## Tokens to add or change

All in `design/tokens.json`, generated as now; `build-tokens.mjs` gains a `coarse` override block emitted under `@media (pointer: coarse)`.

- `size-cell-month` (3rem, the month view cell, capped), `size-cell-mini` (0.875rem, the year view cell)
- `size-topbar` (3.25rem), `size-sheet-handle` if a grabber is shown
- `size-plan-bar-mini` (2px)
- Coarse overrides: `size-control`, `size-control-sm`, `size-num-input*`, `size-switch-*` (switch at least 44 pt hit area)
- Role `field` (see above); `title` stays for sheet titles
- No new colours.

## Components

| Component | Change |
| --- | --- |
| `App.svelte` | Phone shell: top bar, view state (`month` / `year`), shown month, More sheet. Desktop markup unchanged above `sm`. |
| `MonthGrid.svelte` (new) | One month, 7 columns, reusing the cell styles (move `.day` and its states from `YearGrid` to `global.css` so both use them), swipe, long-press, same keyboard model. |
| `YearGrid.svelte` | Phone variant: 3 × 4 mini months as buttons, no numbers. |
| `DayPanel.svelte` | No border or fixed height on the phone; sticky day header with ‹ ›; scroll a new draft into view. |
| `BulkPanel.svelte`, `SelectionBar.svelte` | Touch selection; bar above the home indicator. |
| `MoreSheet.svelte` (new) | The four header actions and sync state. |
| Dialogs | Shared sheet styles in `global.css` (`dialog.sheet`); Cycle week table stacked per day; Library rows on two lines. |
| `ExerciseList`, `ClimbList`, `RouteSearch` | Field sizes from coarse tokens, `inputmode` / `enterkeyhint`, 16 px text. Exercise boxes already stack well at 361 pt. |
| `global.css` | `@media (hover: hover)` around hovers, tap highlight, safe-area paddings, sheet styles. |
| `index.html` | `viewport-fit=cover`, manifest, icons, theme colours. |

## Phases

Each phase ships on its own and leaves desktop unchanged.

1. **Foundation** (built 2026-12-07): viewport meta and safe areas, no horizontal overflow at 360 to 440 pt, coarse-pointer sizes, 16 px fields, `inputmode`, hover media query. After this, today's stacked layout is already usable on the phone, only long. As built: `size-control-sm` grows to 2.5rem (40 pt), not 44, so exercise rows still fit at 360 pt; count fields keep `type="number"` with `inputmode="numeric"` (iOS shows the number pad and the parsers already ignore bad input); no `enterkeyhint`, since the number pads have no return key; the library's two-line rows came forward from phase 4, because the bigger fields squeezed the names out.
2. **Month view and day panel** (built 2026-12-07): top bar, MonthGrid, day below with sticky header, More sheet. The phone opens on today. As built: **Today** sits in the day header beside the day arrows (it fits there, and the top bar stays ‹ month › · Year · ⋯ at 360 pt); the top bar's "Year" / "Month" text button switches views (the title is a plain heading); on the phone the day's date uses the `heading` role so the sticky header stays one line (72 pt; the header was removed on 2026-12-08); a new draft scrolls up under the top bar with its Back row, focus in its first field; until phase 3 the Year view is the existing stacked year (tap a day to open its month); multi-day selection still needs a keyboard (phase 5), and while selecting the bulk panel takes the day panel's place under the grid. The phone layout is chosen in `App.svelte` with `MediaQuery('max-width: 36rem')`, the same breakpoint as the CSS.
3. **Year view** (built 2026-12-07): mini months, month → Month view. As built (`MiniYear.svelte`): cells from 11 pt (360) to 13 pt (iPhone 16) and 15 pt (430), up to `size-cell-mini`, 2 pt gaps; the year ends about 590 pt down on an iPhone 16. Month cards use `month-card` with hover, pressed and focus states; the month of the day shown in the month view gets the shown-day ring. Each month's name says "December 2026: 2 days logged, 5 days planned, 1 day missed" (`monthSummary` in `cells.ts`). Opening a month keeps the shown day if it is in that month, else today, else the 1st.
4. **Sheets** (built 2026-12-07): dialogs full screen, Cycle stacked per day, Library two-line rows. As built: one shared rule set in `global.css` for dialogs with the `page-sheet` class (Cycle, Library, Assessments, Backup): full width and `100dvh`, square corners, padded by every safe area, a hairline under the header; each dialog's own frame keeps the header and footer still while the body scrolls. They keep their existing small rise-and-fade entrance rather than a full slide-up. Backup has no footer, so Export stays in its section. Cycle: the week table becomes one bordered block per weekday with the column name inside each cell; Cancel and Add to calendar share the footer's full width. Library: each exercise in its own raised box, the name on the first line and "3 × 5 [ ] kg" with remove on the second (inline units replace the column labels).
5. **Touch selection** (built 2026-12-07): long-press / Select, selection bar, bulk panel. As built: a long press (500 ms, touch or pen, cancelled by moving more than 10 px or by the page scrolling) on a day in the month view starts selecting with only that day picked; while selecting, a tap toggles a day and a long press picks the range from the last picked or toggled day. "Select days" is a row in the More sheet (the top bar has no room for a Select button at 360 pt); it opens the month view with nothing picked. While selecting, the top bar hides "Year" and the bulk panel replaces the day panel under the grid (no extra sheet). The selection bar docks full width at the bottom (`size-selection-bar` tall plus the home indicator), hint "tap days, or long-press for a range"; the page leaves room for it and the Undo toast sits above it. Day cells have no iOS callout or text selection.
6. **Home Screen app** (built 2026-12-07): manifest, icons, `storage.persist`, offline shell; Dropbox sign-in still to check on a device. As built: `npm run icons` (`scripts/build-app-icons.mjs`, no dependencies) draws the favicon's four squares on the light page background into `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` (glyph at 66% of the side) and `icon-maskable-512.png` (58%, inside Android's round safe zone), and writes the manifest. `index.html` adds the manifest, touch icon, light and dark `theme-color`, `apple-mobile-web-app-title` and the default status bar style. `public/sw.js` (registered in the built app only): page network first with a 4 s fallback to the kept page, `assets/` cache first, other same-origin files network first with the cache as fallback, other origins untouched; cache lookups ignore `Vary`. Checked with `vite preview`: with the server stopped the app reloads complete. The Backup dialog gains "On this device": in the installed app, that its log is apart from Safari's; in a touch browser, that Safari may clear data after 7 days without a visit, with Share › Add to Home Screen.

## How it's checked

- Preview at 393 × 852 (iPhone 16), 375 × 667 (SE), 430 × 932 (Plus / Pro Max) and 852 × 393 landscape: no horizontal scroll, every target ≥ 44 pt, no zoom on focus, safe areas respected (screenshots per phase).
- Keyboard and screen reader names unchanged on desktop; VoiceOver pass on a real iPhone for the month cells, mini months and sheets.
- `npm run check`, `npm test` (new pure helpers, e.g. the month summary text, get tests), `npm run contrast` (mini cells and the 2 px bar against `cell`).
- Real iPhone on the GitHub Pages build for each phase: Safari and Home Screen app, light and dark.

## Open points

- Bulk panel on the phone: built below the grid in place of the day panel (like desktop); revisit as a sheet if it feels hidden.
- Swipe between days in the day panel (not only months): nice, but risks fighting horizontal scrolling in exercise boxes. Left out at first.
- Dropbox OAuth return path in the installed app (see Home Screen app).
