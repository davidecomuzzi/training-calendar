// All app data and every action that changes it. Components never touch
// localStorage directly; each action saves after it mutates.

import { ACTIVITY_TYPES, GROUP_OF, handsByDefault, hasRoutes, kgOnly, LEGACY_TYPES, libraryType, orderTypes, PLAN_STEP_KG, progresses, restSeconds, type ActivityType } from './activities'
import {
  copyEntries,
  entryFrom,
  isRest,
  isRpe,
  mapWeights,
  mirrorWeaker,
  REST_MAX,
  REST_MIN,
  splitHands,
  withoutRpe,
  type EntryPatch,
  type Exercise,
  type ExerciseEntry,
  type Hand,
  type HandValues,
} from './exercises'
import { addDays, canLog, canPlan } from './dates'
import { CLIMB_STYLES, climbFrom, hasTries, MAX_TRIES, type ClimbEntry, type ClimbStyle, type Route } from './routes'
import type { PlannedDay } from './plan'

export { ACTIVITIES, ACTIVITY_LABEL, CATEGORIES, GROUPS, type ActivityType } from './activities'
export type { Exercise, ExerciseEntry } from './exercises'
export type { ClimbEntry, ClimbStyle, Route } from './routes'

/** Something that was done. */
export interface Session {
  id: string
  type: ActivityType
  notes: string
  /** The plan this session completes, when logged with "Done". */
  planId?: string
  /** Not confirmed yet: editable, and not shown or counted in the year view. */
  draft?: boolean
  exercises?: ExerciseEntry[]
  /** Outdoor climbing: the crag routes are picked from now (the last one chosen). */
  crag?: string
  /** Outdoor climbing: routes climbed that day, each with its crag. */
  climbs?: ClimbEntry[]
}

/** Something that is planned for a day. */
export interface Plan {
  id: string
  type: ActivityType
  note: string
  /** Name of the cycle that created it, if any. */
  cycle?: string
  /** Day of the logged session its exercises were copied from. */
  basedOn?: string
  /** Not confirmed yet: editable, and not shown in the year view. */
  draft?: boolean
  exercises?: ExerciseEntry[]
}

export type ByDay<T> = Record<string, T[]>

interface Data {
  days: ByDay<Session>
  plans: ByDay<Plan>
  library: Exercise[]
  /** Crags and routes for outdoor climbing logs, imported from a CSV; empty until then. */
  routes: Route[]
}

const STORAGE_KEY = 'training-calendar.v1'
const VERSION = 12

/** Conditioning exercises: pull-ups and biceps curls for strength, wrist twists for endurance (added in version 6). */
const CONDITIONING_SEED: Omit<Exercise, 'id'>[] = [
  { name: 'Pull-ups', type: 'cond-strength', sets: 3, reps: 5, weight: null },
  { name: 'Biceps curls', type: 'cond-strength', sets: 3, reps: 10, weight: null },
  { name: 'Wrist twists', type: 'cond-endurance', sets: 3, reps: 10, weight: null },
]

/** Starting library, added once when upgrading from a version without one. */
const SEED_LIBRARY: Omit<Exercise, 'id'>[] = [
  { name: 'Half crimp lift', type: 'strength', sets: 3, reps: 5, weight: null },
  { name: 'Talon grip lift', type: 'strength', sets: 3, reps: 5, weight: null },
  { name: 'Roller lift', type: 'strength', sets: 3, reps: 5, weight: null },
  ...CONDITIONING_SEED,
]
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object'
}

const isCount = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max
const isWeight = (n: unknown) => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000)

function isExercise(x: unknown): x is Exercise {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    typeof x.type === 'string' &&
    ACTIVITY_TYPES.has(x.type) &&
    isCount(x.sets, 99) &&
    isCount(x.reps, 999) &&
    isWeight(x.weight)
  )
}

/** The exercise without a rest length that is not a valid one. */
function validRest(x: Exercise): Exercise {
  if (x.rest === undefined || isRest(x.rest)) return x
  const out = { ...x }
  delete out.rest
  return out
}

const isOptionalRpe = (n: unknown) => n === undefined || isRpe(n)

function isHand(x: unknown): x is HandValues {
  return isObject(x) && isCount(x.reps, 999) && isWeight(x.weight) && isOptionalRpe(x.rpe)
}

function isEntry(x: unknown): x is ExerciseEntry {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    typeof x.exerciseId === 'string' &&
    typeof x.name === 'string' &&
    isCount(x.sets, 99) &&
    isCount(x.reps, 999) &&
    isWeight(x.weight) &&
    isOptionalRpe(x.rpe) &&
    (x.hands === undefined || (isObject(x.hands) && isHand(x.hands.left) && isHand(x.hands.right)))
  )
}

const isText = (x: unknown) => typeof x === 'string'

function isRoute(x: unknown): x is Route {
  return (
    isObject(x) &&
    typeof x.id === 'number' &&
    Number.isInteger(x.id) &&
    isText(x.crag) &&
    isText(x.sector) &&
    isText(x.no) &&
    isText(x.name) &&
    isText(x.grade)
  )
}

function isClimb(x: unknown): x is ClimbEntry {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    typeof x.routeId === 'number' &&
    (x.crag === undefined || isText(x.crag)) &&
    isText(x.sector) &&
    isText(x.no) &&
    isText(x.name) &&
    isText(x.grade) &&
    (x.style === undefined || CLIMB_STYLES.includes(x.style as ClimbStyle)) &&
    (x.tries === undefined || isTries(x.tries))
  )
}

const isTries = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= MAX_TRIES

