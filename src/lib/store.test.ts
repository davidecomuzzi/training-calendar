import { beforeAll, describe, expect, it } from 'vitest'
import { entryFrom, joinHands, setHand, splitHands } from './exercises'
import { blankWeek, expandCycle } from './plan'
import {
  addEntry,
  addSetGroup,
  addMissingEntries,
  addExercise,
  addPlan,
  addPlanFromLast,
  addSession,
  removeSession,
  removePlan,
  applyCycle,
  completePlan,
  confirmPlan,
  confirmSession,
  countPlans,
  draftLogFor,
  editPlan,
  editSession,
  entriesOf,
  entryForDay,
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
  inLibrary,
  restOf,
  setRest,
  type Plan,
  movePlan,
  shiftPlan,
  bulkLog,
  bulkPlan,
  removeAdded,
  lastEntryBefore,
  lastEntriesBefore,
  latestAssessment,
  removeEntry,
  restoreWeights,
  resultsFor,
  trainingWeight,
  exportData,
  readBackup,
  replaceData,
  summarize,
  backupName,
  importRoutes,
  setClimbStyle,
  setClimbTries,
  setCrag,
  addClimb,
  removeClimb,
  lastCrag,
  sessionToJoin,
  log,
} from './store.svelte'
import type { Route } from './routes'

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
    const pullLib = addExercise('cond-strength')
    const entry = { ...entryFrom(roller), sets: 5, weight: 35 }
    const pullEntry = entryFrom(exercisesFor('cond-strength').find((x) => x.id === pullLib)!)
    const week = blankWeek()
    week[2] = { types: ['strength', 'cond-strength'], note: 'Fingers then pull-ups', exercises: [entry, pullEntry] }
    const days = expandCycle('2027-02-01', [week], 2)
    applyCycle(days, { from: '2027-02-01', to: '2027-02-14', replace: true, name: 'Test' })

    for (const iso of ['2027-02-03', '2027-02-10']) {
      const [strength, pull] = plansOn(iso)
      expect(strength.type).toBe('strength')
      expect(strength.exercises).toHaveLength(1)
      expect(strength.exercises![0]).toMatchObject({ exerciseId: roller.id, sets: 5, reps: 5, weight: 35 })
      expect(strength.exercises![0].id).not.toBe(entry.id)
      expect(pull.exercises![0].exerciseId).toBe(pullLib)
    }
    expect(plansOn('2027-02-03')[0].exercises![0].id).not.toBe(plansOn('2027-02-10')[0].exercises![0].id)
    removeExercise(pullLib)
  })
})

