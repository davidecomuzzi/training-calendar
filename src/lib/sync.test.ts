import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorizeUrl, base64url, challengeFor } from './dropbox'
import { decide } from './sync-rules'

describe('decide', () => {
  it('uploads when Dropbox has no file', () => {
    expect(decide(null, null, false, true)).toBe('upload')
    expect(decide(null, 'r1', false, false)).toBe('upload')
  })

  it('uploads local changes over the revision it last saw', () => {
    expect(decide('r1', 'r1', true, false)).toBe('upload')
    expect(decide('r1', 'r1', false, false)).toBe('none')
  })

  it('downloads another device’s changes when nothing changed here', () => {
    expect(decide('r2', 'r1', false, false)).toBe('download')
  })

  it('asks when both changed', () => {
    expect(decide('r2', 'r1', true, false)).toBe('conflict')
  })

  it('on a first sync, downloads into an empty browser and asks otherwise', () => {
    expect(decide('r1', null, false, true)).toBe('download')
    expect(decide('r1', null, false, false)).toBe('conflict')
  })
})

describe('dropbox helpers', () => {
  it('encodes base64url without padding', () => {
    expect(base64url(new Uint8Array([251, 255, 191]))).toBe('-_-_')
    expect(base64url(new Uint8Array([1]))).toBe('AQ')
  })

  it('makes the S256 PKCE challenge (SHA-256, base64url)', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mJ92K1lC5Y3aqp7TaqrlNdBbgZVg7Q')).toBe(
      'u8RBvACCtXOYzUowhgNf65L5OsvmnRTbaJMXYk6-i3w',
    )
  })

  it('builds the sign-in URL with an offline token request', () => {
    const url = new URL(authorizeUrl('key', 'https://example.test/app/', 'ch', 'st'))
    expect(url.origin + url.pathname).toBe('https://www.dropbox.com/oauth2/authorize')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'key',
      response_type: 'code',
      code_challenge: 'ch',
      code_challenge_method: 'S256',
      token_access_type: 'offline',
      redirect_uri: 'https://example.test/app/',
      state: 'st',
    })
  })
})

// The sync engine against an in-memory Dropbox.

/** The file on the fake Dropbox. */
let file: { text: string; rev: string } | null = null
let revCount = 0
let uploads = 0

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const headers = (init?.headers ?? {}) as Record<string, string>
  const arg = headers['Dropbox-API-Arg'] ? JSON.parse(headers['Dropbox-API-Arg']) : null
  if (url.endsWith('/files/get_metadata')) {
    return file ? json({ rev: file.rev }) : json({ error_summary: 'path/not_found/..' }, 409)
  }
  if (url.endsWith('/files/download')) {
    return file && arg.path === `rev:${file.rev}` ? new Response(file.text) : json({ error_summary: 'path/not_found/' }, 409)
  }
  if (url.endsWith('/files/upload')) {
    const mode = arg.mode
    const ok = mode['.tag'] === 'add' ? file === null : file?.rev === mode.update
    if (!ok) return json({ error_summary: 'path/conflict/file/..' }, 409)
    uploads++
    file = { text: String(init?.body), rev: `r${++revCount}` }
    return json({ rev: file.rev })
  }
  throw new Error(`Unexpected request ${url}`)
}

/** Writes a file as another device would. */
function otherDeviceWrites(data: object) {
  file = { text: JSON.stringify({ version: 11, days: {}, plans: {}, library: [], routes: [], ...data }), rev: `r${++revCount}` }
}

const tokens = { accessToken: 'a', expiresAt: Date.now() + 3_600_000, refreshToken: 'r' }
const session = (id: string) => ({ id, type: 'climb-indoor', notes: '' })

describe('sync engine', () => {
  let store: typeof import('./store.svelte')
  let engine: typeof import('./sync.svelte')

  beforeAll(async () => {
    const memory = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => void memory.set(k, v),
      removeItem: (k: string) => void memory.delete(k),
    })
    vi.stubGlobal('fetch', fakeFetch)
    store = await import('./store.svelte')
    engine = await import('./sync.svelte')
  })

  beforeEach(() => {
    uploads = 0
  })

  it('uploads this browser’s data when Dropbox has none', async () => {
    file = null
    store.replaceData({ days: { '2026-12-01': [session('a')] as never }, plans: {}, library: [], routes: [] })
    engine.useTokens(tokens)
    await engine.syncNow()
    expect(engine.sync.status).toBe('synced')
    expect(JSON.parse(file!.text).days['2026-12-01'][0].id).toBe('a')
  })

  it('uploads a change made here', async () => {
    store.replaceData({ days: { '2026-12-02': [session('b')] as never }, plans: {}, library: [], routes: [] })
    expect(engine.sync.status).toBe('pending')
    await engine.syncNow()
    expect(uploads).toBe(1)
    expect(JSON.parse(file!.text).days['2026-12-02'][0].id).toBe('b')
    expect(engine.sync.status).toBe('synced')
  })

  it('does nothing when neither side changed', async () => {
    await engine.syncNow()
    expect(uploads).toBe(0)
  })

  it('takes another device’s changes', async () => {
    otherDeviceWrites({ days: { '2026-12-03': [session('c')] } })
    await engine.syncNow()
    expect(store.log.days['2026-12-03'][0].id).toBe('c')
    expect(store.log.days['2026-12-02']).toBeUndefined()
    // Applying the download is not itself a change to upload.
    expect(engine.sync.status).toBe('synced')
    expect(uploads).toBe(0)
  })

  it('asks when both changed, and keeping this browser’s overwrites Dropbox', async () => {
    otherDeviceWrites({ days: { '2026-12-04': [session('d')] } })
    store.replaceData({ days: { '2026-12-05': [session('e')] as never }, plans: {}, library: [], routes: [] })
    await engine.syncNow()
    expect(engine.sync.status).toBe('conflict')
    expect(engine.sync.conflict?.data.days['2026-12-04']).toHaveLength(1)
    engine.keepThisDevice()
    await engine.syncNow()
    expect(engine.sync.conflict).toBeNull()
    expect(JSON.parse(file!.text).days['2026-12-05'][0].id).toBe('e')
    expect(engine.sync.status).toBe('synced')
  })

  it('keeping Dropbox’s replaces this browser’s data and returns it for Undo', async () => {
    otherDeviceWrites({ days: { '2026-12-06': [session('f')] } })
    store.replaceData({ days: { '2026-12-07': [session('g')] as never }, plans: {}, library: [], routes: [] })
    await engine.syncNow()
    const previous = engine.keepDropbox()
    expect(previous?.days['2026-12-07']).toHaveLength(1)
    expect(store.log.days['2026-12-06'][0].id).toBe('f')
    expect(store.log.days['2026-12-07']).toBeUndefined()
    await engine.syncNow()
    expect(uploads).toBe(0)
    expect(engine.sync.status).toBe('synced')
  })

  it('a first sync on a browser with data asks before replacing anything', async () => {
    otherDeviceWrites({ days: { '2026-12-08': [session('h')] } })
    engine.useTokens(tokens)
    await engine.syncNow()
    expect(engine.sync.conflict?.first).toBe(true)
    expect(store.log.days['2026-12-06'][0].id).toBe('f')
  })
})
