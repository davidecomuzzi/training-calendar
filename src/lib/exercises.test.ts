import { describe, expect, it } from 'vitest'
import {
  arrowKg,
  assessedLoad,
  percentOf,
  copyEntries,
  groupEntries,
  groupsText,
  loadsText,
  joinHands,
  mapWeights,
  parseRpe,
  setHand,
  splitHands,
  valueLines,
  valuesText,
  weakerHand,
  type ExerciseEntry,
} from './exercises'

const entry = (extra: Partial<ExerciseEntry> = {}): ExerciseEntry => ({
  id: 'e1',
  exerciseId: 'x1',
  name: 'Half crimp lift',
  sets: 3,
  reps: 5,
  weight: 30,
  ...extra,
})

/** Applies a patch the way the store does: undefined clears a field. */
function apply(e: ExerciseEntry, patch: Partial<ExerciseEntry>): ExerciseEntry {
  const out = { ...e, ...patch }
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete out[k as keyof typeof out]
  return out
}

describe('per hand entries', () => {
  it('split with both hands starting from the current values and RPE', () => {
    const e = apply(entry({ rpe: 8 }), splitHands(entry({ rpe: 8 })))
    expect(e.hands).toEqual({ left: { reps: 5, weight: 30, rpe: 8 }, right: { reps: 5, weight: 30, rpe: 8 } })
    expect(e.rpe).toBeUndefined()
  })

  it('keep reps and kg on the weaker hand while hands change', () => {
    let e = apply(entry(), splitHands(entry()))
    e = apply(e, setHand(e, 'right', { weight: 32, reps: 6 }))
    expect([e.reps, e.weight]).toEqual([5, 30])
    e = apply(e, setHand(e, 'left', { weight: 33 }))
    expect([e.reps, e.weight]).toEqual([6, 32])
    // Clearing a hand's RPE drops the field.
    e = apply(e, setHand(e, 'left', { rpe: 7 }))
    e = apply(e, setHand(e, 'left', { rpe: undefined }))
    expect(e.hands!.left).toEqual({ reps: 5, weight: 33 })
  })

  it('pick the weaker hand by load, then reps; a hand without a load only when neither has one', () => {
    expect(weakerHand({ left: { reps: 5, weight: 30 }, right: { reps: 5, weight: 28 } })).toBe('right')
    expect(weakerHand({ left: { reps: 5, weight: null }, right: { reps: 5, weight: 28 } })).toBe('right')
    expect(weakerHand({ left: { reps: 4, weight: 30 }, right: { reps: 5, weight: 30 } })).toBe('left')
    expect(weakerHand({ left: { reps: 5, weight: 30 }, right: { reps: 5, weight: 30 } })).toBe('left')
  })

  it('join back to one value from the weaker hand', () => {
    const e = entry({ hands: { left: { reps: 5, weight: 34, rpe: 8 }, right: { reps: 4, weight: 32, rpe: 9 } } })
    expect(apply(e, joinHands(e))).toEqual(entry({ reps: 4, weight: 32, rpe: 9 }))
  })

  it('step every load, keeping empty ones empty', () => {
    const e = entry({ weight: 30, hands: { left: { reps: 5, weight: 31 }, right: { reps: 5, weight: null } } })
    const up = mapWeights(e, (kg) => kg + 1)
    expect(up.hands).toEqual({ left: { reps: 5, weight: 32 }, right: { reps: 5, weight: null } })
    expect(up.weight).toBe(32)
    expect(mapWeights(entry({ weight: null }), (kg) => kg + 1).weight).toBeNull()
  })

  it('drop RPE when copied to another day', () => {
    const [copy] = copyEntries([entry({ rpe: 8, hands: { left: { reps: 5, weight: 30, rpe: 8 }, right: { reps: 5, weight: 31, rpe: 9 } } })])
    expect(copy.rpe).toBeUndefined()
    expect(copy.hands).toEqual({ left: { reps: 5, weight: 30 }, right: { reps: 5, weight: 31 } })
    expect(copy.id).not.toBe('e1')
  })
})

describe('values text', () => {
  it('shows sets × reps, kg and RPE, one line per hand', () => {
    expect(valuesText(entry({ rpe: 8.5 }))).toBe('3 × 5 · 30 kg · RPE 8.5')
    const split = entry({ hands: { left: { reps: 5, weight: 30, rpe: 8 }, right: { reps: 6, weight: null } } })
    expect(valueLines(split)).toEqual([
      { hand: 'left', text: '3 × 5 · 30 kg · RPE 8' },
      { hand: 'right', text: '3 × 6' },
    ])
    expect(valuesText(split)).toBe('Left 3 × 5 · 30 kg · RPE 8; Right 3 × 6')
  })

  it('shows only the load for finger strength assessments', () => {
    const split = entry({ sets: 1, reps: 1, hands: { left: { reps: 1, weight: 42.5 }, right: { reps: 1, weight: null } } })
    expect(valueLines(split, true).map((l) => l.text)).toEqual(['1 × 1 · 42.5 kg', '1 × 1 · –'])
  })
})