/** Grip ids and names used by finger strength assessments up to version 7, which logged a load per grip. */
const LEGACY_GRIPS: Record<string, string> = {
  'half-crimp-lift': 'Half crimp lift',
  'talon-grip-lift': 'Talon grip lift',
  'roller-lift': 'Roller lift',
}

interface LegacyResult {
  grip: string
  kg: number | null
}

function isResult(x: unknown): x is LegacyResult {
  return isObject(x) && typeof x.grip === 'string' && x.grip in LEGACY_GRIPS && isWeight(x.kg)
}

/** Keeps valid exercise entries, climbs (and version 7 grip results, for migration); drops a field when none are left. */
function cleanEntries<T extends { exercises?: unknown; results?: unknown; climbs?: unknown }>(item: T): T {
  for (const [key, valid] of [
    ['exercises', isEntry],
    ['results', isResult],
    ['climbs', isClimb],
  ] as const) {
    if (item[key] === undefined) continue
    const raw = item[key]
    const list = Array.isArray(raw) ? raw.filter(valid) : []
    if (list.length) (item as Record<string, unknown>)[key] = list
    else delete item[key]
  }
  return item
}

function isSession(s: unknown): s is Session {
  return (
    isObject(s) &&
    typeof s.id === 'string' &&
    typeof s.type === 'string' &&
    ACTIVITY_TYPES.has(s.type) &&
    typeof s.notes === 'string' &&
    (s.planId === undefined || typeof s.planId === 'string') &&
    (s.draft === undefined || typeof s.draft === 'boolean') &&
    (s.crag === undefined || typeof s.crag === 'string')
  )
}

function isPlan(p: unknown): p is Plan {
  return (
    isObject(p) &&
    typeof p.id === 'string' &&
    typeof p.type === 'string' &&
    ACTIVITY_TYPES.has(p.type) &&
    typeof p.note === 'string' &&
    (p.cycle === undefined || typeof p.cycle === 'string') &&
    (p.basedOn === undefined || (typeof p.basedOn === 'string' && ISO_DAY.test(p.basedOn))) &&
    (p.draft === undefined || typeof p.draft === 'boolean')
  )
}

/** Renames types from older versions (version 3 "climb" is now outdoor climbing). */
function upgradeType(x: unknown): unknown {
  if (isObject(x) && typeof x.type === 'string' && x.type in LEGACY_TYPES) x.type = LEGACY_TYPES[x.type]
  return x
}

function readByDay<T>(raw: unknown, valid: (x: unknown) => x is T): ByDay<T> {
  const out: ByDay<T> = {}
  if (!isObject(raw)) return out
  for (const [iso, list] of Object.entries(raw)) {
    if (!ISO_DAY.test(iso) || !Array.isArray(list)) continue
    const items = list.map(upgradeType).filter(valid).map((x) => cleanEntries(x as T & { exercises?: unknown }))
    if (items.length) out[iso] = items
  }
  return out
}

/**
 * Version 8: assessments use the library of the activity they test.
 * - Library exercises of an assessment type move to the tested activity; one with
 *   the same name there already takes their place in every entry.
 * - Grip results on finger strength assessments become exercise entries of the
 *   finger strength lift with that name (added to the library if missing), 1 × 1 at the load reached.
 */
function migrateAssessments(data: Data) {
  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const replaced = new Map<string, string>()
  const library: Exercise[] = []
  for (const x of data.library) {
    const target = libraryType(x.type)
    if (!target || target === x.type) {
      library.push(x)
      continue
    }
    const twin = data.library.find((y) => y.type === target && sameName(y.name, x.name))
    if (twin) replaced.set(x.id, twin.id)
    else library.push({ ...x, type: target })
  }
  data.library = library

  function liftFor(name: string): Exercise {
    let x = library.find((y) => y.type === 'strength' && sameName(y.name, name))
    if (!x) {
      x = { id: crypto.randomUUID(), name, type: 'strength', sets: 3, reps: 5, weight: null }
      library.push(x)
    }
    return x
  }

  for (const byDay of [data.days, data.plans] as ByDay<Session | Plan>[]) {
    for (const list of Object.values(byDay)) {
      for (const item of list) {
        for (const e of item.exercises ?? []) e.exerciseId = replaced.get(e.exerciseId) ?? e.exerciseId
        const legacy = item as { results?: LegacyResult[] }
        for (const r of legacy.results ?? []) {
          const lift = liftFor(LEGACY_GRIPS[r.grip])
          ;(item.exercises ??= []).push({ id: crypto.randomUUID(), exerciseId: lift.id, name: lift.name, sets: 1, reps: 1, weight: r.kg })
        }
        delete legacy.results
        if (kgOnly(item.type)) for (const e of item.exercises ?? []) Object.assign(e, { sets: 1, reps: 1 })
      }
    }
  }
}

function seedLibrary(): Exercise[] {
  return SEED_LIBRARY.map((x) => ({ ...x, id: crypto.randomUUID() }))
}

/**
 * Reads saved data. Version 1 had no plans; versions 1 and 2 had no library,
 * so they get the starting library. An empty library saved by version 3 stays empty.
 * Version 3 had one "climb" type; version 4 splits climbing, and old climbs become outdoor climbing.
 * Version 5 adds `results` (grip and kg) on finger strength assessments; older files have none.
 * Version 6 adds the conditioning exercises (pull-ups, biceps curls, wrist twists) to older libraries.
 * Version 7 turns the pull-ups, biceps curls and wrist twists activities into conditioning
 * strength and endurance (see LEGACY_TYPES); exercises, sessions and plans move with them.
 * Version 8 drops the separate assessment library and the grip results (see `migrateAssessments`).
 * Version 9 adds optional `rpe` and `hands` (per hand reps, kg, RPE) on exercise entries; older files load as they are.
 * Version 10 adds the imported route list (`routes`, empty in older files) and `crag` / `climbs` on outdoor climbing logs.
 * Version 11 adds optional `style` (onsight, redpoint, try) and `tries` on climbs; older files load as they are.
 * Version 12 adds an optional `rest` (seconds between sets) on library exercises; older files load as they are.
 */
