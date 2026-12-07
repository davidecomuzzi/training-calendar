# 004: Sync between devices through Dropbox

Status: accepted (2026-12-07)

## Context
The owner wants the same log, including the imported route list, on several devices (laptop and phone). The app is a static site on GitHub Pages with no backend, and its privacy rule was "no third-party requests". Backups (manual JSON export and restore) already carry everything but are copies, not a sync.

## Options
1. **Dropbox app folder, from the browser** (chosen): sign-in with OAuth 2 and PKCE (no secret, no server), a refresh token so the browser stays signed in, one JSON file in `Apps/Training calendar/`. Works in Safari on iPhone. The data stays in the owner's own Dropbox.
2. Google Drive app data folder: same idea, but browser-only sign-in gets no refresh token, so it asks again about every hour.
3. Small Cloudflare Worker storing an encrypted file: a backend to deploy and look after.
4. Supabase or Firebase: a database and accounts for a single user.
5. iCloud (CloudKit JS): needs a paid Apple Developer account.

## Decision
Option 1 with plain `fetch` calls (no Dropbox SDK): `src/lib/dropbox.ts` (sign-in, refresh, metadata, download, upload) and `src/lib/sync.svelte.ts` (when to upload and download). The sync file is the backup shape (`exportData` / `readBackup`), so it migrates the same way and any backup is also a valid sync file.

- Off until the user clicks Connect Dropbox in the Backup dialog; until then the app makes no third-party requests. Once connected, it talks only to `dropbox.com` and `dropboxapi.com`.
- Download when the app opens, comes back to the front or comes back online; upload 3 seconds after the last change, and at once when the page is hidden.
- Each browser remembers the Dropbox revision it last synced and whether it changed since (`training-calendar.sync` in `localStorage`, with the tokens). Uploads replace only that revision (Dropbox `update` mode), so two devices can't silently overwrite each other. When both changed, the user picks which copy to keep (whole file; no merge). Taking Dropbox's copy offers Undo.
- On the first sync of a browser, an empty browser takes Dropbox's copy; a browser with data asks.
- The Dropbox app key is public (PKCE apps have no secret) and lives in `DROPBOX_APP_KEY`. With no key the sync section is hidden.

## Consequences
- The owner registers a Dropbox app (scoped access, App folder, permissions `files.content.read`, `files.content.write`, `account_info.read`; redirect URIs `https://davidecomuzzi.github.io/training-calendar/` and `http://localhost:5180/`) and puts its key in `src/lib/dropbox.ts`.
- Tokens are kept in `localStorage`; anyone with access to the browser profile can read the sync file. Disconnect revokes the token.
- Conflicts are resolved per whole file. Editing on two devices offline at once means choosing one side.
- The route list (about 400 KB) uploads with every change. Fine for one user; splitting it into its own file is possible later.
