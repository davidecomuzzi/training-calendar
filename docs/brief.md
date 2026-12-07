# Brief

## Goal
A personal web dashboard to log training and climbing sessions and see the whole year at a glance.

## User
One person (the owner), on a desktop browser. No accounts, no sharing.

## Top tasks
1. See the year: which days were finger training, conditioning, climbing or bouldering days.
2. Click a day to add or edit what was done (activity type and details: exercises, or routes outdoors). No free-text notes (removed 2026-12-06).
3. Spot gaps and streaks quickly.

## Scope of version 1 (built feature by feature)
- Year overview in one viewport, days organised in Monday-first ISO weeks.
- Day colour shows the activity. Training: Finger training (Strength, Endurance), Conditioning (Strength, Endurance). Climbing: Climbing (Indoor, Outdoor), Bouldering (Indoor, Outdoor). Assessment (tests): Fingers (Strength, Endurance), Conditioning (Strength); an assessment uses the exercises of the activity it tests (a finger strength assessment uses the finger strength lifts: Half crimp lift, Talon grip lift, Roller lift); a finger strength assessment records only the load in kg per lift (one set of one rep), with the last assessed value shown; confirming it sets each tested lift's library weight to 80% of the load, rounded up to a whole kg (unless a later assessment of that lift exists), with Undo in the toast; an assessment uses the colour of the matching training . No totals on the main page; the header holds only the year and the Exercise library / Assessments / Plan training cycle buttons. Several sessions on one day show a split colour.
- Day panel, always visible beside the year view: list of sessions, each with type and details.
- Data kept in the browser (localStorage).

## Planning (added 2026-11-24)
- Plan a training cycle: first a start date and a duration in weeks, then a focus (finger Strength or Endurance); only then one week appears as a table of days by Finger training and Conditioning, each cell with its own exercises, picked from the library without editing sets, reps or kg (they come from the last logged values, else library defaults, and can be changed per day afterwards). The week repeats for every week and is written into the calendar as planned sessions.
- Edit any single day's plan in the day panel; mark a plan Done to log it in one click.
- Planned days show a bar in the activity colour along the bottom of the cell; past plans not done read as missed.

## Exercise library (added 2026-11-24)
- A library of exercises per activity, starting with strength: half crimp lift, talon grip lift, roller lift.
- Each library exercise has default sets, reps and weight (kg).
- The library is organised by category: Finger training (Strength, Endurance) and Conditioning (Strength: pull-ups, biceps curls; Endurance: wrist twists). Each exercise appears once, under the activity it trains; conditioning was three activities (pull-ups, biceps curls, wrist twists) until 2026-11-25. Climbing and bouldering have no library and no exercise list (added 2026-11-25).
- The Assessments button in the header shows logged assessment results, by category and activity: Fingers (Strength, Endurance) and Conditioning (Strength), newest first, each with its date (which opens the day) and values. Assessments have no library of their own; they use the exercises of the activity they test, with their own history of last values (added 2026-11-25).
- Add exercises to a logged session or a day's plan; defaults fill in and can be changed for that day. Done copies planned exercises into the log.
- Each planned day of a cycle gets its own copy of that weekday's exercises.

## Progression from the last session (added 2026-11-24)
- Planning a session on a day (the Plan buttons in the day panel, one per activity) copies the exercises, sets, reps and kg of the most recent logged session of that type before that day.
- Adding a single exercise to a plan, a log or a cycle pattern starts from the last logged values of that exercise (library defaults if never logged).
- Every exercise row shows its last logged values ("Last: 4 × 5 · 18.5 kg") so the next step is easy to set.
- Finger strength training is the exception for weight: plans, single adds and cycle exercises take 80% of the load reached in the latest finger strength assessment of that lift before the day, rounded up to a whole kg, when that assessment is newer than the last session with the lift; sets and reps still come from the last session (added 2026-11-25).
- Planning strength training (finger or conditioning) prefills each weight 1 kg above the last weight used, and the plan shows the step in green ("+1 kg") under the kg field; it follows the field if changed and hides when the weight is not above the last one. Logs and cycles keep the last weight (added 2026-11-25).

