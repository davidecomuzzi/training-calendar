// Exercise types and input parsing. Plain module (no runes).

import type { ActivityType } from './activities'

/** A library exercise with default prescription. */
export interface Exercise {
  id: string
  name: string
  type: ActivityType
  sets: number
  reps: number
  /** Load in kg; null when not used. */
  weight: number | null
  /** Rest between sets in seconds, set from the set tracker; unset: the activity's (`restSeconds`). */
  rest?: number
}

/** Rest lengths: 15 seconds to 10 minutes, in 15 second steps. */
export const REST_STEP = 15
export const REST_MIN = 15
export const REST_MAX = 600

/** A valid rest length: whole seconds within `REST_MIN` to `REST_MAX`. */
export function isRest(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= REST_MIN && n <= REST_MAX
}

/** One step shorter (-1) or longer (1), onto the 15 second grid and within bounds. */
export function stepRest(seconds: number, dir: -1 | 1): number {
  const next = dir > 0 ? Math.floor(seconds / REST_STEP) * REST_STEP + REST_STEP : Math.ceil(seconds / REST_STEP) * REST_STEP - REST_STEP
  return Math.min(REST_MAX, Math.max(REST_MIN, next))
}

export type Hand = 'left' | 'right'

export const HANDS: readonly Hand[] = ['left', 'right']

/** What one hand did when an entry is logged per hand: sets are shared, reps and kg are its own. */
export interface HandValues {
  reps: number
  weight: number | null
  /** Rate of perceived exertion, 1 to 10 in half steps; logs only. */
  rpe?: number
}

/** An exercise as done or planned on a given day (or in a cycle pattern). */
export interface ExerciseEntry {
  id: string
  exerciseId: string
  /** Name snapshot, shown if the exercise is later deleted from the library. */
  name: string
  sets: number
  /** Per hand: mirrors the weaker hand (see `weakerHand`). */
  reps: number
  /** Per hand: mirrors the weaker hand (see `weakerHand`). */
  weight: number | null
  /** Rate of perceived exertion, 1 to 10 in half steps; logs only. Per hand: on each hand instead. */
  rpe?: number
  /** Finger exercises logged or planned per hand. */
  hands?: Record<Hand, HandValues>
}

/** A change to an entry; `undefined` clears an optional field (`rpe`, `hands`). */
export type EntryPatch = Partial<Pick<ExerciseEntry, 'sets' | 'reps' | 'weight' | 'rpe' | 'hands'>>

/** Entry with the library exercise's defaults. */
export function entryFrom(x: Exercise): ExerciseEntry {
  return { id: crypto.randomUUID(), exerciseId: x.id, name: x.name, sets: x.sets, reps: x.reps, weight: x.weight }
}

/** The entry without RPE (on it and on each hand): effort belongs to the day it was logged. */
export function withoutRpe(e: ExerciseEntry): ExerciseEntry {
  const out = { ...e }
  delete out.rpe
  if (e.hands) {
    const hand = (h: HandValues) => ({ reps: h.reps, weight: h.weight })
    out.hands = { left: hand(e.hands.left), right: hand(e.hands.right) }
  }
  return out
}

/** Same entries with fresh ids and no RPE, for copying between days or plans. */
export function copyEntries(list: readonly ExerciseEntry[]): ExerciseEntry[] {
  return list.map((e) => ({ ...withoutRpe(e), id: crypto.randomUUID() }))
}

/**
 * The weaker hand: the lower load (a hand without a load counts only when neither
 * has one), then fewer reps; left on a tie.
 */
export function weakerHand(hands: Record<Hand, HandValues>): Hand {
  const { left: l, right: r } = hands
  if (l.weight !== r.weight) {
    if (l.weight === null) return 'right'
    if (r.weight === null) return 'left'
    return r.weight < l.weight ? 'right' : 'left'
  }
  return r.reps < l.reps ? 'right' : 'left'
}

