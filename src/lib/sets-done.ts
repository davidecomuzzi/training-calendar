// Sets ticked off while training and the rest countdown after each one. Plain module (no runes).
// Live state only: kept apart from the log (its own localStorage key), never synced or backed up.

/** One set group's progress on today's log. */
export interface SetProgress {
  /** Ticked sets, by index from 0, in ascending order. */
  done: number[]
  /** When the rest countdown ends, in milliseconds since the epoch; none when stopped. */
  restEnd?: number
  /** Last change, in milliseconds since the epoch (old records are dropped). */
  at: number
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
export function readProgress(raw: unknown, now: number): Record<string, SetProgress> {
  const out: Record<string, SetProgress> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const p = value as Partial<SetProgress> | null
    if (!p || typeof p.at !== 'number' || now - p.at > KEEP_MS || !Array.isArray(p.done)) continue
    const done = p.done.filter((i): i is number => Number.isInteger(i) && i >= 0)
    out[id] = { done, at: p.at, ...(typeof p.restEnd === 'number' ? { restEnd: p.restEnd } : {}) }
  }
  return out
}
