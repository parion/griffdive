<script setup lang="ts">
import { ALL_ITEMS, ALL_WARBOND_CODES, SPECIAL_WARBOND_CODES, WARBONDS } from '~~/shared/data/catalog'
import { warbondImageUrl } from '~~/shared/data/images'
import type { Item, Warbond } from '~~/shared/data/types'
import type { RewardTier } from '~~/shared/engine/types'

const {
  ownedWarbonds,
  specialItemIds,
  setOwned,
  toggle,
  toggleSpecialItem,
  isSpecialItemOwned,
} = useOwnedWarbonds()

interface WarbondRow {
  code: string
  displayName: string
  image: string | undefined
  items: Item[]
  special: boolean
}

// Hover / focus / tap spotlight only — the banner stays obscured otherwise.
const activeCode = ref('')
const expandedCodes = ref<string[]>([])

const rows = computed<WarbondRow[]>(() => WARBONDS.map((warbond: Warbond) => ({
  code: warbond.code,
  displayName: warbond.displayName,
  image: warbondImageUrl(warbond),
  items: ALL_ITEMS.filter(item => item.warbondCode === warbond.code),
  special: SPECIAL_WARBOND_CODES.includes(warbond.code),
})))

const allSpecialItems = computed(() =>
  ALL_ITEMS.filter(item => SPECIAL_WARBOND_CODES.includes(item.warbondCode)).map(item => item.id))
const allOwned = computed(() =>
  ownedWarbonds.value.length === WARBONDS.length - SPECIAL_WARBOND_CODES.length
  && specialItemIds.value.length === allSpecialItems.value.length)
const ownedCount = computed(() =>
  ownedWarbonds.value.length
  + rows.value.filter(row => row.special && ownedSpecialCount(row) > 0).length)

function ownedSpecialCount(row: WarbondRow): number {
  return row.items.filter(item => isSpecialItemOwned(item.id)).length
}

function itemTier(item: Item): RewardTier {
  return item.tier.toUpperCase() as RewardTier
}

function toggleAll(): void {
  setOwned(
    allOwned.value ? [] : ALL_WARBOND_CODES.filter(code => !SPECIAL_WARBOND_CODES.includes(code)),
    allOwned.value ? [] : [...allSpecialItems.value],
  )
}

function isOwned(code: string): boolean {
  return ownedWarbonds.value.includes(code)
}

function isExpanded(code: string): boolean {
  return expandedCodes.value.includes(code)
}

function toggleExpanded(code: string): void {
  expandedCodes.value = isExpanded(code)
    ? expandedCodes.value.filter(entry => entry !== code)
    : [...expandedCodes.value, code]
}

function setChannelItems(row: WarbondRow, owned: boolean): void {
  const ids = row.items.map(item => item.id)
  setOwned(
    ownedWarbonds.value,
    owned
      ? [...new Set([...specialItemIds.value, ...ids])]
      : specialItemIds.value.filter(id => !ids.includes(id)),
  )
}
</script>

<template>
  <div class="warbond-browser">
    <div class="wb-head row spread">
      <span class="lbl">
        Owned <b class="wb-count">{{ ownedCount }}</b>
        <span class="dim">/ {{ WARBONDS.length }}</span>
      </span>
      <button
        type="button"
        class="btn tiny ghost"
        @click="toggleAll"
      >
        {{ allOwned ? 'Clear all' : 'Select all' }}
      </button>
    </div>
    <p class="muted small wb-note">
      Reward offers only include items from your own warbonds. Superstore and Super Citizen items are picked individually.
    </p>

    <ul class="warbond-list">
      <li
        v-for="row in rows"
        :key="row.code"
        :class="{ expanded: row.special && isExpanded(row.code) }"
      >
        <button
          v-if="!row.special"
          type="button"
          class="warbond cut-sm"
          :class="[
            isOwned(row.code) ? 'wb-on' : 'wb-off',
            { focused: activeCode === row.code },
          ]"
          :aria-pressed="isOwned(row.code)"
          @click="toggle(row.code)"
          @pointerenter="activeCode = row.code"
          @pointerleave="activeCode = ''"
          @focus="activeCode = row.code"
          @blur="activeCode = ''"
        >
          <span
            v-if="row.image"
            class="warbond-bg"
            :style="{ backgroundImage: `url(${row.image})` }"
            aria-hidden="true"
          />
          <span
            class="warbond-check"
            aria-hidden="true"
          >✓</span>
          <span class="warbond-text">
            <span class="warbond-name">{{ row.displayName }}</span>
            <span class="warbond-meta">
              <span class="cap">{{ row.items.length }} items</span>
            </span>
          </span>
        </button>

        <template v-else>
          <button
            type="button"
            class="warbond cut-sm special"
            :class="[
              ownedSpecialCount(row) > 0 ? 'wb-on' : 'wb-off',
              { focused: activeCode === row.code },
            ]"
            :aria-expanded="isExpanded(row.code)"
            :aria-controls="`warbond-items-${row.code}`"
            @click="toggleExpanded(row.code)"
            @pointerenter="activeCode = row.code"
            @pointerleave="activeCode = ''"
            @focus="activeCode = row.code"
            @blur="activeCode = ''"
          >
            <span
              v-if="row.image"
              class="warbond-bg"
              :style="{ backgroundImage: `url(${row.image})` }"
              aria-hidden="true"
            />
            <span class="warbond-text">
              <span class="warbond-name">{{ row.displayName }}</span>
              <span class="warbond-meta">
                <span class="cap">{{ ownedSpecialCount(row) }} / {{ row.items.length }} owned</span>
                <span class="acq">Acquisition</span>
              </span>
            </span>
            <Icon
              name="lucide:chevron-down"
              class="warbond-chevron"
              aria-hidden="true"
            />
          </button>

          <div
            v-if="isExpanded(row.code)"
            :id="`warbond-items-${row.code}`"
            class="special-panel"
          >
            <div class="special-actions">
              <span class="muted small">Owned individually</span>
              <span class="special-buttons">
                <button
                  type="button"
                  class="btn tiny ghost"
                  @click="setChannelItems(row, true)"
                >
                  All items
                </button>
                <button
                  type="button"
                  class="btn tiny ghost"
                  @click="setChannelItems(row, false)"
                >
                  Clear
                </button>
              </span>
            </div>
            <ul class="special-item-list">
              <li
                v-for="item in row.items"
                :key="item.id"
              >
                <button
                  type="button"
                  class="special-item cut-sm"
                  :class="isSpecialItemOwned(item.id) ? 'item-on' : 'item-off'"
                  :aria-pressed="isSpecialItemOwned(item.id)"
                  @click="toggleSpecialItem(item.id)"
                >
                  <span
                    class="warbond-check"
                    aria-hidden="true"
                  >✓</span>
                  <span class="special-item-name">{{ item.displayName }}</span>
                  <ItemTierBadge
                    :tier="itemTier(item)"
                    size="sm"
                  />
                </button>
              </li>
            </ul>
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.warbond-browser { display: grid; gap: 0.6rem; }
.wb-head { align-items: baseline; }
.wb-count { color: var(--gold); }
.wb-note { margin: 0; }

