<script setup lang="ts">
import type { Arrow, HeroRun } from '~~/shared/engine/hero'
import type { HeroPhase } from '~/composables/useStratagemHero'

const props = defineProps<{
  run: HeroRun | null
  phase: HeroPhase
  targetRound: number | null
  misses: number
  untimed?: boolean
  showScore?: boolean
  // Swaps the board and pad for the default slot's verdict.
  over?: boolean
}>()

const emit = defineEmits<{ press: [arrow: Arrow] }>()

// A wrong arrow turns the cabinet red. Each further miss extends the hold, so
// mashing reads as one solid red instead of a strobe.
const WRONG_MS = 160
const wrong = ref(false)
let wrongTimer: ReturnType<typeof setTimeout> | undefined
watch(() => props.misses, () => {
  wrong.value = true
  clearTimeout(wrongTimer)
  wrongTimer = setTimeout(() => (wrong.value = false), WRONG_MS)
})
onBeforeUnmount(() => clearTimeout(wrongTimer))

const sound = useArcadeSound()
// A clicked toggle would keep focus, and the first arrow key would then ring it
// for the rest of the run. Keyboard users (detail 0) keep their place.
function toggleSound(event: MouseEvent): void {
  sound.toggle()
  if (event.detail > 0) {
    (event.currentTarget as HTMLElement).blur()
  }
}
watch(() => props.run, (next, previous) => sound.react(next, previous))
</script>

<template>
  <div
    class="cabinet"
    :class="{ wrong: wrong && !over }"
  >
    <button
      type="button"
      class="cabinet-sound"
      aria-label="Sound"
      :aria-pressed="sound.enabled.value"
      @click="toggleSound"
    >
      <Icon :name="sound.enabled.value ? 'lucide:volume-2' : 'lucide:volume-x'" />
    </button>
    <slot v-if="over" />
    <template v-else>
      <StratagemHeroBoard
        :run="run"
        :phase="phase"
        :target-round="targetRound"
        :misses="misses"
        :wrong="wrong"
        :untimed="untimed"
        :show-score="showScore"
      >
        <template #ready>
          <slot name="ready" />
        </template>
      </StratagemHeroBoard>
      <StratagemHeroPad
        class="cabinet-pad"
        @press="emit('press', $event)"
      />
    </template>
  </div>
</template>

<style scoped>
.cabinet {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(14px, 3.5vh, 32px);
  min-width: 0;
  padding: var(--sp-5);
  background: #000;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}

/* Kept this dark on purpose: a brighter red would count as a red flash under
   WCAG 2.3.1 when misses come quickly. */
.cabinet.wrong { background: #460a06; }

/* Top left, across from the Redemption dialog's Close. */
.cabinet-sound {
  position: absolute;
  top: env(safe-area-inset-top);
  left: env(safe-area-inset-left);
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
}

.cabinet-sound :deep(svg) { width: 22px; height: 22px; }
.cabinet-sound:hover { color: var(--text); }
.cabinet-sound[aria-pressed='true'] { color: var(--gold); }

/* A phone on its side: the pad moves under the right thumb. */
@media (orientation: landscape) and (max-height: 520px) {
  .cabinet { flex-direction: row; }
}

/* Desktop players type on the keyboard; the pad is for touch. */
@media (hover: hover) and (pointer: fine) {
  .cabinet-pad { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .cabinet.wrong { background: #000; }
}
</style>
