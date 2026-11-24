// Grip types for finger strength assessments. Plain module (no runes).

import type { ActivityType } from './activities'

export type GripId = 'half-crimp-lift' | 'talon-grip-lift' | 'roller-lift'

/** Add a grip here to offer it in assessments (ids are stored; never rename one in use). */
export const GRIPS: readonly { id: GripId; label: string }[] = [
  { id: 'half-crimp-lift', label: 'Half crimp lift' },
  { id: 'talon-grip-lift', label: 'Talon grip lift' },
  { id: 'roller-lift', label: 'Roller lift' },
]

export const GRIP_LABEL = Object.fromEntries(GRIPS.map((g) => [g.id, g.label])) as Record<GripId, string>

export const GRIP_IDS = new Set<string>(GRIPS.map((g) => g.id))

/** One assessed value: the grip tested and the load reached, in kg. */
export interface GripResult {
  id: string
  grip: GripId
  /** Load in kg; null until entered. */
  kg: number | null
}

/** Activities whose logs record a value per grip. */
export function measuresGrips(type: ActivityType): boolean {
  return type === 'assess-strength'
}
