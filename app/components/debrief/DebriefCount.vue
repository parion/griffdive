<script setup lang="ts">
// One number off HD2's stats screen: step it, or tap it and type. Everyone else
// in the squad sees the same slot without the controls.
const props = withDefaults(defineProps<{
  label: string
  // Fills the level bar; a typed count may pass it.
  full: number
  max: number
  step?: number
  unit?: string
  tone: string
  editable?: boolean
  phone?: boolean
}>(), { step: 1, unit: '', editable: false, phone: false })

const model = defineModel<number>({ required: true })

const level = computed(() => Math.min(100, (model.value / Math.max(1, props.full)) * 100))

function set(value: number): void {
  model.value = Math.min(props.max, Math.max(0, value))
}
</script>

<template>
  <div
    class="count"
    :class="{ phone, editable }"
    :style="{ '--c': tone, '--level': `${level}%` }"
  >
    <button
      v-if="editable"
      class="step less"
      type="button"
      :aria-label="`Lower ${label}`"
      :disabled="model <= 0"
      @click="set(model - step)"
    >
      −
    </button>
    <!-- A label, so the whole face of the slot is the tap target for typing. -->
    <component
      :is="editable ? 'label' : 'span'"
      class="read"
    >
      <Icon
        name="lucide:clock"
        class="mark"
      />
      <span class="num disp">
        <DebriefField
          v-if="editable"
          v-model="model"
          :label="label"
          :max="max"
        />
        <span
          v-else
          role="img"
          :aria-label="`${label}: ${model}${unit}`"
        >{{ model }}</span>
        <small
          v-if="unit"
          aria-hidden="true"
        >{{ unit }}</small>
      </span>
    </component>
    <button
      v-if="editable"
      class="step more"
      type="button"
      :aria-label="`Raise ${label}`"
      :disabled="model >= max"
      @click="set(model + step)"
    >
      +
    </button>
    <span
      class="level"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.count {
  position: relative;
  display: grid;
  grid-template: 'read read' minmax(0, 1fr) / 1fr 1fr;
  container-type: inline-size;
  min-width: 0;
  height: 196px;
  background: color-mix(in srgb, var(--c) 9%, var(--panel));
}
.count.editable { grid-template: 'read read' minmax(0, 1fr) 'less more' 48px / 1fr 1fr; }
.read {
  grid-area: read;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-width: 0;
}
label.read { cursor: text; }
.mark { width: 26px; height: 26px; color: var(--khaki); }
.num { display: inline-flex; align-items: baseline; font-size: min(44px, 32cqi); line-height: 1; }
.num small { font-size: 0.42em; }
.step {
  border: 0;
  background: rgba(0, 0, 0, 0.28);
  color: var(--text);
  font: 600 22px var(--font-body);
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  transition: background-color var(--dur-fast);
}
.less { grid-area: less; }
.more { grid-area: more; box-shadow: inset 1px 0 0 var(--panel); }
.step:hover:not(:disabled) { background: rgba(0, 0, 0, 0.5); }
.step:active:not(:disabled) { background: color-mix(in srgb, var(--c) 45%, transparent); }
.step:disabled { color: var(--ghost-ink); cursor: default; }
.level {
  position: absolute;
  bottom: 0;
  left: 0;
  width: var(--level);
  height: 5px;
  background: var(--c);
  pointer-events: none;
  transition: width var(--dur-med) var(--ease-out);
}
.editable .level { bottom: 48px; }

/* Two by two on a phone, so each stepper is a full thumb wide. */
.count.phone { grid-template: 'read' 1fr / 1fr; height: 52px; }
.count.phone.editable { grid-template: 'less read more' 1fr / 48px minmax(0, 1fr) 48px; }
.phone .read { flex-direction: row; gap: 5px; }
.phone .mark { flex: none; width: 16px; height: 16px; }
.phone .num { font-size: 20px; }
.phone .more { box-shadow: none; }
.phone .level { bottom: 0; height: 3px; }
@media (min-height: 740px) {
  .count.phone { height: 44px; }
}
</style>
