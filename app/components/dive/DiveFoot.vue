<script setup lang="ts">
// The one forward action of a loot-stage beat, with an optional quieter second.
// Whoever has no move reads who the squad is waiting on in the same spot.
withDefaults(defineProps<{
  label: string
  // Holds the call while something still gates it; the label says what.
  locked?: boolean
  waiting?: string
  alt?: string
  // Tokens the second action spends.
  altCost?: number
  phone?: boolean
  takeHost?: boolean
  hostName?: string
  takeHostReason?: 'away' | 'offline'
}>(), {
  locked: false,
  waiting: '',
  alt: '',
  altCost: 0,
  phone: false,
  takeHost: false,
  hostName: '',
  takeHostReason: 'offline',
})

const emit = defineEmits<{ go: [], alt: [], takeHost: [] }>()
</script>

<template>
  <PhoneActionBar v-if="phone">
    <template
      v-if="takeHost && waiting"
      #detail
    >
      <p class="take-host-why">
        <b>{{ upperName(hostName) || 'The host' }} is {{ takeHostReason }}.</b>
        Take the helm so the squad can continue.
      </p>
    </template>
    <template
      v-if="alt"
      #secondary
    >
      <button
        class="bar-alt"
        type="button"
        @click="emit('alt')"
      >
        {{ alt }} <TokenPieces
          v-if="altCost"
          :count="altCost"
        />
      </button>
    </template>
    <template #primary>
      <button
        v-if="takeHost && waiting"
        class="bar-cta cta-sweep"
        type="button"
        :aria-label="`Take host — ${upperName(hostName) || 'the host'} is ${takeHostReason}`"
        @click="emit('takeHost')"
      >
        <span class="disp">Take host</span>
        <Icon
          name="lucide:crown"
          size="18"
        />
      </button>
      <button
        v-else-if="!waiting && !locked"
        class="bar-cta cta-sweep"
        type="button"
        @click="emit('go')"
      >
        <span class="disp">{{ label }}</span>
      </button>
      <span
        v-else
        class="bar-gate"
        role="status"
      ><span class="bar-gate-word quiet">{{ waiting || label }}</span></span>
    </template>
  </PhoneActionBar>
  <footer
    v-else
    class="foot"
  >
    <button
      v-if="alt"
      class="alt"
      type="button"
      @click="emit('alt')"
    >
      {{ alt }} <TokenPieces
        v-if="altCost"
        :count="altCost"
      />
    </button>
    <button
      v-if="takeHost && waiting"
      class="take-host cut"
      type="button"
      @click="emit('takeHost')"
    >
      <span class="take-host-label disp">Take host</span>
      <span class="take-host-why">{{ upperName(hostName) || 'The host' }} is {{ takeHostReason }}</span>
    </button>
    <span
      v-else-if="waiting"
      class="hold disp"
      role="status"
    >{{ waiting }}</span>
    <button
      v-else
      class="cta cut disp"
      :class="{ 'cta-sweep': !locked }"
      type="button"
      :disabled="locked"
      @click="emit('go')"
    >
      <slot>{{ label }}</slot>
    </button>
  </footer>
</template>

<style scoped>
/* One place on every beat: centred, and stuck to the bottom of the stage if
   what sits above it ever runs long. */
.foot {
  position: sticky;
  bottom: calc(-1 * var(--stage-foot, 0px));
  z-index: 5;
  display: grid;
  flex: none;
  grid-template-columns: minmax(max-content, 1fr) minmax(0, 440px) minmax(0, 1fr);
  align-items: center;
  gap: 20px;
  margin-top: auto;
  margin-bottom: calc(-1 * var(--stage-foot, 0px));
  padding: 16px 0 var(--stage-foot, 0px);
  background: linear-gradient(180deg, transparent, var(--ground) 16px);
}
.cta,
.hold,
.take-host { grid-column: 2; }
.take-host {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  min-height: 64px;
  padding: 0 16px;
  border: 0;
  background: var(--panel);
  box-shadow: inset 0 0 0 1px var(--gold);
  color: var(--gold);
  cursor: pointer;
  transition: background-color var(--dur-fast), filter var(--dur-fast);
}
.take-host:hover { background: var(--raised); filter: brightness(1.06); }
.take-host-label { font-size: 18px; line-height: 1; }
.take-host-why {
  margin: 0;
  color: var(--khaki);
  font-size: var(--fs-sm);
  line-height: 1.35;
}
.take-host .take-host-why {
  font: 600 10px var(--font-body);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.take-host-why b { color: var(--gold); }
.alt {
  justify-self: end;
  min-width: 44px;
  height: 44px;
  padding: 0 8px;
  border: 0;
  background: none;
  color: var(--khaki);
  font: 700 13px var(--font-body);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.alt:hover { color: var(--gold); }
.cta,
.hold {
  display: grid;
  place-items: center;
  width: 100%;
  height: 64px;
  padding: 0 16px;
  border: 0;
  font-size: 19px;
  text-align: center;
}
.cta { background: var(--gold); color: var(--on-gold); cursor: pointer; transition: filter var(--dur-fast), transform 0.08s; }
.cta:hover:not(:disabled) { filter: brightness(1.08); }
.cta:active:not(:disabled) { transform: translateY(2px); }
.cta:disabled,
.hold { background: var(--raised); color: var(--dim); }
.cta:disabled { cursor: not-allowed; }
.hold { color: var(--khaki); font-size: 16px; }
</style>
