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
  // The whole counter is closed, which outranks anything the slot says.
  shut: boolean
}>()

const emit = defineEmits<{ choose: [] }>()

const item = computed(() => props.entry.item)
const price = computed(() => (item.value ? itemPrice(item.value) : null))
const kind = computed(() => (props.entry.kind === 'stratagem' ? 'Stratagem' : categoryLabel(props.entry.kind)))
const name = computed(() => item.value?.displayName ?? kind.value)
const tier = computed(() => item.value?.tier.toUpperCase() ?? '')

const look = computed(() => {
  if (props.shut) {
    return 'off'
  }
  if (props.entry.status !== 'open') {
    return props.entry.status === 'bought' ? 'bought' : 'off'
  }
  return props.verdict.allowed ? 'live' : 'blocked'
})
const tag = computed(() => {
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
    :selected="selected"
    :purchases="entry.status === 'bought' ? 1 : 0"
    @choose="emit('choose')"
  >
    <img
      v-if="item && itemImageUrl(item)"
      :src="itemImageUrl(item)"
      alt=""
      draggable="false"
    >
  </BraschCard>
</template>