function load(): Data {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyData()
    return fromSaved(JSON.parse(raw) as Saved)
  } catch {
    return emptyData()
  }
}

function emptyData(): Data {
  return { days: {}, plans: {}, library: seedLibrary(), routes: [] }
}

/** The stored file, as read back (any version). */
interface Saved {
  version?: number
  days?: unknown
  plans?: unknown
  library?: unknown
  routes?: unknown
}

/** Data from a saved file of any version up to this one, migrated and with invalid items dropped. */
function fromSaved(parsed: Saved): Data {
  const library = Array.isArray(parsed.library) ? parsed.library.map(upgradeType).filter(isExercise).map(validRest) : seedLibrary()
  // Before version 6 there were no conditioning exercises: add the starting ones that are missing.
  if ((parsed.version ?? 0) < 6 && Array.isArray(parsed.library)) {
    for (const x of CONDITIONING_SEED) {
      if (!library.some((e) => e.type === x.type && e.name === x.name)) library.push({ ...x, id: crypto.randomUUID() })
    }
  }
  const routes = Array.isArray(parsed.routes) ? parsed.routes.filter(isRoute) : []
  const data = { days: readByDay(parsed.days, isSession), plans: readByDay(parsed.plans, isPlan), library, routes }
  if ((parsed.version ?? 0) < 8) migrateAssessments(data)
  // Early version 10 climbs had no crag of their own: they take their session's.
  for (const list of Object.values(data.days)) {
    for (const s of list) for (const c of s.climbs ?? []) c.crag ??= s.crag ?? ''
  }
  return data
}

export const log = $state<Data>(load())

function serialize(data: Data): string {
  return JSON.stringify({ version: VERSION, days: data.days, plans: data.plans, library: data.library, routes: data.routes })
}

/** Called after each save made by an action (sync uses it to know there is something to upload). */
let changed: (() => void) | null = null

export function onChange(fn: (() => void) | null) {
  changed = fn
}

function save(notify = true) {
  try {
    localStorage.setItem(STORAGE_KEY, serialize(log))
  } catch (err) {
    console.error('Could not save training log', err)
  }
  if (notify) changed?.()
}

// Backup: a JSON file in the same shape as the stored data

/** Everything (logs, plans, library, route list) as the text of a backup file. */
export function exportData(): string {
  return serialize(log)
}

/** File name for a backup made on `iso`. */
export function backupName(iso: string): string {
  return `training-calendar-${iso}.json`
}

/** Counts shown before restoring a backup, and after. */
export interface DataSummary {
  sessions: number
  plans: number
  exercises: number
  routes: number
}

export function summarize(data: Data = log): DataSummary {
  const count = (byDay: ByDay<unknown>) => Object.values(byDay).reduce((n, list) => n + list.length, 0)
  return { sessions: count(data.days), plans: count(data.plans), exercises: data.library.length, routes: data.routes.length }
}

export type Backup = Data

/**
 * Reads a backup file: the data, migrated like a stored file, or why it can't be used.
 * Any version up to this one loads; a file from a newer version of the app is refused.
 */
export function readBackup(text: string): { data: Backup } | { error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { error: 'This file is not a training calendar backup (it isn’t valid JSON).' }
  }
  if (!isObject(parsed) || typeof parsed.version !== 'number' || !isObject(parsed.days)) {
    return { error: 'This file is not a training calendar backup.' }
  }
  if (parsed.version > VERSION) {
    return { error: 'This backup comes from a newer version of the app. Reload the page and try again.' }
  }
  return { data: fromSaved(parsed as Saved) }
}

/**
 * Replaces all data with `data` (a backup); returns the data it replaced, for Undo.
 * `fromSync`: the data came from the sync file, so it is not a change to upload.
 */
export function replaceData(data: Backup, fromSync = false): Backup {
  // A plain copy (the data is all JSON), so later changes to `log` don't reach it.
  const previous = JSON.parse(serialize(log)) as Backup
  log.days = data.days
  log.plans = data.plans
  log.library = data.library
  log.routes = data.routes
  save(!fromSync)
  return previous
}

function push<T>(map: ByDay<T>, iso: string, item: T) {
  if (map[iso]) map[iso].push(item)
  else map[iso] = [item]
}

function drop<T extends { id: string }>(map: ByDay<T>, iso: string, id: string) {
  const list = map[iso]
  if (!list) return
  const next = list.filter((x) => x.id !== id)
  if (next.length) map[iso] = next
  else delete map[iso]
}

// Logged sessions

export function sessionsOn(iso: string): Session[] {
  return log.days[iso] ?? []
}

/** Confirmed (non-draft) logged sessions on a day. */
export function confirmedSessionsOn(iso: string): Session[] {
  return sessionsOn(iso).filter((s) => !s.draft)
}

/** Distinct confirmed logged activity types on a day, in canonical order. */
export function typesOn(iso: string): ActivityType[] {
  return orderTypes(confirmedSessionsOn(iso).map((s) => s.type))
}

/** A library weight set from an assessment, with the value before, so it can be undone. */
export interface WeightChange {
  id: string
  name: string
  from: number | null
  to: number
}

/** Share of the load reached in a finger strength assessment used as the training weight. */
const TRAINING_SHARE = 0.8

