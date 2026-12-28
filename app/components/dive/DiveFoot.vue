<script setup lang="ts">
// The one forward action of a loot-stage beat, with an optional quieter second.
// Whoever has no move reads who the squad is waiting on in the same spot.
withDefaults(defineProps<{
  label: string
  // Holds the call while something still gates it; the label says what.
  locked?: boolean
  waiting?: string
  alt?: string
  center?: boolean
  phone?: boolean
}>(), { locked: false, waiting: '', alt: '', center: false, phone: false })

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
    :class="{ center }"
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
      {{ label }}
    </button>
  </footer>
</template>

<style scoped>
.foot {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: 28px;
  height: 64px;
  margin-top: auto;
}
.foot.center { justify-content: center; }
.alt {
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
  width: min(100%, 440px);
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
