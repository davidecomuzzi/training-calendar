import { beforeAll, describe, expect, it } from 'vitest'
import { entryFrom } from './exercises'
import { blankWeek, expandCycle } from './plan'
import {
  addEntry,
  addExercise,
  addPlan,
  addPlanFromLast,
  addSession,
  applyCycle,
  completePlan,
  confirmPlan,
  confirmSession,
  countPlans,
  draftLogFor,
  editPlan,
  editSession,
  entriesOf,
  entryName,
  exercisesFor,
  isPlanDone,
  openPlanTypes,
  plansOn,
  removeExercise,
  removePlansOn,
  restorePlans,
  sessionsOn,
  typesOn,
  updateEntry,
  updateExercise,
  type Plan,
  movePlan,
  shiftPlan,
  bulkLog,
  bulkPlan,
  removeAdded,
  addResult,
  lastResultBefore,
  removeResult,
  resultsOf,
  updateResult,
} from './store.svelte'

// No localStorage in the test runner: the store starts empty with the seed library.

describe('exercise library', () => {
  it('starts with the three strength lifts', () => {
    expect(exercisesFor('strength').map((x) => x.name)).toEqual(['Half crimp lift', 'Talon grip lift', 'Roller lift'])
    expect(exercisesFor('climb-indoor')).toEqual([])
  })

  it('fills defaults, keeps per-day edits, and copies them when a plan is done', () => {
    const [halfCrimp] = exercisesFor('strength')
    const iso = '2026-12-01'
    const planId = addPlan(iso, 'strength', 'Fingers')
    const plan = { kind: 'plan' as const, iso, id: planId }
    const entryId = addEntry(plan, halfCrimp.id)!
    expect(entriesOf(plan)[0]).toMatchObject({ sets: 3, reps: 5, weight: null })

    updateEntry(plan, entryId, { sets: 4, weight: 22.5 })
    const sessionId = completePlan(iso, planId)!
    const logged = entriesOf({ kind: 'session', iso, id: sessionId })
    expect(logged[0]).toMatchObject({ exerciseId: halfCrimp.id, sets: 4, reps: 5, weight: 22.5 })
    expect(logged[0].id).not.toBe(entryId)
    expect(sessionsOn(iso)[0].notes).toBe('Fingers')
  })

  it('keeps the name on past entries after an exercise is deleted', () => {
    const id = addExercise('strength')
    const iso = '2026-12-02'
    const planId = addPlan(iso, 'strength')
    const plan = { kind: 'plan' as const, iso, id: planId }
    addEntry(plan, exercisesFor('strength')[1].id)
    const talon = entriesOf(plan)[0]
    removeExercise(talon.exerciseId)
    expect(entryName(talon)).toBe('Talon grip lift')
    removeExercise(id)
  })
})

describe('cycles with exercises', () => {
  it('puts each exercise on the plan of its own activity, with fresh ids', () => {
    const [roller] = exercisesFor('strength').slice(-1)
    const climbLib = addExercise('climb-indoor')
    const entry = { ...entryFrom(roller), sets: 5, weight: 35 }
    const climbEntry = entryFrom(exercisesFor('climb-indoor')[0])
    const week = blankWeek()
    week[2] = { types: ['strength', 'climb-indoor'], note: 'Fingers then board', exercises: [entry, climbEntry] }
    const days = expandCycle('2027-02-01', [week], 2)
    applyCycle(days, { from: '2027-02-01', to: '2027-02-14', replace: true, name: 'Test' })

    for (const iso of ['2027-02-03', '2027-02-10']) {
      const [strength, climb] = plansOn(iso)
      expect(strength.type).toBe('strength')
      expect(strength.exercises).toHaveLength(1)
      expect(strength.exercises![0]).toMatchObject({ exerciseId: roller.id, sets: 5, reps: 5, weight: 35 })
      expect(strength.exercises![0].id).not.toBe(entry.id)
      expect(climb.exercises![0].exerciseId).toBe(climbLib)
    }
    expect(plansOn('2027-02-03')[0].exercises![0].id).not.toBe(plansOn('2027-02-10')[0].exercises![0].id)
    removeExercise(climbLib)
  })
})

