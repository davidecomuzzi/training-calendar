import { describe, expect, it } from 'vitest'
import { ACTIVITIES, CATEGORIES, GROUPS } from './activities'

describe('categories', () => {
  it('hold every activity once, in canonical order', () => {
    expect(CATEGORIES.flatMap((c) => c.activities)).toEqual([...ACTIVITIES])
    expect(GROUPS.flatMap((g) => g.activities)).toEqual([...ACTIVITIES])
    expect(GROUPS.map((g) => [g.label, g.categories.map((c) => c.label)])).toEqual([
      ['Training', ['Finger training', 'Conditioning']],
      ['Climbing', ['Climbing', 'Bouldering']],
      ['Assessment', ['Fingers', 'Conditioning']],
    ])
  })
})
