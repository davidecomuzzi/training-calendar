import { describe, expect, it } from 'vitest'
import { ACTIVITIES, CATEGORIES, CATEGORY_LABEL, GROUPS, kgOnly, libraryType, perHand, OPTION_LABEL } from './activities'

describe('categories', () => {
  it('split finger training into strength, endurance and power endurance, conditioning into strength and volume', () => {
    const options = (id: string) => CATEGORIES.find((c) => c.id === id)!.activities.map((a) => a.option)
    expect(options('finger')).toEqual(['Strength', 'Endurance', 'Power endurance'])
    expect(options('conditioning')).toEqual(['Strength', 'Volume'])
    expect(options('assess-finger')).toEqual(['Strength', 'Endurance'])
    expect(options('assess-conditioning')).toEqual(['Strength'])
  })

  it('name each activity by its category and its option inside it', () => {
    expect([CATEGORY_LABEL.strength, OPTION_LABEL.strength]).toEqual(['Finger training', 'Strength'])
    expect([CATEGORY_LABEL['boulder-indoor'], OPTION_LABEL['boulder-indoor']]).toEqual(['Bouldering', 'Indoor'])
    expect([CATEGORY_LABEL['assess-cond-strength'], OPTION_LABEL['assess-cond-strength']]).toEqual(['Conditioning', 'Strength'])
  })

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

describe('libraryType', () => {
  it('is the activity itself for training, the tested one for assessments, none for climbing', () => {
    expect(Object.fromEntries(ACTIVITIES.map((a) => [a.type, libraryType(a.type)]))).toEqual({
      strength: 'strength',
      endurance: 'endurance',
      'power-endurance': 'power-endurance',
      'cond-strength': 'cond-strength',
      'cond-endurance': 'cond-endurance',
      'climb-indoor': undefined,
      'climb-outdoor': undefined,
      'boulder-indoor': undefined,
      'boulder-outdoor': undefined,
      'assess-strength': 'strength',
      'assess-endurance': 'endurance',
      'assess-cond-strength': 'cond-strength',
    })
  })

  it('records only the load for finger strength assessments', () => {
    expect(ACTIVITIES.filter((a) => kgOnly(a.type)).map((a) => a.type)).toEqual(['assess-strength'])
  })
})

describe('perHand', () => {
  it('covers every finger training activity, power endurance included, and not conditioning', () => {
    expect(perHand('power-endurance')).toBe(true)
    expect(perHand('strength')).toBe(true)
    expect(perHand('cond-strength')).toBe(false)
  })
})
