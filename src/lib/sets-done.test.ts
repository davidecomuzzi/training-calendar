import { describe, expect, it } from 'vitest'
import { restSeconds } from './activities'
import { stepRest } from './exercises'
import { clockText, durationText, KEEP_MS, readWorkout, secondsLeft, toggleSet } from './sets-done'

describe('toggleSet', () => {
  it('ticks a set, in order', () => {
    expect(toggleSet([], 2)).toEqual([2])
    expect(toggleSet([2], 0)).toEqual([0, 2])
  })

  it('unticks a done set', () => {
    expect(toggleSet([0, 1, 2], 1)).toEqual([0, 2])
  })
})

describe('secondsLeft', () => {
  it('rounds up and stops at 0', () => {
    expect(secondsLeft(10_000, 0)).toBe(10)
    expect(secondsLeft(10_000, 100)).toBe(10)
    expect(secondsLeft(10_000, 9_001)).toBe(1)
    expect(secondsLeft(10_000, 10_000)).toBe(0)
    expect(secondsLeft(10_000, 12_000)).toBe(0)
  })
})

describe('clockText and durationText', () => {
  it('writes minutes and seconds', () => {
    expect(clockText(180)).toBe('3:00')
    expect(clockText(125)).toBe('2:05')
    expect(clockText(9)).toBe('0:09')
    expect(durationText(125)).toBe('2 minutes 5 seconds')
    expect(durationText(60)).toBe('1 minute')
    expect(durationText(1)).toBe('1 second')
    expect(durationText(0)).toBe('0 seconds')
  })
})

describe('readWorkout', () => {
  const now = 1_000_000_000_000

  it('keeps recent records and drops old or malformed ones', () => {
    const raw = {
      sets: {
        a: { done: [0, 2], at: now - 1000 },
        b: { done: [1], at: now - KEEP_MS - 1 },
        c: { done: 'x', at: now },
        d: null,
        e: { done: [1, -1, 1.5, 'x'], at: now },
      },
      rests: {
        a: { end: now + 5000, at: now },
        b: { end: now, at: now - KEEP_MS - 1 },
        c: { end: 'x', at: now },
      },
    }
    expect(readWorkout(raw, now)).toEqual({
      sets: { a: { done: [0, 2], at: now - 1000 }, e: { done: [1], at: now } },
      rests: { a: { end: now + 5000, at: now } },
    })
  })

  it('reads nothing from junk', () => {
    expect(readWorkout(null, now)).toEqual({ sets: {}, rests: {} })
    expect(readWorkout('x', now)).toEqual({ sets: {}, rests: {} })
    expect(readWorkout({ sets: 3 }, now)).toEqual({ sets: {}, rests: {} })
  })
})

describe('stepRest', () => {
  it('steps 15 seconds within 15 seconds and 10 minutes', () => {
    expect(stepRest(180, 1)).toBe(195)
    expect(stepRest(180, -1)).toBe(165)
    expect(stepRest(15, -1)).toBe(15)
    expect(stepRest(600, 1)).toBe(600)
  })

  it('lands on the 15 second grid', () => {
    expect(stepRest(100, 1)).toBe(105)
    expect(stepRest(100, -1)).toBe(90)
  })
})

describe('restSeconds', () => {
  it('rests 3 minutes on fingers, 2 on conditioning strength, 1 on volume', () => {
    expect(restSeconds('strength')).toBe(180)
    expect(restSeconds('assess-endurance')).toBe(180)
    expect(restSeconds('cond-strength')).toBe(120)
    expect(restSeconds('assess-cond-strength')).toBe(120)
    expect(restSeconds('cond-endurance')).toBe(60)
  })
})
