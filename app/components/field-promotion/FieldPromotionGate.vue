<script setup lang="ts">
import { TIER_RANK } from '~~/shared/data/catalog'
import { itemImageUrl } from '~~/shared/data/images'
import type { Item } from '~~/shared/data/types'
import { baseTierFor } from '~~/shared/engine/config'
import { availableCaches, catchUpOptionsFor } from '~~/shared/engine/selectors'
import type { DiveState, DiverState } from '~~/shared/engine/types'
import { KIT_SECTIONS, kitSectionOf } from '~/utils/kit'
import type { KitSectionId } from '~/utils/kit'

const props = defineProps<{
  open: boolean
  state: DiveState
  diver: DiverState
}>()
const { itemById } = useTierCatalog()

const emit = defineEmits<{
  claimOption: [optionId: string]
  claimCache: [ownerId: string]
  openWarbonds: []
}>()

// A joiner settles their promotion before they dive, so they reach the squad
// with their gear ready. The gate holds only while the engine says something
// is left to claim (promotionPending), never the squad.
const options = computed(() => catchUpOptionsFor(props.state, props.diver))
const untouched = computed(() => props.diver.catchUpOwed === props.diver.catchUpGranted)
const baseTier = computed(() => baseTierFor(props.state.difficulty))

// Best gear first, so a kit's headline pieces lead its preview row.
function byTier(a: Item, b: Item): number {
  return TIER_RANK[b.tier] - TIER_RANK[a.tier]
}

const PREVIEW_SECTIONS = KIT_SECTIONS.filter(section => section.id !== 'armor' && section.id !== 'boosters')

interface CategoryPreview {
  id: KitSectionId
  label: string
  item: Item
  extra: number
}

// One row: the best item per category with +X for the rest, while armor and
// boosters take their own shapes at the far right of the row.
function cachePreview(items: Item[]): { categories: CategoryPreview[], armor: Item | null, booster: Item | null } {
  const bySection = new Map<KitSectionId, Item[]>()
  for (const item of items) {
    const section = kitSectionOf(item)
    const members = bySection.get(section)
    if (members) {
      members.push(item)
    }
    else {
      bySection.set(section, [item])
    }
  }
  const categories = PREVIEW_SECTIONS.flatMap((section) => {
    const members = bySection.get(section.id)
    if (!members?.length) {
      return []
    }
    return [{
      id: section.id,
      label: section.label,
      item: members[0]!,
      extra: members.length - 1,
    }]
  })
  return {
    categories,
    armor: bySection.get('armor')?.[0] ?? null,
    booster: bySection.get('boosters')?.[0] ?? null,
  }
}

const caches = computed(() => untouched.value
  ? availableCaches(props.state).map((cache) => {
      const items = cache.itemIds
        .map(id => itemById(id))
        .filter((item): item is Item => item !== undefined)
        .sort(byTier)
      return {
        ownerId: cache.ownerId,
        name: cache.name,
        items,
        topTier: items[0]?.tier.toUpperCase() ?? 'C',
        ...cachePreview(items),
      }
    })
  : [])

// Calling in the promotion is final: the choice never comes back, and the
// first claim commits the diver regardless.
const rolling = ref(false)
const view = computed<'choice' | 'picks'>(() => rolling.value || !untouched.value ? 'picks' : 'choice')

const picksLabel = computed(() => props.diver.catchUpOwed === 1 ? 'pick' : 'picks')
const descriptionText = computed(() => {
  if (view.value === 'picks') {
    return 'Choose one item to claim; every pick deals a fresh offer.'
  }
  return caches.value.length
    ? 'Claim a fallen diver\'s whole kit, or take your own promotion picks.'
    : undefined
})

const gateRoot = ref<HTMLElement | null>(null)
const kitList = ref<HTMLElement | null>(null)
let listScrollTop = 0
let dialogScrollTop = 0

function dialogElement(): HTMLElement | null {
  return gateRoot.value?.closest<HTMLElement>('.app-dialog') ?? null
}

