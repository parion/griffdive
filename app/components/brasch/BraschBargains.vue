<script setup lang="ts">
import { DrawerClose, DrawerTitle } from 'reka-ui'
import { REWARD_TOKEN_CAP, bargainPinCost } from '~~/shared/engine/config'
import { itemPrice } from '~~/shared/engine/rewards'
import { armorPackOfferFor, armorPacksFor, armorPackItemsFor, bargainShelfFor, bargainsClosedReason, canBuyArmorPack, canBuyItem, canPinItem, canRedeemPermit, canUnpinItem } from '~~/shared/engine/selectors'
import type { BargainShelfSlot } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

// Brasch's Bargains: a counter that rises from the bottom of the screen, in the
// loot stage's grammar. Tap a card or its pin, then the one button spends. Closed, the same
// shelf sits dark behind a grille and the button's place says why. Every verdict
// and price is the engine's.
const props = defineProps<{
  state: DiveState
  self: DiverState | null
}>()

const emit = defineEmits<{ buy: [itemId: string], redeem: [itemId: string], openPack: [], pin: [itemId: string], unpin: [itemId: string] }>()

const { bargainsOpen, closeBargains } = useDrawers()

const credits = computed(() => props.self?.credits ?? 0)
const permitHeld = computed(() => (props.self?.rewardTokens ?? 0) >= REWARD_TOKEN_CAP)
const closed = computed(() => bargainsClosedReason(props.state))
const shelf = computed(() => (props.self ? bargainShelfFor(props.state, props.self) : []))
// A deal is dealt at launch (and to every joiner); the lobby and old saves can
// have none. Keep the shelf whenever it exists, and leave the counter quiet
// when there is nothing to show yet.
const hasDeal = computed(() => shelf.value.length > 0)
const pack = computed(() => (props.self && hasDeal.value ? armorPackOfferFor(props.state, props.self) : null))
const packs = computed(() => (props.self ? armorPacksFor(props.self) : []))
const lastPull = computed(() => (props.self ? armorPackItemsFor(props.state, props.self) : []))
const packVerdict = computed(() =>
  props.self ? canBuyArmorPack(props.state, props.self) : { allowed: false, reason: null })

const packOpen = ref(false)
const packInstant = ref(false)
const pendingPack = ref(false)

// One pick at a time: a card to buy, or its pin to hold it. A pick the engine no
// longer allows is no pick.
const PACK = 'pack'
const pickedId = ref<string | null>(null)
const pinning = ref(false)
const pick = computed(() => {
  if (pickedId.value === PACK) {
    return pack.value && packVerdict.value.allowed ? { verb: 'Open', price: pack.value.price, itemId: null } : null
  }
  const entry = shelf.value.find(slot => slot.slotId === pickedId.value)
  if (!entry?.item) {
    return null
  }
  const itemId = entry.item.id
  if (pinning.value) {
    if (!canTogglePin(entry)) {
      return null
    }
    // The button carries the terms: pinning costs a token, unpinning never returns it.
    return entry.pinned
      ? { verb: 'Unpin · no refund', price: null, itemId }
      : { verb: 'Pin', price: null, itemId, tokens: bargainPinCost(entry.item.tier) }
  }
  const claim = permits(entry)
  if (verdict(entry.slotId).allowed) {
    return { verb: 'Buy', price: itemPrice(entry.item), itemId, claim }
  }
  return claim ? { verb: 'Use D-01 Permit', price: null, itemId, tokens: REWARD_TOKEN_CAP, claimOnly: true } : null
})
const anyForSale = computed(() =>
  packVerdict.value.allowed || shelf.value.some(entry => verdict(entry.slotId).allowed || permits(entry)))
// What stands where the button would be when there is nothing to press.
const standing = computed(() => {
  if (closed.value) {
    return closed.value
  }
  if (pick.value) {
    return ''
  }
  if (!hasDeal.value) {
    return 'Shelf not dealt yet'
  }
  if (anyForSale.value) {
    return ''
  }
  return props.self?.bargain?.boughtItemId ? 'Restocks next mission' : packVerdict.value.reason ?? ''
})

// A purchase round-trips through the engine, so open the reveal when the stored
// pull lands, not when the button is pressed. The counter stays mounted under it.
watch(() => packs.value.length, (count, previous) => {
  if (count > previous && pendingPack.value) {
    pendingPack.value = false
    showPack(false)
  }
})

watch(closed, (reason) => {
  if (reason) {
    packOpen.value = false
    closeBargains()
  }
})

watch(() => props.state.phase, (phase, previous) => {
  if (phase !== previous) {
    packOpen.value = false
    pendingPack.value = false
    closeBargains()
  }
})

watch(bargainsOpen, () => {
  pickedId.value = null
})

onBeforeUnmount(closeBargains)

function showPack(instant: boolean): void {
  packInstant.value = instant
  packOpen.value = true
}

function toggle(id: string, pin = false): void {
  pickedId.value = pickedId.value === id && pinning.value === pin ? null : id
  pinning.value = pin
}

