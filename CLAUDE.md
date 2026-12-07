# Training calendar

Personal web dashboard to log and plan training and climbing sessions. Year overview in one viewport (one column per quarter, one block per month, Monday-first weeks), colour per activity, in three groups with categories: Training (Finger training: strength, endurance; Conditioning: strength, endurance), Climbing (Climbing: indoor, outdoor; Bouldering: indoor, outdoor) and Assessment (Fingers: strength, endurance; Conditioning: strength); list in `activities.ts`. Click a day to show it in the side panel, where you log sessions or edit its plan; "Plan training cycle" lays a repeating weekly pattern over the calendar. Single user, no backend; optional sync through the user's own Dropbox. Brief in `docs/brief.md`.

## Stack
- Svelte 5 (runes) + Vite + TypeScript
- Plain CSS with custom properties generated from `design/tokens.json`
- Storage: `localStorage` key `training-calendar.v1` (`{ version: 11, days: { "YYYY-MM-DD": Session[] }, plans: { "YYYY-MM-DD": Plan[] }, library: Exercise[], routes: Route[] }`). Sessions and plans can carry `exercises: ExerciseEntry[]` (sets, reps, weight in kg). An exercise can appear several times in a row as set groups (4 × 4 at 50 kg, then 5 × 5 at 60 kg; same shape, no version change): `groupEntries` gathers them for display, `addSetGroup` adds one after the exercise's last, `lastEntriesBefore` / `entriesForDay` carry every group of the last time into new logs and plans (`lastEntryBefore` / `entryForDay` give the first group, used by assessments and cycles). Finger exercises (training and assessments, `perHand` in `activities.ts`) can be logged or planned per hand: `hands: { left, right }`, each with its own reps and kg (sets shared), while the entry's `reps` and `weight` mirror the weaker hand (`weakerHand` in `exercises.ts`), so code reading one value per entry keeps working. Logged finger exercises take an optional `rpe` (1 to 10, half steps), on each hand when split; plans have none and copies drop it (`copyEntries`). Assessments use the library of the activity they test (`libraryType` in `activities.ts`); finger strength assessment entries are 1 × 1 with only kg entered (`kgOnly`); confirming one sets each tested lift's library weight to 80% of the load, rounded up (`trainingWeight`, `confirmSession` returns the changes for Undo). Older files load as-is (version 3 "climb" becomes `climb-outdoor`); files without a library get the starting library (half crimp, talon grip, roller lift; pull-ups and biceps curls under conditioning strength, wrist twists under conditioning endurance). Version 6 adds the three conditioning exercises to older libraries. Version 7 maps the old pull-ups / biceps curls / wrist twists activities to `cond-strength` / `cond-endurance` (and their assessments to `assess-cond-strength`) via `LEGACY_TYPES`. Version 8 moves assessment library exercises into the tested activity's library and turns version 5 to 7 grip results into 1 × 1 entries of the finger strength lifts (`migrateAssessments` in the store). Version 9 adds the optional `hands` and `rpe` (older files load as they are). Version 10 adds `routes` (the imported route list, empty in older files) and, on outdoor climbing logs (`hasRoutes` in `activities.ts`), `crag` (the crag routes are picked from) and `climbs: ClimbEntry[]` (snapshots of route ID, crag, name, grade, sector, number). Version 11 adds an optional `style` on each climb (`onsight`, `redpoint` or `try`, unset until chosen) and `tries` (1 to 99): always with `try` (starts at 1), optional with `redpoint`, never with `onsight` (`hasTries`, `styleText` in `routes.ts`; `setClimbStyle`, `setClimbTries`); older files load as they are. Outdoor climbing keeps one session per day: logging it again reopens that session (`sessionToJoin`, also in `completePlan`), and confirming folds any other outdoor session of the day into the first (`consolidate`). Changing crag keeps the routes already logged. The route list is imported by the user from a CSV and never committed (`docs/decisions/003-route-list.md`). Backups (Backup button) are JSON files in this same shape: `exportData` writes one, `readBackup` reads any version up to the current one through the same migration as `load()` (`fromSaved`) and refuses newer ones, `replaceData` swaps everything in and returns the old data for Undo.
- Sync (optional, `docs/decisions/004-dropbox-sync.md`): the backup JSON as `/training-calendar.json` in the user's Dropbox app folder. Sign-in is OAuth PKCE from the browser; tokens, the last synced Dropbox revision and a `dirty` flag live in `localStorage` key `training-calendar.sync`. Store actions call the `onChange` hook after saving; `replaceData(data, true)` applies a download without counting as a change. Uploads only replace the revision last seen; when both sides changed the user keeps one copy (`keepThisDevice` / `keepDropbox`). Hidden while `DROPBOX_APP_KEY` is empty.
- Tests: Vitest
- Hosting: GitHub Pages, https://davidecomuzzi.github.io/training-calendar/, deployed by `.github/workflows/deploy.yml` on every push to `main` (check, test, build). Public repo; commits use the GitHub noreply email.

