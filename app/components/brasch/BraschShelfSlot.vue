<script setup lang="ts">
import { itemImageUrl } from '~~/shared/data/images'
import { itemPrice } from '~~/shared/engine/rewards'
import type { BargainShelfSlot } from '~~/shared/engine/selectors'
import { NOT_ENOUGH_CREDITS } from '~~/shared/engine/selectors'

// One named item on the shelf: the engine's slot status and verdict, put on a card.
const props = defineProps<{
  entry: BargainShelfSlot
  verdict: { allowed: boolean, reason: string | null }
  selected: boolean
  // The engine would take a pin here, or let this one go.
  canPin: boolean
  // The pin is what the button is about to act on.
  arming: boolean
  // The whole counter is closed, which outranks anything the slot says.
  shut: boolean
  // A D-01 Permit can take this card, whatever else the slot says.
  permit?: boolean
}>()

const emit = defineEmits<{ choose: [], pin: [] }>()

const item = computed(() => props.entry.item)
const price = computed(() => (item.value ? itemPrice(item.value) : null))
const kind = computed(() => (props.entry.kind === 'stratagem' ? 'Stratagem' : categoryLabel(props.entry.kind)))
const name = computed(() => item.value?.displayName ?? kind.value)
const tier = computed(() => item.value?.tier.toUpperCase() ?? '')

const look = computed(() => {
  if (props.shut) {
    return 'off'
  }
  if (props.permit) {
    return 'live'
  }
  if (props.entry.status !== 'open') {
    return props.entry.status === 'bought' ? 'bought' : 'off'
  }
  return props.verdict.allowed ? 'live' : 'blocked'
})
const tag = computed(() => {
  if (props.permit) {
    return ''
  }
  switch (props.entry.status) {
    case 'bought': return 'Bought'
    case 'locked': return 'Next mission'
    case 'heldBack': return 'Next operation'
    default:
      return look.value === 'blocked' && props.verdict.reason !== NOT_ENOUGH_CREDITS
        ? props.verdict.reason ?? ''
        : ''
  }
})
const label = computed(() => [
  name.value,
  tier.value && `${tier.value} tier`,
  props.entry.pinned && 'pinned',
  tag.value || (price.value !== null && `${price.value} credits`),
  look.value === 'blocked' && !tag.value && props.verdict.reason,
].filter(Boolean).join(', '))
</script>

<template>
  <BraschCard
    class="slot"
    :name="name"
    :label="label"
    :mark="tier"
    :accent="item?.tier ?? 'c'"
    :look="look"
    :price="price"
    :tag="tag"
    :selected="selected || arming"
    :pressed="selected"
    :purchases="entry.status === 'bought' ? 1 : 0"
    @choose="emit('choose')"
  >
    <img
      v-if="item && itemImageUrl(item)"
      :src="itemImageUrl(item)"
      alt=""
      draggable="false"
    >
    <template #extra>
      <button
        v-if="canPin"
        class="pin"
        :class="{ on: entry.pinned, arming }"
        type="button"
        :aria-label="entry.pinned ? `Unpin ${name}` : `Pin ${name}`"
        :aria-pressed="arming"
        @click="emit('pin')"
      >
        <Icon name="lucide:pin" />
      </button>
      <span
        v-else-if="entry.pinned"
        class="pin held"
        aria-hidden="true"
      ><Icon name="lucide:pin" /></span>
    </template>
  </BraschCard>
</template>

<style scoped>
/* A corner of the card that outlives the sale: stock you can't buy yet is
   exactly what a pin is for, so it stays lit on a dark card. */
.pin {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--khaki);
  font-size: 20px;
  cursor: pointer;
}
.pin:hover,
.pin.arming { color: var(--gold); }
/* Pinned: a brass tab folded over the corner. */
.pin.on,
.pin.held { background: var(--gold); color: var(--on-gold); clip-path: polygon(0 0, 100% 0, 0 100%); place-items: start; padding: 6px; font-size: 18px; }
.pin.on:hover { background: var(--gold-bright); }
.pin.on:focus-visible { outline-offset: -4px; outline-color: var(--on-gold); clip-path: none; }
.pin.held { background: var(--line-4); color: var(--ground); cursor: inherit; }

@container shop (max-width: 700px) {
  .pin { inset: 0 58px auto auto; height: 100%; }
  .pin.on,
  .pin.held { inset: 0 auto auto 0; height: 48px; }
}
</style>
