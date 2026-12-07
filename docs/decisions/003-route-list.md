# 003: Route list for outdoor climbing

Status: accepted (2026-12-06)

## Context
Outdoor climbing logs should name the crag and the routes climbed, picked from a list rather than typed. The owner keeps that list in a spreadsheet ("Climbing log - Friuli e Terre di Confine", Routes tab): about 4,500 routes of 78 crags, read with OCR from the guidebook *Friuli e Terre di Confine* (2021). The repository and the site are public.

## Options
1. **Imported by the user, kept in the browser** (chosen): the Routes tab is exported as CSV and imported in the Library dialog (moved to its own section in Settings on 2026-12-07). It is stored with the rest of the data (`routes` in `localStorage`) and travels in backups.
2. Bundled in the repo: works with no import, but publishes the guidebook's data (its work, not ours) on a public repo and site.
3. Read the .xlsx directly: no export step, but needs a zip and XML reader (or a dependency); CSV is a few lines of code.

## Decision
Option 1, CSV only, parsed by `src/lib/routes.ts` (no dependency). Columns are found by header name (ID, Crag, Sector, No., Route, Grade); others are ignored. Logged climbs keep a snapshot (route ID, name, grade, sector, number), so a new import or an empty list never changes past logs.

## Consequences
- Each browser needs the import once (or a backup restore). Backups grow by about 400 KB with the full list.
- A later import replaces the whole list; there is no merge or in-app editing of routes yet (see open questions).
- Nothing from the guidebook is committed or deployed.