function rememberListScroll(event: Event): void {
  listScrollTop = (event.currentTarget as HTMLElement).scrollTop
}

const cacheKey = computed(() => caches.value.map(cache => `${cache.ownerId}:${cache.items.length}`).join('|'))
const optionsKey = computed(() => options.value.map(option => option.optionId).join('|'))

// A claim updates the offer in place. Keep the dialog and cache list exactly
// where the diver left them instead of dropping them back to the top.
async function restoreScroll(): Promise<void> {
  await nextTick()
  const dialog = dialogElement()
  if (dialog && dialogScrollTop > 0) dialog.scrollTop = dialogScrollTop
  if (kitList.value && listScrollTop > 0) kitList.value.scrollTop = listScrollTop
}
watch(cacheKey, restoreScroll)
watch(optionsKey, restoreScroll)

function onClaimCache(ownerId: string): void {
  if (kitList.value) listScrollTop = kitList.value.scrollTop
  emit('claimCache', ownerId)
}

function onClaimOption(optionId: string): void {
  const dialog = dialogElement()
  if (dialog) dialogScrollTop = dialog.scrollTop
  emit('claimOption', optionId)
}

// The call-in shows the picks as a honeycomb — one gold hex per pick owed,
// stamped with the tier it rolls — echoing the picks chits on the draft.
const HEX_R = 14
const HEX_W = HEX_R * Math.sqrt(3)
const HEX_DX = HEX_W + 3
const HEX_DY = HEX_R * 1.5 + 2.6
const HONEYCOMB: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-HEX_DX / 2, 0], [HEX_DX / 2, 0]],
  3: [[-HEX_DX / 2, -HEX_DY / 2], [HEX_DX / 2, -HEX_DY / 2], [0, HEX_DY / 2]],
  4: [[0, -HEX_DY], [-HEX_DX / 2, 0], [HEX_DX / 2, 0], [0, HEX_DY]],
}

const pickHexes = computed(() => {
  const count = Math.min(Math.max(props.diver.catchUpOwed, 1), 4)
  return HONEYCOMB[count]!.map(([x, y]) => ({
    x,
    y,
    points: [
      [x, y - HEX_R],
      [x + HEX_W / 2, y - HEX_R / 2],
      [x + HEX_W / 2, y + HEX_R / 2],
      [x, y + HEX_R],
      [x - HEX_W / 2, y + HEX_R / 2],
      [x - HEX_W / 2, y - HEX_R / 2],
    ].map(point => point.map(n => n.toFixed(2)).join(',')).join(' '),
  }))
})

function itemCount(count: number): string {
  return count === 1 ? '1 item' : `${count} items`
}

function tileLabel(item: Item): string {
  return `${item.displayName}, ${item.tier.toUpperCase()} tier ${item.category.toLowerCase()}`
}

function categoryLabel(preview: CategoryPreview): string {
  if (preview.extra <= 0) {
    return tileLabel(preview.item)
  }
  return `${tileLabel(preview.item)}, plus ${preview.extra} more ${preview.label.toLowerCase()}`
}

function specialLabel(kind: 'Armor' | 'Booster', item: Item): string {
  return `${kind}: ${item.displayName}, ${item.tier.toUpperCase()} tier`
}

function cacheLabel(cache: { name: string, items: Item[], topTier: string }): string {
  return `${cache.name}'s kit, ${itemCount(cache.items.length)}, top tier ${cache.topTier}`
}

function claimLabel(cache: { name: string, items: Item[] }): string {
  return `Claim ${cache.name}'s kit: ${cache.items.map(item => item.displayName).join(', ')}`
}
</script>