describe('bulk plan delete', () => {
  it('removes plans on chosen days only, keeps logs, and restores on undo', () => {
    addPlan('2027-03-01', 'strength', 'a')
    addPlan('2027-03-01', 'climb-indoor', 'b')
    addPlan('2027-03-02', 'endurance', 'c')
    addPlan('2027-03-03', 'climb-indoor', 'keep')
    const logged = addSession('2027-03-01', 'strength')
    expect(countPlans(['2027-03-01', '2027-03-02', '2027-03-09'])).toBe(3)

    const removed = removePlansOn(['2027-03-01', '2027-03-02', '2027-03-09'])
    expect(Object.keys(removed)).toEqual(['2027-03-01', '2027-03-02'])
    expect(plansOn('2027-03-01')).toEqual([])
    expect(plansOn('2027-03-03')).toHaveLength(1)
    expect(sessionsOn('2027-03-01').map((s) => s.id)).toEqual([logged])

    restorePlans(removed)
    expect(plansOn('2027-03-01').map((p) => p.note)).toEqual(['a', 'b'])
    expect(plansOn('2027-03-02').map((p) => p.note)).toEqual(['c'])
  })
})

describe('planning from the last session', () => {
  // Own exercises so earlier tests' library changes don't matter.
  let liftA = ''
  let liftB = ''
  let liftC = ''
  beforeAll(() => {
    liftA = addExercise('strength')
    liftB = addExercise('strength')
    liftC = addExercise('strength')
    updateExercise(liftA, { name: 'Lift A', sets: 3, reps: 5, weight: null })
    updateExercise(liftB, { name: 'Lift B', sets: 3, reps: 5, weight: 10 })
    updateExercise(liftC, { name: 'Lift C', sets: 2, reps: 8, weight: 12.5 })
  })

  it('prefills a new plan with the last logged session of that type', () => {
    // Two logged strength sessions; the later one should win.
    const older = addSession('2028-01-03', 'strength')
    addEntry({ kind: 'session', iso: '2028-01-03', id: older }, liftA)
    const newer = addSession('2028-01-06', 'strength')
    const owner = { kind: 'session' as const, iso: '2028-01-06', id: newer }
    const e1 = addEntry(owner, liftA)!
    const e2 = addEntry(owner, liftB)!
    updateEntry(owner, e1, { sets: 5, reps: 4, weight: 21 })
    updateEntry(owner, e2, { weight: 40 })
    // A later climbing session and a session after the plan day must be ignored.
    addSession('2028-01-07', 'climb-indoor')
    const after = addSession('2028-01-20', 'strength')
    addEntry({ kind: 'session', iso: '2028-01-20', id: after }, liftA)

    const planId = addPlanFromLast('2028-01-10', 'strength')
    const plan = plansOn('2028-01-10').find((p: Plan) => p.id === planId)!
    expect(plan.basedOn).toBe('2028-01-06')
    expect(plan.exercises!.map((e) => [e.exerciseId, e.sets, e.reps, e.weight])).toEqual([
      [liftA, 5, 4, 21],
      [liftB, 3, 5, 40],
    ])
    expect(plan.exercises![0].id).not.toBe(e1)

    // Editing the plan leaves the logged session as it was.
    updateEntry({ kind: 'plan', iso: '2028-01-10', id: planId }, plan.exercises![0].id, { weight: 22 })
    expect(entriesOf(owner)[0].weight).toBe(21)
  })

  it('uses last logged values when adding one exercise, else library defaults', () => {
    const planId = addPlan('2028-01-12', 'strength')
    const plan = { kind: 'plan' as const, iso: '2028-01-12', id: planId }
    addEntry(plan, liftA)
    addEntry(plan, liftC)
    const [a, c] = entriesOf(plan)
    expect([a.sets, a.reps, a.weight]).toEqual([5, 4, 21])
    expect([c.sets, c.reps, c.weight]).toEqual([2, 8, 12.5])
  })

  it('starts empty when there is no earlier session', () => {
    const planId = addPlanFromLast('2020-01-01', 'strength')
    const plan = plansOn('2020-01-01').find((p: Plan) => p.id === planId)!
    expect(plan.exercises).toBeUndefined()
    expect(plan.basedOn).toBeUndefined()
  })
})

