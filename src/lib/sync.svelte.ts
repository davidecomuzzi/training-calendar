// Dropbox sync: one JSON file (the backup shape) in the app's Dropbox folder.
// Downloads when the app opens or comes back to the front, uploads a few seconds after each change,
// and asks which copy to keep when this browser and another device both changed it.
// Off until the user connects; nothing leaves the browser before that (docs/decisions/004-dropbox-sync.md).

import * as dropbox from './dropbox'
import { DROPBOX_APP_KEY, DropboxError, type Tokens } from './dropbox'
import { decide } from './sync-rules'
import { exportData, onChange, readBackup, replaceData, summarize, type Backup } from './store.svelte'

const SYNC_KEY = 'training-calendar.sync'
/** sessionStorage, during sign-in: the PKCE verifier and state. */
const AUTH_KEY = 'training-calendar.sync-auth'
/** Wait after the last change before uploading. */
const UPLOAD_DELAY_MS = 3000

/** Kept in localStorage while connected. */
interface Saved {
  tokens: Tokens
  /** Revision of the Dropbox file this browser last uploaded or downloaded. */
  rev: string | null
  /** Changed here since then. */
  dirty: boolean
  /** Milliseconds since the epoch. */
  lastSynced: number | null
  account: string
}

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error' | 'conflict'

export const sync = $state({
  /** The app has a Dropbox app key (sync can be offered at all). */
  available: DROPBOX_APP_KEY !== '',
  connected: false,
  status: 'off' as SyncStatus,
  account: '',
  lastSynced: null as number | null,
  /** Why the last sync or sign-in failed. */
  error: '',
  /** Dropbox's copy, when it and this browser both changed since the last sync. */
  /** `first`: this browser had never synced (Dropbox already had a log when it connected). */
  conflict: null as { rev: string; data: Backup; first: boolean } | null,
})

let saved: Saved | null = readSaved()
let uploadTimer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | null = null
let again = false

function readSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(SYNC_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Saved
    return s.tokens?.refreshToken ? s : null
  } catch {
    return null
  }
}

function persist() {
  if (saved) localStorage.setItem(SYNC_KEY, JSON.stringify(saved))
  else localStorage.removeItem(SYNC_KEY)
  sync.connected = saved !== null
  sync.account = saved?.account ?? ''
  sync.lastSynced = saved?.lastSynced ?? null
}

function redirectUri(): string {
  return location.origin + location.pathname
}

/**
 * Called once when the app starts: finishes a sign-in coming back from Dropbox,
 * then syncs if connected and keeps syncing as the page comes and goes.
 */
export async function startSync() {
  if (!sync.available) return
  persist()
  document.addEventListener('visibilitychange', () => {
    // Back to the front: fetch what other devices changed. Leaving: upload now rather than later.
    if (saved && (document.visibilityState === 'visible' || saved.dirty)) void syncNow()
  })
  window.addEventListener('online', () => void syncNow())
  await finishSignIn()
  if (saved) await syncNow()
}

async function finishSignIn() {
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  const failed = params.get('error')
  if (!code && !failed) return
  const auth = JSON.parse(sessionStorage.getItem(AUTH_KEY) ?? 'null') as { verifier: string; state: string } | null
  sessionStorage.removeItem(AUTH_KEY)
  history.replaceState(history.state, '', redirectUri() + location.hash)
  if (failed) {
    sync.error = failed === 'access_denied' ? 'Dropbox access was not allowed.' : `Dropbox sign-in failed (${failed}).`
    return
  }
  if (!auth || params.get('state') !== auth.state) {
    sync.error = 'Dropbox sign-in could not be finished. Try Connect again.'
    return
  }
  try {
    useTokens(await dropbox.exchangeCode(DROPBOX_APP_KEY, code!, auth.verifier, redirectUri()))
    saved!.account = await dropbox.accountName(saved!.tokens.accessToken).catch(() => '')
    persist()
  } catch (err) {
    sync.error = `Dropbox sign-in failed. ${messageOf(err)}`
  }
}

/** Starts syncing with fresh tokens; the first sync decides between this browser's data and Dropbox's. */
export function useTokens(tokens: Tokens) {
  saved = { tokens, rev: null, dirty: false, lastSynced: null, account: '' }
  sync.error = ''
  sync.conflict = null
  persist()
}

/** Sends the browser to Dropbox to sign in and allow access; it comes back to this page. */
export async function connect() {
  const verifier = dropbox.randomToken()
  const state = dropbox.randomToken(16)
  sessionStorage.setItem(AUTH_KEY, JSON.stringify({ verifier, state }))
  const challenge = await dropbox.challengeFor(verifier)
  location.assign(dropbox.authorizeUrl(DROPBOX_APP_KEY, redirectUri(), challenge, state))
}

/** Stops syncing in this browser. The data here and the file on Dropbox both stay. */
export async function disconnect() {
  const token = saved?.tokens.accessToken
  saved = null
  clearTimeout(uploadTimer)
  persist()
  sync.status = 'off'
  sync.error = ''
  sync.conflict = null
  if (token) await dropbox.revoke(token).catch(() => {})
}