<template>
  <AppDialog
    :open="open"
    title="Field Promotion"
    :description="descriptionText"
    size="xl"
    :dismissible="false"
    :show-close="false"
    :hide-title="view === 'picks'"
  >
    <template #title>
      <span class="promo-title">
        <svg
          class="promo-rank"
          viewBox="0 0 28 32"
          fill="none"
          aria-hidden="true"
        >
          <path
            v-for="i in Math.max(diver.catchUpGranted, 1)"
            :key="i"
            :d="`M3 ${8 + (i - 1) * 7}l11-6 11 6`"
          />
        </svg>
        <span class="promo-words">
          <span class="lbl promo-kicker">Mid-crusade enlistment</span>
          <span class="disp promo-name">Field Promotion</span>
        </span>
      </span>
    </template>

    <template
      v-if="view === 'choice'"
      #actions
    >
      <button
        class="btn tiny ghost warbonds-btn"
        type="button"
        @click="emit('openWarbonds')"
      >
        <IconWarbond aria-hidden="true" />
        Warbonds
      </button>
    </template>

    <div
      ref="gateRoot"
      class="promo-gate"
    >
      <div
        v-if="view === 'choice'"
        class="promo-choice-wrap"
        :class="{ 'is-empty': !caches.length }"
      >
        <div
          class="promo-choice"
          :class="{ 'is-empty': !caches.length }"
        >
          <section
            v-if="caches.length"
            class="promo-kits cut-sm"
            aria-labelledby="promo-kits-title"
          >
            <header class="kits-head">
              <div class="kits-heading">
                <h3
                  id="promo-kits-title"
                  class="disp kits-title"
                >
                  Fallen divers' kits
                </h3>
                <p class="kits-sub">
                  Take one whole kit instead of your picks.
                </p>
              </div>
              <span class="kits-tally">{{ caches.length }} {{ caches.length === 1 ? 'kit' : 'kits' }}</span>
            </header>

            <ul
              ref="kitList"
              class="kit-list"
              aria-label="Fallen divers' kits"
              @scroll.passive="rememberListScroll"
            >
              <li
                v-for="(cache, index) in caches"
                :key="cache.ownerId"
                class="kit cut-sm"
                :style="{ '--i': Math.min(index, 5), '--kit-tier': `var(--tier-${cache.topTier.toLowerCase()})` }"
                :aria-label="cacheLabel(cache)"
              >
                <header class="kit-head">
                  <div class="kit-who">
                    <span
                      class="kit-portrait"
                      aria-hidden="true"
                    >
                      <IconSalute class="kit-salute" />
                    </span>
                    <span class="kit-ident">
                      <span
                        class="disp kit-name"
                        :title="upperName(cache.name)"
                      >{{ upperName(cache.name) }}</span>
                      <span class="kit-meta">
                        <span class="kit-items">{{ itemCount(cache.items.length) }}</span>
                        <span class="kit-top">
                          <span>Top tier</span>
                          <span
                            class="tb kit-top-tier"
                            :data-tier="cache.topTier"
                          >{{ cache.topTier }}</span>
                        </span>
                      </span>
                    </span>
                  </div>
                  <button
                    class="btn kit-claim"
                    type="button"
                    :aria-label="claimLabel(cache)"
                    @click="onClaimCache(cache.ownerId)"
                  >
                    Claim kit
                    <Icon
                      name="lucide:arrow-right"
                      size="16"
                    />
                  </button>
                </header>

                <div class="kit-strip">
                  <ul
                    v-if="cache.categories.length"
                    class="kit-preview"
                    :aria-label="`Best items from ${cache.name}'s kit`"
                  >
                    <li
                      v-for="group in cache.categories"
                      :key="group.id"
                    >
                      <AppTooltip :content="categoryLabel(group)">
                        <span
                          class="tile"
                          :data-tier="group.item.tier.toUpperCase()"
                          role="img"
                          tabindex="0"
                          :aria-label="categoryLabel(group)"
                        >
                          <img
                            v-if="itemImageUrl(group.item)"
                            :src="itemImageUrl(group.item)"
                            alt=""
                            loading="lazy"
                            draggable="false"
                          >
                          <span
                            v-else
                            class="disp tile-glyph"
                            aria-hidden="true"
                          >{{ group.item.displayName.charAt(0).toUpperCase() }}</span>
                          <span
                            class="disp tile-tier"
                            aria-hidden="true"
                          >{{ group.item.tier.toUpperCase() }}</span>
                          <span
                            v-if="group.extra > 0"
                            class="disp tile-more"
                            aria-hidden="true"
                          >+{{ group.extra }}</span>
                        </span>
                      </AppTooltip>
                    </li>
                  </ul>

                  <div class="kit-specials">
                    <AppTooltip
                      v-if="cache.armor"
                      :content="specialLabel('Armor', cache.armor)"
                    >
                      <span
                        class="kit-armor"
                        role="img"
                        tabindex="0"
                        :aria-label="specialLabel('Armor', cache.armor)"
                        :style="{ '--tier': `var(--tier-${cache.armor.tier})` }"
                      >
                        <img
                          v-if="itemImageUrl(cache.armor)"
                          :src="itemImageUrl(cache.armor)"
                          alt=""
                          loading="lazy"
                          draggable="false"
                        >
                        <span
                          v-else
                          class="disp tile-glyph"
                          aria-hidden="true"
                        >{{ cache.armor.displayName.charAt(0).toUpperCase() }}</span>
                      </span>
                    </AppTooltip>
                    <span
                      v-else
                      class="kit-armor is-empty"
                      role="img"
                      aria-label="No armor passive"
                    />
                    <AppTooltip
                      v-if="cache.booster"
                      :content="specialLabel('Booster', cache.booster)"
                    >
                      <span
                        class="kit-booster"
                        role="img"
                        tabindex="0"
                        :aria-label="specialLabel('Booster', cache.booster)"
                        :style="{ '--tier': `var(--tier-${cache.booster.tier})` }"
                      >
                        <span class="kit-booster-inner">
                          <img
                            v-if="itemImageUrl(cache.booster)"
                            :src="itemImageUrl(cache.booster)"
                            alt=""
                            loading="lazy"
                            draggable="false"
                          >
                          <span
                            v-else
                            class="disp tile-glyph"
                            aria-hidden="true"
                          >{{ cache.booster.displayName.charAt(0).toUpperCase() }}</span>
                        </span>
                      </span>
                    </AppTooltip>
                    <span
                      v-else
                      class="kit-booster is-empty"
                      role="img"
                      aria-label="No booster"
                    >
                      <span class="kit-booster-inner" />
                    </span>
                  </div>
                </div>
              </li>
            </ul>
          </section>

          <div
            v-if="caches.length"
            class="promo-or"
            aria-hidden="true"
          >
            <span class="disp">or</span>
          </div>
          <p
            v-else
            class="kits-none"
            role="status"
          >
            No kits on the field — take your promotion picks.
          </p>

          <button
            class="promo-roll cut"
            type="button"
            :aria-label="`Promotion picks: draft ${diver.catchUpOwed} ${picksLabel} at ${baseTier} tier`"
            @click="rolling = true"
          >
            <svg
              class="roll-icon"
              viewBox="-40 -40 80 80"
              aria-hidden="true"
            >
              <g
                v-for="(hex, index) in pickHexes"
                :key="index"
              >
                <polygon
                  class="roll-hex"
                  :points="hex.points"
                />
                <text
                  class="disp roll-hex-tier"
                  :x="hex.x"
                  :y="hex.y"
                >{{ baseTier }}</text>
              </g>
            </svg>
            <span class="roll-copy">
              <span class="disp roll-word">Promotion picks</span>
              <span class="roll-sub">
                {{ diver.catchUpOwed }} {{ picksLabel }} ·
                <span
                  class="tb roll-tier"
                  :data-tier="baseTier"
                >{{ baseTier }}</span>
                tier
              </span>
              <span class="roll-action">
                Choose picks
                <Icon
                  name="lucide:arrow-right"
                  size="14"
                />
              </span>
            </span>
          </button>
        </div>
      </div>

      <FieldPromotionPicks
        v-else
        :options="options"
        :left="diver.catchUpOwed"
        :total="diver.catchUpGranted"
        @claim="onClaimOption"
      >
        <template #actions>
          <button
            class="btn tiny ghost warbonds-btn"
            type="button"
            @click="emit('openWarbonds')"
          >
            <IconWarbond aria-hidden="true" />
            Warbonds
          </button>
        </template>
      </FieldPromotionPicks>
    </div>
  </AppDialog>