const shelfEl = useTemplateRef<HTMLElement>('shelfEl')

// Spending drops the pick, so a second press can never buy twice. The button
// goes with it, so focus moves to the shelf rather than out of the sheet.
function spend(): void {
  if (!pick.value) {
    return
  }
  if (pick.value.claimOnly) {
    claim()
    return
  }
  const { itemId } = pick.value
  const pinned = shelf.value.find(entry => entry.slotId === pickedId.value)?.pinned
  pickedId.value = null
  shelfEl.value?.focus()
  if (itemId && pinning.value) {
    if (pinned) {
      emit('unpin', itemId)
    }
    else {
      emit('pin', itemId)
    }
    return
  }
  if (itemId) {
    emit('buy', itemId)
    return
  }
  pendingPack.value = true
  emit('openPack')
}

function claim(): void {
  const itemId = pick.value?.itemId
  if (itemId) {
    pickedId.value = null
    shelfEl.value?.focus()
    emit('redeem', itemId)
  }
}

function permits({ item }: BargainShelfSlot): boolean {
  return Boolean(props.self && item && canRedeemPermit(props.state, props.self, item.id).allowed)
}

function viewPack(): void {
  if (lastPull.value.length === 0) {
    return
  }
  showPack(true)
}

function closePack(): void {
  packOpen.value = false
}

// The engine's verdict (canBuyItem): the shelf never invents a reason.
function verdict(slotId: string): { allowed: boolean, reason: string | null } {
  const slot = shelf.value.find(entry => entry.slotId === slotId)
  if (!props.self || !slot?.item) {
    return { allowed: false, reason: null }
  }
  return canBuyItem(props.state, props.self, slot.item.id)
}

function canTogglePin({ item, pinned }: BargainShelfSlot): boolean {
  if (!props.self || !item) {
    return false
  }
  const rule = pinned ? canUnpinItem : canPinItem
  return rule(props.state, props.self, item.id).allowed
}
</script>

<template>
  <AppDrawer
    v-model:open="bargainsOpen"
    title="Brasch's Bargains"
    side="bottom"
    :dismissible="!packOpen"
    :content-class="closed ? 'shop-sheet shut' : 'shop-sheet'"
  >
    <template #head>
      <header class="shop-head">
        <DrawerTitle
          as="h2"
          class="shop-title"
        >
          <BraschSign :unlit="Boolean(closed)" />
        </DrawerTitle>
        <CreditAmount
          class="shop-purse disp"
          :value="credits"
        />
        <DrawerClose
          class="shop-x"
          aria-label="Close Brasch's Bargains"
        >
          <Icon name="lucide:x" />
        </DrawerClose>
      </header>
    </template>

    <p
      v-if="permitHeld"
      class="permit"
      role="status"
    >
      <TokenHex :count="REWARD_TOKEN_CAP" />
      <span><b>D-01 Permit</b> · one item off your shelf, free</span>
    </p>

    <div
      class="bay"
      :class="{ shut: closed }"
    >
      <ul
        ref="shelfEl"
        class="shelf"
        :class="{ many: shelf.length > 3 }"
        tabindex="-1"
        aria-label="Brasch's shelf"
      >
        <template v-if="hasDeal">
          <BraschShelfSlot
            v-for="(entry, index) in shelf"
            :key="entry.slotId"
            class="place"
            :style="{ '--i': index }"
            :entry="entry"
            :verdict="verdict(entry.slotId)"
            :selected="pick !== null && pickedId === entry.slotId && !pinning"
            :can-pin="canTogglePin(entry)"
            :arming="pick !== null && pickedId === entry.slotId && pinning"
            :shut="Boolean(closed)"
            :permit="permits(entry)"
            @choose="toggle(entry.slotId)"
            @pin="toggle(entry.slotId, true)"
          />
          <BraschArmorPack
            v-if="pack"
            class="place"
            :style="{ '--i': shelf.length }"
            :offer="pack"
            :last-pull="lastPull"
            :verdict="packVerdict"
            :selected="pick !== null && pickedId === PACK"
            :shut="Boolean(closed)"
            @choose="toggle(PACK)"
            @view="viewPack"
          />
        </template>
        <li
          v-for="n in hasDeal ? 0 : 4"
          :key="n"
          class="place bare"
          aria-hidden="true"
        />
      </ul>
      <BraschShutter v-if="closed" />
    </div>

    <template #foot>
      <DiveFoot
        class="shop-foot"
        label="Pick one"
        :locked="!pick"
        :waiting="standing"
        :alt="pick?.claim ? 'D-01 Permit' : ''"
        :alt-cost="pick?.claim ? REWARD_TOKEN_CAP : 0"
        @go="spend"
        @alt="claim"
      >
        <span
          v-if="pick"
          class="buy"
        >{{ pick.verb }} <TokenPieces
          v-if="pick.tokens"
          :count="pick.tokens"
        /><CreditAmount
          v-if="pick.price !== null"
          :value="pick.price"
        /></span>
      </DiveFoot>
    </template>
  </AppDrawer>

  <BraschPackReveal
    :open="packOpen"
    :items="lastPull"
    :pack-seed="packs.at(-1)?.seed ?? null"
    :instant="packInstant"
    contained
    @close="closePack"
  />