describe('library groups', () => {
  it('offers no library exercises for climbing and bouldering', () => {
    const id = addExercise('boulder-indoor')
    expect(exercisesFor('boulder-indoor')).toEqual([])
    expect(exercisesFor('climb-outdoor')).toEqual([])
    removeExercise(id)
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

  it('leaves drafts alone: they are not planned yet', () => {
    const draft = addPlanFromLast('2027-04-01', 'strength')
    addPlan('2027-04-01', 'climb-indoor')
    expect(countPlans(['2027-04-01'])).toBe(1)
    removePlansOn(['2027-04-01'])
    expect(plansOn('2027-04-01').map((p) => p.id)).toEqual([draft])
    removePlan('2027-04-01', draft)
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

  it('prefills a new plan with the last logged session of that type, strength 1 kg heavier', () => {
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
      [liftA, 5, 4, 22],
      [liftB, 3, 5, 41],
    ])
    expect(plan.exercises![0].id).not.toBe(e1)

    // Editing the plan leaves the logged session as it was.
    updateEntry({ kind: 'plan', iso: '2028-01-10', id: planId }, plan.exercises![0].id, { weight: 23 })
    expect(entriesOf(owner)[0].weight).toBe(21)
  })

  it('uses last logged values when adding one exercise, else library defaults', () => {
    const planId = addPlan('2028-01-12', 'strength')
    const plan = { kind: 'plan' as const, iso: '2028-01-12', id: planId }
    addEntry(plan, liftA)
    addEntry(plan, liftC)
    const [a, c] = entriesOf(plan)
    // Planned strength goes 1 kg above the last weight; never-logged exercises keep their defaults.
    expect([a.sets, a.reps, a.weight]).toEqual([5, 4, 22])
    expect([c.sets, c.reps, c.weight]).toEqual([2, 8, 12.5])

    // A log and a cycle pattern start from the last weight as it was.
    const log = { kind: 'session' as const, iso: '2028-01-12', id: addSession('2028-01-12', 'strength', { draft: true }) }
    addEntry(log, liftA)
    expect(entriesOf(log)[0].weight).toBe(21)
    expect(entryForDay(liftA, '2028-01-12')?.weight).toBe(21)
    removeSession('2028-01-12', log.id)
  })

  it('fills a new draft with every library exercise of its activity, once each', () => {
    const lib = exercisesFor('strength')
    const log = { kind: 'session' as const, iso: '2028-01-13', id: addSession('2028-01-13', 'strength', { draft: true }) }
    addEntry(log, lib[1].id)
    const added = addMissingEntries(log)
    expect(added).toHaveLength(lib.length - 1)
    expect(entriesOf(log).map((e) => e.exerciseId).sort()).toEqual(lib.map((x) => x.id).sort())
    // Each starts like a single add: same values as addEntry would give.
    const first = entriesOf(log).find((e) => e.exerciseId === lib[0].id)!
    expect(first.weight).toEqual(entryForDay(lib[0].id, '2028-01-13', 'strength')!.weight)
    expect(addMissingEntries(log)).toEqual([])
    removeSession('2028-01-13', log.id)

    // Climbing has no library: nothing to add.
    const climb = { kind: 'session' as const, iso: '2028-01-13', id: addSession('2028-01-13', 'climb-indoor', { draft: true }) }
    expect(addMissingEntries(climb)).toEqual([])
    removeSession('2028-01-13', climb.id)
  })

  it('steps conditioning strength plans up too, but not endurance or empty weights', () => {
    const [pullUps] = exercisesFor('cond-strength')
    const [wrist] = exercisesFor('cond-endurance')
    const s = { kind: 'session' as const, iso: '2028-02-01', id: addSession('2028-02-01', 'cond-strength') }
    updateEntry(s, addEntry(s, pullUps.id)!, { weight: 7.5 })
    const e = { kind: 'session' as const, iso: '2028-02-01', id: addSession('2028-02-01', 'cond-endurance') }
    updateEntry(e, addEntry(e, wrist.id)!, { weight: 5 })

    const planned = (iso: string, type: 'cond-strength' | 'cond-endurance') => {
      const id = addPlanFromLast(iso, type)
      return plansOn(iso).find((p) => p.id === id)!
    }
    const strength = planned('2028-02-03', 'cond-strength')
    expect(strength.exercises![0].weight).toBe(8.5)
    const endurance = planned('2028-02-03', 'cond-endurance')
    expect(endurance.exercises![0].weight).toBe(5)

    updateEntry(s, entriesOf(s)[0].id, { weight: null })
    const bodyweight = planned('2028-02-04', 'cond-strength')
    expect(bodyweight.exercises![0].weight).toBeNull()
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

describe('assessments', () => {
  it('use the exercises of the activity they test', () => {
    expect(exercisesFor('assess-strength')).toEqual(exercisesFor('strength'))
    expect(exercisesFor('assess-endurance')).toEqual(exercisesFor('endurance'))
    expect(exercisesFor('assess-cond-strength')).toEqual(exercisesFor('cond-strength'))
  })

  it('start finger assessments per hand, conditioning ones as one value', () => {
    const iso = '2029-10-03'
    const hang = addExercise('endurance')
    for (const type of ['assess-strength', 'assess-endurance'] as const) {
      const o = { kind: 'session' as const, iso, id: addSession(iso, type, { draft: true }) }
      addMissingEntries(o)
      expect(entriesOf(o).length).toBeGreaterThan(0)
      for (const e of entriesOf(o)) expect(e.hands).toBeDefined()
    }
    const pullUps = { kind: 'session' as const, iso, id: addSession(iso, 'assess-cond-strength', { draft: true }) }
    addMissingEntries(pullUps)
    expect(entriesOf(pullUps).length).toBeGreaterThan(0)
    for (const e of entriesOf(pullUps)) expect(e.hands).toBeUndefined()
    removeExercise(hang)
  })

  it('record finger strength as 1 × 1 at a load, with history apart from training', () => {
    const [halfCrimp] = exercisesFor('strength')
    const train = { kind: 'session' as const, iso: '2029-09-02', id: addSession('2029-09-02', 'strength') }
    updateEntry(train, addEntry(train, halfCrimp.id)!, { sets: 4, reps: 6, weight: 20 })

    const iso = '2029-09-03'
    const test = { kind: 'session' as const, iso, id: addSession(iso, 'assess-strength', { draft: true }) }
    const entryId = addEntry(test, halfCrimp.id)!
    // Both hands are tested, so the lift starts per hand with empty loads.
    const empty = { reps: 1, weight: null }
    expect(entriesOf(test)[0]).toMatchObject({ sets: 1, reps: 1, weight: null, hands: { left: empty, right: empty } })
    // Joined into one value (the Per hand switch off).
    updateEntry(test, entryId, { ...joinHands(entriesOf(test)[0]), weight: 42.5 })

    // Drafts do not count; training and assessment values stay apart.
    expect(lastEntryBefore('2029-09-10', halfCrimp.id, 'assess-strength')).toBeUndefined()
    confirmSession(iso, test.id)
    expect(lastEntryBefore('2029-09-10', halfCrimp.id, 'assess-strength')?.entry.weight).toBe(42.5)
    expect(lastEntryBefore('2029-09-10', halfCrimp.id, 'strength')?.entry.weight).toBe(20)

    // A later training session keeps its sets and reps but trains at 80% of the test (34 kg).
    const next = { kind: 'session' as const, iso: '2029-09-05', id: addSession('2029-09-05', 'strength') }
    addEntry(next, halfCrimp.id)
    expect(entriesOf(next)[0]).toMatchObject({ sets: 4, reps: 6, weight: 34 })

    // A plan before any session since the test takes the 80% as it is.
    const first = addPlanFromLast('2029-09-04', 'strength')
    expect(plansOn('2029-09-04').find((p) => p.id === first)!.exercises![0]).toMatchObject({ sets: 4, reps: 6, weight: 34 })
    // Once trained at that weight, plans step it up by 1 kg; the cycle's single adds keep it.
    const planId = addPlanFromLast('2029-09-06', 'strength')
    expect(plansOn('2029-09-06').find((p) => p.id === planId)!.exercises![0]).toMatchObject({ sets: 4, reps: 6, weight: 35 })
    expect(entryForDay(halfCrimp.id, '2029-09-06')).toMatchObject({ sets: 4, reps: 6, weight: 34 })
    // Before the test, the training values stand.
    expect(entryForDay(halfCrimp.id, '2029-09-03')).toMatchObject({ weight: 20 })
  })

  it('list every lift on a new draft and drop the untested ones when confirmed', () => {
    const [, talon] = exercisesFor('strength')
    const iso = '2040-02-02'
    const o = { kind: 'session' as const, iso, id: addSession(iso, 'assess-strength', { draft: true }) }
    expect(addMissingEntries(o)).toHaveLength(exercisesFor('strength').length)
    expect(entriesOf(o).every((e) => e.weight === null)).toBe(true)
    updateEntry(o, entriesOf(o).find((e) => e.exerciseId === talon.id)!.id, { weight: 45 })
    const changes = confirmSession(iso, o.id)
    expect(entriesOf(o).map((e) => e.exerciseId)).toEqual([talon.id])
    expect(changes.map((c) => c.id)).toEqual([talon.id])
    // Leave the shared store as it was for the other tests.
    restoreWeights(changes)
    removeSession(iso, o.id)
  })

  it('drop any RPE from a 1 rep max when confirmed', () => {
    const [halfCrimp] = exercisesFor('strength')
    const iso = '2040-02-03'
    const o = { kind: 'session' as const, iso, id: addSession(iso, 'assess-strength', { draft: true }) }
    addMissingEntries(o)
    updateEntry(o, entriesOf(o).find((e) => e.exerciseId === halfCrimp.id)!.id, { weight: 50, rpe: 9 })
    const changes = confirmSession(iso, o.id)
    expect(entriesOf(o)[0].weight).toBe(50)
    expect(entriesOf(o)[0].rpe).toBeUndefined()
    restoreWeights(changes)
    removeSession(iso, o.id)
  })

  it('round 80% of the load up to a whole kg', () => {
    expect(trainingWeight(42.5)).toBe(34)
    expect(trainingWeight(43)).toBe(35)
    expect(trainingWeight(40)).toBe(32)
    expect(trainingWeight(0.5)).toBe(1)
  })

  it('set the library weight of each tested lift to 80% when confirmed, unless a later test exists', () => {
    const [, talon, roller] = exercisesFor('strength')
    const log = (iso: string, kg: Record<string, number>) => {
      const o = { kind: 'session' as const, iso, id: addSession(iso, 'assess-strength', { draft: true }) }
      for (const [id, w] of Object.entries(kg)) updateEntry(o, addEntry(o, id)!, { weight: w })
      return o
    }
    // Library items are live: read values before they change.
    const before = talon.weight
    const rollerFrom = roller.weight

    const later = log('2031-05-10', { [roller.id]: 30 })
    expect(confirmSession(later.iso, later.id)).toEqual([{ id: roller.id, name: roller.name, from: rollerFrom, to: 24 }])

    // An older test only updates lifts without a later result.
    const older = log('2031-05-01', { [talon.id]: 50, [roller.id]: 40 })
    const changes = confirmSession(older.iso, older.id)
    expect(changes.map((c) => [c.name, c.to])).toEqual([[talon.name, 40]])
    expect(exercisesFor('strength').find((x) => x.id === roller.id)!.weight).toBe(24)

    restoreWeights(changes)
    expect(exercisesFor('strength').find((x) => x.id === talon.id)!.weight).toBe(before)

    // Other assessments and training logs leave the library alone.
    const pull = exercisesFor('cond-strength')[0]
    const cond = { kind: 'session' as const, iso: '2031-05-02', id: addSession('2031-05-02', 'assess-cond-strength', { draft: true }) }
    updateEntry(cond, addEntry(cond, pull.id)!, { weight: 20 })
    expect(confirmSession(cond.iso, cond.id)).toEqual([])
  })

  it('lists confirmed results of a type, newest first', () => {
    addSession('2029-10-01', 'assess-endurance', { notes: 'older' })
    addSession('2029-10-08', 'assess-endurance', { notes: 'newer' })
    addSession('2029-10-09', 'assess-endurance', { notes: 'draft', draft: true })
    expect(resultsFor('assess-endurance').map((r) => r.session.notes)).toEqual(['newer', 'older'])
  })
})

describe('bulk plan and log', () => {
  const today = '2030-03-06'
  const days = ['2030-03-04', '2030-03-05', '2030-03-06', '2030-03-07', '2030-03-08']

  it('logs on today and earlier, plans from tomorrow, and skips days that already have it', () => {
    addSession('2030-03-05', 'cond-strength')
    const logged = bulkLog(days, 'cond-strength', today)
    expect(logged.map((a) => a.iso)).toEqual(['2030-03-04', '2030-03-06'])
    expect(sessionsOn('2030-03-04')[0].draft).toBeUndefined()

    const planned = bulkPlan(days, 'strength', today)
    expect(planned.map((a) => a.iso)).toEqual(['2030-03-07', '2030-03-08'])
    expect(plansOn('2030-03-07')[0].draft).toBeUndefined()
    expect(bulkPlan(days, 'strength', today)).toEqual([])

    // Exercises chosen in the bulk panel: each day gets its own copy, strength 1 kg heavier per day.
    const [halfCrimp] = exercisesFor('strength')
    const chosen = [
      { id: 'x', exerciseId: halfCrimp.id, name: 'Half crimp lift', sets: 5, reps: 3, weight: 30 },
      { id: 'y', exerciseId: halfCrimp.id, name: 'Bodyweight', sets: 3, reps: 5, weight: null },
    ]
    const own = bulkPlan(days, 'cond-strength', today, chosen, 1)
    expect(own.map((a) => a.iso)).toEqual(['2030-03-07', '2030-03-08'])
    const [a, b] = own.map((x) => plansOn(x.iso).find((p) => p.id === x.id)!.exercises!)
    expect(a.map((e) => e.weight)).toEqual([31, null])
    expect(b.map((e) => e.weight)).toEqual([32, null])
    expect(a[0]).toMatchObject({ sets: 5, reps: 3 })
    expect(a[0].id).not.toBe(b[0].id)
    expect(a[0].id).not.toBe('x')
    removeAdded(own)

    // Endurance keeps the chosen weights on every day.
    const flat = bulkPlan(days, 'endurance', today, chosen)
    expect(flat.map((x) => plansOn(x.iso).find((p) => p.id === x.id)!.exercises![0].weight)).toEqual([30, 30])
    removeAdded(flat)

    removeAdded([...logged, ...planned])
    expect(sessionsOn('2030-03-04')).toEqual([])
    expect(plansOn('2030-03-08')).toEqual([])
    expect(sessionsOn('2030-03-05')).toHaveLength(1)
  })
})

describe('per hand and RPE', () => {
  let lift = ''
  beforeAll(() => {
    lift = addExercise('strength')
    updateExercise(lift, { name: 'One-arm lift', sets: 3, reps: 5, weight: 20 })
  })

  /** Logs the lift per hand on `iso` and returns its owner. */
  function logPerHand(iso: string, type: 'strength' | 'assess-strength', left: number, right: number) {
    const o = { kind: 'session' as const, iso, id: addSession(iso, type, { draft: true }) }
    const id = addEntry(o, lift)!
    const entry = () => entriesOf(o).find((e) => e.id === id)!
    updateEntry(o, id, splitHands(entry()))
    updateEntry(o, id, setHand(entry(), 'left', { weight: left, rpe: 8 }))
    updateEntry(o, id, setHand(entry(), 'right', { weight: right, rpe: 9 }))
    return { o, entry }
  }

  it('plans each hand 1 kg above its last load, without the RPE', () => {
    const { o, entry } = logPerHand('2033-03-01', 'strength', 30, 32)
    expect(entry()).toMatchObject({ reps: 5, weight: 30, hands: { left: { weight: 30, rpe: 8 }, right: { weight: 32, rpe: 9 } } })
    confirmSession(o.iso, o.id)

    const planId = addPlanFromLast('2033-03-03', 'strength')
    const [planned] = plansOn('2033-03-03').find((p) => p.id === planId)!.exercises!
    expect(planned.hands).toEqual({ left: { reps: 5, weight: 31 }, right: { reps: 5, weight: 33 } })
    expect(planned.weight).toBe(31)

    // A new log starts per hand from the last values, effort left blank.
    const next = { kind: 'session' as const, iso: '2033-03-04', id: addSession('2033-03-04', 'strength', { draft: true }) }
    addEntry(next, lift)
    expect(entriesOf(next)[0].hands).toEqual({ left: { reps: 5, weight: 30 }, right: { reps: 5, weight: 32 } })
    removeSession(next.iso, next.id)
  })

  it('take 80% of each hand from a per hand finger strength assessment', () => {
    const { o } = logPerHand('2033-04-01', 'assess-strength', 40, 45)
    // The library gets 80% of the weaker hand.
    expect(confirmSession(o.iso, o.id).map((c) => c.to)).toEqual([32])

    const planId = addPlanFromLast('2033-04-03', 'strength')
    const [planned] = plansOn('2033-04-03').find((p) => p.id === planId)!.exercises!
    expect(planned.hands).toEqual({ left: { reps: 5, weight: 32 }, right: { reps: 5, weight: 36 } })

    // The next assessment of the lift starts per hand, loads empty.
    expect(entryForDay(lift, '2033-05-01', 'assess-strength')?.hands).toEqual({
      left: { reps: 1, weight: null },
      right: { reps: 1, weight: null },
    })
  })

  it('clears an optional field when the patch sets it to undefined', () => {
    const o = { kind: 'session' as const, iso: '2033-06-01', id: addSession('2033-06-01', 'endurance', { draft: true }) }
    const [x] = exercisesFor('strength')
    const id = addEntry(o, x.id)!
    updateEntry(o, id, { rpe: 7.5 })
    expect(entriesOf(o)[0].rpe).toBe(7.5)
    updateEntry(o, id, { rpe: undefined })
    expect('rpe' in entriesOf(o)[0]).toBe(false)
  })
})

describe('rest between sets', () => {
  it('starts at the activity default and keeps the one set, within bounds', () => {
    const lift = addExercise('strength')
    expect(inLibrary(lift)).toBe(true)
    expect(restOf(lift, 'strength')).toBe(180)
    expect(restOf(lift, 'assess-strength')).toBe(180)
    setRest(lift, 150)
    expect(restOf(lift, 'strength')).toBe(150)
    setRest(lift, 5)
    expect(restOf(lift, 'strength')).toBe(15)
    setRest(lift, 3600)
    expect(restOf(lift, 'strength')).toBe(600)
    removeExercise(lift)
    expect(inLibrary(lift)).toBe(false)
    expect(restOf(lift, 'cond-strength')).toBe(120)
  })

  it('travels in backups; an invalid one is dropped, the exercise kept', () => {
    const library = [
      { id: 'a', name: 'A', type: 'strength', sets: 3, reps: 5, weight: null, rest: 90 },
      { id: 'b', name: 'B', type: 'strength', sets: 3, reps: 5, weight: null, rest: 2 },
      { id: 'c', name: 'C', type: 'strength', sets: 3, reps: 5, weight: null },
    ]
    const read = readBackup(JSON.stringify({ version: 12, days: {}, plans: {}, library }))
    if (!('data' in read)) throw new Error(read.error)
    expect(read.data.library.map((x) => x.rest)).toEqual([90, undefined, undefined])
    expect(read.data.library.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('backup', () => {
  it('exports everything and restores it, with undo', () => {
    addSession('2026-11-02', 'climb-indoor', { notes: 'Backup test' })
    const before = summarize()
    const file = exportData()
    expect(JSON.parse(file).version).toBe(12)

    const read = readBackup(file)
    if (!('data' in read)) throw new Error(read.error)
    expect(summarize(read.data)).toEqual(before)

    const empty = readBackup(JSON.stringify({ version: 9, days: {}, plans: {}, library: [] }))
    if (!('data' in empty)) throw new Error(empty.error)
    const previous = replaceData(empty.data)
    expect(summarize()).toEqual({ sessions: 0, plans: 0, exercises: 0, routes: 0 })
    expect(sessionsOn('2026-11-02')).toEqual([])

    replaceData(previous)
    expect(summarize()).toEqual(before)
    expect(sessionsOn('2026-11-02').map((s) => s.notes)).toContain('Backup test')
  })

  it('migrates backups from older versions like stored data', () => {
    const read = readBackup(
      JSON.stringify({ version: 3, days: { '2025-06-01': [{ id: 'a', type: 'climb', notes: '' }] }, library: [] }),
    )
    if (!('data' in read)) throw new Error(read.error)
    expect(read.data.days['2025-06-01'][0].type).toBe('climb-outdoor')
  })

  it('refuses files that are not backups, or come from a newer version', () => {
    expect(readBackup('not json')).toHaveProperty('error')
    expect(readBackup('{"hello": 1}')).toHaveProperty('error')
    expect(readBackup('[]')).toHaveProperty('error')
    expect(readBackup(JSON.stringify({ version: 99, days: {} }))).toHaveProperty('error')
  })

  it('names the file by day', () => {
    expect(backupName('2026-12-03')).toBe('training-calendar-2026-12-03.json')
  })
})

describe('routes and climbs', () => {
  const ROUTES: Route[] = [
    { id: 10, crag: 'Erto', sector: 'Piccolo Eden', no: '10', name: 'S.N.', grade: '6a' },
    { id: 11, crag: 'Erto', sector: 'Piccolo Eden', no: '11', name: 'IPOCRISIA', grade: '6b' },
    { id: 200, crag: 'Casso', sector: 'Anfiteatro', no: '1', name: 'Via', grade: '7a' },
  ]

  it('imports a route list, with undo', () => {
    const previous = importRoutes(ROUTES)
    expect(log.routes.map((r) => r.id)).toEqual([10, 11, 200])
    importRoutes(previous)
    expect(log.routes).toEqual(previous)
    importRoutes(ROUTES)
  })

  it('logs routes at a crag as snapshots, and keeps them when the crag changes', () => {
    const iso = '2026-10-04'
    const id = addSession(iso, 'climb-outdoor', { draft: true })
    setCrag(iso, id, 'Erto')
    const climb = addClimb(iso, id, 11)!
    addClimb(iso, id, 10)
    expect(addClimb(iso, id, 999)).toBeUndefined()
    const s = () => sessionsOn(iso).find((x) => x.id === id)!
    expect(s().crag).toBe('Erto')
    expect(s().climbs!.map((c) => [c.crag, c.name, c.grade, c.sector])).toEqual([
      ['Erto', 'IPOCRISIA', '6b', 'Piccolo Eden'],
      ['Erto', 'S.N.', '6a', 'Piccolo Eden'],
    ])

    removeClimb(iso, id, climb)
    expect(s().climbs!.map((c) => c.routeId)).toEqual([10])

    // Afternoon at another crag: the morning's routes stay.
    setCrag(iso, id, 'Casso')
    addClimb(iso, id, 200)
    expect(s().crag).toBe('Casso')
    expect(s().climbs!.map((c) => [c.crag, c.routeId])).toEqual([
      ['Erto', 10],
      ['Casso', 200],
    ])

    // A route found at another crag moves the log there.
    setCrag(iso, id, 'Erto')
    addClimb(iso, id, 11)
    expect(s().crag).toBe('Erto')
    addClimb(iso, id, 200)
    expect(s().crag).toBe('Casso')

    // Snapshots outlive the route list.
    const previous = importRoutes([])
    expect(s().climbs![1].name).toBe('Via')
    importRoutes(previous)
    removeSession(iso, id)
  })

  it('starts a new outdoor draft at the crag of the last confirmed one', () => {
    const before = addSession('2026-10-10', 'climb-outdoor', { draft: true })
    setCrag('2026-10-10', before, 'Casso')
    expect(lastCrag('2026-10-11')).toBeUndefined()
    confirmSession('2026-10-10', before)
    expect(lastCrag('2026-10-11')).toBe('Casso')
    expect(lastCrag('2026-10-09')).toBeUndefined()

    const next = addSession('2026-10-11', 'climb-outdoor', { draft: true })
    expect(sessionsOn('2026-10-11').find((x) => x.id === next)!.crag).toBe('Casso')
    const indoor = addSession('2026-10-11', 'climb-indoor', { draft: true })
    expect('crag' in sessionsOn('2026-10-11').find((x) => x.id === indoor)!).toBe(false)
    removeSession('2026-10-10', before)
    removeSession('2026-10-11', next)
    removeSession('2026-10-11', indoor)
  })

  it('keeps one outdoor session per day', () => {
    const iso = '2026-10-20'
    expect(sessionToJoin(iso, 'climb-outdoor')).toBeUndefined()
    const first = addSession(iso, 'climb-outdoor', { draft: true, crag: 'Erto', notes: 'Morning' })
    addClimb(iso, first, 11)
    confirmSession(iso, first)
    expect(sessionToJoin(iso, 'climb-outdoor')?.id).toBe(first)
    expect(sessionToJoin(iso, 'climb-indoor')).toBeUndefined()

    // A second log of the day (e.g. two drafts) folds into the first on confirm.
    const second = addSession(iso, 'climb-outdoor', { draft: true, crag: 'Casso', notes: 'Afternoon' })
    addClimb(iso, second, 11)
    addClimb(iso, second, 200)
    confirmSession(iso, second)
    const day = sessionsOn(iso).filter((s) => s.type === 'climb-outdoor')
    expect(day.map((s) => s.id)).toEqual([first])
    expect(day[0].climbs!.map((c) => c.routeId)).toEqual([11, 200])
    expect(day[0].notes).toBe('Morning\n\nAfternoon')
    expect(day[0].crag).toBe('Casso')
    expect(day[0].draft).toBeUndefined()

    // Other activities still log separately.
    const a = addSession(iso, 'climb-indoor', { draft: true })
    const b = addSession(iso, 'climb-indoor', { draft: true })
    confirmSession(iso, a)
    confirmSession(iso, b)
    expect(sessionsOn(iso).filter((s) => s.type === 'climb-indoor').length).toBe(2)
    for (const s of [...sessionsOn(iso)]) removeSession(iso, s.id)
  })

  it('records how each climb went: onsight, redpoint (with tries if entered), or tries', () => {
    const iso = '2026-10-22'
    const id = addSession(iso, 'climb-outdoor', { draft: true })
    const climb = addClimb(iso, id, 11)!
    const c = () => sessionsOn(iso).find((x) => x.id === id)!.climbs![0]
    expect(c().style).toBeUndefined()

    setClimbTries(iso, id, climb, 3)
    expect(c().tries).toBeUndefined()
    setClimbStyle(iso, id, climb, 'try')
    expect(c()).toMatchObject({ style: 'try', tries: 1 })
    setClimbTries(iso, id, climb, 3)
    for (const bad of [0, -1, 2.5, 100, NaN]) setClimbTries(iso, id, climb, bad)
    expect(c().tries).toBe(3)

    // A try that became a redpoint keeps its count; the count can be changed or cleared.
    setClimbStyle(iso, id, climb, 'redpoint')
    expect(c()).toMatchObject({ style: 'redpoint', tries: 3 })
    setClimbTries(iso, id, climb, 5)
    expect(c().tries).toBe(5)
    setClimbTries(iso, id, climb, undefined)
    expect('tries' in c()).toBe(false)
    // A try needs a count: clearing is ignored, and it starts at 1.
    setClimbStyle(iso, id, climb, 'try')
    setClimbTries(iso, id, climb, undefined)
    expect(c().tries).toBe(1)
    setClimbTries(iso, id, climb, 4)
    setClimbStyle(iso, id, climb, 'onsight')
    expect(c().style).toBe('onsight')
    expect('tries' in c()).toBe(false)
    setClimbTries(iso, id, climb, 2)
    expect('tries' in c()).toBe(false)

    const read = readBackup(exportData())
    if (!('data' in read)) throw new Error(read.error)
    expect(read.data.days[iso][0].climbs![0].style).toBe('onsight')
    removeSession(iso, id)
  })

  it('logs a plan into the outdoor session already there', () => {
    const iso = '2026-10-21'
    const logged = addSession(iso, 'climb-outdoor', { crag: 'Erto' })
    const plan = addPlan(iso, 'climb-outdoor')
    expect(completePlan(iso, plan)).toBe(logged)
    const s = sessionsOn(iso)
    expect(s.length).toBe(1)
    expect(s[0]).toMatchObject({ id: logged, planId: plan, draft: true })
    removeSession(iso, logged)
    removePlan(iso, plan)
  })

  it('keeps routes and climbs in backups, and gives older backups an empty list', () => {
    const iso = '2026-10-12'
    const id = addSession(iso, 'climb-outdoor', { draft: true, crag: 'Erto' })
    addClimb(iso, id, 11)
    const read = readBackup(exportData())
    if (!('data' in read)) throw new Error(read.error)
    expect(read.data.routes.length).toBe(3)
    expect(read.data.days[iso].find((x) => x.id === id)!.climbs![0].routeId).toBe(11)
    removeSession(iso, id)

    const old = readBackup(JSON.stringify({ version: 9, days: {}, plans: {}, library: [] }))
    if (!('data' in old)) throw new Error(old.error)
    expect(old.data.routes).toEqual([])
  })

  it('drops invalid routes and climbs from a file', () => {
    const read = readBackup(
      JSON.stringify({
        version: 10,
        days: {
          '2026-10-13': [
            {
              id: 'a',
              type: 'climb-outdoor',
              notes: '',
              crag: 'Erto',
              // Early version 10: a climb without its own crag takes the session's.
              climbs: [
                { id: 'c', routeId: 11, sector: 'S', no: '1', name: 'A', grade: '6a' },
                { id: 'bad' },
                { id: 'bad-style', routeId: 12, crag: 'Erto', sector: 'S', no: '2', name: 'B', grade: '6a', style: 'flash' },
                { id: 'bad-tries', routeId: 13, crag: 'Erto', sector: 'S', no: '3', name: 'C', grade: '6a', style: 'try', tries: 0 },
              ],
            },
          ],
        },
        plans: {},
        library: [],
        routes: [ROUTES[0], { id: 'x', crag: 'Erto' }],
      }),
    )
    if (!('data' in read)) throw new Error(read.error)
    expect(read.data.routes).toEqual([ROUTES[0]])
    expect(read.data.days['2026-10-13'][0].climbs!.map((c) => [c.id, c.crag])).toEqual([['c', 'Erto']])
  })
})

describe('set groups', () => {
  // A day may hold the same exercise more than once: 4 × 4 at 50 kg, then 5 × 5 at 60 kg.
  let lift = ''
  let other = ''
  beforeAll(() => {
    lift = addExercise('cond-strength')
    other = addExercise('cond-strength')
    updateExercise(lift, { name: 'Weighted pull-up', sets: 4, reps: 4, weight: 50 })
    updateExercise(other, { name: 'Row', sets: 3, reps: 8, weight: 30 })
  })

  it('adds a group after the exercise\'s last one, from its values, without RPE', () => {
    const owner = { kind: 'session' as const, iso: '2034-02-01', id: addSession('2034-02-01', 'cond-strength', { draft: true }) }
    const first = addEntry(owner, lift)!
    addEntry(owner, other)
    updateEntry(owner, first, { rpe: 8 })
    const second = addSetGroup(owner, first)!
    updateEntry(owner, second, { sets: 5, reps: 5, weight: 60 })
    expect(entriesOf(owner).map((e) => [e.exerciseId, e.sets, e.reps, e.weight, e.rpe])).toEqual([
      [lift, 4, 4, 50, 8],
      [lift, 5, 5, 60, undefined],
      [other, 3, 8, 30, undefined],
    ])
    // Removing one group keeps the other.
    removeEntry(owner, first)
    expect(entriesOf(owner).map((e) => [e.exerciseId, e.weight])).toEqual([
      [lift, 60],
      [other, 30],
    ])
    removeSession('2034-02-01', owner.id)
  })

  it('keeps per hand values in the new group', () => {
    const owner = { kind: 'session' as const, iso: '2034-02-02', id: addSession('2034-02-02', 'strength', { draft: true }) }
    const x = addExercise('strength')
    const id = addEntry(owner, x)!
    updateEntry(owner, id, splitHands(entriesOf(owner)[0]))
    updateEntry(owner, id, setHand(entriesOf(owner)[0], 'right', { weight: 25 }))
    const second = addSetGroup(owner, id)!
    expect(entriesOf(owner).find((e) => e.id === second)?.hands?.right.weight).toBe(25)
    removeSession('2034-02-02', owner.id)
    removeExercise(x)
  })

  it('starts the next log and plan from every group last time, plans 1 kg heavier each', () => {
    const owner = { kind: 'session' as const, iso: '2034-02-03', id: addSession('2034-02-03', 'cond-strength') }
    const first = addEntry(owner, lift)!
    const second = addSetGroup(owner, first)!
    updateEntry(owner, second, { sets: 5, reps: 5, weight: 60 })

    expect(lastEntriesBefore('2034-02-04', lift, 'cond-strength')?.entries.map((e) => e.weight)).toEqual([50, 60])
    expect(lastEntryBefore('2034-02-04', lift, 'cond-strength')?.entry.weight).toBe(50)

    const log = { kind: 'session' as const, iso: '2034-02-04', id: addSession('2034-02-04', 'cond-strength', { draft: true }) }
    addEntry(log, lift)
    expect(entriesOf(log).map((e) => [e.sets, e.reps, e.weight])).toEqual([
      [4, 4, 50],
      [5, 5, 60],
    ])
    removeSession('2034-02-04', log.id)

    const plan = addPlanFromLast('2034-02-06', 'cond-strength')
    const planned = plansOn('2034-02-06').find((p) => p.id === plan)!
    expect(planned.exercises!.map((e) => [e.sets, e.reps, e.weight])).toEqual([
      [4, 4, 51],
      [5, 5, 61],
    ])
    removePlan('2034-02-06', plan)
    removeSession('2034-02-03', owner.id)
  })
})

describe('latest assessment of an exercise', () => {
  it('is the newest confirmed assessment with it, ignoring drafts and training', () => {
    const x = addExercise('cond-strength')
    expect(latestAssessment(x)).toBeUndefined()

    const older = { kind: 'session' as const, iso: '2035-03-01', id: addSession('2035-03-01', 'assess-cond-strength') }
    updateEntry(older, addEntry(older, x)!, { sets: 1, reps: 5, weight: 20 })
    const newer = { kind: 'session' as const, iso: '2035-03-10', id: addSession('2035-03-10', 'assess-cond-strength') }
    const first = addEntry(newer, x)!
    updateEntry(newer, first, { sets: 1, reps: 5, weight: 25 })
    updateEntry(newer, addSetGroup(newer, first)!, { reps: 3, weight: 30 })
    // A later training session and a later draft assessment do not count.
    const train = { kind: 'session' as const, iso: '2035-03-12', id: addSession('2035-03-12', 'cond-strength') }
    addEntry(train, x)
    const draft = { kind: 'session' as const, iso: '2035-03-14', id: addSession('2035-03-14', 'assess-cond-strength', { draft: true }) }
    addEntry(draft, x)

    const latest = latestAssessment(x)!
    expect([latest.iso, latest.type]).toEqual(['2035-03-10', 'assess-cond-strength'])
    expect(latest.entries.map((e) => [e.reps, e.weight])).toEqual([
      [5, 25],
      [3, 30],
    ])
    // As of a day: the assessment that day counts, later ones do not.
    expect(latestAssessment(x, '2035-03-09')?.iso).toBe('2035-03-01')
    expect(latestAssessment(x, '2035-03-10')?.iso).toBe('2035-03-10')
    expect(latestAssessment(x, '2035-02-28')).toBeUndefined()
    removeExercise(x)
  })
})
