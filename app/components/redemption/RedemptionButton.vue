<script setup lang="ts">
import type { HeroTranscript } from '~~/shared/engine/hero'
import type { DiverState, DiveState } from '~~/shared/engine/types'

defineProps<{
  state: DiveState
  self: DiverState
}>()

const emit = defineEmits<{
  begin: [playerId: string]
  submit: [playerId: string, seed: number, transcript: HeroTranscript]
}>()

const open = ref(false)
</script>

<template>
  <button
    type="button"
    class="down-btn"
    @click="open = true"
  >
    I'm down
  </button>

  <RedemptionDialog
    v-model:open="open"
    :state="state"
    :diver="self"
    @begin="emit('begin', self.id)"
    @submit="(seed, transcript) => emit('submit', self.id, seed, transcript)"
  />
</template>

<style scoped>
.down-btn {
  min-height: 44px;
  flex-shrink: 0;
  padding: 0 12px;
  border: 0;
  background: var(--red);
  color: var(--ground);
  font: 800 var(--fs-sm) var(--font-body);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
}
.down-btn:hover { filter: brightness(1.1); }
</style>
