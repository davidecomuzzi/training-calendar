// Live training on today's log: sets ticked off and the rest countdown after each one,
// per set group (entry id). Kept in its own localStorage key so a reload or a killed Home
// Screen app comes back where it was; not part of the log, never synced or backed up.

import { readProgress, secondsLeft, toggleSet, type SetProgress } from './sets-done'

const WORKOUT_KEY = 'training-calendar.workout'
/** Vibrate at the end only when the countdown was seen ending (not on coming back much later). */
const ALERT_WINDOW_MS = 2000

const progress: Record<string, SetProgress> = $state(load())

/** The clock the countdowns read; it ticks only while one is running. */
const clock = $state({ now: Date.now() })
let ticking: ReturnType<typeof setInterval> | undefined

function load(): Record<string, SetProgress> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(WORKOUT_KEY)
    return raw ? readProgress(JSON.parse(raw), Date.now()) : {}
  } catch {
    return {}
  }
}

function save() {
  try {
    localStorage.setItem(WORKOUT_KEY, JSON.stringify(progress))
  } catch {
    // Storage full or blocked: the ticks still work until the page closes.
  }
}

function running(now: number): boolean {
  return Object.values(progress).some((p) => p.restEnd !== undefined && p.restEnd > now)
}

function tick() {
  const before = clock.now
  const now = Date.now()
  clock.now = now
  // A countdown just ended: a short buzz where the device can (not iOS Safari).
  const ended = Object.values(progress).some((p) => p.restEnd !== undefined && p.restEnd > before && p.restEnd <= now)
  if (ended && now - before < ALERT_WINDOW_MS) navigator.vibrate?.([200, 100, 200])
  if (!running(now)) stopTicking()
}

function startTicking() {
  clock.now = Date.now()
  ticking ??= setInterval(tick, 250)
}

function stopTicking() {
  clearInterval(ticking)
  ticking = undefined
}

if (typeof window !== 'undefined' && running(Date.now())) startTicking()

/** Ticked sets of a set group, by index from 0. */
export function setsDone(entryId: string): readonly number[] {
  return progress[entryId]?.done ?? []
}

/**
 * The set group's countdown: seconds left while running, 0 once it ended (until the next
 * set or Stop), undefined when there is none.
 */
export function restLeft(entryId: string): number | undefined {
  const end = progress[entryId]?.restEnd
  return end === undefined ? undefined : secondsLeft(end, clock.now)
}

/** Ticks a set and starts the rest countdown, or unticks it and stops the countdown. */
export function toggleDone(entryId: string, index: number, restSeconds: number) {
  const p = progress[entryId] ?? { done: [], at: 0 }
  const done = toggleSet(p.done, index)
  const ticked = done.length > p.done.length
  const now = Date.now()
  progress[entryId] = { done, at: now, ...(ticked ? { restEnd: now + restSeconds * 1000 } : {}) }
  if (ticked) startTicking()
  save()
}

/** Stops (or clears, once ended) the set group's countdown; the ticks stay. */
export function stopRest(entryId: string) {
  const p = progress[entryId]
  if (!p) return
  progress[entryId] = { done: p.done, at: Date.now() }
  save()
}
