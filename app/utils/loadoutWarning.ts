import { STRATAGEM_SLOTS_REQUIRED } from '~~/shared/engine/config'

// Personal pacts never hard-block a diver: surface the projected tracked
// shortfall and let the squad check their real loadout in game.
export function loadoutShortfallWarning(shortfall: number): string {
  const remaining = Math.max(0, STRATAGEM_SLOTS_REQUIRED - shortfall)
  return `Leaves ${remaining} of ${STRATAGEM_SLOTS_REQUIRED} stratagems — check your loadout`
}
