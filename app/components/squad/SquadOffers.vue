<script setup lang="ts">
import { itemImageUrl } from '~~/shared/data/images'
import type { RewardOption } from '~~/shared/engine/rewards'
import { draftSummaryFor } from '~~/shared/engine/selectors'
import type { DraftSummary } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

// What the rest of the squad was dealt, and which of it they took. To read, not
// to press: nothing here is a control.
const props = defineProps<{
  state: DiveState
  divers: DiverState[]
  phone?: boolean
}>()

const { itemById } = useTierCatalog()

const STATUS: Readonly<Record<DraftSummary['status'], string>> = {
  choosing: 'Choosing',
  banked: 'Banked',
  banned: 'Banned',
}

// A Cross shows the item it was spent on; until then it is just the S+ slot.
function tileOf(option: RewardOption, summary: DraftSummary) {
  const banked = summary.bankedOptionId === option.optionId
  const named = option.choice && banked && summary.bankedItemId ? itemById(summary.bankedItemId) : undefined
  const item = option.choice ? named : option.item
  const name = item?.displayName ?? 'Liberty’s Cross'
  const tier = option.tier ?? option.item.tier.toUpperCase()
  return {
    key: option.optionId,
    image: item ? itemImageUrl(item) : undefined,
    tier,
    banked,
    passed: summary.status !== 'choosing' && !banked,
    name,
    label: banked ? `${name}, ${tier} tier, banked` : `${name}, ${tier} tier`,
  }
}

const rows = computed(() => props.divers.map((diver) => {
  const summary = draftSummaryFor(props.state, diver)
  return {
    id: diver.id,
    name: upperName(diver.name),
    status: STATUS[summary.status],
    choosing: summary.status === 'choosing',
    tiles: summary.options.map(option => tileOf(option, summary)),
  }
}))
</script>

<template>
  <section
    class="offers"
    :class="{ phone }"
    aria-label="Squad loot"
  >
    <div
      v-for="row in rows"
      :key="row.id"
      class="offer"
      role="group"
      :aria-label="`${row.name}’s loot`"
    >
      <span class="who">
        <b>{{ row.name }}</b>
        <i :class="{ choosing: row.choosing }">{{ row.status }}</i>
      </span>
      <span class="tiles">
        <AppTooltip
          v-for="tile in row.tiles"
          :key="tile.key"
          :content="tile.label"
        >
          <span
            class="tile"
            :class="{ banked: tile.banked, passed: tile.passed }"
            :data-tier="tile.tier"
            role="img"
            :aria-label="tile.label"
          >
            <img
              v-if="tile.image"
              :src="tile.image"
              alt=""
              draggable="false"
            >
            <span
              v-else
              class="disp glyph"
            >{{ tile.tier }}</span>
          </span>
        </AppTooltip>
      </span>
    </div>
  </section>
</template>

<style scoped>
/* Always thirds: a squad of two reads at the same size as a squad of four. */
.offers {
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--line-2);
}
.offer { display: grid; align-content: start; gap: 6px; min-width: 0; }
.who { display: flex; align-items: baseline; gap: 8px; min-width: 0; font-size: 12px; line-height: 16px; }
.who b { overflow: hidden; color: var(--khaki); letter-spacing: 0.06em; text-overflow: ellipsis; white-space: nowrap; }
.who i { flex: none; color: var(--teal); font-style: normal; }
.who i.choosing { color: var(--dim); }
.tiles { display: flex; gap: 4px; min-width: 0; }
.tile {
  --tier: var(--tier-c);
  display: grid;
  flex: 0 1 44px;
  place-items: center;
  min-width: 0;
  height: 40px;
  background: var(--panel);
  box-shadow: inset 0 -3px 0 var(--tier);
  cursor: default;
}
.tile[data-tier='B'] { --tier: var(--tier-b); }
.tile[data-tier='A'] { --tier: var(--tier-a); }
.tile[data-tier='S'] { --tier: var(--tier-s); }
.tile[data-tier='S+'] { --tier: var(--tier-splus); }
.tile img { width: 100%; max-width: 32px; height: 30px; object-fit: contain; }
.glyph { color: var(--tier); font-size: 13px; }
.tile.passed { opacity: 0.35; }
.tile.banked { outline: 2px solid var(--gold); animation: offer-bank 0.35s var(--ease-snap); }
@keyframes offer-bank { from { scale: 1.3; } }

.offers.phone { grid-template-columns: minmax(0, 1fr); gap: 6px; padding-top: 10px; }
.phone .offer { grid-template-columns: 92px minmax(0, 1fr); align-items: center; gap: 8px; }
.phone .who { flex-direction: column; align-items: stretch; gap: 0; }
.phone .tiles { justify-content: flex-end; }
.phone .tile { flex-basis: 48px; height: 38px; }

@media (prefers-reduced-motion: reduce) {
  .tile.banked { animation: none; }
}
</style>
