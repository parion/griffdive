<script setup lang="ts">
import type { RewardOption } from '~~/shared/engine/rewards'
import { revealTimeline } from '~/utils/rewardReveal'

// The promotion's loot, dealt with the draft's own cards. A tap claims at once
// and deals the next offer, so there is nothing to bank.
const props = defineProps<{
  options: RewardOption[]
  left: number
  total: number
}>()

const emit = defineEmits<{ claim: [optionId: string] }>()

const { isPhone } = usePhoneShell()

const offerKey = computed(() => props.options.map(option => option.optionId).join())
const cues = computed(() => revealTimeline(props.options.map(option => option.tier ?? 'C')))
</script>

<template>
  <section class="promo-picks">
    <header class="head">
      <h2 class="disp title">
        Promotion picks
      </h2>
      <slot name="actions" />
      <span
        class="picks"
        role="img"
        :aria-label="left === 1 ? '1 promotion pick left' : `${left} promotion picks left`"
      >
        <span
          v-for="i in total"
          :key="i"
          class="pick-hex"
          :class="{ on: i <= left }"
        >{{ i }}</span>
      </span>
    </header>
    <div
      class="cards"
      :class="{ phone: isPhone }"
      role="group"
      aria-label="Promotion options"
    >
      <RewardReveal
        v-for="(option, index) in options"
        :key="`${offerKey}:${option.optionId}`"
        class="slot"
        :cue="cues[index]!"
      >
        <RewardCard
          :option="option"
          :row="isPhone"
          @choose="emit('claim', option.optionId)"
        />
      </RewardReveal>
    </div>
  </section>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
.title { margin: 0 auto 0 0; font-size: clamp(24px, 4vw, 44px); }
.cards { display: flex; justify-content: center; gap: 16px; height: 340px; margin-top: 24px; }
.slot { flex: none; width: calc((100% - 48px) / 4); min-width: 0; }
.cards.phone { flex-direction: column; gap: 6px; height: auto; margin-top: 14px; }
.phone .slot { width: 100%; height: 92px; }
.picks { display: inline-flex; gap: 4px; }
.pick-hex {
  display: grid;
  place-items: center;
  width: 24px;
  height: 26px;
  background: var(--panel);
  color: var(--dim);
  font: 800 11px var(--font-display);
  clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
}
.pick-hex.on { background: var(--gold); color: var(--on-gold); }
</style>
