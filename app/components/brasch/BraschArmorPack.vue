<script setup lang="ts">
import type { Item } from '~~/shared/data/types'
import type { ArmorPackOffer } from '~~/shared/engine/selectors'
import { NOT_ENOUGH_CREDITS } from '~~/shared/engine/selectors'

// The Armor Pack is the last card on the shelf: as many sealed backs as it
// deals, fanned like the reveal's hand, and a price that climbs.
const props = defineProps<{
  offer: ArmorPackOffer
  lastPull: Item[]
  verdict: { allowed: boolean, reason: string | null }
  selected: boolean
  shut: boolean
}>()

const emit = defineEmits<{ choose: [], view: [] }>()

const complete = computed(() => props.offer.available === 0)
const look = computed(() => {
  if (props.shut || complete.value) {
    return 'off'
  }
  return props.verdict.allowed ? 'live' : 'blocked'
})
const tag = computed(() => {
  if (complete.value) {
    return 'All owned'
  }
  return look.value === 'blocked' && props.verdict.reason !== NOT_ENOUGH_CREDITS ? props.verdict.reason ?? '' : ''
})
const label = computed(() => {
  if (complete.value) {
    return `Armor Pack, ${props.verdict.reason ?? tag.value}`
  }
  const passives = `${props.offer.size} armor passive${props.offer.size === 1 ? '' : 's'}`
  const price = `${props.offer.price} credits, then ${props.offer.nextPrice}`
  return ['Armor Pack', passives, tag.value || price, look.value === 'blocked' && !tag.value && props.verdict.reason]
    .filter(Boolean).join(', ')
})
</script>

<template>
  <BraschCard
    class="pack-card"
    name="Armor Pack"
    :label="label"
    :mark="complete ? '' : `×${offer.size}`"
    :look="look"
    :price="offer.price"
    :next-price="offer.nextPrice"
    :tag="tag"
    :selected="selected"
    :purchases="offer.packsOpened"
    @choose="emit('choose')"
  >
    <span
      class="fan"
      aria-hidden="true"
    >
      <span
        v-for="i in offer.size || 3"
        :key="i"
        class="mini"
        :style="{ '--o': i - ((offer.size || 3) + 1) / 2 }"
      ><AppBrandMark :size="20" /></span>
    </span>
    <template #extra>
      <button
        v-if="lastPull.length && !shut"
        class="replay"
        type="button"
        aria-label="View the newest Armor Pack pull"
        @click="emit('view')"
      >
        Last pull
      </button>
    </template>
  </BraschCard>
</template>

<style scoped>
.fan { position: absolute; inset: 26% 0 0; isolation: isolate; }
.mini {
  position: absolute;
  left: 50%;
  top: 48%;
  display: grid;
  place-items: center;
  z-index: calc(3 - max(var(--o), -1 * var(--o)));
  height: 72%;
  aspect-ratio: 5 / 7;
  border: 1px solid color-mix(in srgb, var(--gold) 60%, var(--line-3));
  background:
    radial-gradient(ellipse 70% 55% at 50% 45%, color-mix(in srgb, var(--gold) 16%, transparent), transparent 70%),
    linear-gradient(160deg, #2b2918, #0a0b08 65%);
  color: var(--gold);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.5);
  translate: calc(-50% + var(--o) * 30%) -50%;
  rotate: calc(var(--o) * 13deg);
  transition: rotate var(--dur-med) var(--ease-out), translate var(--dur-med) var(--ease-out);
}
.mini :deep(svg) { width: 58%; height: auto; }
.pack-card.live:hover .mini { rotate: calc(var(--o) * 18deg); translate: calc(-50% + var(--o) * 36%) -50%; }

.replay {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 2;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  background: none;
  color: var(--khaki);
  font: 700 12px var(--font-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
}
.replay:hover { color: var(--gold); }

@container shop (max-width: 700px) {
  .fan { inset: 6% 0; }
  .replay { inset: auto 58px 0 auto; padding: 0 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .mini { transition: none; }
}
</style>
