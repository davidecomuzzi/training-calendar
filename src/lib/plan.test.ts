import { describe, expect, it } from 'vitest'
import { blankWeek, cycleEnd, expandCycle, nextMonday, type Pattern } from './plan'

function pattern(weeks: number): Pattern {
  return Array.from({ length: weeks }, blankWeek)
}

describe('nextMonday', () => {
  it('keeps a Monday and moves other days forward', () => {
    expect(nextMonday('2026-11-23')).toBe('2026-11-23')
    expect(nextMonday('2026-11-24')).toBe('2026-11-30')
    expect(nextMonday('2026-11-29')).toBe('2026-11-30')
  })
})

describe('expandCycle', () => {
  it('repeats a two-week pattern on matching weekdays', () => {
    const p = pattern(2)
    p[0][0] = { types: ['strength'], note: ' hangs ', exercises: [{ id: 'e1', exerciseId: 'x1', name: 'Roller lift', sets: 4, reps: 6, weight: 30 }] } // Mon week 1
    p[0][3] = { types: ['climb-indoor', 'endurance'], note: '', exercises: [] } // Thu week 1
    p[1][5] = { types: ['climb-indoor'], note: 'outdoor', exercises: [] } // Sat week 2
    const days = expandCycle('2026-11-30', p, 2)
    expect(days.map((d) => d.iso)).toEqual([
      '2026-11-30',
      '2026-12-03',
      '2026-12-12',
      '2026-12-14',
      '2026-12-17',
      '2026-12-26',
    ])
    expect(days[0].note).toBe('hangs')
    expect(days[0].exercises[0]).toMatchObject({ exerciseId: 'x1', sets: 4, reps: 6, weight: 30 })
    expect(days[3].exercises[0]).not.toBe(days[0].exercises[0]) // copies, not shared objects
    expect(days[1].types).toEqual(['climb-indoor', 'endurance'])
  })

  it('aligns to the start week and skips days before the start', () => {
    const p = pattern(1)
    p[0][0] = { types: ['strength'], note: '', exercises: [] }
    p[0][4] = { types: ['climb-indoor'], note: '', exercises: [] }
    const days = expandCycle('2026-11-25', p, 2) // a Wednesday
    expect(days.map((d) => d.iso)).toEqual(['2026-11-27', '2026-11-30', '2026-12-04'])
  })

  it('crosses the year boundary', () => {
    const p = pattern(1)
    p[0][6] = { types: ['endurance'], note: '', exercises: [] }
    expect(expandCycle('2026-12-21', p, 3).map((d) => d.iso)).toEqual([
      '2026-12-27',
      '2027-01-03',
      '2027-01-10',
    ])
  })
})

describe('cycleEnd', () => {
  it('ends on the Sunday of the last week', () => {
    expect(cycleEnd('2026-11-30', 2, 3)).toBe('2027-01-10')
    expect(cycleEnd('2026-11-25', 1, 1)).toBe('2026-11-29')
  })
})
