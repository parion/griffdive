<script setup lang="ts">
import { itemImageUrl } from '~~/shared/data/images'
import { draftSummaryFor } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

// What a squadmate banked, edged in the tier it was rolled at. Always there
// while the squad drafts, so a bank fills a tile instead of adding one.
const props = defineProps<{ state: DiveState, diver: DiverState }>()

const { itemById } = useTierCatalog()

const banked = computed(() => {
  const summary = draftSummaryFor(props.state, props.diver)
  const item = summary.bankedItemId ? itemById(summary.bankedItemId) : undefined
  return item
    ? { item, tier: summary.options.find(option => option.optionId === summary.bankedOptionId)?.tier ?? item.tier.toUpperCase() }
    : null
})
const name = computed(() => upperName(props.diver.name))
const label = computed(() => banked.value
  ? `${name.value} banked ${banked.value.item.displayName}`
  : `${name.value} has nothing banked yet`)
</script>

<template>
  <span
    class="mate"
    :class="{ banked }"
    :data-tier="banked?.tier"
    role="img"
    :aria-label="label"
  >
    <img
      v-if="banked && itemImageUrl(banked.item)"
      :src="itemImageUrl(banked.item)"
      alt=""
      draggable="false"
    >
    <b v-else>{{ name.charAt(0) }}</b>
  </span>
</template>

<style scoped>
.mate {
  --tier: var(--line-3);
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  background: var(--raised);
  box-shadow: inset 0 -3px 0 var(--tier);
}
.mate[data-tier='C'] { --tier: var(--tier-c); }
.mate[data-tier='B'] { --tier: var(--tier-b); }
.mate[data-tier='A'] { --tier: var(--tier-a); }
.mate[data-tier='S'] { --tier: var(--tier-s); }
.mate[data-tier='S+'] { --tier: var(--tier-splus); }
.mate img { width: 30px; height: 30px; object-fit: contain; animation: mate-in 0.35s var(--ease-out); }
.mate b { color: var(--dim); font-size: 14px; }
@keyframes mate-in { from { scale: 0.4; opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .mate img { animation: none; }
}
</style>
