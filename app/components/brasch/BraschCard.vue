<script setup lang="ts">
// One product on Brasch's shelf, in the loot card's grammar: art, name and tier
// letter, plus the one thing loot never has, a price tag. Only a `live` card is
// a control. Everything else is a picture of stock: flat, grey, nothing to press.
const props = withDefaults(defineProps<{
  name: string
  // The whole card in words, for assistive tech.
  label: string
  // The big letter in the corner.
  mark?: string
  accent?: 'c' | 'b' | 'a' | 's' | 'gold'
  look: 'live' | 'blocked' | 'bought' | 'off'
  price?: number | null
  // What the next one costs, for stock that climbs.
  nextPrice?: number | null
  // Takes the price's place: when it comes back, or why it can't be had.
  tag?: string
  selected?: boolean
  // Said to assistive tech, when the outline is lit for something other than the card itself.
  pressed?: boolean
  // A rising count replays the purchase flash.
  purchases?: number
}>(), { mark: '', accent: 'gold', price: null, nextPrice: null, tag: '', selected: false, pressed: undefined, purchases: 0 })

const emit = defineEmits<{ choose: [] }>()

const live = computed(() => props.look === 'live')

const flashKey = ref(0)
watch(() => props.purchases, (next, previous) => {
  if (next > previous) {
    flashKey.value += 1
  }
})
</script>

<template>
  <li
    class="item"
    :class="[look, { selected }]"
    :data-accent="accent"
  >
    <component
      :is="live ? 'button' : 'div'"
      class="face"
      :type="live ? 'button' : undefined"
      :role="live ? undefined : 'img'"
      :aria-pressed="live ? pressed ?? selected : undefined"
      :aria-label="label"
      @click="live && emit('choose')"
    >
      <span class="art">
        <slot />
      </span>
      <span class="name"><span
        class="disp"
        :style="fitWord(name)"
      >{{ name }}</span></span>
      <span class="tag disp">
        <template v-if="tag">
          <Icon :name="look === 'bought' ? 'lucide:check' : 'lucide:clock'" />
          <span>{{ tag }}</span>
        </template>
        <template v-else-if="price !== null">
          <CreditAmount :value="price" />
          <small v-if="nextPrice !== null">then {{ nextPrice }}</small>
        </template>
      </span>
      <span class="mark disp">{{ mark }}</span>
    </component>
    <slot name="extra" />
    <span
      v-if="flashKey"
      :key="flashKey"
      class="flash"
      aria-hidden="true"
    />
  </li>
</template>

<style scoped>
.item {
  --accent: var(--gold);
  position: relative;
  min-width: 0;
}
.item[data-accent='c'] { --accent: var(--tier-c); }
.item[data-accent='b'] { --accent: var(--tier-b); }
.item[data-accent='a'] { --accent: var(--tier-a); }
.item[data-accent='s'] { --accent: var(--tier-s); }

.face {
  position: relative;
  display: grid;
  grid-template: minmax(0, 1fr) 66px 46px / minmax(0, 1fr);
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  outline: 0 solid transparent;
  background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 20%, var(--panel)), var(--panel) 75%);
  color: var(--text);
  font: inherit;
  text-align: left;
}
/* The whole card lifts, so whatever is fixed to its corner goes with it. */
.live { transition: transform var(--dur-med) var(--ease-out); }
.live:hover { transform: translateY(-4px); }
.live:has(.face:active) { transform: translateY(1px); }
.live .face { cursor: pointer; transition: filter var(--dur-med); }
.live .face:hover { filter: brightness(1.1); }
.live .face:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
.item.selected .face { outline: 4px solid var(--accent); outline-offset: 0; }

.art { position: relative; min-width: 0; min-height: 0; }
.art :slotted(img) {
  position: absolute;
  inset: 24% 10% 2%;
  width: 80%;
  height: 74%;
  object-fit: contain;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55));
}
.name { container-type: inline-size; min-width: 0; padding: 12px 14px 0; }
.name .disp { display: block; font-size: min(16px, 100cqi / var(--fit-len, 1)); line-height: 1.12; }
.mark { position: absolute; top: 12px; right: 14px; color: var(--accent); font-size: 40px; line-height: 1; }
.selected .mark { animation: slamIn 0.35s var(--ease-impact) both; }

/* The price tag: the shop's hatched brass, the same as the purse it empties. */
.tag {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 14px;
  background:
    repeating-linear-gradient(135deg, color-mix(in srgb, var(--gold) 12%, transparent) 0 6px, transparent 6px 14px),
    color-mix(in srgb, var(--gold) 9%, var(--rail));
  color: var(--gold);
  font-size: 23px;
}
.tag small { color: var(--khaki); font: 700 12px var(--font-body); letter-spacing: 0.04em; text-transform: none; }
.tag > span:not(.credit-amount) { font-size: 12px; line-height: 1.05; }
.tag :deep(.iconify) { flex: none; font-size: 15px; }

/* Out of reach: the stock is there, the price is the problem. */
.blocked .tag { background: color-mix(in srgb, var(--red) 9%, var(--ground)); color: var(--red); }
.blocked .tag small { display: none; }

/* Not for sale: no tier light, no brass, no colour left in the art. */
.off .face { background: var(--rail); box-shadow: inset 0 0 0 1px var(--line-2); color: var(--dim); }
.off .mark { color: var(--ghost-ink); }
.off .tag { background: var(--ground); box-shadow: inset 0 0 0 1px var(--line-2); color: var(--dim); }
.off .tag small { color: inherit; }
:is(.off, .blocked) .art { filter: grayscale(1) brightness(0.62); opacity: 0.85; }
.blocked .name { color: var(--muted); }
.blocked .mark { opacity: 0.45; }

.bought .face { outline: 4px solid var(--gold); }

.flash {
  position: absolute;
  inset: 0;
  z-index: 3;
  background: color-mix(in srgb, var(--gold) 55%, transparent);
  pointer-events: none;
  animation: strike 0.6s var(--ease-out) both;
}
@keyframes strike { to { opacity: 0; } }

/* A phone's shelf is a list, as its loot is. */
@container shop (max-width: 700px) {
  .face {
    grid-template: minmax(0, 1fr) 32px / 96px minmax(0, 1fr) 58px;
    grid-template-areas: 'art name mark' 'art tag mark';
    align-items: center;
    background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 24%, var(--panel)), var(--panel) 60%);
  }
  .live:hover { transform: none; }
  .item.selected .face,
  .bought .face { outline-width: 3px; outline-offset: -3px; }
  .art { grid-area: art; height: 100%; }
  .art :slotted(img) { inset: 10% 8%; width: 84%; height: 80%; }
  .name { grid-area: name; align-self: end; padding: 0 46px 6px 4px; }
  .name .disp { font-size: min(15px, 100cqi / var(--fit-len, 1)); }
  .tag { grid-area: tag; height: 32px; padding: 0 4px; font-size: 18px; }
  .tag,
  .blocked .tag,
  .off .tag { background: none; box-shadow: none; }
  .mark { grid-area: mark; position: static; justify-self: center; font-size: 30px; }
}

@media (prefers-reduced-motion: reduce) {
  .live,
  .live .face { transition: none; }
  .selected .mark { animation: none; }
  .flash { display: none; }
}
</style>