describe('RPE input', () => {
  it('accepts 1 to 10 in half steps, comma or dot; empty clears it', () => {
    expect(parseRpe('8')).toBe(8)
    expect(parseRpe('7,5')).toBe(7.5)
    expect(parseRpe(' ')).toBeNull()
    expect(parseRpe('7.3')).toBeUndefined()
    expect(parseRpe('0')).toBeUndefined()
    expect(parseRpe('11')).toBeUndefined()
  })
})

describe('set groups', () => {
  const a1 = entry({ id: 'a1', exerciseId: 'a', sets: 4, reps: 4, weight: 50 })
  const b1 = entry({ id: 'b1', exerciseId: 'b' })
  const a2 = entry({ id: 'a2', exerciseId: 'a', sets: 5, reps: 5, weight: 60 })

  it('gathers each exercise\'s groups in the order it first appears', () => {
    expect(groupEntries([a1, b1, a2]).map((g) => [g.exerciseId, g.entries.map((e) => e.id)])).toEqual([
      ['a', ['a1', 'a2']],
      ['b', ['b1']],
    ])
  })

  it('reads as one line', () => {
    expect(groupsText([a1, a2])).toBe('4 × 4 · 50 kg, then 5 × 5 · 60 kg')
  })

  it('reads only the loads of a 1 rep max, per hand when split', () => {
    expect(loadsText([entry({ sets: 1, reps: 1, weight: 55 })])).toBe('55 kg')
    const split = entry({ sets: 1, reps: 1, weight: 50, hands: { left: { reps: 1, weight: 50 }, right: { reps: 1, weight: null } } })
    expect(loadsText([split])).toBe('L 50 kg, R –')
  })
})

describe('arrow keys in weight fields', () => {
  const key = (k: string, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {}) => ({
    key: k,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  })

  it('steps 1 kg up and down, keeping halves and reading commas', () => {
    expect(arrowKg(key('ArrowUp'), '50')).toBe(51)
    expect(arrowKg(key('ArrowDown'), '50')).toBe(49)
    expect(arrowKg(key('ArrowUp'), '42,5')).toBe(43.5)
    expect(arrowKg(key('ArrowDown'), '0.5')).toBe(0)
  })

  it('starts an empty field at 1 kg and stays within 0 to 1000 kg', () => {
    expect(arrowKg(key('ArrowUp'), '')).toBe(1)
    expect(arrowKg(key('ArrowDown'), '')).toBeUndefined()
    expect(arrowKg(key('ArrowDown'), '0')).toBeUndefined()
    expect(arrowKg(key('ArrowUp'), '1000')).toBeUndefined()
  })

  it('leaves other keys, modified arrows and text that is not a weight alone', () => {
    expect(arrowKg(key('ArrowLeft'), '50')).toBeUndefined()
    expect(arrowKg(key('ArrowUp', { metaKey: true }), '50')).toBeUndefined()
    expect(arrowKg(key('ArrowDown', { shiftKey: true }), '50')).toBeUndefined()
    expect(arrowKg(key('ArrowUp'), 'abc')).toBeUndefined()
  })
})

describe('share of an assessment', () => {
  it('takes the heaviest set group, the weaker hand when split', () => {
    expect(assessedLoad([entry({ weight: 25 }), entry({ weight: 30 }), entry({ weight: null })])).toBe(30)
    const split = entry({ weight: 42.5, hands: { left: { reps: 1, weight: 42.5 }, right: { reps: 1, weight: 44 } } })
    expect(assessedLoad([split])).toBe(42.5)
    // One hand against that hand's own load; an assessment not split counts for both hands.
    expect(assessedLoad([split], 'right')).toBe(44)
    expect(assessedLoad([entry({ weight: 40 })], 'right')).toBe(40)
    expect(assessedLoad([entry({ weight: null })])).toBeNull()
  })

  it('gives a whole percentage of the load', () => {
    expect(percentOf(34, 42.5)).toBe(80)
    expect(percentOf(35, 43)).toBe(81)
    expect(percentOf(null, 42.5)).toBeUndefined()
    expect(percentOf(30, null)).toBeUndefined()
    expect(percentOf(30, 0)).toBeUndefined()
  })
})