Reasons in `docs/decisions/`. Don't change the stack or add major dependencies without asking and writing a decision record.

## iCloud
The folder is iCloud-synced. `node_modules` must be excluded from iCloud, or Node and Vite hang on evicted files. Before installing into a fresh folder: `mkdir node_modules && xattr -w 'com.apple.fileprovider.ignore#P' 1 node_modules`. Never delete `node_modules` without recreating it this way.

## Commands
- Install: `npm install`
- Dev: `npm run dev`
- Build: `npm run build`
- Type check: `npm run check`
- Test: `npm test`
- Regenerate token CSS: `npm run tokens`
- Regenerate Home Screen icons and manifest: `npm run icons`
- Contrast check: `npm run contrast`

## Structure
- `src/lib/dates.ts`: UTC-based calendar math (ISO weeks, year layout). Tested in `dates.test.ts`.
- `src/lib/activities.ts`: activity types and labels (plain module).
- `src/lib/exercises.ts`: exercise types, entry copy helpers, set groups (`groupEntries`, `groupsText`), per hand helpers (`splitHands`, `joinHands`, `setHand`, `mapWeights`), value text (`valueLines`), sets/reps/kg/RPE parsing (plain module). Tested in `exercises.test.ts`.
- `src/lib/routes.ts`: route list types, CSV parsing (`parseCsv`, `readRoutes` by header name), `cragsOf`, `sectorsAt`, `climbFrom`, search (`fold`, `indexRoutes`, `searchRoutes`: every typed word in name, sector, crag or grade, accents ignored) (plain module). Tested in `routes.test.ts`.
- `src/lib/dropbox.ts`: Dropbox HTTP calls with plain `fetch` (PKCE sign-in, refresh, `fileRev`, `download`, `upload` in update mode, revoke) and `DROPBOX_APP_KEY`.
- `src/lib/sync-rules.ts`: `decide` (upload, download, ask or nothing) from the Dropbox revision, the last synced one and local changes. Tested with the engine in `sync.test.ts` (fake Dropbox).
- `src/lib/sync.svelte.ts`: sync engine and its state (`sync`): `startSync` (finishes sign-in, syncs on open, focus, online), `connect`, `disconnect`, `syncNow`, conflict choices.
- `src/lib/plan.ts`: pure cycle expansion (pattern + start + repeats to planned days). Tested in `plan.test.ts`; store behaviour in `store.test.ts`.
- `src/lib/store.svelte.ts`: all data and every action (sessions and plans); each action saves. Components never touch localStorage.
- `src/components/YearGrid.svelte`: year overview, keyboard navigation.
- `src/components/MonthGrid.svelte`: phone month view (below `sm`, chosen in `App.svelte` with `MediaQuery`): one month of day cells, arrows cross months, horizontal swipe changes month, long press starts a selection or picks a range (`pressDay` in `App.svelte`; "Select days" in More starts one too); the day panel sits below it with a sticky header (Today, day arrows via `onstep`).
- `src/components/MiniYear.svelte`: phone year view: twelve mini months (3 across), each one button named by `monthSummary`, opening that month in the month view.
- Dialogs on phones: the Cycle, Library, Assessments and Backup dialogs have the `page-sheet` class; `global.css` turns them into full-screen sheets below `sm`.
- `src/components/MoreSheet.svelte`: phone bottom sheet with the header actions (Plan training cycle, Exercise library, Assessments, Backup with sync state).
- `src/lib/cells.ts`: day cell fill (`paint`), planned bar (`bar`), accessible name (`dayLabel`) and a month's summary (`monthSummary`), shared by the grids; the `.day-cell` styles live in `global.css`. Tested in `cells.test.ts`.
- `src/components/DayPanel.svelte`: always-visible day detail side panel with mirrored Planned and Logged sections.
- `src/components/SessionCard.svelte`: one card for both a plan and a logged session (marker, status, exercises, routes on outdoor logs). There are no notes in the interface (removed 2026-12-06); `Session.notes` / `Plan.note` stay in the stored data so older notes are kept in backups.
- `src/components/CycleDialog.svelte`: plan-a-cycle dialog (start and weeks, then focus Strength/Endurance, then the one-week table of days by Finger training and Conditioning).
- `src/components/LibraryDialog.svelte`: Exercise library, Training categories then activities, with default sets, reps, kg. Assessments draw from it; climbing and bouldering have none (`exercisesFor` returns none for them). Last section: import the outdoor route list from CSV (`importRoutes`, Undo inline).
- `src/components/RouteSearch.svelte`: "Find a route" field (ARIA combobox with a listbox of up to 30 results, arrow keys, Enter, Escape), first in `ClimbList`; picking logs the route and moves the log to its crag (`addClimb` sets `crag`).
- `src/components/ClimbList.svelte`: route search, then crag, sector (only when the crag has several) and route pickers (native selects; the sector choice is local UI state) and the added climbs, on draft outdoor climbing logs (`setCrag`, `addClimb`, `removeClimb`; a new draft starts at `lastCrag`). Each climb box has Onsight / Redpoint / Try pill radios and, for Try and Redpoint, a tries count (blank allowed on a redpoint).
- `src/components/AssessmentsDialog.svelte`: Assessments button: logged assessment results by category and activity, newest first (`resultsFor`); a date opens that day.
- `src/components/BackupDialog.svelte`: Backup button (shows the sync state while connected): Dropbox sync (connect, status, Sync now, disconnect, choose a copy on conflict), export everything to a JSON file, or restore from one after a confirmation (replaces all data; Undo in the toast).
- `src/components/SelectionBar.svelte`: multi-day selection actions (selection state lives in `App.svelte`).
- `src/components/BulkPanel.svelte`: side panel while days are picked: plan or log one activity on all of them (`bulkPlan` / `bulkLog`, undo with `removeAdded`). Planning an activity with library exercises first opens a draft on the first picked day in the add box to choose exercises; "Plan on N days" confirms it and copies them to the rest, strength weights 1 kg heavier per later day (`firstStep` in `bulkPlan`). Selection mode only picks the open day when the user opened it (not today on start). Bulk delete and the planned count skip drafts.
- `src/components/ActivityPicker.svelte`: one group's category buttons (Training, Climbing or Assessment), shared by both panels, shown inside `GroupNav`. Shared side panel styles (`.panel`, sections, add box) are in `src/styles/global.css`.
- `src/components/GroupNav.svelte`: the add box (no background) with Training, Climbing and Assessment as three tabs (Training selected at first, ARIA tabs with arrow keys) over the selected group's categories; a draft replaces the tabs with Back and the group name (the parent keeps the selected tab per section and renders the inside: `ActivityPicker` or the draft). Used by both panels.
- `src/components/ExerciseList.svelte`: sets × reps × kg editor used on logged sessions and plans (kg only for finger strength assessments). Finger exercises get the stacked layout: name row with a "Per hand" switch, then one value row or L / R rows with inline units (× , kg, RPE on logs), each exercise in its own box. "+ Add sets" (`onaddgroup`) adds a set group; several groups get "Set group N" heading rows with their own remove.
- `design/tokens.json` to `src/styles/tokens.css` via `scripts/build-tokens.mjs`.
- Home Screen app (`docs/decisions/005-mobile-layout.md`): `scripts/build-app-icons.mjs` writes `public/icons/*.png` and `public/manifest.webmanifest` from `favicon.svg` and the `bg` tokens. `public/sw.js` is the offline app shell (registered in `main.ts` in the built app only; page network first, `assets/` cache first, other origins untouched); bump its cache name when its rules change. `main.ts` also calls `navigator.storage.persist()`. The Backup dialog's "On this device" note explains the installed app's separate storage. Test it with `npm run build` and the `training-calendar-build` preview (`vite preview`, port 5190).