</template>

<style scoped>
/* Header: rank chevrons (one per pick granted) beside a display-font title. */
.promo-title { display: flex; align-items: center; gap: 0.75rem; }
.promo-rank { width: 1.9rem; height: 2.2rem; flex-shrink: 0; overflow: visible; }
.promo-rank path {
  stroke: var(--teal);
  stroke-width: 3.2;
  stroke-linecap: square;
  stroke-linejoin: miter;
}
.promo-words { display: flex; flex-direction: column; gap: 2px; }
.promo-kicker { font-size: 10px; color: var(--teal); }
.promo-name { font-size: clamp(1.35rem, 3.4vw, 1.9rem); line-height: 1; color: var(--text); }

.warbonds-btn { display: inline-flex; align-items: center; gap: 0.4rem; }
.warbonds-btn :deep(svg) { width: 14px; height: 14px; }

.promo-gate { min-width: 0; }
.promo-choice-wrap { container-type: inline-size; }
.promo-choice {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) auto minmax(0, 1fr);
  gap: var(--gap-panel);
  align-items: stretch;
}
.promo-choice.is-empty {
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}
.promo-choice.is-empty .promo-roll { min-height: 12rem; }

.promo-kits {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--line-2);
  background: var(--ground);
  animation: riseIn 0.42s var(--ease-out) both;
}

