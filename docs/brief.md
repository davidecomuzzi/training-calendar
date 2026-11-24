# Brief

## Goal
A personal web dashboard to log training and climbing sessions and see the whole year at a glance.

## User
One person (the owner), on a desktop browser. No accounts, no sharing.

## Top tasks
1. See the year: which days were strength, endurance, conditioning or climbing days.
2. Click a day to add or edit what was done (activity type and notes).
3. Spot gaps and streaks quickly.

## Scope of version 1 (built feature by feature)
- Year overview in one viewport, days organised in Monday-first ISO weeks.
- Day colour shows the activity: Strength, Endurance, Conditioning, Outdoor climbing, Indoor climbing, Indoor bouldering. Several sessions on one day show a split colour.
- Day panel, always visible beside the year view: list of sessions, each with type and notes.
- Data kept in the browser (localStorage).

## Planning (added 2026-11-24)
- Plan a training cycle: a 1 to 8 week pattern (activities and a short note per weekday), a start date and a number of repeats. It writes planned sessions into the calendar.
- Edit any single day's plan in the day panel; mark a plan Done to log it in one click.
- Planned days show a bar in the activity colour along the bottom of the cell; past plans not done read as missed.

## Exercise library (added 2026-11-24)
- A library of exercises per activity, starting with strength: half crimp lift, talon grip lift, roller lift.
- Each library exercise has default sets, reps and weight (kg).
- Add exercises to a logged session or a day's plan; defaults fill in and can be changed for that day. Done copies planned exercises into the log.
- Cycle patterns can include exercises per weekday; each planned day gets its own copy.

## Progression from the last session (added 2026-11-24)
- Planning a session on a day (the Plan buttons in the day panel, one per activity) copies the exercises, sets, reps and kg of the most recent logged session of that type before that day.
- Adding a single exercise to a plan, a log or a cycle pattern starts from the last logged values of that exercise (library defaults if never logged).
- Every exercise row shows its last logged values ("Last: 4 × 5 · 18.5 kg") so the next step is easy to set.

## Multi-day selection (added 2026-11-24)
- Selection mode, started with Cmd/Ctrl-click or Shift-click on a day: click to pick days, Shift-click for a range, a month name for the whole month.
- Delete all planned sessions on the picked days in one step (logged sessions stay), with Undo.

## Plan, confirm, log, confirm (added 2026-11-24)
1. Plan a session: a draft plan, prefilled from the last session of that type; edit the exercises.
2. Confirm plan: it becomes Planned, read-only, moves from the Planning section to the Logging section, and shows in the year view.
3. Log session (on today or a past day): a draft log prefilled from the plan; adjust it to what was actually done and add notes.
   Or move it: "‹ Mon" and "Wed ›" move a confirmed plan, with its exercises, one day earlier or later (Undo in the toast). Each is offered only when its target day is today or later, so today's plan can only move ahead and yesterday's missed plan can move to today.
4. Confirm log: it becomes Logged, read-only, and the day turns solid in the year view.
Any confirmed card can be reopened with Edit (it leaves the year view until confirmed again). Logging without a plan follows the same draft then confirm steps. Cycles add confirmed plans directly.

## Date rules (added 2026-11-24)
- Sessions can be logged (Log session, or Done on a plan) only on today or past days.
- Training can be planned from the day panel (Plan buttons) only for today or future days. A cycle (Plan training cycle) may start on any date, past ones included, for a block already under way; its past days show as missed plans until logged. Past plans stay visible as missed and can still be deleted.

## Out of scope for now
Durations, intensity, location, charts, sync between devices, accounts, a backend.

## Success
Logging a session takes under 10 seconds, and the year view reads at a glance without scrolling on a laptop screen.