</template>

<style scoped>
/* A narrow counter has no side column for the permit: it goes under the button. */
@container shop (max-width: 700px) {
  .shop-foot.shop-foot { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .shop-foot.shop-foot :deep(.cta),
  .shop-foot.shop-foot :deep(.hold),
  .shop-foot.shop-foot :deep(.alt) { grid-column: 1; }
  .shop-foot.shop-foot :deep(.alt) { grid-row: 2; justify-self: center; }
}

.permit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0 0 10px;
  color: var(--khaki);
  font-size: var(--fs-sm);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.permit b { color: var(--gold); }

/* The sheet teleports, so its own box is reached globally. The brass rail the
   shop's sign stands on is the counter's leading edge. */
:global(.drawer.shop-sheet) {
  container: shop / inline-size;
  max-height: 92dvh;
  border-top: 0;
  background:
    repeating-linear-gradient(90deg, transparent 0 9px, var(--ground) 9px 10px) 0 0 / 100% 5px no-repeat,
    linear-gradient(color-mix(in srgb, var(--gold) 62%, var(--line-3)) 0 0) 0 0 / 100% 5px no-repeat,
    radial-gradient(ellipse 60% 70% at 50% 0, color-mix(in srgb, var(--gold) 13%, transparent), transparent 75%),
    var(--ground);
}
:global(.drawer.shop-sheet.shut) {
  background:
    repeating-linear-gradient(90deg, transparent 0 9px, var(--ground) 9px 10px) 0 0 / 100% 5px no-repeat,
    linear-gradient(var(--line-3) 0 0) 0 0 / 100% 5px no-repeat,
    var(--ground);
}
:global(.drawer.shop-sheet .drawer-grip) { margin-top: 13px; }
:global(.drawer.shop-sheet .drawer-body) { padding: 0; }

.shop-head,
.shelf,
.shop-foot { width: min(100% - 2 * var(--pad-page), 1240px); margin-inline: auto; }

.shop-head { display: flex; flex: none; align-items: center; gap: 12px; padding: 10px 0 16px; }
.shop-title { min-width: 0; margin: 0 auto 0 0; font-size: 48px; line-height: 1; }
.shop-purse {
  flex: none;
  height: 48px;
  padding: 0 16px;
  background:
    repeating-linear-gradient(135deg, color-mix(in srgb, var(--gold) 12%, transparent) 0 6px, transparent 6px 14px),
    color-mix(in srgb, var(--gold) 9%, var(--rail));
  color: var(--gold);
  font-size: 28px;
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
}
:global(.shop-sheet.shut .shop-purse) { background: var(--rail); color: var(--muted); }
.shop-x {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--khaki);
  font-size: 24px;
  cursor: pointer;
}
.shop-x:hover { color: var(--gold); }

.bay { position: relative; padding-block: 14px; }
.bay.shut { padding-bottom: 40px; }
.shelf {
  --cols: 4;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  margin-block: 0;
  padding: 0;
  list-style: none;
  outline: none;
}
.shelf.many { --cols: 6; }
.place {
  width: min(224px, (100% - (var(--cols) - 1) * 14px) / var(--cols));
  height: clamp(250px, 40dvh, 340px);
  animation: deal 0.4s var(--ease-out) calc(120ms + var(--i, 0) * 45ms) backwards;
}
.bare { background: var(--rail); box-shadow: inset 0 0 0 1px var(--line-1); }

.shop-foot { flex: none; margin-top: 0; padding-bottom: 20px; background: none; }
.shop-foot :deep(.hold) { line-height: 1.2; text-wrap: balance; }
.buy { display: inline-flex; align-items: center; gap: 0.5em; }

@container shop (max-width: 1000px) {
  .shelf.many { --cols: 3; }
  .shop-title { font-size: 38px; }
}
@container shop (max-width: 700px) {
  .shelf { flex-direction: column; flex-wrap: nowrap; gap: 6px; }
  .place { width: 100%; height: 90px; }
  .shop-head { gap: 6px; padding: 8px 0 10px; }
  .shop-title { font-size: min(26px, 6.5cqi); }
  .shop-title :deep(b) { display: block; }
  .shop-purse { height: 40px; padding: 0 12px; font-size: 21px; }
  .bay { padding-block: 6px; }
  .bay.shut { padding-bottom: 32px; }
  .shop-foot { grid-template-columns: 0 minmax(0, 1fr) 0; gap: 0; padding: 10px 0 12px; }
}

@keyframes deal { from { opacity: 0; translate: 0 28px; } }
@media (prefers-reduced-motion: reduce) {
  .place { animation: none; }
}
</style>
