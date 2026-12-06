// Crags and routes for outdoor climbing logs. The list is imported by the user from
// a CSV (the Routes tab of their guidebook spreadsheet) and never ships with the app:
// see docs/decisions/003-route-list.md.

/** One route of the imported list. */
export interface Route {
  /** Route ID from the spreadsheet (stable across imports of the same sheet). */
  id: number
  crag: string
  sector: string
  /** Number in the guide, within the sector ("11"); tells routes named "S.N." apart. */
  no: string
  name: string
  grade: string
}

/** How a route went: sent first go without beta, sent after working it, or tried without sending. */
export type ClimbStyle = 'onsight' | 'redpoint' | 'try'

export const CLIMB_STYLES: readonly ClimbStyle[] = ['onsight', 'redpoint', 'try']

export const STYLE_LABEL: Record<ClimbStyle, string> = { onsight: 'Onsight', redpoint: 'Redpoint', try: 'Try' }

/** Most tries one climb can record. */
export const MAX_TRIES = 99

/** A route climbed in a logged session: a snapshot, so it survives a new import or a removed list. */
export interface ClimbEntry {
  id: string
  routeId: number
  /** One outdoor session holds a whole day, which may span several crags. */
  crag: string
  sector: string
  no: string
  name: string
  grade: string
  /** Unset until chosen. */
  style?: ClimbStyle
  /** How many tries: with "try" always (1 or more), with "redpoint" when entered, never with "onsight". */
  tries?: number
}

/** Styles that count tries. */
export function hasTries(style: ClimbStyle | undefined): boolean {
  return style === 'try' || style === 'redpoint'
}

const triesText = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'}`

/** "Onsight", "Redpoint in 4 tries", "3 tries": how a climb went, or '' when not chosen. */
export function styleText(c: Pick<ClimbEntry, 'style' | 'tries'>): string {
  if (!c.style) return ''
  if (c.style === 'try') return triesText(c.tries ?? 1)
  if (c.style === 'redpoint' && c.tries) return `Redpoint in ${triesText(c.tries)}`
  return STYLE_LABEL[c.style]
}

/** Rows of a CSV text: double quotes, "" inside quotes, commas and line breaks in quotes, CRLF, a BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/** Column header read for each field (matched ignoring case, spaces and dots). */
const COLUMNS = { id: 'ID', crag: 'Crag', sector: 'Sector', no: 'No.', name: 'Route', grade: 'Grade' } as const

const headerKey = (s: string) => s.toLowerCase().replace(/[\s.]/g, '')

/**
 * Routes from a CSV with a header row naming ID, Crag, Sector, No., Route and Grade
 * (other columns are ignored), or why the file can't be used. Blank rows and rows
 * without a numeric ID, a crag or a route name are skipped; a repeated ID keeps the first.
 */
export function readRoutes(text: string): { routes: Route[] } | { error: string } {
  const rows = parseCsv(text)
  const header = (rows[0] ?? []).map(headerKey)
  const fields = Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]
  const index = Object.fromEntries(fields.map((f) => [f, header.indexOf(headerKey(COLUMNS[f]))])) as Record<keyof typeof COLUMNS, number>
  const missing = fields.filter((f) => index[f] < 0).map((f) => COLUMNS[f])
  if (missing.length) {
    return { error: `This file has no ${missing.join(', ')} column. Export the Routes tab of the spreadsheet as CSV.` }
  }
  const seen = new Set<number>()
  const routes: Route[] = []
  for (const row of rows.slice(1)) {
    const cell = (field: keyof typeof COLUMNS) => (row[index[field]] ?? '').trim()
    const id = Number(cell('id'))
    const crag = cell('crag')
    const name = cell('name')
    if (!cell('id') || !Number.isInteger(id) || id < 0 || !crag || !name || seen.has(id)) continue
    seen.add(id)
    routes.push({ id, crag, sector: cell('sector'), no: cell('no'), name, grade: cell('grade') })
  }
  if (!routes.length) return { error: 'This file has no routes in it.' }
  return { routes }
}

/** Crag names, sorted alphabetically. */
export function cragsOf(routes: readonly Route[]): string[] {
  return [...new Set(routes.map((r) => r.crag))].sort((a, b) => a.localeCompare(b, 'it'))
}

/** One sector of a crag with its routes, in the order of the list (the guide's order). */
export interface Sector {
  name: string
  routes: Route[]
}

/** Routes of a crag grouped by sector, sectors and routes in the order of the list. */
export function sectorsAt(routes: readonly Route[], crag: string): Sector[] {
  const sectors: Sector[] = []
  for (const r of routes) {
    if (r.crag !== crag) continue
    const last = sectors.find((s) => s.name === r.sector)
    if (last) last.routes.push(r)
    else sectors.push({ name: r.sector, routes: [r] })
  }
  return sectors
}

/** "11. IPOCRISIA · 6b": number, name and grade, as shown in the route picker. */
export function routeText(r: Pick<Route, 'no' | 'name' | 'grade'>): string {
  return `${r.no ? `${r.no}. ` : ''}${r.name}${r.grade ? ` · ${r.grade}` : ''}`
}

/** A climb snapshot of a route. */
export function climbFrom(r: Route): ClimbEntry {
  return { id: crypto.randomUUID(), routeId: r.id, crag: r.crag, sector: r.sector, no: r.no, name: r.name, grade: r.grade }
}

/** Climbs grouped by crag, crags in the order first climbed. */
export function climbsByCrag(climbs: readonly ClimbEntry[]): { crag: string; climbs: ClimbEntry[] }[] {
  const out: { crag: string; climbs: ClimbEntry[] }[] = []
  for (const c of climbs) {
    const group = out.find((g) => g.crag === c.crag)
    if (group) group.climbs.push(c)
    else out.push({ crag: c.crag, climbs: [c] })
  }
  return out
}

/** Lowercase without accents, for matching typed text ("Dì" matches "di"). */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** A route with its searchable text, folded once (see `indexRoutes`). */
export interface IndexedRoute {
  route: Route
  name: string
  /** Name, sector, crag and grade. */
  text: string
}

export function indexRoutes(routes: readonly Route[]): IndexedRoute[] {
  return routes.map((route) => ({ route, name: fold(route.name), text: fold(`${route.name} ${route.sector} ${route.crag} ${route.grade}`) }))
}

/**
 * Routes matching what was typed: every word must appear in the route's name, sector,
 * crag or grade ("erto ipo" finds IPOCRISIA at Erto). Names starting with the text come
 * first, then names containing every word, then the rest; within each, routes at `crag`
 * (the crag being logged) first, then the list's order. Returns the first `limit` and the total.
 */
export function searchRoutes(
  index: readonly IndexedRoute[],
  query: string,
  { crag, limit = 30 }: { crag?: string; limit?: number } = {},
): { routes: Route[]; total: number } {
  const q = fold(query).trim().replace(/\s+/g, ' ')
  const words = q.split(' ').filter(Boolean)
  if (!words.length) return { routes: [], total: 0 }
  const hits: { route: Route; rank: number; at: number }[] = []
  index.forEach((x, at) => {
    if (!words.every((w) => x.text.includes(w))) return
    const fit = x.name.startsWith(q) ? 0 : words.every((w) => x.name.includes(w)) ? 1 : 2
    hits.push({ route: x.route, rank: fit * 2 + (x.route.crag === crag ? 0 : 1), at })
  })
  hits.sort((a, b) => a.rank - b.rank || a.at - b.at)
  return { routes: hits.slice(0, limit).map((h) => h.route), total: hits.length }
}