/** The entry with `reps` and `weight` set from its weaker hand (unchanged when not per hand). */
export function mirrorWeaker(e: ExerciseEntry): ExerciseEntry {
  if (!e.hands) return e
  const h = e.hands[weakerHand(e.hands)]
  return { ...e, reps: h.reps, weight: h.weight }
}

/** Patch that logs the entry per hand, both hands starting from its current reps, kg and RPE. */
export function splitHands(e: ExerciseEntry): EntryPatch {
  const values = (): HandValues => ({ reps: e.reps, weight: e.weight, ...(e.rpe !== undefined && { rpe: e.rpe }) })
  return { hands: { left: values(), right: values() }, rpe: undefined }
}

/** Patch that goes back to one value for both hands, keeping the weaker hand's reps, kg and RPE. */
export function joinHands(e: ExerciseEntry): EntryPatch {
  if (!e.hands) return {}
  const h = e.hands[weakerHand(e.hands)]
  return { hands: undefined, reps: h.reps, weight: h.weight, rpe: h.rpe }
}

/** Patch that changes one hand's values, with `reps` and `weight` following the weaker hand. */
export function setHand(e: ExerciseEntry, hand: Hand, patch: Partial<HandValues>): EntryPatch {
  if (!e.hands) return {}
  const next = { ...e.hands[hand], ...patch }
  if (next.rpe === undefined) delete next.rpe
  const hands = { ...e.hands, [hand]: next }
  const { reps, weight } = mirrorWeaker({ ...e, hands })
  return { hands, reps, weight }
}

const round = (kg: number) => Math.round(kg * 100) / 100

/** The entry with every load (and each hand's) changed by `f`; empty loads stay empty. */
export function mapWeights(e: ExerciseEntry, f: (kg: number) => number): ExerciseEntry {
  const kg = (w: number | null) => (w === null ? null : round(f(w)))
  if (!e.hands) return { ...e, weight: kg(e.weight) }
  const hands = {
    left: { ...e.hands.left, weight: kg(e.hands.left.weight) },
    right: { ...e.hands.right, weight: kg(e.hands.right.weight) },
  }
  return mirrorWeaker({ ...e, hands })
}

/** One line of an entry's values: both hands, or one of them when logged per hand. */
export interface ValuesLine {
  hand?: Hand
  text: string
}

/**
 * Values as text, e.g. "3 × 5 · 30 kg · RPE 8", one line per hand when logged per
 * hand. `loadOnly` (finger strength assessments, a 1 rep max) shows the fixed 1 × 1 and the load,
 * never an RPE: "1 × 1 · 42.5 kg".
 */
export function valueLines(e: ExerciseEntry, loadOnly = false): ValuesLine[] {
  const text = (reps: number, weight: number | null, rpe?: number) => {
    const kg = weight !== null ? `${weight} kg` : undefined
    if (loadOnly) return `1 × 1 · ${kg ?? '–'}`
    const parts = [`${e.sets} × ${reps}`, kg]
    if (rpe !== undefined) parts.push(`RPE ${rpe}`)
    return parts.filter(Boolean).join(' · ')
  }
  if (!e.hands) return [{ text: text(e.reps, e.weight, e.rpe) }]
  return HANDS.map((hand) => ({ hand, text: text(e.hands![hand].reps, e.hands![hand].weight, e.hands![hand].rpe) }))
}

export const HAND_LABEL: Record<Hand, string> = { left: 'Left', right: 'Right' }

/** One-line text of `valueLines`, e.g. "Left 3 × 5 · 30 kg; Right 3 × 6 · 32 kg". */
export function valuesText(e: ExerciseEntry, loadOnly = false): string {
  return valueLines(e, loadOnly)
    .map((l) => (l.hand ? `${HAND_LABEL[l.hand]} ${l.text}` : l.text))
    .join('; ')
}

/** Whole number in range, or undefined to ignore the keystroke. */
export function parseCount(value: string, max: number): number | undefined {
  const n = Number(value)
  return value !== '' && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined
}

