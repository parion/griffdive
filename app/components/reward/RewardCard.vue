<script setup lang="ts">
import { conditionById } from '~~/shared/data/conditions'
import { itemImageUrl } from '~~/shared/data/images'
import type { Item } from '~~/shared/data/types'
import type { RewardOption } from '~~/shared/engine/rewards'
import type { RewardTier } from '~~/shared/engine/types'

// One loot slot: an item on offer, Liberty's Cross, or the red gap a broken
// rule left. The host sizes it; what it holds never does.
const props = withDefaults(defineProps<{
  option?: RewardOption | null
  // The condition id that cost this slot.
  lostTo?: string
  // What Liberty's Cross was spent on, once named.
  chosen?: Item | null
  selected?: boolean
  banked?: boolean
  faded?: boolean
  disabled?: boolean
  // A list row instead of an upright card.
  row?: boolean
  instant?: boolean
}>(), { option: null, lostTo: '', chosen: null, selected: false, banked: false, faded: false, disabled: false, row: false, instant: false })

const emit = defineEmits<{ choose: [] }>()

const tier = computed<RewardTier>(() =>
  props.option?.tier ?? (props.option?.item.tier.toUpperCase() as RewardTier | undefined) ?? 'C')
const item = computed(() => (props.option?.choice ? props.chosen : props.option?.item) ?? null)
const name = computed(() => {
  if (props.lostTo) {
    return conditionById(props.lostTo)?.name ?? 'Broken rule'
  }
  return item.value?.displayName ?? 'Liberty’s Cross'
})
</script>

<template>
  <span
    v-if="lostTo"
    class="card lost"
    :class="{ row }"
    role="img"
    :aria-label="`Item lost: broke ${name}`"
  >
    <span class="art">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      ><path d="M4 4l16 16M20 4L4 20" /></svg>
    </span>
    <span class="name"><span
      class="disp"
      :style="fitWord(name)"
    >{{ name }}</span></span>
  </span>
  <button
    v-else
    class="card loot-card"
    :class="{ row, selected, banked, faded }"
    :data-tier="tier"
    type="button"
    :disabled="disabled"
    :aria-pressed="selected || banked"
    :aria-label="option?.choice && item ? `Liberty’s Cross: ${name}` : `${name}, ${tier} tier`"
    :aria-haspopup="option?.choice ? 'dialog' : undefined"
    @click="emit('choose')"
  >
    <span
      class="art"
      aria-hidden="true"
    >
      <LibertyCrossEmblem
        v-if="option?.choice && !item"
        class="emblem"
        :instant="instant"
      />
      <img
        v-else-if="item && itemImageUrl(item)"
        :src="itemImageUrl(item)"
        alt=""
        draggable="false"
      >
    </span>
    <span class="name"><span
      class="disp"
      :style="fitWord(name)"
    >{{ name }}</span></span>
    <span class="tier disp">{{ tier }}</span>
  </button>
</template>

<style scoped>
.card {
  --tier: var(--tier-c);
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) 84px;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;
  padding: 0;
  border: 0;
  background: linear-gradient(180deg, color-mix(in srgb, var(--tier) 20%, var(--panel)), var(--panel) 75%);
  color: var(--text);
  font: inherit;
  text-align: left;
}
.loot-card {
  cursor: pointer;
  outline: 0 solid transparent;
  transition: transform var(--dur-med) var(--ease-out), opacity var(--dur-med), filter var(--dur-med);
}
.card[data-tier='B'] { --tier: var(--tier-b); }
.card[data-tier='A'] { --tier: var(--tier-a); }
.card[data-tier='S'] { --tier: var(--tier-s); }
.card[data-tier='S+'] { --tier: var(--tier-splus); }

.art { position: relative; min-width: 0; min-height: 0; }
.art img {
  position: absolute;
  inset: 22% 12% 6%;
  width: 76%;
  height: 72%;
  object-fit: contain;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55));
}
.emblem { position: absolute; inset: 20% 6% 4%; width: 88%; height: 76%; }
.name { container-type: inline-size; min-width: 0; padding: 14px 16px 0; }
.name .disp { display: block; font-size: min(17px, 100cqi / var(--fit-len, 1)); line-height: 1.15; }
.tier { position: absolute; top: 12px; right: 14px; color: var(--tier); font-size: 44px; line-height: 1; }

.loot-card:hover:not(:disabled) { transform: translateY(-4px); filter: brightness(1.1); }
.loot-card:active:not(:disabled) { transform: translateY(1px); }
.loot-card:disabled { cursor: default; }
.loot-card:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
.loot-card.selected { outline: 4px solid var(--tier); outline-offset: 0; }
.loot-card.banked { outline: 4px solid var(--gold); outline-offset: 0; }
.loot-card.selected .tier,
.loot-card.banked .tier { animation: slamIn 0.35s var(--ease-impact) both; }
.loot-card.faded { opacity: 0.25; }

.lost { background: color-mix(in srgb, var(--red) 9%, var(--ground)); color: var(--red); }
.lost .art { display: grid; place-items: center; }
.lost svg { width: 96px; height: 96px; }

.row { grid-template: minmax(0, 1fr) / 96px minmax(0, 1fr) 56px; align-items: center; background: linear-gradient(90deg, color-mix(in srgb, var(--tier) 24%, var(--panel)), var(--panel) 60%); }
.row.lost { background: color-mix(in srgb, var(--red) 9%, var(--ground)); }
.row .art { height: 100%; }
.row .art img { inset: 8% 8%; width: 84%; height: 84%; }
.row .emblem { inset: 10% 4%; width: 92%; height: 80%; }
.row .name { padding: 0 4px; }
.row .name .disp { font-size: min(15px, 100cqi / var(--fit-len, 1)); }
.row .tier { position: static; justify-self: center; font-size: 32px; }
.row.lost svg { width: 36px; height: 36px; }
.row.loot-card.selected,
.row.loot-card.banked { outline-width: 3px; outline-offset: -3px; }
.row.loot-card:hover:not(:disabled) { transform: none; }

@media (prefers-reduced-motion: reduce) {
  .loot-card.selected .tier,
  .loot-card.banked .tier { animation: none; }
}
</style>