onChange(changedHere)

function changedHere() {
  if (!saved) return
  saved.dirty = true
  persist()
  if (sync.status !== 'conflict') sync.status = 'pending'
  clearTimeout(uploadTimer)
  uploadTimer = setTimeout(() => {
    if (!sync.conflict) void syncNow()
  }, UPLOAD_DELAY_MS)
}

/** Syncs now; if a sync is running, runs one more after it. */
export function syncNow(): Promise<void> {
  if (!saved) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  clearTimeout(uploadTimer)
  running = (async () => {
    do {
      again = false
      await syncOnce()
    } while (again && saved)
  })().finally(() => (running = null))
  return running
}

async function syncOnce() {
  if (!saved) return
  sync.status = 'syncing'
  try {
    const remote = await withToken((t) => dropbox.fileRev(t))
    const counts = summarize()
    const empty = counts.sessions + counts.plans + counts.routes === 0
    const step = decide(remote, saved.rev, saved.dirty, empty)
    if (step === 'upload') {
      if (!(await uploadFrom(remote))) return
    } else if (step === 'download' || step === 'conflict') {
      const data = await fetchCopy(remote!)
      if (!data || !saved) return
      // Something changed here while downloading: decide again with that in mind.
      if (step === 'download' && saved.dirty) {
        again = true
        return
      }
      if (step === 'download') {
        replaceData(data, true)
        saved.rev = remote
        sync.conflict = null
      } else {
        sync.conflict = { rev: remote!, data, first: saved.rev === null }
        sync.status = 'conflict'
        return
      }
    }
    sync.conflict = null
    saved.lastSynced = Date.now()
    persist()
    sync.error = ''
    sync.status = saved.dirty ? 'pending' : 'synced'
  } catch (err) {
    failed(err)
  }
}

/** Uploads this browser's data over revision `remote`; false if another device wrote first. */
async function uploadFrom(remote: string | null): Promise<boolean> {
  if (!saved) return false
  const text = exportData()
  // Cleared first: a change made during the upload sets it again.
  saved.dirty = false
  try {
    saved.rev = await withToken((t) => dropbox.upload(t, text, remote))
    return true
  } catch (err) {
    if (saved) saved.dirty = true
    // Another device wrote first: look again (download or ask).
    if (dropbox.isConflict(err)) {
      again = true
      return false
    }
    throw err
  } finally {
    persist()
  }
}

async function fetchCopy(rev: string): Promise<Backup | null> {
  const text = await withToken((t) => dropbox.download(t, rev))
  const result = readBackup(text)
  if ('error' in result) {
    sync.status = 'error'
    sync.error = `The Dropbox copy can't be read: ${result.error}`
    return null
  }
  return result.data
}

/** Keeps this browser's data: it replaces the Dropbox copy. */
export function keepThisDevice() {
  if (!saved || !sync.conflict) return
  saved.rev = sync.conflict.rev
  saved.dirty = true
  sync.conflict = null
  persist()
  void syncNow()
}

/** Keeps the Dropbox copy: it replaces this browser's data. Returns the data replaced, for Undo. */
export function keepDropbox(): Backup | null {
  if (!saved || !sync.conflict) return null
  const previous = replaceData(sync.conflict.data, true)
  saved.rev = sync.conflict.rev
  saved.dirty = false
  saved.lastSynced = Date.now()
  sync.conflict = null
  sync.status = 'synced'
  persist()
  return previous
}

/** Runs a Dropbox call with a valid access token, refreshing it when it has expired. */
async function withToken<T>(run: (token: string) => Promise<T>): Promise<T> {
  if (!saved) throw new Error('Not connected')
  if (saved.tokens.expiresAt - 60_000 < Date.now()) await refreshTokens()
  try {
    return await run(saved!.tokens.accessToken)
  } catch (err) {
    if (!(err instanceof DropboxError) || err.status !== 401 || !saved) throw err
    await refreshTokens()
    return run(saved!.tokens.accessToken)
  }
}

async function refreshTokens() {
  if (!saved) return
  try {
    saved.tokens = await dropbox.refresh(DROPBOX_APP_KEY, saved.tokens.refreshToken)
    persist()
  } catch (err) {
    // The refresh token was revoked (e.g. the app was removed in Dropbox settings).
    if (err instanceof DropboxError && err.status === 400) {
      await disconnect()
      sync.status = 'error'
      sync.error = 'Dropbox access has ended. Connect again to keep syncing.'
    }
    throw err
  }
}

function failed(err: unknown) {
  if (sync.status === 'error' && sync.error) return
  if (err instanceof TypeError) {
    // fetch could not reach Dropbox: no connection. `online` retries.
    sync.status = 'offline'
    sync.error = ''
  } else {
    sync.status = 'error'
    sync.error = messageOf(err)
  }
}

function messageOf(err: unknown): string {
  if (err instanceof DropboxError) return `Dropbox said: ${err.summary || err.status}.`
  return err instanceof Error ? err.message : String(err)
}