## Design rules
- Design tokens only. No raw hex colours, spacing, font sizes or shadows in components. Missing value: propose a new token.
- Text by role only: `font: var(--font-<role>)` (display, title, heading, subheading, body, body-sm, label, caption, overline), first in the rule; no hand-combined font sizes and weights. Table in `docs/design-system.md`.
- Components use semantic tokens, never primitives.
- Plans and sessions have a `draft` flag: drafts are editable, dashed in the panel, and ignored by the year view and the "last session" prefill. `confirmPlan` / `confirmSession` clear it; `editPlan` / `editSession` set it again. `completePlan` starts a draft log from a plan. New drafts from the add box (and Log session) open inside that box in the panel (`composing` in `DayPanel.svelte`) until confirmed or dropped with Back. `shiftPlan` moves a confirmed plan a day earlier or later (`movePlan` undoes it); the panel offers each direction only when the target day passes `canPlan`.
- Planned and logged are two faces of one thing: same card, same section layout, same add row. Only the marker (outline bar vs solid), status and actions differ. Keep them in step when changing either.
- Activity colours carry the meaning; never rely on colour alone (accessible names, text labels).
- New plans from the day panel use `addPlanFromLast` (copies the last logged session of that type); `addEntry` starts from the last logged values of the exercise. New drafts from the add box (logs and plans, also the bulk plan draft) then get every other library exercise of the activity via `addMissingEntries`, so they open ready to fill in; the user removes the ones not done. Confirming a finger strength assessment drops lifts left without a load. Plans of strength training (finger and conditioning) add 1 kg to the last weight used (to each hand when per hand) (`PLAN_STEP_KG`, `withStartWeight` in the store); the plan editor shows the step in green ("+1 kg", `--color-success`). Finger strength training takes 80% of the latest finger strength assessment instead when that is newer than the last session with the lift, keeping sets and reps (per hand: each hand 80% of its own load; the library weight takes the weaker hand). Logs and cycles keep the last weight; cycles keep their pattern values.
- Date rules: log only on today or earlier (`canLog`), plan only from tomorrow on (`canPlan`; today is logging only), both in `dates.ts`; the day panel enforces them. Exception: a cycle from "Plan training cycle" may start on a past date; its past days show as missed plans until logged.
- Done = solid fill, planned (not done) = a bar in the activity colour along the bottom of the cell. A plan counts as done if a session completes it via Done, or a session of the same type was logged that day.
- Every interactive element has hover, focus-visible, pressed and disabled states. Hover rules go inside `@media (hover: hover)` (no sticky hover after a tap). Touch screens get bigger controls and 16px field text from `semantic.coarse` in `tokens.json` (`@media (pointer: coarse)`); inputs use the `field` / `field-sm` roles. Phone plan in `docs/mobile-design.md`.
- Details in `docs/design-system.md`.

## Accessibility
- Native elements first (`<button>`, `<dialog>`, radio inputs).
- Everything works with keyboard only; focus always visible.
- Text 4.5:1, UI parts 3:1 (`npm run contrast`). Respect `prefers-reduced-motion`.

## Privacy
No third-party requests, analytics or cookies. System fonts. Data stays in the browser. Only exception: once the user connects Dropbox, the app talks to `dropbox.com` / `dropboxapi.com` for sync, and nothing else.

## Conventions
- Lowercase kebab-case files, PascalCase Svelte components.
- Short imperative commit messages. Never commit secrets.
- Changing the stored data shape: bump the version and migrate in `load()`.
- Update `docs/open-questions.md` when a decision is deferred.
