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

const root = ref<HTMLElement | null>(null)
const offerKey = computed(() => props.options.map(option => option.optionId).join())
const cues = computed(() => revealTimeline(props.options.map(option => option.tier ?? 'C')))

let claimedIndex = 0

function claim(optionId: string, index: number): void {
  claimedIndex = index
  emit('claim', optionId)
}

// The cards re-deal under the pointer; keep keyboard focus on the same slot
// without letting the browser tug the dialog's scroll position.
watch(offerKey, async () => {
  await nextTick()
  const cards = root.value?.querySelectorAll<HTMLElement>('.loot-card')
  if (!cards?.length) {
    return
  }
  cards[Math.min(claimedIndex, cards.length - 1)]?.focus({ preventScroll: true })
})
</script>

<template>
  <section
    ref="root"
    class="promo-picks"
  >
    <header class="head">
      <div class="head-copy">
        <h2 class="disp title">
          Promotion picks
        </h2>
        <p class="pick-sub">
          Choose one item; every pick deals a fresh offer.
        </p>
      </div>
      <slot name="actions" />
      <span
        class="picks"
        role="status"
      >
        <span class="sr-only">{{ left === 1 ? '1 promotion pick left' : `${left} promotion picks left` }}</span>
        <span
          v-for="i in total"
          :key="i"
          class="pick-hex"
          :class="{ on: i <= left }"
          aria-hidden="true"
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
          @choose="claim(option.optionId, index)"
        />
      </RewardReveal>
    </div>
  </section>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px 14px; }
.head-copy { display: flex; flex-direction: column; gap: 4px; margin-right: auto; min-width: 0; }
.title { margin: 0; font-size: clamp(24px, 4vw, 44px); }
.pick-sub { margin: 0; font-size: 0.85rem; color: var(--khaki); }
.cards { display: flex; justify-content: center; gap: 16px; height: 340px; margin-top: 24px; }
.slot { flex: none; width: calc((100% - 48px) / 4); min-width: 0; }
.cards.phone { flex-direction: column; gap: 6px; height: auto; margin-top: 14px; }
.phone .slot { width: 100%; height: 92px; }
.picks { position: relative; display: inline-flex; gap: 4px; align-self: center; }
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