/** 80% of an assessed load, rounded up to a whole kg (42.5 kg gives 34 kg, 43 kg gives 35 kg). */
export function trainingWeight(kg: number): number {
  // Round away float noise first: 42.5 × 0.8 is 34.000000000000004, which must stay 34.
  return Math.ceil(Math.round(kg * TRAINING_SHARE * 1000) / 1000)
}

/** A confirmed finger strength assessment of this lift after `iso`, with a load. */
function laterAssessment(iso: string, exerciseId: string): boolean {
  return Object.keys(log.days).some(
    (day) =>
      day > iso &&
      log.days[day].some(
        (s) => !s.draft && s.type === 'assess-strength' && s.exercises?.some((e) => e.exerciseId === exerciseId && e.weight !== null),
      ),
  )
}

/**
 * A finger strength assessment sets each tested lift's library weight to 80% of the
 * load reached, rounded up, unless a later assessment of that lift exists.
 */
function applyAssessment(iso: string, s: Session): WeightChange[] {
  if (s.type !== 'assess-strength') return []
  const changes: WeightChange[] = []
  for (const e of s.exercises ?? []) {
    const x = log.library.find((y) => y.id === e.exerciseId)
    if (e.weight === null || !x || laterAssessment(iso, x.id)) continue
    const to = trainingWeight(e.weight)
    if (x.weight === to) continue
    changes.push({ id: x.id, name: x.name, from: x.weight, to })
    x.weight = to
  }
  return changes
}

/** Undoes library weights set by an assessment. */
export function restoreWeights(changes: readonly WeightChange[]) {
  for (const c of changes) {
    const x = log.library.find((y) => y.id === c.id)
    if (x) x.weight = c.from
  }
  save()
}

/**
 * The session a new log of `type` on `iso` joins instead of starting another: outdoor
 * climbing keeps one session per day (the first one), however many times it is logged.
 */
export function sessionToJoin(iso: string, type: ActivityType): Session | undefined {
  return hasRoutes(type) ? sessionsOn(iso).find((s) => s.type === type) : undefined
}

/**
 * Folds every other outdoor climbing session of the day into the first one: climbs
 * (a route already there is not repeated), notes, plan and crag. The result is confirmed.
 */
function consolidate(iso: string, type: ActivityType) {
  const [target, ...rest] = sessionsOn(iso).filter((s) => s.type === type)
  if (!target || !rest.length) return
  for (const s of rest) {
    for (const c of s.climbs ?? []) {
      if (target.climbs?.some((t) => t.routeId === c.routeId)) continue
      // Assign a new list rather than push onto `??= []`: that would push onto the plain array, not the stored state.
      if (target.climbs) target.climbs.push(c)
      else target.climbs = [c]
    }
    target.notes = [target.notes, s.notes].filter((n) => n.trim()).join('\n\n')
    target.planId ??= s.planId
    if (s.crag) target.crag = s.crag
    drop(log.days, iso, s.id)
  }
  delete target.draft
}

/**
 * Confirms a draft log: it becomes a logged session shown in the year view. Outdoor
 * climbing joins the day's other outdoor session (`sessionToJoin` gives the one kept).
 * Returns the library weights a finger strength assessment changed (see `applyAssessment`).
 */
export function confirmSession(iso: string, id: string): WeightChange[] {
  const s = log.days[iso]?.find((x) => x.id === id)
  if (!s) return []
  delete s.draft
  if (hasRoutes(s.type)) consolidate(iso, s.type)
  // Finger strength assessments list every lift: the ones left without a load were not tested.
  // A 1 rep max has no RPE (older drafts may carry one).
  if (kgOnly(s.type) && s.exercises) {
    s.exercises = s.exercises.filter((e) => e.weight !== null)
    for (const e of s.exercises) {
      delete e.rpe
      if (e.hands) for (const h of Object.values(e.hands)) delete h.rpe
    }
    if (!s.exercises.length) delete s.exercises
  }
  const changes = applyAssessment(iso, s)
  save()
  return changes
}

/** Reopens a logged session for editing (it leaves the year view until confirmed again). */
export function editSession(iso: string, id: string) {
  const s = log.days[iso]?.find((x) => x.id === id)
  if (!s) return
  s.draft = true
  save()
}

/** Adds a logged session; a draft outdoor climbing log starts at the crag of the last one (`lastCrag`). */
export function addSession(iso: string, type: ActivityType, extra: Partial<Omit<Session, 'id' | 'type'>> = {}): string {
  const id = crypto.randomUUID()
  const session: Session = { id, type, notes: '', ...extra }
  if (session.draft && hasRoutes(type) && session.crag === undefined) {
    const crag = lastCrag(iso)
    if (crag) session.crag = crag
  }
  push(log.days, iso, session)
  save()
  return id
}

export function updateSession(iso: string, id: string, patch: Partial<Omit<Session, 'id'>>) {
  const s = log.days[iso]?.find((x) => x.id === id)
  if (!s) return
  Object.assign(s, patch)
  save()
}

export function removeSession(iso: string, id: string) {
  drop(log.days, iso, id)
  save()
}

// Plans

export function plansOn(iso: string): Plan[] {
  return log.plans[iso] ?? []
}

/**
 * A plan counts as done when a session completes it explicitly, or when a
 * session of the same type was logged that day without being tied to a plan.
 */
export function isPlanDone(iso: string, plan: Plan): boolean {
  return confirmedSessionsOn(iso).some((s) => s.planId === plan.id || (!s.planId && s.type === plan.type))
}

/** Draft log started from this plan and not confirmed yet, if any. */
export function draftLogFor(iso: string, plan: Plan): Session | undefined {
  return sessionsOn(iso).find((s) => s.draft && s.planId === plan.id)
}