.kits-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
.kits-heading { min-width: 0; }
.kits-title { margin: 0; font-size: clamp(1.05rem, 2.4cqi, 1.25rem); color: var(--text); }
.kits-sub { margin: 0.35rem 0 0; font-size: 0.82rem; color: var(--khaki); }
.kits-tally {
  flex-shrink: 0;
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--line-3);
  color: var(--khaki);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  line-height: 1.3;
  text-transform: uppercase;
  white-space: nowrap;
}

/* One scroll area for the kits; the promotion-picks panel stays in reach. */
.kit-list {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0 0.15rem 0 0;
  list-style: none;
  max-height: min(28rem, 48vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.kit {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-width: 0;
  padding: 0.75rem 0.9rem 0.85rem;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line-2);
  border-left: 3px solid var(--kit-tier, var(--line-4));
  animation: riseIn 0.42s var(--ease-out) calc(var(--i) * 60ms + 100ms) both;
  transition: border-color var(--dur-fast);
}
.kit:hover,
.kit:focus-within {
  border-color: color-mix(in srgb, var(--kit-tier, var(--gold)) 55%, var(--line-2));
  border-left-color: var(--kit-tier, var(--line-4));
}

.kit-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; }
.kit-who { display: flex; align-items: center; gap: 0.65rem; flex: 1 1 12rem; min-width: 0; }
.kit-portrait {
  --salute-cut: var(--ground);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2.5rem;
  height: 2.5rem;
  overflow: hidden;
  background:
    radial-gradient(ellipse 70% 60% at 50% 55%, color-mix(in srgb, var(--kit-tier, var(--khaki)) 18%, transparent), transparent 72%),
    var(--ground);
  border: 1px solid var(--line-3);
}
.kit-salute { width: 2.25rem; height: 2.25rem; color: var(--kit-tier, var(--text)); }
.kit-ident { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
.kit-name {
  display: block;
  overflow: hidden;
  color: var(--text);
  font-size: clamp(0.95rem, 2.2cqi, 1.15rem);
  line-height: 1.05;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kit-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 0.35rem 0.65rem; }
.kit-items {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--khaki);
  white-space: nowrap;
}
.kit-top {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
  white-space: nowrap;
}
.kit-top-tier {
  min-width: 1.35rem;
  height: 1.2rem;
  padding: 0 3px;
  border: 1px solid currentColor;
  font-size: 10px;
}

.kit-claim {
  flex-shrink: 0;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 40px;
  padding: 0 0.85rem;
  color: var(--gold);
  border-color: color-mix(in srgb, var(--gold) 45%, var(--line-3));
  white-space: nowrap;
}
.kit-claim:hover,
.kit-claim:focus-visible {
  background: color-mix(in srgb, var(--gold) 12%, transparent);
  border-color: var(--gold);
  color: var(--gold-bright);
}