describe('plan, confirm, log, confirm', () => {
  it('keeps drafts out of the year view until confirmed', () => {
    const iso = '2029-05-07'
    const planId = addPlanFromLast(iso, 'strength')
    expect(plansOn(iso)[0].draft).toBe(true)
    expect(openPlanTypes(iso)).toEqual([])

    confirmPlan(iso, planId)
    expect(plansOn(iso)[0].draft).toBeUndefined()
    expect(openPlanTypes(iso)).toEqual(['strength'])

    // Logging the plan starts a draft log: the plan stays open until it is confirmed.
    const logId = completePlan(iso, planId)!
    expect(draftLogFor(iso, plansOn(iso)[0])?.id).toBe(logId)
    expect(typesOn(iso)).toEqual([])
    expect(isPlanDone(iso, plansOn(iso)[0])).toBe(false)

    confirmSession(iso, logId)
    expect(typesOn(iso)).toEqual(['strength'])
    expect(isPlanDone(iso, plansOn(iso)[0])).toBe(true)
    expect(openPlanTypes(iso)).toEqual([])

    // Editing a confirmed log takes it back to draft.
    editSession(iso, logId)
    expect(typesOn(iso)).toEqual([])
    confirmSession(iso, logId)
    editPlan(iso, planId)
    expect(plansOn(iso)[0].draft).toBe(true)
  })

  it('ignores draft logs when prefilling from the last session', () => {
    const lift = addExercise('strength')
    const draftId = addSession('2029-06-01', 'strength', { draft: true })
    addEntry({ kind: 'session', iso: '2029-06-01', id: draftId }, lift)
    const planId = addPlanFromLast('2029-06-03', 'strength')
    const plan = plansOn('2029-06-03').find((p: Plan) => p.id === planId)!
    expect(plan.basedOn).not.toBe('2029-06-01')
  })
})

describe('moving a plan', () => {
  it('moves it a day either way with its exercises', () => {
    const lift = addExercise('strength')
    const id = addPlanFromLast('2029-07-02', 'strength')
    addEntry({ kind: 'plan', iso: '2029-07-02', id }, lift)
    confirmPlan('2029-07-02', id)

    expect(shiftPlan('2029-07-02', id, 1)).toBe('2029-07-03')
    expect(plansOn('2029-07-02')).toEqual([])
    const moved = plansOn('2029-07-03')[0]
    expect(moved.id).toBe(id)
    expect(moved.draft).toBeUndefined()
    expect(moved.exercises?.some((e) => e.exerciseId === lift)).toBe(true)

    expect(shiftPlan('2029-07-03', id, -1)).toBe('2029-07-02')
    expect(plansOn('2029-07-02')[0].id).toBe(id)
    expect(shiftPlan('2029-07-03', id, 1)).toBeUndefined()
    expect(movePlan('2029-07-02', '2029-07-02', id)).toBe(false)
  })
})

describe('finger strength assessment', () => {
  it('starts with a grip row and records a load per grip', () => {
    const iso = '2029-09-03'
    const id = addSession(iso, 'assess-strength', { draft: true })
    const [first] = resultsOf(iso, id)
    expect(first.grip).toBe('half-crimp-lift')
    expect(first.kg).toBeNull()

    updateResult(iso, id, first.id, { kg: 42.5 })
    const second = addResult(iso, id)!
    expect(resultsOf(iso, id).find((r) => r.id === second)?.grip).toBe('talon-grip-lift')
    removeResult(iso, id, second)
    expect(resultsOf(iso, id)).toHaveLength(1)

    // Drafts do not count as the last value; confirmed logs do.
    expect(lastResultBefore('2029-09-10', 'half-crimp-lift')).toBeUndefined()
    confirmSession(iso, id)
    expect(lastResultBefore('2029-09-10', 'half-crimp-lift')).toEqual({ iso, kg: 42.5 })
    expect(lastResultBefore('2029-09-10', 'roller-lift')).toBeUndefined()
  })

  it('gives other activities no grip rows', () => {
    const id = addSession('2029-09-04', 'assess-endurance')
    expect(resultsOf('2029-09-04', id)).toEqual([])
  })
})

describe('bulk plan and log', () => {
  const today = '2030-03-06'
  const days = ['2030-03-04', '2030-03-05', '2030-03-06', '2030-03-07', '2030-03-08']

  it('logs on today and earlier, plans from tomorrow, and skips days that already have it', () => {
    addSession('2030-03-05', 'pull-ups')
    const logged = bulkLog(days, 'pull-ups', today)
    expect(logged.map((a) => a.iso)).toEqual(['2030-03-04', '2030-03-06'])
    expect(sessionsOn('2030-03-04')[0].draft).toBeUndefined()

    const planned = bulkPlan(days, 'strength', today)
    expect(planned.map((a) => a.iso)).toEqual(['2030-03-07', '2030-03-08'])
    expect(plansOn('2030-03-07')[0].draft).toBeUndefined()
    expect(bulkPlan(days, 'strength', today)).toEqual([])

    removeAdded([...logged, ...planned])
    expect(sessionsOn('2030-03-04')).toEqual([])
    expect(plansOn('2030-03-08')).toEqual([])
    expect(sessionsOn('2030-03-05')).toHaveLength(1)
  })
})
