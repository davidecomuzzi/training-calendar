// Activity types. Plain module (no runes) so pure helpers and tests can import it.

export type ActivityType =
  | 'strength'
  | 'endurance'
  | 'pull-ups'
  | 'biceps-curls'
  | 'wrist-twists'
  | 'climb-indoor'
  | 'climb-outdoor'
  | 'boulder-indoor'
  | 'boulder-outdoor'
  | 'assess-strength'
  | 'assess-endurance'
  | 'assess-pull-ups'
  | 'assess-biceps-curls'

export type GroupId = 'training' | 'climbing' | 'assessment'

export type CategoryId = 'finger' | 'conditioning' | 'sport' | 'boulder' | 'assess-finger' | 'assess-conditioning'

export interface Activity {
  type: ActivityType
  category: CategoryId
  /** Full name, used on its own (cards, stats, accessible names). */
  label: string
  /** Name inside its category, e.g. "Indoor" under Climbing. */
  option: string
  /** Toggle label in the cycle dialog. */
  short: string
}

/** Canonical order: training first, then assessments, grouped by category. */
export const ACTIVITIES: readonly Activity[] = [
  { type: 'strength', category: 'finger', label: 'Finger strength', option: 'Strength', short: 'Str' },
  { type: 'endurance', category: 'finger', label: 'Finger endurance', option: 'Endurance', short: 'End' },
  { type: 'pull-ups', category: 'conditioning', label: 'Pull-ups', option: 'Pull-ups', short: 'Pull' },
  { type: 'biceps-curls', category: 'conditioning', label: 'Biceps curls', option: 'Biceps curls', short: 'Curl' },
  { type: 'wrist-twists', category: 'conditioning', label: 'Wrist twists', option: 'Wrist twists', short: 'Wrist' },
  { type: 'climb-indoor', category: 'sport', label: 'Indoor climbing', option: 'Indoor', short: 'In' },
  { type: 'climb-outdoor', category: 'sport', label: 'Outdoor climbing', option: 'Outdoor', short: 'Out' },
  { type: 'boulder-indoor', category: 'boulder', label: 'Indoor bouldering', option: 'Indoor', short: 'In' },
  { type: 'boulder-outdoor', category: 'boulder', label: 'Outdoor bouldering', option: 'Outdoor', short: 'Out' },
  { type: 'assess-strength', category: 'assess-finger', label: 'Finger strength assessment', option: 'Strength', short: 'Str' },
  { type: 'assess-endurance', category: 'assess-finger', label: 'Finger endurance assessment', option: 'Endurance', short: 'End' },
  { type: 'assess-pull-ups', category: 'assess-conditioning', label: 'Pull-ups assessment', option: 'Pull-ups', short: 'Pull' },
  { type: 'assess-biceps-curls', category: 'assess-conditioning', label: 'Biceps curls assessment', option: 'Biceps curls', short: 'Curl' },
]

export interface Category {
  id: CategoryId
  group: GroupId
  label: string
  activities: Activity[]
}

/** Categories in order, each with its activities. A one-activity category shows just that activity. */
export const CATEGORIES: readonly Category[] = (
  [
    ['finger', 'training', 'Finger training'],
    ['conditioning', 'training', 'Conditioning'],
    ['sport', 'climbing', 'Climbing'],
    ['boulder', 'climbing', 'Bouldering'],
    ['assess-finger', 'assessment', 'Fingers'],
    ['assess-conditioning', 'assessment', 'Conditioning'],
  ] as const
).map(([id, group, label]) => ({ id, group, label, activities: ACTIVITIES.filter((a) => a.category === id) }))

export interface Group {
  id: GroupId
  label: string
  categories: Category[]
  activities: Activity[]
}

/** Training, climbing and assessments (tests), each with its categories. */
export const GROUPS: readonly Group[] = (
  [
    ['training', 'Training'],
    ['climbing', 'Climbing'],
    ['assessment', 'Assessment'],
  ] as const
).map(([id, label]) => {
  const categories = CATEGORIES.filter((c) => c.group === id)
  return { id, label, categories, activities: categories.flatMap((c) => c.activities) }
})

export const ACTIVITY_LABEL = Object.fromEntries(ACTIVITIES.map((a) => [a.type, a.label])) as Record<
  ActivityType,
  string
>

export const ACTIVITY_TYPES = new Set<string>(ACTIVITIES.map((a) => a.type))

/**
 * Types renamed in later versions: version 3 had a single "climb" (now outdoor
 * climbing); "conditioning" was one activity before it became the
 * Pull-ups / Biceps curls / Wrist twists category, so old entries become pull-ups
 * (the same for the conditioning assessment).
 */
export const LEGACY_TYPES: Record<string, ActivityType> = {
  climb: 'climb-outdoor',
  conditioning: 'pull-ups',
  'assess-conditioning': 'assess-pull-ups',
}

/** Sort types into canonical order and drop duplicates. */
export function orderTypes(types: Iterable<ActivityType>): ActivityType[] {
  const set = new Set(types)
  return ACTIVITIES.map((a) => a.type).filter((t) => set.has(t))
}
