// Day cells, shared by the year grid and the month grid: fill, planned bar and accessible name.
import { weeksOfMonth, type Day } from './dates'
import { ACTIVITY_LABEL, openPlanTypes, sessionsOn, typesOn, type ActivityType } from './store.svelte'

const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Solid colour, or a diagonal split for several types. Always an image so it can layer. */
export function paint(types: readonly ActivityType[]): string | undefined {
  if (types.length === 0) return undefined
  if (types.length === 1) return `linear-gradient(var(--color-${types[0]}), var(--color-${types[0]}))`
  const step = 100 / types.length
  const stops = types.map((t, i) => `var(--color-${t}) ${i * step}% ${(i + 1) * step}%`)
  return `linear-gradient(135deg, ${stops.join(', ')})`
}

/** Horizontal segments, one per planned type, for the bar along the bottom of the cell. */
export function bar(types: readonly ActivityType[]): string | undefined {
  if (types.length === 0) return undefined
  const step = 100 / types.length
  const stops = types.map((t, k) => `var(--color-${t}) ${k * step}% ${(k + 1) * step}%`)
  return `linear-gradient(90deg, ${stops.join(', ')})`
}

const names = (types: readonly ActivityType[]) => types.map((t) => ACTIVITY_LABEL[t]).join(', ')

/** "Monday 7 December, done: Finger strength; planned: Outdoor climbing". */
export function dayLabel(day: Day, done: readonly ActivityType[], planned: readonly ActivityType[], today: string): string {
  const date = longDate.format(new Date(Date.UTC(day.year, day.month, day.date)))
  const parts: string[] = []
  if (done.length) {
    const count = sessionsOn(day.iso).length
    parts.push(`done: ${names(done)}${count > done.length ? ` (${count} sessions)` : ''}`)
  }
  if (planned.length) parts.push(`${day.iso < today ? 'missed' : 'planned'}: ${names(planned)}`)
  return `${date}, ${parts.length ? parts.join('; ') : 'nothing logged'}`
}

const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/**
 * A month in a few words, for the phone's year view where each month is one button:
 * "December 2026: 14 days logged, 3 days planned" (missed: plans of past days not done).
 */
export function monthSummary(
  year: number,
  month: number,
  today: string,
  done: (iso: string) => readonly ActivityType[] = typesOn,
  planned: (iso: string) => readonly ActivityType[] = openPlanTypes,
): string {
  let logged = 0
  let ahead = 0
  let missed = 0
  for (const week of weeksOfMonth(year, month)) {
    for (const day of week.days) {
      if (!day) continue
      if (done(day.iso).length) logged++
      if (planned(day.iso).length) {
        if (day.iso < today) missed++
        else ahead++
      }
    }
  }
  const parts: string[] = []
  if (logged) parts.push(`${days(logged)} logged`)
  if (ahead) parts.push(`${days(ahead)} planned`)
  if (missed) parts.push(`${days(missed)} missed`)
  return `${monthYear.format(new Date(Date.UTC(year, month, 1)))}: ${parts.length ? parts.join(', ') : 'nothing logged'}`
}
