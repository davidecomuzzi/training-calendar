import { describe, expect, it } from 'vitest'
import { bar, dayLabel, monthSummary, paint } from './cells'
import { dayOf } from './dates'

describe('paint', () => {
  it('leaves an empty day unpainted', () => {
    expect(paint([])).toBeUndefined()
  })

  it('fills one activity solid', () => {
    expect(paint(['strength'])).toBe('linear-gradient(var(--color-strength), var(--color-strength))')
  })

  it('splits several activities diagonally', () => {
    expect(paint(['strength', 'endurance'])).toBe(
      'linear-gradient(135deg, var(--color-strength) 0% 50%, var(--color-endurance) 50% 100%)',
    )
  })
})

describe('bar', () => {
  it('draws nothing without plans', () => {
    expect(bar([])).toBeUndefined()
  })

  it('gives each planned activity a segment', () => {
    expect(bar(['climb-outdoor', 'strength'])).toBe(
      'linear-gradient(90deg, var(--color-climb-outdoor) 0% 50%, var(--color-strength) 50% 100%)',
    )
  })
})

describe('dayLabel', () => {
  const day = dayOf('2026-12-07')

  it('says when nothing is logged', () => {
    expect(dayLabel(day, [], [], '2026-12-07')).toBe('Monday 7 December, nothing logged')
  })

  it('names planned activities, or missed ones once the day is past', () => {
    expect(dayLabel(day, [], ['strength'], '2026-12-07')).toBe('Monday 7 December, planned: Finger strength')
    expect(dayLabel(day, [], ['strength'], '2026-12-08')).toBe('Monday 7 December, missed: Finger strength')
  })
})

describe('monthSummary', () => {
  it('says when a month is empty', () => {
    expect(monthSummary(2026, 11, '2026-12-07')).toBe('December 2026: nothing logged')
  })

  it('counts logged days, planned days ahead and missed ones behind', () => {
    const done = (iso: string) => (['2026-12-01', '2026-12-03'].includes(iso) ? (['strength'] as const) : [])
    const planned = (iso: string) => (['2026-12-02', '2026-12-07', '2026-12-20'].includes(iso) ? (['endurance'] as const) : [])
    expect(monthSummary(2026, 11, '2026-12-07', done, planned)).toBe(
      'December 2026: 2 days logged, 2 days planned, 1 day missed',
    )
  })
})
