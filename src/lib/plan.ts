// Training cycle expansion. Pure functions, no state.

import type { ActivityType } from './activities'
import { addDays, dayOf } from './dates'
import type { ExerciseEntry } from './exercises'

/** One weekday of a cycle pattern. */
export interface PatternDay {
  types: ActivityType[]
  note: string
  /** Library exercises with the sets, reps and kg to plan. */
  exercises: ExerciseEntry[]
}

/** A pattern is a list of weeks, each Monday to Sunday (7 entries). */
export type Pattern = PatternDay[][]

export interface PlannedDay {
  iso: string
  types: ActivityType[]
  note: string
  exercises: ExerciseEntry[]
}

export function blankWeek(): PatternDay[] {
  return Array.from({ length: 7 }, () => ({ types: [], note: '', exercises: [] }))
}

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: string): string {
  return addDays(iso, -dayOf(iso).weekday)
}

/** `iso` if it is a Monday, otherwise the following Monday. */
export function nextMonday(iso: string): string {
  const weekday = dayOf(iso).weekday
  return weekday === 0 ? iso : addDays(iso, 7 - weekday)
}

/** Last day (Sunday) covered by a cycle starting in the week of `start`. */
export function cycleEnd(start: string, patternWeeks: number, repeats: number): string {
  return addDays(mondayOf(start), patternWeeks * repeats * 7 - 1)
}

/**
 * Lay a pattern over the calendar. Week 1 of the pattern is the week that
 * holds `start`; pattern weekdays line up with calendar weekdays, and days
 * before `start` in that first week are skipped. Rest days are left out.
 */
export function expandCycle(start: string, pattern: Pattern, repeats: number): PlannedDay[] {
  const monday = mondayOf(start)
  const out: PlannedDay[] = []
  for (let r = 0; r < repeats; r++) {
    for (let w = 0; w < pattern.length; w++) {
      for (let d = 0; d < 7; d++) {
        const day = pattern[w][d]
        if (!day || day.types.length === 0) continue
        const iso = addDays(monday, (r * pattern.length + w) * 7 + d)
        if (iso < start) continue
        out.push({ iso, types: [...day.types], note: day.note.trim(), exercises: day.exercises.map((e) => ({ ...e })) })
      }
    }
  }
  return out
}