/** Confirmed planned activity types on a day that are not done yet. */
export function openPlanTypes(iso: string): ActivityType[] {
  return orderTypes(plansOn(iso).filter((p) => !p.draft && !isPlanDone(iso, p)).map((p) => p.type))
}

/** Confirms a draft plan: it becomes planned and shows in the year view. */
export function confirmPlan(iso: string, id: string) {
  const p = log.plans[iso]?.find((x) => x.id === id)
  if (!p) return
  delete p.draft
  save()
}

/** Reopens a confirmed plan for editing (it leaves the year view until confirmed again). */
export function editPlan(iso: string, id: string) {
  const p = log.plans[iso]?.find((x) => x.id === id)
  if (!p) return
  p.draft = true
  save()
}

export function addPlan(iso: string, type: ActivityType, note = ''): string {
  const id = crypto.randomUUID()
  push(log.plans, iso, { id, type, note })
  save()
  return id
}

/** Days with logged sessions, newest first, strictly before `iso`. */
function loggedDaysBefore(iso: string): string[] {
  return Object.keys(log.days)
    .filter((d) => d < iso)
    .sort()
    .reverse()
}

/** Most recent logged session of `type` before `iso` that has exercises. */
export function lastSessionBefore(iso: string, type: ActivityType): { iso: string; session: Session } | undefined {
  for (const day of loggedDaysBefore(iso)) {
    const list = log.days[day].filter((s) => !s.draft && s.type === type && s.exercises?.length)
    if (list.length) return { iso: day, session: list[list.length - 1] }
  }
  return undefined
}

/**
 * Most recent logged set groups of one exercise before `iso` (every entry of it in
 * that session, in order), in sessions of `type` (training and its assessment share
 * exercises but not their history).
 */
export function lastEntriesBefore(
  iso: string,
  exerciseId: string,
  type: ActivityType,
): { iso: string; entries: ExerciseEntry[] } | undefined {
  for (const day of loggedDaysBefore(iso)) {
    for (const s of [...log.days[day]].reverse()) {
      if (s.draft || s.type !== type) continue
      const entries = s.exercises?.filter((e) => e.exerciseId === exerciseId) ?? []
      if (entries.length) return { iso: day, entries }
    }
  }
  return undefined
}

/** First set group of `lastEntriesBefore`: the most recent logged values for one exercise. */
export function lastEntryBefore(
  iso: string,
  exerciseId: string,
  type: ActivityType,
): { iso: string; entry: ExerciseEntry } | undefined {
  const last = lastEntriesBefore(iso, exerciseId, type)
  return last && { iso: last.iso, entry: last.entries[0] }
}

/**
 * Training weight for a finger strength lift on `iso`: 80% of the load reached in
 * the latest confirmed finger strength assessment of it before that day, if any.
 */
export function assessedWeight(iso: string, exerciseId: string): number | undefined {
  const prev = lastEntryBefore(iso, exerciseId, 'assess-strength')
  return prev && prev.entry.weight !== null ? trainingWeight(prev.entry.weight) : undefined
}

/**
 * Entry with the training weight from an assessment: 80% of the load reached. A
 * split assessment gives each hand 80% of its own load (and splits the entry).
 */
function fromAssessment(entry: ExerciseEntry, test: ExerciseEntry): ExerciseEntry {
  const load = (h?: Hand) => {
    const w = h && test.hands ? test.hands[h].weight : test.weight
    return w === null ? null : trainingWeight(w)
  }
  if (!test.hands && !entry.hands) return { ...entry, weight: load() }
  const hand = (h: Hand): HandValues => ({ reps: entry.hands?.[h].reps ?? entry.reps, weight: load(h) })
  return mirrorWeaker({ ...entry, hands: { left: hand('left'), right: hand('right') } })
}

/**
 * Weight to start `entry` from on `iso`. Finger strength training takes 80% of the
 * latest assessment when that is newer than the last session with the lift (or there
 * is none). Otherwise plans of strength training add `PLAN_STEP_KG` to the last weight
 * used; logs and other activities keep it.
 */
function withStartWeight(entry: ExerciseEntry, type: ActivityType, iso: string, planned: boolean): ExerciseEntry {
  const last = lastEntryBefore(iso, entry.exerciseId, type)
  if (type === 'strength') {
    const test = lastEntryBefore(iso, entry.exerciseId, 'assess-strength')
    if (test && test.entry.weight !== null && (!last || test.iso >= last.iso)) return fromAssessment(entry, test.entry)
  }
  if (planned && progresses(type) && last) return mapWeights(entry, (kg) => kg + PLAN_STEP_KG)
  return entry
}

/**
 * Starts a draft plan prefilled with the exercises (sets, reps, kg) of the last
 * logged session of the same type, so progression starts from what was done:
 * strength training weights go up by `PLAN_STEP_KG`, and finger strength takes 80% of
 * the latest assessment instead when it is newer than that session.
 * It shows in the year view once confirmed with `confirmPlan`.
 */
export function addPlanFromLast(iso: string, type: ActivityType): string {
  const id = crypto.randomUUID()
  const plan: Plan = { id, type, note: '', draft: true }
  const prev = lastSessionBefore(iso, type)
  if (prev) {
    plan.exercises = copyEntries(prev.session.exercises!).map((e) => withStartWeight(e, type, iso, true))
    plan.basedOn = prev.iso
  }
  push(log.plans, iso, plan)
  save()
  return id
}

export function updatePlan(iso: string, id: string, patch: Partial<Omit<Plan, 'id'>>) {
  const p = log.plans[iso]?.find((x) => x.id === id)
  if (!p) return
  Object.assign(p, patch)
  save()
}

export function removePlan(iso: string, id: string) {
  drop(log.plans, iso, id)
  save()
}

