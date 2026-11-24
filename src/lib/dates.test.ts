import { describe, expect, it } from 'vitest'
import { addDays, canLog, canPlan, clampToYear, dayOf, isoWeek, weeksOfMonth, weeksOfYear } from './dates'

describe('isoWeek', () => {
  it('follows ISO 8601 at year boundaries', () => {
    expect(isoWeek('2026-01-01')).toBe(1) // Thursday
    expect(isoWeek('2026-12-31')).toBe(53) // Thursday
    expect(isoWeek('2027-01-01')).toBe(53) // Friday, still week 53 of 2026
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(isoWeek('2024-12-30')).toBe(1) // Monday of week 1 of 2025
  })
})

describe('weeksOfYear', () => {
  it('covers every day once, Monday first', () => {
    for (const year of [2024, 2025, 2026, 2027]) {
      const days = weeksOfYear(year).flatMap((w) => w.days).filter((d) => d !== null)
      const leap = year % 4 === 0
      expect(days.length).toBe(leap ? 366 : 365)
      expect(days[0]!.iso).toBe(`${year}-01-01`)
      expect(days.at(-1)!.iso).toBe(`${year}-12-31`)
    }
  })

  it('pads the first and last week with nulls', () => {
    const weeks = weeksOfYear(2026)
    expect(weeks[0].days.slice(0, 3)).toEqual([null, null, null]) // Jan 1 is a Thursday
    expect(weeks[0].days[3]?.iso).toBe('2026-01-01')
    expect(weeks.at(-1)!.days[3]?.iso).toBe('2026-12-31')
    expect(weeks.at(-1)!.days[4]).toBeNull()
  })
})

describe('weeksOfMonth', () => {
  it('holds only that month, split into Monday-first weeks', () => {
    const feb = weeksOfMonth(2026, 1) // 1 Feb 2026 is a Sunday
    expect(feb.length).toBe(5)
    expect(feb[0].number).toBe(5)
    expect(feb[0].days.slice(0, 6)).toEqual([null, null, null, null, null, null])
    expect(feb[0].days[6]?.iso).toBe('2026-02-01')
    expect(feb.at(-1)!.days[5]?.iso).toBe('2026-02-28')
    expect(feb.at(-1)!.days[6]).toBeNull()
  })

  it('covers the year exactly once across all months', () => {
    const days = Array.from({ length: 12 }, (_, m) => weeksOfMonth(2026, m))
      .flat()
      .flatMap((w) => w.days)
      .filter((d) => d !== null)
    expect(days.length).toBe(365)
    expect(new Set(days.map((d) => d!.iso)).size).toBe(365)
  })
})

describe('day helpers', () => {
  it('adds days across DST and month ends', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(dayOf('2026-11-23').weekday).toBe(0)
  })

  it('clamps to the year', () => {
    expect(clampToYear('2025-12-30', 2026)).toBe('2026-01-01')
    expect(clampToYear('2027-01-02', 2026)).toBe('2026-12-31')
  })
})

describe('log and plan rules', () => {
  const today = '2026-11-24'
  it('logs only today or earlier', () => {
    expect(canLog('2026-11-23', today)).toBe(true)
    expect(canLog(today, today)).toBe(true)
    expect(canLog('2026-11-25', today)).toBe(false)
  })
  it('plans only from tomorrow on', () => {
    expect(canPlan('2026-11-23', today)).toBe(false)
    expect(canPlan(today, today)).toBe(false)
    expect(canPlan(addDays(today, 1), today)).toBe(true)
    expect(canPlan('2027-01-01', today)).toBe(true)
  })
})
