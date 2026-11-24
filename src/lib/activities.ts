// Activity types. Plain module (no runes) so pure helpers and tests can import it.

export type ActivityType = 'strength' | 'endurance' | 'climb'

export const ACTIVITIES: readonly { type: ActivityType; label: string }[] = [
  { type: 'strength', label: 'Strength' },
  { type: 'endurance', label: 'Endurance' },
  { type: 'climb', label: 'Climbing' },
]

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  strength: 'Strength',
  endurance: 'Endurance',
  climb: 'Climbing',
}

export const ACTIVITY_TYPES = new Set<string>(ACTIVITIES.map((a) => a.type))

/** Sort types into canonical order and drop duplicates. */
export function orderTypes(types: Iterable<ActivityType>): ActivityType[] {
  const set = new Set(types)
  return ACTIVITIES.map((a) => a.type).filter((t) => set.has(t))
}
