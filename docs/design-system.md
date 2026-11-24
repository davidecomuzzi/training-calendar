# Design system

## Direction
Quiet, paper-like neutrals (warm stone greys) so the six activity colours carry all the meaning. System font, tabular numbers, generous rounding, no decoration. Light and dark modes follow the system.

## Activity colours
Derived from the Okabe-Ito colour-blind-safe set (vermillion, blue, reddish purple).

| Activity | Light | Dark | Text on it |
|---|---|---|---|
| Strength | vermillion 700 `#b04600` | vermillion 300 `#ff9a5c` | white / near-black |
| Endurance | blue 700 `#0a66a3` | blue 300 `#6cb8f2` | white / near-black |
| Conditioning | ochre 700 `#8a5a00` | ochre 300 `#eab54d` | white / near-black |
| Outdoor climbing | green 700 `#2f7a3d` | green 300 `#7cc98a` | white / near-black |
| Indoor climbing | orchid 700 `#9a3a74` | orchid 300 `#e596c8` | white / near-black |
| Indoor bouldering | violet 700 `#5a49c0` | violet 300 `#ab9df2` | white / near-black |

Light mode uses deep fills with white numbers; dark mode uses light fills with near-black numbers. Both pass 4.5:1 for the numbers and 3:1 against the page. Run `npm run contrast` after any change.

Colour is never the only signal: every day button has an accessible name listing its activities, and the drawer names the type in text.

## Tokens
Source of truth `design/tokens.json`, generated to `src/styles/tokens.css` by `npm run tokens`. Components use semantic tokens only (`--color-cell`, `--color-strength`, `--space-4`, ...).

## Components
- **Day cell**: states empty, active (single or split fill), today (2px inset ring in text colour; a page-coloured gap is added only on filled days), hover (darker shade only), pressed, focus-visible (outer ring).
- **Year grid**: one column per quarter; each month is its own block of Monday-first week rows (days of neighbouring months left blank), with space between months. Every month is a card (`month-card` background, a step lighter than the page so it stays quiet, `radius-lg`, `space-2` padding) of fixed height (6 week rows), so months line up in rows across the columns (Jan/Apr/Jul/Oct, Feb/May/Aug/Nov, Mar/Jun/Sep/Dec) and every gap between cards is the same `space-4`, even when a month needs only 5 rows. A narrow 1rem first column holds the month name written vertically (bottom to top, starting at the top of the card), which freed about 20px per column for bigger squares; while selecting, it picks the whole month. No week numbers (the day drawer shows the ISO week). A week that spans two months appears in both blocks. Every empty day uses the same soft grey (`cell`). (4-week blocks were tried on 2026-11-24 and reverted in favour of months.) Keyboard: roving tab stop; arrow keys move by day or week, Home/End to week edges.
- **Planned bar**: a planned, not done day gets a 3px rounded bar (`plan-bar`) in the activity colour along the bottom of the cell, inset by 18% of the cell; several planned types split the bar into segments. On a day that is also done (solid fill) the bar gets a 1.5px page-coloured outline (`plan-bar-outline`) so it stands apart. The plan swatch in the day panel is a grey square with the bar, solid once done. Bar contrast is checked against the cell grey. (Outline ring and diagonal stripes were tried first and dropped on 2026-11-24.)
- **Plan training cycle dialog**: centred `<dialog>`; name, start date, pattern length (1 to 8 weeks), repeats; week tabs (arrow keys) with "Copy week N"; per weekday activity toggles with short labels (Str, End, Cond, Out, In, Bould; full name as accessible name and tooltip) (`aria-pressed`, outlined, filled when on), a note, and an exercise list (library exercises for the activities switched on; switching an activity off drops its exercises); live summary of date range and session count; "Replace existing plans in these dates" (default on, never touches logs).
- **Stat card**: swatch, label, count.
- **Exercise list** (`ExerciseList.svelte`, prop-driven, used on sessions, plans and cycle pattern days): rows of name, sets × reps, kg (compact inputs, no spinners, right-aligned tabular figures; kg is a decimal text field so both comma and dot work, flagged with `aria-invalid` and a danger border when not a number) and a remove button; "+ Add exercise" dashed select lists the library for that activity. Shown on session cards and plans only when the activity has library exercises.
- **Last values**: muted line under each exercise row ("Last: sets × reps · kg"), linked to the inputs with `aria-describedby`.
- **Exercise library dialog**: centred `<dialog>`, one group per activity with name and default sets, reps, kg per exercise.
- **Picked day**: same as the day shown in the panel, a dark ring on the darker `cell-hover` shade (no badge). Buttons expose `aria-pressed` while selecting; cursor becomes `cell`. Month names turn into underlined buttons that pick the whole month.
- **Selection bar**: fixed bottom-centre panel while selecting: count of days and planned sessions, Delete planned (danger text), Clear, Done. Esc leaves selection mode.
- **Undo toast**: dark (primary) pill with Undo and dismiss, shown 10 s after a bulk delete or a moved plan, stacked above the selection bar.
- **Primary button**: `.btn-primary` (primary, hover, pressed tokens).
- **Day panel** (`DayPanel.svelte`): always-visible right column (`size-panel`, 20 to 26rem, 26vw) beside the year view; shows the clicked day (today on load); pick another day in the year view. Two mirrored sections, each in the same order: section title ("Planning" / "Logging"), then its add block ("+ Plan a session" / "+ Log a session": a page-grey tray with one button per activity, two per row, outline markers for plan, solid for log), then the cards with no list title. Planning holds only draft plans. Confirming a plan moves its card to Logging, where it waits ("Planned" or "Missed", with "Log session" on today and past days); starting its log replaces it with the draft log card, and the confirmed log stays in its place. Editing a confirmed plan sends it back to Planning. Logging also shows on future days when they hold confirmed plans (without its add block). Past days hide Planning when nothing was planned and never show the Plan block; future days show Logging only for confirmed plans, without its add block or Log session. The year view narrows to make room, and the day shown in the panel gets the same ring as today on the darker `cell-hover` shade.
- **Session card** (`SessionCard.svelte`): shared by plans and logs. Header: marker (`.marker` in `global.css`: grey square with the activity bar = planned, solid = done), activity name, status, optional cycle name, Edit (confirmed cards) and remove/discard. Draft cards have a dashed border and editable exercises (and notes for logs) with a full-width primary button: "Confirm plan" or "Confirm log". Confirmed cards are read-only: exercise lines "Name … 4 × 5 · 19 kg" and notes text; a confirmed, open plan on a loggable day has the primary "Log session", flanked by move buttons named for the target weekday ("‹ Mon" on the left, "Wed ›" on the right), each shown only when that day can still be planned; on future days (no primary) the two share the row. Statuses: none for drafts (the dashed border and Confirm button say it); Planned / Missed for confirmed plans; Logged / Logged from plan for logs.
- **Buttons**: `.btn`, `.icon-btn`, `.text-btn` in `src/styles/global.css`, with hover, pressed, focus-visible and disabled states.
