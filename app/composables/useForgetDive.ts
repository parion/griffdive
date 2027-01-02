import { useRecentRooms } from './useRecentRooms'
import { useSessionSaves } from './useSessionSaves'

// Both records go together: a session mirror left behind would put the dive
// straight back on the service record as a save card.
export function useForgetDive() {
  const { forgetRoom } = useRecentRooms()
  const { deleteSession } = useSessionSaves()

  return (code: string): void => {
    forgetRoom(code)
    deleteSession(code)
  }
}
