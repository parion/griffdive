import { actingDiverIds } from '~~/shared/engine/selectors'
import type { DiveState } from '~~/shared/engine/types'
import { upperName } from './upperName'

// Who the squad is waiting on, for a diver with no move left of their own.
export function waitingLine(state: DiveState, selfId: string | null): string {
  const others = actingDiverIds(state).filter(id => id !== selfId)
  const only = others.length === 1 ? state.divers.find(diver => diver.id === others[0]) : undefined
  return only ? `Waiting for ${upperName(only.name)}` : `Waiting for ${others.length} divers`
}