/**
 * Moves a plan to another day, keeping its id, cycle and exercises. Returns
 * false if the plan is not on `from`.
 */
export function movePlan(from: string, to: string, id: string): boolean {
  const plan = plansOn(from).find((p) => p.id === id)
  if (!plan || from === to) return false
  const copy = $state.snapshot(plan) as Plan
  drop(log.plans, from, id)
  push(log.plans, to, copy)
  save()
  return true
}

/** Moves a plan by `days` (e.g. -1 or 1). Returns the new day, or undefined if nothing moved. */
export function shiftPlan(iso: string, id: string, days: number): string | undefined {
  const to = addDays(iso, days)
  return movePlan(iso, to, id) ? to : undefined
}

/**
 * Starts logging a planned session: a draft log with the plan's type, note and
 * exercises, to adjust to what was actually done and then confirm with
 * `confirmSession`. Returns the new session id. Outdoor climbing already logged that
 * day reopens that session instead (one per day, see `sessionToJoin`).
 */
export function completePlan(iso: string, planId: string): string | undefined {
  const plan = plansOn(iso).find((p) => p.id === planId)
  if (!plan) return undefined
  // Outdoor climbing already logged that day: reopen that session for this plan.
  const joined = sessionToJoin(iso, plan.type)
  if (joined) {
    joined.planId ??= planId
    joined.draft = true
    save()
    return joined.id
  }
  const extra: Partial<Session> = { notes: plan.note, planId, draft: true }
  if (plan.exercises?.length) extra.exercises = copyEntries(plan.exercises)
  return addSession(iso, plan.type, extra)
}

/**
 * Writes an expanded cycle into the plan. With `replace`, existing plans in
 * [from, to] are cleared first; logged sessions are never touched.
 */
export function applyCycle(
  days: PlannedDay[],
  options: { from: string; to: string; replace: boolean; name?: string },
) {
  if (options.replace) {
    for (const iso of Object.keys(log.plans)) {
      if (iso >= options.from && iso <= options.to) delete log.plans[iso]
    }
  }
  for (const day of days) {
    for (const type of day.types) {
      const plan: Plan = { id: crypto.randomUUID(), type, note: day.note }
      if (options.name) plan.cycle = options.name
      // Each exercise goes to the plan of its own activity type.
      const mine = day.exercises.filter((e) => exerciseType(e) === type)
      if (mine.length) plan.exercises = copyEntries(mine)
      push(log.plans, day.iso, plan)
    }
  }
  save()
}

// Exercise library

/**
 * Library exercises offered for `type`: its own for training, those of the tested
 * activity for assessments, none for climbing and bouldering.
 */
export function exercisesFor(type: ActivityType): Exercise[] {
  const own = libraryType(type)
  return own ? log.library.filter((x) => x.type === own) : []
}

export function addExercise(type: ActivityType): string {
  const id = crypto.randomUUID()
  log.library.push({ id, name: '', type, sets: 3, reps: 5, weight: null })
  save()
  return id
}

export function updateExercise(id: string, patch: Partial<Omit<Exercise, 'id' | 'type'>>) {
  const x = log.library.find((e) => e.id === id)
  if (!x) return
  Object.assign(x, patch)
  save()
}

/** Rest between sets of a library exercise: its own, or the activity's default. */
export function restOf(exerciseId: string, type: ActivityType): number {
  return log.library.find((x) => x.id === exerciseId)?.rest ?? restSeconds(type)
}

/** The exercise is still in the library (so its rest length can be changed). */
export function inLibrary(exerciseId: string): boolean {
  return log.library.some((x) => x.id === exerciseId)
}

/** Sets a library exercise's rest between sets (seconds, kept within bounds). */
export function setRest(exerciseId: string, seconds: number) {
  const x = log.library.find((e) => e.id === exerciseId)
  if (!x) return
  x.rest = Math.min(REST_MAX, Math.max(REST_MIN, Math.round(seconds)))
  save()
}

/** Removes from the library only; past entries keep their name snapshot. */
export function removeExercise(id: string) {
  log.library = log.library.filter((e) => e.id !== id)
  save()
}

/** Activity type of an entry's library exercise, if it still exists. */
export function exerciseType(entry: ExerciseEntry): ActivityType | undefined {
  return log.library.find((x) => x.id === entry.exerciseId)?.type
}

/** Current library name, or the saved snapshot if the exercise was deleted. */
export function entryName(entry: ExerciseEntry): string {
  return log.library.find((x) => x.id === entry.exerciseId)?.name || entry.name || 'Exercise'
}

// Route list and climbs (outdoor climbing logs)

/** Replaces the route list with an imported one; returns the list it replaced, for Undo. Logged climbs keep their snapshots. */
export function importRoutes(routes: Route[]): Route[] {
  const previous = $state.snapshot(log.routes) as Route[]
  log.routes = routes
  save()
  return previous
}

function sessionAt(iso: string, id: string): Session | undefined {
  return log.days[iso]?.find((x) => x.id === id)
}

/** Sets the crag routes are picked from; climbs at other crags that day stay. */
export function setCrag(iso: string, id: string, crag: string) {
  const s = sessionAt(iso, id)
  if (!s) return
  if (crag) s.crag = crag
  else delete s.crag
  save()
}

/** Adds a route of the list to a log, as a snapshot; the log's crag becomes the route's. Returns the climb id. */
export function addClimb(iso: string, id: string, routeId: number): string | undefined {
  const s = sessionAt(iso, id)
  const route = log.routes.find((r) => r.id === routeId)
  if (!s || !route) return undefined
  s.crag = route.crag
  const climb = climbFrom(route)
  if (s.climbs) s.climbs.push(climb)
  else s.climbs = [climb]
  save()
  return climb.id
}