.warbond-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: 0.4rem;
}

.warbond {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.4rem;
  padding: 0.8rem 0.9rem;
  border: 1px solid var(--line-2);
  background: var(--panel);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition: border-color var(--dur-fast), background-color var(--dur-fast), filter var(--dur-fast);
}
.warbond:hover { border-color: #8a8c6e; }

.wb-on {
  border-color: var(--line-4);
  background-color: var(--raised);
}
.wb-on .warbond-name { color: var(--gold); }

.wb-off { color: var(--muted); }
.wb-off .warbond-name { color: var(--khaki); }
.wb-off .warbond-check { border-style: dashed; }

.warbond.special { border-left: 3px solid color-mix(in srgb, var(--khaki) 35%, transparent); }

/* The banner starts obscured — soft blur, low light — and resolves while the
   row is hovered, focused or tapped. */
.warbond-bg {
  position: absolute;
  inset: -8%;
  z-index: 0;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: 0.08;
  filter: blur(11px) saturate(0.45) brightness(0.7);
  transform: scale(1.12);
  pointer-events: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 65%);
  mask-image: linear-gradient(90deg, transparent 0%, #000 65%);
  transition:
    opacity 420ms var(--ease-out),
    filter 420ms var(--ease-out),
    transform 620ms var(--ease-out);
}

.wb-off .warbond-bg { filter: grayscale(1) brightness(0.5) blur(11px); }
.wb-on .warbond-bg { opacity: 0.12; }

.warbond.focused .warbond-bg {
  opacity: 0.34;
  filter: blur(0) saturate(1) brightness(1);
  transform: scale(1);
}

.warbond-check {
  position: relative;
  z-index: 1;
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 1.15rem;
  height: 1.15rem;
  border: 1px solid var(--line-4);
  font-size: 0.7rem;
  line-height: 1;
  color: transparent;
  transition: background-color var(--dur-fast), border-color var(--dur-fast), color var(--dur-fast);
}
.wb-on .warbond-check,
.item-on .warbond-check {
  background: var(--gold);
  border-color: var(--gold);
  color: var(--on-gold);
}
.item-off .warbond-check { border-style: dashed; }

.warbond-text {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 0.1rem;
  flex: 1;
  min-width: 0;
}
.warbond-name {
  font-weight: 700;
  font-size: 0.95rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.warbond-meta { display: flex; align-items: center; gap: 0.5rem; }
.acq {
  display: inline-block;
  padding: 0 0.4rem;
  border: 1px solid var(--line-4);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--khaki);
  white-space: nowrap;
}

.warbond-chevron {
  position: relative;
  z-index: 1;
  flex: none;
  width: 1rem;
  height: 1rem;
  color: var(--muted);
  transition: transform var(--dur-fast);
}
li.expanded .warbond-chevron { transform: rotate(180deg); }

.special-panel {
  margin-top: 0.4rem;
  display: grid;
  gap: 0.4rem;
  padding: 0.55rem;
  border: 1px solid var(--line-2);
  background: var(--ground);
}
.special-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.special-buttons { display: flex; gap: 0.3rem; }
.special-item-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.25rem;
}
.special-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  padding: 0.45rem 0.55rem;
  border: 1px solid var(--line-2);
  background: var(--panel);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--dur-fast), background-color var(--dur-fast);
}
.special-item:hover { border-color: #8a8c6e; }
.item-on {
  border-color: var(--line-4);
  background-color: var(--raised);
}
.item-off { color: var(--muted); }
.item-on .special-item-name { color: var(--gold); }
.special-item-name { flex: 1; min-width: 0; }

@media (prefers-reduced-motion: reduce) {
  .warbond,
  .warbond-bg,
  .warbond-check,
  .warbond-chevron,
  .special-item { transition: none; }
}
</style>
