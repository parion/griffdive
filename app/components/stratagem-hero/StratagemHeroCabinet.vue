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
</script>

<template>
  <div
    class="cabinet"
    :class="{ wrong: wrong && !over }"
  >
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