/* One strip per kit: best item of each category, then armor and booster at
   the far right. The strip scrolls inside its own row when a phone runs out
   of width; it never wraps into a tall stack. */
.kit-strip { display: flex; align-items: center; gap: 6px; min-width: 0; }
.kit-preview {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: nowrap;
  align-items: center;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 2px;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x proximity;
  list-style: none;
  scrollbar-width: thin;
}
.kit-preview > li { flex: 0 0 auto; scroll-snap-align: start; }

.tile {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 46px;
  width: 46px;
  height: 46px;
  overflow: hidden;
  background: var(--ground);
  border: 1px solid var(--line-2);
  border-bottom: 2px solid currentColor;
  transition: border-color var(--dur-fast), transform var(--dur-fast) var(--ease-out);
}
.tile:hover,
.tile:focus-visible { transform: translateY(-2px); border-color: currentColor; }
.tile img { width: 76%; height: 76%; object-fit: contain; pointer-events: none; }
.tile-glyph { font-size: 0.9rem; }
.tile-tier {
  position: absolute;
  top: 2px;
  left: 2px;
  min-width: 1.05rem;
  padding: 0 2px;
  background: color-mix(in srgb, var(--ground) 88%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 65%, transparent);
  font-size: 8px;
  line-height: 1.25;
  text-align: center;
}
.tile-more {
  position: absolute;
  right: 2px;
  bottom: 2px;
  min-width: 1.25rem;
  padding: 1px 3px;
  background: var(--gold);
  color: var(--on-gold);
  font-size: 10px;
  line-height: 1.15;
  text-align: center;
}

.kit-specials {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding-left: 6px;
  border-left: 1px solid var(--line-2);
}
.kit-armor {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 46px;
  width: 46px;
  height: 46px;
  overflow: hidden;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--cat-armor) 18%, var(--ground)), var(--ground));
  border: 2px solid var(--cat-armor);
  transition: border-color var(--dur-fast), transform var(--dur-fast) var(--ease-out), filter var(--dur-fast);
}
.kit-armor::after,
.kit-booster-inner::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 1;
  height: 3px;
  background: var(--tier, var(--line-3));
  pointer-events: none;
}
.kit-armor:not(.is-empty):hover,
.kit-armor:not(.is-empty):focus-visible { transform: translateY(-2px); border-color: var(--gold-bright); filter: brightness(1.1); }
.kit-armor img { width: 100%; height: 100%; padding: 3px; object-fit: contain; pointer-events: none; }
.kit-armor.is-empty {
  background: color-mix(in srgb, var(--cat-armor) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--cat-armor) 32%, transparent);
  opacity: 0.5;
}
.kit-armor.is-empty::after,
.kit-booster.is-empty .kit-booster-inner::after { display: none; }
.kit-booster {
  --booster-shape: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
  --booster-icon: 46px;
  display: grid;
  place-items: center;
  flex: 0 0 53px;
  width: 53px;
  height: 46px;
  padding: 2px;
  background: var(--cat-booster);
  clip-path: var(--booster-shape);
  transition: transform var(--dur-fast) var(--ease-out), filter var(--dur-fast);
}
.kit-booster:not(.is-empty):hover,
.kit-booster:not(.is-empty):focus-visible { transform: translateY(-2px); filter: brightness(1.15); }
.kit-booster-inner {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--cat-booster) 18%, var(--ground)), var(--ground));
  clip-path: var(--booster-shape);
}
.kit-booster img { display: block; width: var(--booster-icon); height: var(--booster-icon); pointer-events: none; }
.kit-booster.is-empty {
  background: color-mix(in srgb, var(--cat-booster) 32%, transparent);
  opacity: 0.5;
}
.kit-booster.is-empty .kit-booster-inner {
  background: color-mix(in srgb, var(--cat-booster) 8%, var(--ground));
}

