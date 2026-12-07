// Offline app shell for the Home Screen app (registered by src/main.ts in the built app only).
// The page (index.html) is fetched from the network first and kept for offline use; the hashed
// files in assets/ never change, so they come from the cache. Other sites (Dropbox) are never
// touched: those requests go straight to the network as if there were no service worker.
const CACHE = 'training-calendar-shell-v1'
const scope = new URL(self.registration.scope)
const PAGE = new URL('./', scope).href
const EXTRAS = ['manifest.webmanifest', 'favicon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png'].map(
  (p) => new URL(p, scope).href,
)
/** How long a navigation waits for the network before showing the kept page. */
const NETWORK_WAIT_MS = 4000
/** Our own static files: a Vary header (Vary: Origin on module scripts) must not stop a match. */
const MATCH = { ignoreVary: true }

/** The assets/ files a page references (Vite writes them as ./assets/…). */
function assetsOf(html) {
  return [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map(([, p]) => new URL(p, scope).href)
}

/** Keep this page and its files; drop asset files no page references any more. */
async function keepPage(response) {
  const cache = await caches.open(CACHE)
  const html = await response.clone().text()
  await cache.put(PAGE, response)
  const wanted = assetsOf(html)
  await Promise.all(
    wanted.map(async (url) => {
      if (!(await cache.match(url, MATCH))) await cache.add(url)
    }),
  )
  for (const req of await cache.keys()) {
    if (req.url.includes('/assets/') && !wanted.includes(req.url)) await cache.delete(req)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(PAGE, { cache: 'no-cache' })
      if (response.ok) await keepPage(response)
      const cache = await caches.open(CACHE)
      await cache.addAll(EXTRAS)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('training-calendar-') && key !== CACHE) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

/** Network first, kept page when offline or slow; the network answer still updates the kept page. */
async function page(event) {
  const network = fetch(event.request)
  event.waitUntil(network.then((r) => (r.ok ? keepPage(r.clone()) : undefined)).catch(() => {}))
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS))
  try {
    const first = await Promise.race([network, timeout])
    if (first) return first
  } catch {
    // Offline: fall through to the kept page.
  }
  const kept = await caches.match(PAGE, MATCH)
  return kept ?? network
}

/** Cache first: hashed files never change. */
async function asset(request) {
  const kept = await caches.match(request, MATCH)
  if (kept) return kept
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(CACHE)
    await cache.put(request, response.clone())
  }
  return response
}

/** Network first, kept copy when offline (manifest, icons). */
async function other(request) {
  try {
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(CACHE)
      await cache.put(request, response.clone())
    }
    return response
  } catch (error) {
    const kept = await caches.match(request, MATCH)
    if (kept) return kept
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (request.mode === 'navigate') event.respondWith(page(event))
  else if (url.pathname.startsWith(scope.pathname + 'assets/')) event.respondWith(asset(request))
  else event.respondWith(other(request))
})