export function removeClimb(iso: string, id: string, climbId: string) {
  const s = sessionAt(iso, id)
  if (!s?.climbs) return
  s.climbs = s.climbs.filter((c) => c.id !== climbId)
  if (!s.climbs.length) delete s.climbs
  save()
}

/**
 * Sets how a climb went. A try counts 1 try until changed; a redpoint counts tries only
 * when entered; switching between the two keeps the count, and an onsight drops it.
 */
export function setClimbStyle(iso: string, id: string, climbId: string, style: ClimbStyle) {
  const c = sessionAt(iso, id)?.climbs?.find((x) => x.id === climbId)
  if (!c) return
  c.style = style
  if (style === 'try') c.tries ??= 1
  else if (!hasTries(style)) delete c.tries
  save()
}

/**
 * Sets how many tries a try or a redpoint took (a whole number, 1 to MAX_TRIES);
 * `undefined` clears a redpoint's count. Other values, and other styles, are ignored.
 */
export function setClimbTries(iso: string, id: string, climbId: string, tries: number | undefined) {
  const c = sessionAt(iso, id)?.climbs?.find((x) => x.id === climbId)
  if (!c || !hasTries(c.style)) return
  if (tries === undefined) {
    if (c.style !== 'redpoint') return
    delete c.tries
  } else if (isTries(tries)) c.tries = tries
  else return
  save()
}

/** Crag of the most recent confirmed log with routes on or before `iso` that is still in the route list. */
export function lastCrag(iso: string): string | undefined {
  for (const day of Object.keys(log.days).filter((d) => d <= iso).sort().reverse()) {
    for (const s of [...log.days[day]].reverse()) {
      if (!s.draft && hasRoutes(s.type) && s.crag && log.routes.some((r) => r.crag === s.crag)) return s.crag
    }
  }
  return undefined
}

// Exercise entries on a logged session or a plan

export type EntryOwner = { kind: 'session' | 'plan'; iso: string; id: string }

function ownerOf(o: EntryOwner): Session | Plan | undefined {
  const list: (Session | Plan)[] | undefined = o.kind === 'session' ? log.days[o.iso] : log.plans[o.iso]
  return list?.find((x) => x.id === o.id)
}

export function entriesOf(o: EntryOwner): ExerciseEntry[] {
  return ownerOf(o)?.exercises ?? []
}

/**
 * Library exercise as entries for an activity of `type` (default: the exercise's
 * own): every set group logged for it the last time in that activity before `iso`
 * if any, else one with its defaults; weights follow `withStartWeight` (`planned`: a
 * day's plan, not a log or a cycle pattern). Finger strength assessments get one
 * 1 × 1 entry with an empty load to fill in. Finger assessments start per hand
 * (`handsByDefault`).
 */
export function entriesForDay(exerciseId: string, iso: string, type?: ActivityType, planned = false): ExerciseEntry[] {
  const x = log.library.find((e) => e.id === exerciseId)
  if (!x) return []
  const t = type ?? x.type
  const prev = lastEntriesBefore(iso, exerciseId, t)
  if (kgOnly(t)) {
    // An empty load to fill in for each hand.
    const entry: ExerciseEntry = { ...entryFrom(x), sets: 1, reps: 1, weight: null }
    return [{ ...entry, ...splitHands(entry) }]
  }
  const start = prev ? prev.entries.map((e) => ({ ...withoutRpe(e), id: crypto.randomUUID(), name: x.name })) : [entryFrom(x)]
  return start
    .map((e) => withStartWeight(e, t, iso, planned))
    .map((e) => (handsByDefault(t) && !e.hands ? { ...e, ...splitHands(e) } : e))
}

/** First set group of `entriesForDay` (cycle patterns plan one per exercise). */
export function entryForDay(
  exerciseId: string,
  iso: string,
  type?: ActivityType,
  planned = false,
): ExerciseEntry | undefined {
  return entriesForDay(exerciseId, iso, type, planned)[0]
}

/**
 * Adds a library exercise, prefilled from the last time it was logged (every set
 * group) or its defaults; plans step strength up. Returns the first entry's id.
 */
export function addEntry(o: EntryOwner, exerciseId: string): string | undefined {
  const owner = ownerOf(o)
  const entries = owner ? entriesForDay(exerciseId, o.iso, owner.type, o.kind === 'plan') : []
  if (!owner || !entries.length) return undefined
  // Assign a new list rather than push onto `??= []`: that would push onto the plain array, not the stored state.
  if (owner.exercises) owner.exercises.push(...entries)
  else owner.exercises = entries
  save()
  return entries[0].id
}

/**
 * Adds another set group to the exercise of `entryId`, after its last one, starting
 * from that group's values (sets, reps, kg, per hand; no RPE). Returns its id.
 */
export function addSetGroup(o: EntryOwner, entryId: string): string | undefined {
  const list = ownerOf(o)?.exercises
  const entry = list?.find((e) => e.id === entryId)
  if (!list || !entry) return undefined
  const at = list.findLastIndex((e) => e.exerciseId === entry.exerciseId)
  const added = { ...withoutRpe(list[at]), id: crypto.randomUUID() }
  list.splice(at + 1, 0, added)
  save()
  return added.id
}

/**
 * Adds every library exercise of the owner's activity that is not in it yet, each as
 * `addEntry` would (last values or defaults; plans step strength up), so a new draft
 * shows them all ready to fill in. Returns the ids of the added entries.
 */
export function addMissingEntries(o: EntryOwner): string[] {
  const owner = ownerOf(o)
  if (!owner) return []
  const have = new Set(owner.exercises?.map((e) => e.exerciseId))
  return exercisesFor(owner.type)
    .filter((x) => !have.has(x.id))
    .map((x) => addEntry(o, x.id))
    .filter((id): id is string => !!id)
}

