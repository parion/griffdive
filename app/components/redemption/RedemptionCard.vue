<script setup lang="ts">
import { conditionById } from '~~/shared/data/conditions'
import type { HeroTranscript } from '~~/shared/engine/hero'
import { redemptionOf, redemptionTargetFor, reinforceBlockersFor } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

const props = defineProps<{
  state: DiveState
  self: DiverState | null
}>()

const emit = defineEmits<{
  begin: [playerId: string]
  submit: [playerId: string, seed: number, transcript: HeroTranscript]
}>()

const open = ref(false)
const blockers = computed(() => (props.self ? reinforceBlockersFor(props.state, props.self) : []))
const heading = computed(() =>
  ['Redemption', ...blockers.value.map(id => conditionById(id)?.name ?? id)].join(' · '))
const earned = computed(() => (props.self ? redemptionOf(props.self).earned : 0))
const target = computed(() => (props.self ? redemptionTargetFor(props.state, props.self) : 0))
</script>

<template>
  <article
    v-if="self && blockers.length"
    class="redemption-card"
  >
    <div class="rc-copy">
      <span class="lbl gold">{{ heading }}</span>
      <p class="rc-goal">
        Clear round {{ target }} to earn your reinforce
      </p>
      <p
        v-if="earned > 0"
        class="rc-earned"
      >
        Redeemed ×{{ earned }}
      </p>
    </div>
    <button
      type="button"
      class="btn primary"
      @click="open = true"
    >
      I'm down
    </button>

    <RedemptionDialog
      v-model:open="open"
      :state="state"
      :diver="self"
      @begin="emit('begin', self.id)"
      @submit="(seed, transcript) => emit('submit', self!.id, seed, transcript)"
    />
  </article>
</template>

<style scoped>
.redemption-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-4) var(--sp-7);
  padding: var(--sp-5);
  background: var(--panel);
  border-left: 4px solid var(--gold);
}

.rc-copy { display: grid; gap: var(--sp-1); min-width: 0; }

.rc-goal {
  margin: 0;
  font-size: var(--fs-body);
}

.rc-earned {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--teal);
}
</style>
