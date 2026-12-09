// Live training on today's log: sets ticked off (per set group, by entry id) and the rest
// countdown after each one (per exercise). Kept in its own localStorage key so a reload or a
// killed Home Screen app comes back where it was; not part of the log, never synced or backed up.

import { readWorkout, secondsLeft, toggleSet, type Workout } from './sets-done'

const WORKOUT_KEY = 'training-calendar.workout'
/** Vibrate at the end only when the countdown was seen ending (not on coming back much later). */
const ALERT_WINDOW_MS = 2000

const workout: Workout = $state(load())

/** The clock the countdowns read; it ticks only while one is running. */
const clock = $state({ now: Date.now() })
let ticking: ReturnType<typeof setInterval> | undefined

function load(): Workout {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(WORKOUT_KEY)
    return readWorkout(raw ? JSON.parse(raw) : null, Date.now())
  } catch {
    return { sets: {}, rests: {} }
  }
}

function save() {
  try {
    localStorage.setItem(WORKOUT_KEY, JSON.stringify(workout))
  } catch {
    // Storage full or blocked: the ticks still work until the page closes.
  }
}

function running(now: number): boolean {
  return Object.values(workout.rests).some((r) => r.end > now)
}

function tick() {
  const before = clock.now
  const now = Date.now()
  clock.now = now
  // A countdown just ended: a short buzz where the device can (not iOS Safari).
  const ended = Object.values(workout.rests).some((r) => r.end > before && r.end <= now)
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
  return workout.sets[entryId]?.done ?? []
}

/**
 * An exercise's countdown: seconds left while running, 0 once it ended (until the next
 * set or Stop), undefined when there is none.
 */
export function restLeft(key: string): number | undefined {
  const r = workout.rests[key]
  return r && secondsLeft(r.end, clock.now)
}

/**
 * Ticks a set of a set group and (re)starts its exercise's rest countdown (`key`), or
 * unticks it and stops the countdown.
 */
export function toggleDone(entryId: string, index: number, key: string, restSeconds: number) {
  const before = setsDone(entryId)
  const done = toggleSet(before, index)
  const now = Date.now()
  workout.sets[entryId] = { done, at: now }
  if (done.length > before.length) {
    workout.rests[key] = { end: now + restSeconds * 1000, at: now }
    startTicking()
  } else {
    delete workout.rests[key]
  }
  save()
}

/** Stops (or clears, once ended) an exercise's countdown; the ticks stay. */
export function stopRest(key: string) {
  delete workout.rests[key]
  save()
}
