# Open questions

- **Automatic backup**: export and restore are manual (Backup button). There is no reminder or automatic copy yet, so a cleared browser loses anything logged since the last export.
- **More session details**: duration, intensity (RPE), location were left out of v1 on purpose. Revisit when adding stats.
- **Sync between devices**: the website keeps each browser's log separately (accepted for now). Sharing one log across phone and laptop needs a backend and sign-in.
- **Phone layout**: the year view and side panel are built for a desktop-width screen; a small-screen layout is not designed yet.
- **Cycles as objects**: a cycle is written as individual day plans tagged with its name. There is no "edit or delete a whole cycle" yet; plans are removed per day or overwritten by applying a new cycle with Replace on.
- **Per-set detail**: one sets × reps × weight line per exercise. Varying reps or load per set is not supported yet.
- **Colours**: activity colours are a first proposal; change them in `design/tokens.json`.
