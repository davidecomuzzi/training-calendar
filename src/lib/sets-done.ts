// Sets ticked off while training and the rest countdown after each one. Plain module (no runes).
// Live state only: kept apart from the log (its own localStorage key), never synced or backed up.

/** Ticked sets of one set group (entry id) on today's log. */
export interface Ticks {
  /** By index from 0, in ascending order. */
  done: number[]
  /** Last change, in milliseconds since the epoch (old records are dropped). */
  at: number
}

/** A rest countdown: one per exercise, restarted by every set ticked in any of its set groups. */
export interface Rest {
  /** When it ends, in milliseconds since the epoch. */
  end: number
  at: number
}

/** What is kept between reloads: ticks by entry id, countdowns by exercise key. */
export interface Workout {
  sets: Record<string, Ticks>
  rests: Record<string, Rest>
}

/** Progress older than this is dropped on load: a day's training is over. */
export const KEEP_MS = 24 * 60 * 60 * 1000

/** Ticks set `index`, or unticks it when it was done. */
export function toggleSet(done: readonly number[], index: number): number[] {
  return done.includes(index) ? done.filter((i) => i !== index) : [...done, index].sort((a, b) => a - b)
}

/** Whole seconds left until `end`, rounded up (0 once it has passed). */
export function secondsLeft(end: number, now: number): number {
  return Math.max(0, Math.ceil((end - now) / 1000))
}

/** "2:05", "0:09", "10:00". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "2 minutes 5 seconds", "1 minute", "9 seconds", for screen readers. */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  const parts = []
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`)
  if (s % 60 || !m) parts.push(`${s % 60} second${s % 60 === 1 ? '' : 's'}`)
  return parts.join(' ')
}

/** Records changed within `KEEP_MS` of `now`, read from storage (anything malformed is dropped). */
export function readWorkout(raw: unknown, now: number): Workout {
  const out: Workout = { sets: {}, rests: {} }
  if (!raw || typeof raw !== 'object') return out
  const { sets, rests } = raw as { sets?: unknown; rests?: unknown }
  const fresh = (x: unknown): x is Record<string, unknown> =>
    !!x && typeof x === 'object' && typeof (x as { at?: unknown }).at === 'number' && now - (x as { at: number }).at <= KEEP_MS
  for (const [id, t] of Object.entries(sets && typeof sets === 'object' ? sets : {})) {
    if (!fresh(t) || !Array.isArray(t.done)) continue
    out.sets[id] = { done: t.done.filter((i): i is number => Number.isInteger(i) && i >= 0), at: t.at as number }
  }
  for (const [key, r] of Object.entries(rests && typeof rests === 'object' ? rests : {})) {
    if (fresh(r) && typeof r.end === 'number') out.rests[key] = { end: r.end, at: r.at as number }
  }
  return out
}