/** Weight in kg (comma or dot); empty means none; undefined means invalid. */
export function parseKg(value: string): number | null | undefined {
  if (value.trim() === '') return null
  const n = Number(value.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : undefined
}

/** Change in kg for one press of Up or Down in a weight field. */
export const KG_ARROW_STEP = 1

type ArrowKey = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>

/**
 * Up or Down with no modifier: it steps a weight field (the field cancels its default,
 * which moves the caret). With Shift, Alt, Ctrl or Cmd it keeps its usual text editing.
 */
export function isPlainArrow(ev: ArrowKey): boolean {
  return (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey
}

/**
 * New weight after a plain Up or Down (`isPlainArrow`) in a weight field holding
 * `value`: Up adds `KG_ARROW_STEP`, Down takes it off (never below 0 or above 1000 kg).
 * Empty counts as 0. Undefined for other keys, text that is not a weight, or when
 * nothing would change (Down on empty or 0).
 */
export function arrowKg(ev: ArrowKey, value: string): number | undefined {
  const kg = parseKg(value)
  if (!isPlainArrow(ev) || kg === undefined) return undefined
  const dir = ev.key === 'ArrowUp' ? 1 : -1
  const from = kg ?? 0
  const to = Math.min(1000, Math.max(0, Math.round((from + dir * KG_ARROW_STEP) * 100) / 100))
  return to === from ? undefined : to
}

/** RPE from 1 to 10 in half steps. */
export function isRpe(n: unknown): n is number {
  return typeof n === 'number' && n >= 1 && n <= 10 && Number.isInteger(n * 2)
}

/** RPE (comma or dot); empty means none (null); undefined means invalid. */
export function parseRpe(value: string): number | null | undefined {
  if (value.trim() === '') return null
  const n = Number(value.replace(',', '.'))
  return isRpe(n) ? n : undefined
}

/**
 * One exercise with its set groups: an entry is one group (sets × reps at one load),
 * and an exercise can have several, e.g. 4 × 4 at 50 kg then 5 × 5 at 60 kg.
 */
export interface EntryGroup {
  exerciseId: string
  entries: ExerciseEntry[]
}

/** Entries by exercise, in the order each exercise first appears; groups keep their order. */
export function groupEntries(list: readonly ExerciseEntry[]): EntryGroup[] {
  const out: EntryGroup[] = []
  for (const e of list) {
    const group = out.find((g) => g.exerciseId === e.exerciseId)
    if (group) group.entries.push(e)
    else out.push({ exerciseId: e.exerciseId, entries: [e] })
  }
  return out
}

/**
 * The load an assessment reached: the heaviest of its set groups. Per hand, each
 * group counts its weaker hand (as `weight` mirrors it), or `hand`'s own load when
 * given. Null when none has a load.
 */
export function assessedLoad(list: readonly ExerciseEntry[], hand?: Hand): number | null {
  const loads = list.map((e) => (hand && e.hands ? e.hands[hand].weight : e.weight)).filter((w): w is number => w !== null)
  return loads.length ? Math.max(...loads) : null
}

/** `kg` as a whole percentage of `load`, e.g. 34 of 42.5 is 80; undefined without both (or a zero load). */
export function percentOf(kg: number | null, load: number | null): number | undefined {
  return kg === null || !load ? undefined : Math.round((kg / load) * 100)
}

/**
 * The loads only, for a 1 rep max: "55 kg", per hand "L 50 kg, R 52.5 kg" ("–" for a
 * missing load); several groups joined with ", then ".
 */
export function loadsText(list: readonly ExerciseEntry[]): string {
  const kg = (w: number | null) => (w !== null ? `${w} kg` : '–')
  return list
    .map((e) => (e.hands ? `L ${kg(e.hands.left.weight)}, R ${kg(e.hands.right.weight)}` : kg(e.weight)))
    .join(', then ')
}

/** One-line text of several set groups, e.g. "4 × 4 · 50 kg, then 5 × 5 · 60 kg". */
export function groupsText(list: readonly ExerciseEntry[], loadOnly = false): string {
  return list.map((e) => valuesText(e, loadOnly)).join(', then ')
}
