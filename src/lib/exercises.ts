// Exercise types and input parsing. Plain module (no runes).

import type { ActivityType } from './activities'

/** A library exercise with default prescription. */
export interface Exercise {
  id: string
  name: string
  type: ActivityType
  sets: number
  reps: number
  /** Load in kg; null when not used. */
  weight: number | null
}

/** An exercise as done or planned on a given day (or in a cycle pattern). */
export interface ExerciseEntry {
  id: string
  exerciseId: string
  /** Name snapshot, shown if the exercise is later deleted from the library. */
  name: string
  sets: number
  reps: number
  weight: number | null
}

export type EntryPatch = Partial<Pick<ExerciseEntry, 'sets' | 'reps' | 'weight'>>

/** Entry with the library exercise's defaults. */
export function entryFrom(x: Exercise): ExerciseEntry {
  return { id: crypto.randomUUID(), exerciseId: x.id, name: x.name, sets: x.sets, reps: x.reps, weight: x.weight }
}

/** Same entries with fresh ids, for copying between days or plans. */
export function copyEntries(list: readonly ExerciseEntry[]): ExerciseEntry[] {
  return list.map((e) => ({ ...e, id: crypto.randomUUID() }))
}

/** Whole number in range, or undefined to ignore the keystroke. */
export function parseCount(value: string, max: number): number | undefined {
  const n = Number(value)
  return value !== '' && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined
}

/** Weight in kg (comma or dot); empty means none; undefined means invalid. */
export function parseKg(value: string): number | null | undefined {
  if (value.trim() === '') return null
  const n = Number(value.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : undefined
}