export function updateEntry(o: EntryOwner, entryId: string, patch: EntryPatch) {
  const entry = ownerOf(o)?.exercises?.find((e) => e.id === entryId)
  if (!entry) return
  for (const [key, value] of Object.entries(patch) as [keyof EntryPatch, unknown][]) {
    if (value === undefined) delete (entry as Partial<ExerciseEntry>)[key]
    else Object.assign(entry, { [key]: value })
  }
  save()
}

export function removeEntry(o: EntryOwner, entryId: string) {
  const owner = ownerOf(o)
  if (!owner?.exercises) return
  owner.exercises = owner.exercises.filter((e) => e.id !== entryId)
  if (!owner.exercises.length) delete owner.exercises
  save()
}

// Assessment results

/** Confirmed logged sessions of an assessment type, newest first. */
export function resultsFor(type: ActivityType): { iso: string; session: Session }[] {
  const out: { iso: string; session: Session }[] = []
  for (const iso of Object.keys(log.days).sort().reverse()) {
    for (const session of [...log.days[iso]].reverse()) {
      if (!session.draft && session.type === type) out.push({ iso, session })
    }
  }
  return out
}

/**
 * Latest confirmed assessment that tested a library exercise (on or before `until`
 * when given): its day, assessment type and that exercise's entries there (each set
 * group; per hand when split). Undefined when it was never assessed.
 */
export function latestAssessment(
  exerciseId: string,
  until?: string,
): { iso: string; type: ActivityType; entries: ExerciseEntry[] } | undefined {
  for (const iso of Object.keys(log.days).sort().reverse()) {
    if (until && iso > until) continue
    for (const s of [...log.days[iso]].reverse()) {
      if (s.draft || GROUP_OF[s.type] !== 'assessment') continue
      const entries = s.exercises?.filter((e) => e.exerciseId === exerciseId) ?? []
      if (entries.length) return { iso, type: s.type, entries }
    }
  }
  return undefined
}

// Bulk plan and log (several days picked at once)

/** Something added by a bulk action, so it can be undone. */
export interface Added {
  kind: 'plan' | 'session'
  iso: string
  id: string
}

/** Same entries with each weight `steps` × `PLAN_STEP_KG` heavier (empty weights stay empty). */
function stepUp(list: readonly ExerciseEntry[], steps: number): ExerciseEntry[] {
  return copyEntries(list).map((e) => (steps === 0 ? e : mapWeights(e, (kg) => kg + steps * PLAN_STEP_KG)))
}

/**
 * Plans `type` on every picked day that can still be planned and has no plan of
 * that type yet. Each plan is confirmed and gets a copy of `exercises` when given
 * (chosen in the bulk panel), else the exercises of the last logged session of
 * that type before its day. Chosen strength exercises step up `PLAN_STEP_KG` per
 * planned day: the first day gets `firstStep` steps (1 when an earlier day already
 * has the chosen values), the next one more, and so on.
 */
export function bulkPlan(
  days: Iterable<string>,
  type: ActivityType,
  today?: string,
  exercises?: readonly ExerciseEntry[],
  firstStep = 0,
): Added[] {
  const out: Added[] = []
  let step = firstStep
  for (const iso of [...days].sort()) {
    if (!canPlan(iso, today) || plansOn(iso).some((p) => p.type === type)) continue
    const id = exercises ? addPlan(iso, type) : addPlanFromLast(iso, type)
    if (exercises?.length) updatePlan(iso, id, { exercises: progresses(type) ? stepUp(exercises, step++) : copyEntries(exercises) })
    confirmPlan(iso, id)
    out.push({ kind: 'plan', iso, id })
  }
  return out
}

/** Logs `type` (confirmed, no details) on every picked day up to today that has no log of that type yet. */
export function bulkLog(days: Iterable<string>, type: ActivityType, today?: string): Added[] {
  const out: Added[] = []
  for (const iso of [...days].sort()) {
    if (!canLog(iso, today) || sessionsOn(iso).some((x) => x.type === type)) continue
    out.push({ kind: 'session', iso, id: addSession(iso, type) })
  }
  return out
}

/** Undoes a bulk action. */
export function removeAdded(list: readonly Added[]) {
  for (const a of list) {
    if (a.kind === 'plan') drop(log.plans, a.iso, a.id)
    else drop(log.days, a.iso, a.id)
  }
  save()
}

// Bulk plan edits

/** Number of confirmed planned sessions on the given days (drafts are not planned yet). */
export function countPlans(days: Iterable<string>): number {
  let n = 0
  for (const iso of days) n += plansOn(iso).filter((p) => !p.draft).length
  return n
}

/**
 * Deletes every confirmed plan on the given days (logged sessions and drafts stay).
 * Returns what was removed so it can be restored with `restorePlans`.
 */
export function removePlansOn(days: Iterable<string>): ByDay<Plan> {
  const removed: ByDay<Plan> = {}
  for (const iso of days) {
    const list = log.plans[iso]
    const gone = list?.filter((p) => !p.draft) ?? []
    if (!gone.length) continue
    removed[iso] = $state.snapshot(gone) as Plan[]
    const kept = list.filter((p) => p.draft)
    if (kept.length) log.plans[iso] = kept
    else delete log.plans[iso]
  }
  save()
  return removed
}

/** Puts plans back after `removePlansOn`, keeping any added since. */
export function restorePlans(removed: ByDay<Plan>) {
  for (const [iso, list] of Object.entries(removed)) {
    log.plans[iso] = [...list, ...(log.plans[iso] ?? [])]
  }
  save()
}
