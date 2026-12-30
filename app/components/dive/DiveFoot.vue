<script setup lang="ts">
// The one forward action of a loot-stage beat, with an optional quieter second.
// Whoever has no move reads who the squad is waiting on in the same spot.
withDefaults(defineProps<{
  label: string
  // Holds the call while something still gates it; the label says what.
  locked?: boolean
  waiting?: string
  alt?: string
  phone?: boolean
}>(), { locked: false, waiting: '', alt: '', phone: false })

const emit = defineEmits<{ go: [], alt: [] }>()
</script>

<template>
  <PhoneActionBar v-if="phone">
    <template
      v-if="alt"
      #secondary
    >
      <button
        class="bar-alt"
        type="button"
        @click="emit('alt')"
      >
        {{ alt }}
      </button>
    </template>
    <template #primary>
      <button
        v-if="!waiting && !locked"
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
      {{ alt }}
    </button>
    <span
      v-if="waiting"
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
.hold { grid-column: 2; }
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
