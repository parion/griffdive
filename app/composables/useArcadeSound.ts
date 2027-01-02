import { useLocalStorage } from '@vueuse/core'
import type { HeroRun } from '~~/shared/engine/hero'

// One note: frequency (Hz), length and start offset (seconds).
type Note = readonly [frequency: number, length: number, at?: number]

const VOLUME = 0.05
const START: readonly Note[] = [[440, 0.06], [660, 0.09, 0.07]]
const CODE: readonly Note[] = [[990, 0.05], [1320, 0.08, 0.05]]
const WRONG: readonly Note[] = [[130, 0.16]]
const OVER: readonly Note[] = [[220, 0.14], [165, 0.14, 0.15], [110, 0.35, 0.3]]
const ROUND: readonly Note[] = [[660, 0.08], [880, 0.08, 0.09], [1100, 0.16, 0.18]]
const TARGET: readonly Note[] = [[523, 0.1], [659, 0.1, 0.11], [784, 0.1, 0.22], [1047, 0.4, 0.33]]

let context: AudioContext | null = null

function play(notes: readonly Note[], type: OscillatorType = 'square'): void {
  context ??= new AudioContext()
  // Browsers hold a context suspended until the page has been clicked or typed in.
  void context.resume()
  for (const [frequency, length, at = 0] of notes) {
    const start = context.currentTime + at
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(VOLUME, start)
    // Fades to near zero so a note never ends on a click.
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + length)
  }
}

// The arcade's synthesized sound. Off until the player turns it on, since it
// plays over the game and voice chat; the choice is kept on this device.
export function useArcadeSound() {
  const enabled = useLocalStorage('griffdive:arcade-sound:v1', false)

  function toggle(): void {
    enabled.value = !enabled.value
    if (enabled.value) {
      play(CODE)
    }
  }

  // Plays whatever changed between two moments of a run.
  function react(next: HeroRun | null, previous: HeroRun | null): void {
    if (!enabled.value || !next) {
      return
    }
    if (!previous) {
      play(START)
    }
    else if (next.status !== previous.status && next.status !== 'playing') {
      play(next.status === 'over' ? OVER : next.status === 'cleared' ? TARGET : ROUND)
    }
    else if (next.totals.errors > previous.totals.errors) {
      play(WRONG, 'sawtooth')
    }
    else if (next.totals.codes > previous.totals.codes) {
      play(CODE)
    }
    else if (next.totals.arrows > previous.totals.arrows) {
      play([[440 + next.progress * 60, 0.05]])
    }
  }

  return { enabled, toggle, react }
}
