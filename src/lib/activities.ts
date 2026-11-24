// Activity types. Plain module (no runes) so pure helpers and tests can import it.

export type ActivityType =
  | 'strength'
  | 'endurance'
  | 'conditioning'
  | 'climb-outdoor'
  | 'climb-indoor'
  | 'boulder-indoor'

/** Canonical order: training first, then climbing. `short` labels the cycle dialog toggles. */
export const ACTIVITIES: readonly { type: ActivityType; label: string; short: string }[] = [
  { type: 'strength', label: 'Strength', short: 'Str' },
  { type: 'endurance', label: 'Endurance', short: 'End' },
  { type: 'conditioning', label: 'Conditioning', short: 'Cond' },
  { type: 'climb-outdoor', label: 'Outdoor climbing', short: 'Out' },
  { type: 'climb-indoor', label: 'Indoor climbing', short: 'In' },
  { type: 'boulder-indoor', label: 'Indoor bouldering', short: 'Bould' },
]

export const ACTIVITY_LABEL = Object.fromEntries(ACTIVITIES.map((a) => [a.type, a.label])) as Record<
  ActivityType,
  string
>

export const ACTIVITY_SHORT = Object.fromEntries(ACTIVITIES.map((a) => [a.type, a.short])) as Record<
  ActivityType,
  string
>

export const ACTIVITY_TYPES = new Set<string>(ACTIVITIES.map((a) => a.type))

/** Types renamed in later versions: version 3 had a single "climb". */
export const LEGACY_TYPES: Record<string, ActivityType> = { climb: 'climb-outdoor' }

/** Zero count per type. */
export function emptyCounts(): Record<ActivityType, number> {
  return Object.fromEntries(ACTIVITIES.map((a) => [a.type, 0])) as Record<ActivityType, number>
}

/** Sort types into canonical order and drop duplicates. */
export function orderTypes(types: Iterable<ActivityType>): ActivityType[] {
  const set = new Set(types)
  return ACTIVITIES.map((a) => a.type).filter((t) => set.has(t))
}
