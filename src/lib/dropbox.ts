// Dropbox: sign-in (OAuth 2 with PKCE, no server) and the one sync file in the app's folder.
// Plain fetch calls; no SDK. Reasons in docs/decisions/004-dropbox-sync.md.

/**
 * App key of the "Training calendar" Dropbox app (App folder access). Public by design:
 * PKCE sign-in needs no secret. Empty until the app is registered; sync then stays hidden.
 */
export const DROPBOX_APP_KEY: string = 'i1wdwu9w8tr4kga'

/** The sync file, at the root of Apps/<app name>/ in the user's Dropbox. */
export const SYNC_PATH = '/training-calendar.json'

const AUTHORIZE_URL = 'https://www.dropbox.com/oauth2/authorize'
const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token'
const API = 'https://api.dropboxapi.com/2'
const CONTENT = 'https://content.dropboxapi.com/2'

/** Tokens kept in this browser while connected. */
export interface Tokens {
  accessToken: string
  /** Milliseconds since the epoch. */
  expiresAt: number
  refreshToken: string
}

/** A request Dropbox refused, with its HTTP status and error summary (e.g. `path/not_found/..`). */
export class DropboxError extends Error {
  constructor(
    readonly status: number,
    readonly summary: string,
  ) {
    super(`Dropbox ${status}: ${summary}`)
  }
}

// PKCE helpers

export function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A random string of URL-safe characters (43 to 128 for a PKCE verifier). */
export function randomToken(byteCount = 48): string {
  return base64url(crypto.getRandomValues(new Uint8Array(byteCount)))
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

/** Where the browser goes to sign in; Dropbox sends it back to `redirectUri` with `code` and `state`. */
export function authorizeUrl(appKey: string, redirectUri: string, challenge: string, state: string): string {
  const params = new URLSearchParams({
    client_id: appKey,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    // A refresh token, so the browser stays signed in.
    token_access_type: 'offline',
    redirect_uri: redirectUri,
    state,
  })
  return `${AUTHORIZE_URL}?${params}`
}

function tokensFrom(json: { access_token: string; expires_in: number; refresh_token?: string }, refreshToken?: string): Tokens {
  return {
    accessToken: json.access_token,
    expiresAt: Date.now() + json.expires_in * 1000,
    refreshToken: json.refresh_token ?? refreshToken ?? '',
  }
}

async function postToken(body: Record<string, string>): Promise<Response> {
  const res = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams(body) })
  if (!res.ok) throw new DropboxError(res.status, await errorSummary(res))
  return res
}

/** Trades the code from the sign-in redirect for tokens. */
export async function exchangeCode(appKey: string, code: string, verifier: string, redirectUri: string): Promise<Tokens> {
  const res = await postToken({
    code,
    grant_type: 'authorization_code',
    code_verifier: verifier,
    client_id: appKey,
    redirect_uri: redirectUri,
  })
  return tokensFrom(await res.json())
}

/** A new access token for a refresh token (access tokens last about four hours). */
export async function refresh(appKey: string, refreshToken: string): Promise<Tokens> {
  const res = await postToken({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: appKey })
  return tokensFrom(await res.json(), refreshToken)
}

async function errorSummary(res: Response): Promise<string> {
  const text = await res.text().catch(() => '')
  try {
    const json = JSON.parse(text) as { error_summary?: string; error?: string }
    return json.error_summary ?? json.error ?? text
  } catch {
    return text
  }
}

async function call(url: string, token: string, init: { headers?: Record<string, string>; body?: BodyInit | null }) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, ...init.headers },
    body: init.body ?? null,
  })
  if (!res.ok) throw new DropboxError(res.status, await errorSummary(res))
  return res
}

function rpc(endpoint: string, token: string, args: unknown) {
  return call(`${API}/${endpoint}`, token, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
}

/** Dropbox-API-Arg must be ASCII: escape anything else as JSON allows. */
function apiArg(args: unknown): string {
  return JSON.stringify(args).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

export function isNotFound(err: unknown): boolean {
  return err instanceof DropboxError && err.status === 409 && err.summary.includes('not_found')
}

export function isConflict(err: unknown): boolean {
  return err instanceof DropboxError && err.status === 409 && err.summary.includes('conflict')
}

/** The current revision of the file, or null if it doesn't exist. */
export async function fileRev(token: string, path = SYNC_PATH): Promise<string | null> {
  try {
    const res = await rpc('files/get_metadata', token, { path })
    const meta = (await res.json()) as { rev?: string }
    return meta.rev ?? null
  } catch (err) {
    if (isNotFound(err)) return null
    throw err
  }
}

/** The text of the file at revision `rev`. */
export async function download(token: string, rev: string): Promise<string> {
  const res = await call(`${CONTENT}/files/download`, token, {
    headers: { 'Dropbox-API-Arg': apiArg({ path: `rev:${rev}` }) },
  })
  return res.text()
}

/**
 * Writes the file and returns its new revision. With `rev` it only replaces that revision
 * (a newer one on Dropbox fails with a conflict); with null it only creates the file.
 */
export async function upload(token: string, text: string, rev: string | null, path = SYNC_PATH): Promise<string> {
  const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' }
  const res = await call(`${CONTENT}/files/upload`, token, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': apiArg({ path, mode, autorename: false, mute: true }),
    },
    body: text,
  })
  const meta = (await res.json()) as { rev: string }
  return meta.rev
}

/** The signed-in account's display name. */
export async function accountName(token: string): Promise<string> {
  const res = await rpc('users/get_current_account', token, null)
  const json = (await res.json()) as { name?: { display_name?: string }; email?: string }
  return json.name?.display_name ?? json.email ?? ''
}

/** Ends the token's access (sign out of this app on this browser). */
export async function revoke(token: string): Promise<void> {
  await call(`${API}/auth/token/revoke`, token, {})
}
