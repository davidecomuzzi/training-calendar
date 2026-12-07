# Open questions

- **Automatic backup**: export and restore are manual (Backup button). There is no reminder or automatic copy yet, so a cleared browser loses anything logged since the last export.
- **More session details**: duration, intensity (RPE), location were left out of v1 on purpose. Revisit when adding stats.
- **Sync between devices**: optional Dropbox sync (2026-12-07, decision 004). Conflicts keep one whole copy (no merge); the route list uploads with every change.
- **Phone layout**: designed in `docs/mobile-design.md` (2026-12-07). Phases 1 (touch sizes, 16px fields, safe areas, no overflow), 2 (Month view with the day below, More sheet) 3 (one-screen Year view of mini months), 4 (full-screen dialogs) and 5 (long-press selection, docked selection bar) are built; the Home Screen app (phase 6) is not yet.
- **Cycles as objects**: a cycle is written as individual day plans tagged with its name. There is no "edit or delete a whole cycle" yet; plans are removed per day or overwritten by applying a new cycle with Replace on.
- **Per-set detail**: one sets × reps × weight line per exercise. Varying reps or load per set is not supported yet.
- **Notes**: the notes field was removed from the interface on 2026-12-06. Notes already written stay in the stored data and backups but are not shown; bring them back, or drop them from the data, if wanted.
- **One session per day**: only outdoor climbing folds repeated logs of a day into one session; other activities can still be logged several times a day.
- **Outdoor routes, next steps**: per climb route, grade, sector and how it went (onsight, redpoint with an optional count of tries, or a try with a count; added 2026-12-06). Not yet: the spreadsheet's other styles (flash, top-rope, repeat), felt grade, stars; when the same route is logged twice in a day, consolidating keeps the first climb's style; routes missing from the list (added by hand); planned projects on outdoor plans; outdoor bouldering; editing or merging the route list in the app (an import replaces it). Route names and grades come from OCR of the guide and may carry typos.
- **Colours**: activity colours are a first proposal; change them in `design/tokens.json`.
