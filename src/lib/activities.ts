// Activity types. Plain module (no runes) so pure helpers and tests can import it.

export type ActivityType =
  | 'strength'
  | 'endurance'
  | 'power-endurance'
  | 'cond-strength'
  | 'cond-endurance' // shown as "Volume" (renamed 2026-12-07; the stored ID stays)
  | 'climb-indoor'
  | 'climb-outdoor'
  | 'boulder-indoor'
  | 'boulder-outdoor'
  | 'assess-strength'
  | 'assess-endurance'
  | 'assess-cond-strength'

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
  /** Assessments: the training activity they test, whose library exercises they use. */
  tests?: ActivityType
}

/** Canonical order: training first, then assessments, grouped by category. */
export const ACTIVITIES: readonly Activity[] = [
  { type: 'strength', category: 'finger', label: 'Finger strength', option: 'Strength', short: 'Str' },
  { type: 'endurance', category: 'finger', label: 'Finger endurance', option: 'Endurance', short: 'End' },
  { type: 'power-endurance', category: 'finger', label: 'Finger power endurance', option: 'Power endurance', short: 'PE' },
  { type: 'cond-strength', category: 'conditioning', label: 'Conditioning strength', option: 'Strength', short: 'Str' },
  { type: 'cond-endurance', category: 'conditioning', label: 'Conditioning volume', option: 'Volume', short: 'Vol' },
  { type: 'climb-indoor', category: 'sport', label: 'Indoor climbing', option: 'Indoor', short: 'In' },
  { type: 'climb-outdoor', category: 'sport', label: 'Outdoor climbing', option: 'Outdoor', short: 'Out' },
  { type: 'boulder-indoor', category: 'boulder', label: 'Indoor bouldering', option: 'Indoor', short: 'In' },
  { type: 'boulder-outdoor', category: 'boulder', label: 'Outdoor bouldering', option: 'Outdoor', short: 'Out' },
  { type: 'assess-strength', category: 'assess-finger', label: 'Finger strength assessment', option: 'Strength', short: 'Str', tests: 'strength' },
  { type: 'assess-endurance', category: 'assess-finger', label: 'Finger endurance assessment', option: 'Endurance', short: 'End', tests: 'endurance' },
  { type: 'assess-cond-strength', category: 'assess-conditioning', label: 'Conditioning strength assessment', option: 'Strength', short: 'Str', tests: 'cond-strength' },
]

export interface Category {
  id: CategoryId
  group: GroupId
  label: string
  activities: Activity[]
}

/** Categories in order, each with its activities. */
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

/** The group each activity belongs to (Training, Climbing or Assessment). */
export const GROUP_OF = Object.fromEntries(
  GROUPS.flatMap((g) => g.activities.map((a) => [a.type, g.id])),
) as Record<ActivityType, GroupId>

/** Category name of each activity, e.g. "Finger training" for finger strength. */
export const CATEGORY_LABEL = Object.fromEntries(
  CATEGORIES.flatMap((c) => c.activities.map((a) => [a.type, c.label])),
) as Record<ActivityType, string>

/** Name of each activity inside its category, e.g. "Strength" for finger strength. */
export const OPTION_LABEL = Object.fromEntries(ACTIVITIES.map((a) => [a.type, a.option])) as Record<ActivityType, string>

const TESTS = Object.fromEntries(ACTIVITIES.filter((a) => a.tests).map((a) => [a.type, a.tests])) as Partial<
  Record<ActivityType, ActivityType>
>

/**
 * The training activity whose library exercises `type` uses: itself for training,
 * the tested activity for assessments (a finger strength assessment uses the finger
 * strength lifts), none for climbing and bouldering.
 */
export function libraryType(type: ActivityType): ActivityType | undefined {
  if (GROUP_OF[type] === 'training') return type
  return TESTS[type]
}

/** Kg added to the last weight used when a strength training session is planned. */
export const PLAN_STEP_KG = 1

/** Strength training (finger and conditioning): plans step the weight up by `PLAN_STEP_KG`. */
export function progresses(type: ActivityType): boolean {
  return type === 'strength' || type === 'cond-strength'
}

/**
 * Rest between sets in seconds: the countdown that starts when a set is ticked off on
 * today's log. Finger training 3 minutes, conditioning strength 2, volume 1; assessments
 * rest like the activity they test.
 */
export function restSeconds(type: ActivityType): number {
  const own = libraryType(type)
  if (own === 'cond-strength') return 120
  if (own === 'cond-endurance') return 60
  return 180
}

/** Finger strength assessments record only the load: one set of one rep, kg entered. */
export function kgOnly(type: ActivityType): boolean {
  return type === 'assess-strength'
}

/** Outdoor climbing: logs name a crag and the routes climbed there, from the imported route list. */
export function hasRoutes(type: ActivityType): boolean {
  return type === 'climb-outdoor'
}

/** Finger training and finger assessments: exercises can be logged per hand and rated (RPE). */
export function perHand(type: ActivityType): boolean {
  const own = libraryType(type)
  return own === 'strength' || own === 'endurance' || own === 'power-endurance'
}

/** Finger assessments test both hands: their exercises start per hand (the switch can still join them). */
export function handsByDefault(type: ActivityType): boolean {
  return GROUP_OF[type] === 'assessment' && perHand(type)
}

export const ACTIVITY_LABEL = Object.fromEntries(ACTIVITIES.map((a) => [a.type, a.label])) as Record<
  ActivityType,
  string
>

export const ACTIVITY_TYPES = new Set<string>(ACTIVITIES.map((a) => a.type))

/**
 * Types renamed in later versions: version 3 had a single "climb" (now outdoor
 * climbing). Conditioning was one activity, then (versions 5 and 6) one activity
 * per exercise; from version 7 it is Strength (pull-ups, biceps curls) and
 * Endurance (wrist twists; shown as Volume since 2026-12-07), with the exercises in the library. The same for the
 * conditioning assessment, which only has Strength.
 */
export const LEGACY_TYPES: Record<string, ActivityType> = {
  climb: 'climb-outdoor',
  conditioning: 'cond-strength',
  'pull-ups': 'cond-strength',
  'biceps-curls': 'cond-strength',
  'wrist-twists': 'cond-endurance',
  'assess-conditioning': 'assess-cond-strength',
  'assess-pull-ups': 'assess-cond-strength',
  'assess-biceps-curls': 'assess-cond-strength',
}

/** Sort types into canonical order and drop duplicates. */
export function orderTypes(types: Iterable<ActivityType>): ActivityType[] {
  const set = new Set(types)
  return ACTIVITIES.map((a) => a.type).filter((t) => set.has(t))
}