.kits-none {
  margin: 0;
  padding: 0.75rem 1rem;
  border: 1px dashed var(--line-2);
  background: var(--ground);
  color: var(--muted);
  font-size: 0.85rem;
  text-align: center;
}

.promo-or {
  display: grid;
  place-items: center;
  position: relative;
  color: var(--dim);
  font-size: 0.85rem;
  text-transform: uppercase;
}
.promo-or::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  border-left: 1px dashed var(--line-3);
}
.promo-or span { position: relative; padding: 0.4rem 0; background: var(--panel); }

/* Promotion picks: the whole column is the call-in. */
.promo-roll {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 17rem;
  padding: 1.5rem 1rem;
  background:
    radial-gradient(ellipse 65% 50% at 50% 40%, color-mix(in srgb, var(--gold) 13%, transparent), transparent 72%),
    var(--ground);
  border: 1px solid color-mix(in srgb, var(--gold) 45%, var(--line-3));
  color: var(--text);
  font: inherit;
  text-align: center;
  cursor: pointer;
  overflow: hidden;
  animation: riseIn 0.42s var(--ease-out) 90ms both;
  transition: border-color var(--dur-fast), background-color var(--dur-fast);
}
.promo-roll:hover,
.promo-roll:focus-visible {
  border-color: var(--gold);
  background-color: color-mix(in srgb, var(--gold) 5%, var(--ground));
}

.roll-icon { width: 7rem; height: 7rem; overflow: visible; filter: drop-shadow(0 0 14px color-mix(in srgb, var(--gold) 28%, transparent)); }
.roll-hex { fill: var(--gold); stroke: color-mix(in srgb, var(--gold) 60%, white); stroke-width: 1; stroke-linejoin: round; }
.roll-hex-tier {
  fill: var(--on-gold);
  font-size: 13px;
  text-anchor: middle;
  dominant-baseline: central;
}

.roll-copy { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
.roll-word { font-size: clamp(1.25rem, 2.8cqi, 1.45rem); color: var(--gold); text-align: center; }
.roll-sub {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--khaki);
}
.roll-tier { min-width: 20px; height: 18px; padding: 0 3px; font-size: 10px; border: 1px solid currentColor; }
.roll-action {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--khaki);
}
.promo-roll:hover .roll-action,
.promo-roll:focus-visible .roll-action { color: var(--text); }

/* Phones (and any narrow dialog) stack the options: kits first, the call-in
   beneath, the divider turning horizontal. */
@container (max-width: 40rem) {
  .promo-choice { grid-template-columns: minmax(0, 1fr); }
  .promo-or { padding: 0.2rem 0; }
  .promo-or::before { top: 50%; bottom: auto; left: 0; right: 0; border-left: 0; border-top: 1px dashed var(--line-3); }
  .promo-or span { padding: 0 0.6rem; }
  .promo-roll { min-height: 0; flex-direction: row; gap: 1rem; padding: 1rem; text-align: left; }
  .roll-icon { width: 3.6rem; height: 3.6rem; flex-shrink: 0; }
  .roll-copy { align-items: flex-start; }
  .roll-word { text-align: left; font-size: 1.15rem; }
  .kit-list { max-height: none; overflow: visible; padding-right: 0; }
  .kit-head { flex-wrap: wrap; }
  .kit-claim { width: 100%; justify-content: center; height: 42px; }
  .kit-strip { gap: 5px; }
  .kit-preview { gap: 4px; padding: 2px; }
  .kit-preview:has(> li:nth-child(4)) {
    padding-right: 16px;
    mask-image: linear-gradient(to right, #000 calc(100% - 18px), transparent);
  }
  .tile,
  .kit-armor { flex-basis: 38px; width: 38px; height: 38px; }
  .kit-booster { --booster-icon: 35px; flex-basis: 44px; width: 44px; height: 38px; }
  .kit-specials { gap: 4px; padding-left: 5px; }
  .tile-more { right: 2px; bottom: 2px; min-width: 1.05rem; padding: 0 2px; font-size: 9px; }
}
</style>
