// Seats to light because their diver just earned a reinforce, so whoever holds
// it can see who to call in. Shared by the squad dock and the phone's top bar.
const LIT_MS = 12_000

export function useRedeemedLamps() {
  const lit = useState<string[]>('redeemed-lamps', () => [])
  const timers = useState<Record<string, number>>('redeemed-lamp-timers', () => ({}))

  function light(diverId: string): void {
    clearTimeout(timers.value[diverId])
    lit.value = [...lit.value.filter(id => id !== diverId), diverId]
    timers.value[diverId] = window.setTimeout(() => {
      lit.value = lit.value.filter(id => id !== diverId)
    }, LIT_MS)
  }

  return { lit, light }
}
