# 001: Stack and storage

Status: accepted (2026-11-23)

## Context
Personal single-user tool, maintained by the owner, who already runs the HEXA project on Svelte 5 + Vite + TypeScript.

## Options
1. **Svelte 5 + Vite + TypeScript** (chosen): small output, fine-grained reactivity, same setup as HEXA.
2. Vanilla TypeScript + Vite: smallest footprint, more manual DOM work as features grow.
3. React + Vite: larger runtime than needed.

## Decision
Svelte 5 (runes) + Vite + TypeScript, plain CSS with tokens from `design/tokens.json`. Data in `localStorage` under `training-calendar.v1`. No backend, static `dist/`.

## Consequences
- Data lives in one browser profile. Clearing site data deletes it. An export/import step is the planned mitigation (see open questions).
- The project lives in an iCloud-synced folder. iCloud evicted freshly installed dependency files and made Node hang on import, so `node_modules` carries the `com.apple.fileprovider.ignore#P` attribute, which keeps it out of iCloud. (A `node_modules.nosync` symlink did not work: npm replaced the link with a real folder.)