## Multi-day selection (added 2026-11-24)
- Selection mode, started with Cmd/Ctrl-click or Shift-click on a day (on a phone: a long press on a day, or Select days in More; then tap days, long-press for a range; added 2026-12-07): the day the user opened in the panel is picked too (Shift-click makes a range from it), but not today when it is only shown on start (changed 2026-11-25); then click to pick days, Shift-click for a range (picking a whole month by its name was removed 2026-11-25).
- While days are picked, the side panel becomes a bulk panel: "Planning on N days" (picked days from tomorrow) then "Logging on N days" (picked days up to today), each with Training, Climbing and Assessment tabs over the activity categories. Logging an activity adds it to every eligible day at once (confirmed, no details). Planning an activity with library exercises opens a draft in the add box, prefilled from the last logged session of that type (strength 1 kg up), to choose and adjust exercises; "Plan on N days" then plans it, confirmed, on every eligible day, with strength weights 1 kg heavier on each later day (33.5, 34.5, 35.5 kg) (changed 2026-11-25); climbing and bouldering are planned at once. Days that already have the activity are skipped, and Undo shows in the toast.
- Delete all planned sessions on the picked days in one step (logged sessions and unconfirmed drafts stay), with Undo.

## Plan, confirm, log, confirm (added 2026-11-24)
1. Plan a session: pick an activity and its details open in the same box (back arrow to choose again, which drops the draft); a draft plan, prefilled from the last session of that type; edit the exercises.
2. Confirm plan: it becomes Planned, read-only, and shows in the year view. It stays in the Planning section until its day comes; from that day on it sits in the Logging section, waiting to be logged (changed 2026-11-25).
3. Log session (on today or a past day): planned sessions, e.g. from the training cycle, come first in Logging, then the day's other logs, then "Log another session", folded while the day has cards, which opens the Training, Climbing and Assessment tabs (changed 2026-12-07); a draft log prefilled from the plan; adjust it to what was actually done.
   Or move it: "‹ Mon" and "Wed ›" move a confirmed plan, with its exercises, one day earlier or later (Undo in the toast). Each is offered only when its target day is tomorrow or later, so today's plan can only move ahead and a plan can't be moved onto today or into the past.
4. Confirm log: it becomes Logged, read-only, and the day turns solid in the year view.
Any confirmed card can be reopened with Edit (it leaves the year view until confirmed again). Logging without a plan follows the same draft then confirm steps. Cycles add confirmed plans directly.

## Date rules (added 2026-11-24)
- Sessions can be logged (Log session, or Done on a plan) only on today or past days.
- Training can be planned from the day panel (Plan buttons) only from tomorrow on; today is for logging only. A cycle (Plan training cycle) may start on any date, past ones included, for a block already under way; its past days show as missed plans until logged. Past plans stay visible as missed and can still be deleted.

## Outdoor routes (added 2026-12-06)
- An outdoor climbing log names the crag and the routes climbed, found by typing part of the route, sector or crag name (added 2026-12-06), or browsed (crag, then sector when it has several, then route), picked from the owner's route list (the Routes tab of the guidebook spreadsheet *Friuli e Terre di Confine*, exported as CSV and imported in the Library dialog). Each climb keeps route name, grade and sector. A new outdoor log starts at the crag of the last one. A day has one outdoor climbing session: logging again (or logging a plan) adds to it, possibly at another crag, and each route keeps its crag (added 2026-12-06).
- Each climb records how it went: Onsight, Redpoint (optionally in how many tries), or Try with how many tries (added 2026-12-06).
- The list stays in the browser and in backups; it is never part of the app (see `docs/decisions/003-route-list.md`).

## Out of scope for now
Durations, intensity, charts, sync between devices, accounts, a backend. Location only as the crag of outdoor climbing logs.

## Success
Logging a session takes under 10 seconds, and the year view reads at a glance without scrolling on a laptop screen.
