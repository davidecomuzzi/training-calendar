// Calendar math. All dates are handled as UTC midnight so daylight-saving
// changes never shift a day. ISO strings (YYYY-MM-DD) are the storage keys.

const DAY_MS = 86_400_000

export interface Day {
  iso: string
  year: number
  /** 0-11 */
  month: number
  /** 1-31 */
  date: number
  /** 0 = Monday ... 6 = Sunday */
  weekday: number
}

export interface Week {
  /** ISO 8601 week number */
  number: number
  /** Monday to Sunday; null where the day falls outside the year */
  days: (Day | null)[]
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function todayISO(now = new Date()): string {
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))
}

export function addDays(iso: string, n: number): string {
  return toISO(new Date(fromISO(iso).getTime() + n * DAY_MS))
}

export function dayOf(iso: string): Day {
  const d = fromISO(iso)
  return {
    iso,
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    date: d.getUTCDate(),
    weekday: (d.getUTCDay() + 6) % 7,
  }
}

/** ISO 8601 week number: the week belongs to the year that holds its Thursday. */
export function isoWeek(iso: string): number {
  const d = fromISO(iso)
  const thursday = new Date(d.getTime() + (3 - ((d.getUTCDay() + 6) % 7)) * DAY_MS)
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  return Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1
}

/** Weeks (Monday first) covering every day of the year. */
export function weeksOfYear(year: number): Week[] {
  const jan1 = toISO(new Date(Date.UTC(year, 0, 1)))
  let monday = addDays(jan1, -dayOf(jan1).weekday)
  const weeks: Week[] = []
  while (fromISO(monday).getUTCFullYear() <= year || weeks.length === 0) {
    const days: (Day | null)[] = []
    for (let i = 0; i < 7; i++) {
      const day = dayOf(addDays(monday, i))
      days.push(day.year === year ? day : null)
    }
    if (days.every((d) => d === null)) break
    weeks.push({ number: isoWeek(monday), days })
    monday = addDays(monday, 7)
  }
  return weeks
}

/** Weeks (Monday first) covering one month; days of other months are null. */
export function weeksOfMonth(year: number, month: number): Week[] {
  const first = toISO(new Date(Date.UTC(year, month, 1)))
  let monday = addDays(first, -dayOf(first).weekday)
  const weeks: Week[] = []
  while (true) {
    const days: (Day | null)[] = []
    for (let i = 0; i < 7; i++) {
      const day = dayOf(addDays(monday, i))
      days.push(day.year === year && day.month === month ? day : null)
    }
    if (days.every((d) => d === null)) break
    weeks.push({ number: isoWeek(monday), days })
    monday = addDays(monday, 7)
  }
  return weeks
}

export function clampToYear(iso: string, year: number): string {
  const first = `${year}-01-01`
  const last = `${year}-12-31`
  return iso < first ? first : iso > last ? last : iso
}

/** Sessions can be logged on today or earlier days, never ahead. */
export function canLog(iso: string, today = todayISO()): boolean {
  return iso <= today
}

/** Training can be planned for today or later days, never in the past. */
export function canPlan(iso: string, today = todayISO()): boolean {
  return iso >= today
}
