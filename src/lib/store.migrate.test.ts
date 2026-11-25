import { beforeAll, describe, expect, it, vi } from 'vitest'

// Loads a version 6 file and checks the upgrades since:
// - version 7: pull-ups, biceps curls and wrist twists activities become conditioning strength and endurance;
// - version 8: assessment library exercises join the tested activity's library, and grip
//   results on finger strength assessments become 1 × 1 entries of the finger strength lifts.
const V6 = {
  version: 6,
  days: {
    '2026-11-02': [
      { id: 's1', type: 'pull-ups', notes: '', exercises: [{ id: 'e1', exerciseId: 'x-pull', name: 'Pull-ups', sets: 3, reps: 5, weight: null }] },
      { id: 's2', type: 'wrist-twists', notes: '' },
      {
        id: 's3',
        type: 'assess-pull-ups',
        notes: '',
        exercises: [{ id: 'e2', exerciseId: 'x-test-pull', name: 'Pull-ups', sets: 1, reps: 12, weight: null }],
      },
    ],
    '2026-11-03': [
      {
        id: 's4',
        type: 'assess-strength',
        notes: '',
        results: [
          { id: 'r1', grip: 'half-crimp-lift', kg: 42.5 },
          { id: 'r2', grip: 'roller-lift', kg: 30 },
        ],
      },
    ],
  },
  plans: { '2026-12-01': [{ id: 'p1', type: 'biceps-curls', note: '' }] },
  library: [
    { id: 'x-crimp', name: 'Half crimp lift', type: 'strength', sets: 3, reps: 5, weight: null },
    { id: 'x-pull', name: 'Pull-ups', type: 'pull-ups', sets: 3, reps: 5, weight: null },
    { id: 'x-curl', name: 'Biceps curls', type: 'biceps-curls', sets: 3, reps: 10, weight: null },
    { id: 'x-wrist', name: 'Wrist twists', type: 'wrist-twists', sets: 3, reps: 10, weight: null },
    { id: 'x-test-pull', name: 'pull-ups', type: 'assess-pull-ups', sets: 1, reps: 1, weight: null },
    { id: 'x-test-hang', name: 'Max hang', type: 'assess-endurance', sets: 1, reps: 1, weight: null },
  ],
}

let store: typeof import('./store.svelte')

beforeAll(async () => {
  const data = new Map([['training-calendar.v1', JSON.stringify(V6)]])
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  })
  store = await import('./store.svelte')
})

describe('version 6 to 8', () => {
  it('moves conditioning exercises under strength and endurance, once each', () => {
    expect(store.exercisesFor('cond-strength').map((x) => x.id)).toEqual(['x-pull', 'x-curl'])
    expect(store.exercisesFor('cond-endurance').map((x) => x.id)).toEqual(['x-wrist'])
  })

  it('moves logged sessions and plans with their exercises', () => {
    expect(store.sessionsOn('2026-11-02').map((s) => s.type)).toEqual([
      'cond-strength',
      'cond-endurance',
      'assess-cond-strength',
    ])
    expect(store.sessionsOn('2026-11-02')[0].exercises![0].exerciseId).toBe('x-pull')
    expect(store.plansOn('2026-12-01')[0].type).toBe('cond-strength')
  })

  it('merges assessment exercises into the tested library, reusing one with the same name', () => {
    expect(store.exercisesFor('endurance').map((x) => x.id)).toEqual(['x-test-hang'])
    expect(store.sessionsOn('2026-11-02')[2].exercises![0].exerciseId).toBe('x-pull')
    expect(store.log.library.some((x) => x.id === 'x-test-pull')).toBe(false)
  })

  it('turns grip results into 1 × 1 entries of the finger strength lifts', () => {
    const [test] = store.sessionsOn('2026-11-03')
    expect('results' in test).toBe(false)
    const roller = store.exercisesFor('strength').find((x) => x.name === 'Roller lift')!
    expect(test.exercises!.map(({ exerciseId, sets, reps, weight }) => ({ exerciseId, sets, reps, weight }))).toEqual([
      { exerciseId: 'x-crimp', sets: 1, reps: 1, weight: 42.5 },
      { exerciseId: roller.id, sets: 1, reps: 1, weight: 30 },
    ])
  })
})
