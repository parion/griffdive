<script setup lang="ts">
import { SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'

// One number off HD2's stats screen: drag or tap along the tube to fill it, or
// type the count. It stands upright, and lies on its side on a phone. Everyone
// else in the squad sees the same tube without the handle.
const props = withDefaults(defineProps<{
  label: string
  // Where the tube is full. Zero means this mission has none to report.
  full: number
  // The most that can be typed, when that is more than the tube shows.
  max?: number
  unit?: string
  tone: string
  editable: boolean
  phone?: boolean
}>(), { max: undefined, unit: '', phone: false })

const model = defineModel<number>({ required: true })

const absent = computed(() => props.full === 0)
const live = computed(() => props.editable && !absent.value)
const over = computed(() => model.value > props.full)
const level = computed(() => (absent.value ? 0 : Math.min(1, model.value / props.full)))

const STEPS: Readonly<Record<string, number>> = {
  ArrowDown: -1, ArrowLeft: -1, PageDown: -10, ArrowUp: 1, ArrowRight: 1, PageUp: 10,
}

// A count typed past the full tube steps down from the real number. The slider
// only knows its own range, so it would drop straight to the full mark.
function stepDown(event: KeyboardEvent): void {
  const step = STEPS[event.key]
  if (!over.value || step === undefined) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  if (step < 0) {
    model.value += event.shiftKey ? -10 : step
  }
}
</script>

<template>
  <div
    class="slider"
    :class="{ phone, absent }"
    :style="{ '--c': tone, '--level': level }"
  >
    <div class="tube">
      <span
        class="liquid"
        aria-hidden="true"
      />
      <!-- `overflow` maps the pointer straight onto the tube; the default offset
           drifts when the first move of a drag is a fast one. -->
      <SliderRoot
        v-if="live"
        class="slide"
        :model-value="[Math.min(model, full)]"
        :max="full"
        thumb-alignment="overflow"
        :orientation="phone ? 'horizontal' : 'vertical'"
        @keydown.capture="stepDown"
        @update:model-value="model = $event?.[0] ?? 0"
      >
        <SliderTrack class="track" />
        <SliderThumb
          class="collar"
          :aria-label="`${label} slider`"
          :aria-valuetext="`${model}${unit}`"
        />
      </SliderRoot>
    </div>
    <label
      v-if="live"
      class="num disp"
    >
      <span
        class="mark"
        aria-hidden="true"
      ><slot name="icon" /></span>
      <DebriefField
        v-model="model"
        :label="label"
        :max="max ?? full"
      />
      <small
        v-if="unit"
        aria-hidden="true"
      >{{ unit }}</small>
    </label>
    <span
      v-else
      class="num disp"
      role="img"
      :aria-label="`${label}: ${absent ? 'none on this difficulty' : `${model}${unit}`}`"
    >
      <span
        class="mark"
        aria-hidden="true"
      ><slot name="icon" /></span>
      <span
        v-if="absent"
        class="none"
      >None</span>
      <span v-else>{{ model }}<small v-if="unit">{{ unit }}</small></span>
    </span>
  </div>
</template>

<style scoped>
.slider {
  display: grid;
  grid-template-rows: minmax(0, 1fr) 48px;
  min-width: 0;
  /* As tall as the stage can show whole, so the number is never under the foot. */
  height: clamp(196px, 100cqh - 384px, 260px);
  background: color-mix(in srgb, var(--c) 9%, var(--panel));
}
.absent .tube, .absent .mark { opacity: 0.3; }
.none { color: var(--dim); font: 600 14px var(--font-body); }
.tube { position: relative; min-width: 0; }
.liquid {
  position: absolute;
  inset: auto 0 0;
  /* Half a collar at each end, so the handle never leaves the tube. */
  height: calc(7px + (100% - 14px) * var(--level));
  background: color-mix(in srgb, var(--c) 34%, transparent);
  box-shadow: inset 0 2px 0 var(--c);
}
.mark {
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--khaki);
}
.mark :deep(img), .mark :deep(svg) { display: block; width: 100%; height: 100%; object-fit: contain; }
small { font-size: 0.5em; }
.field + small { margin-left: -6px; }
.slide {
  position: absolute;
  inset: 7px 0;
  display: flex;
  justify-content: center;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
}
.track { position: absolute; inset: -7px 0; }
.collar {
  display: block;
  width: 60px;
  height: 14px;
  background: var(--c);
  box-shadow: 0 0 0 3px var(--ground);
}
/* Also what makes the tube a tap target: without a pressed state, mobile Chrome
   hands a tap near its end to the number field next door. */
.slide:active .collar { filter: brightness(1.25); }
.collar:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
.num {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  background: rgba(0, 0, 0, 0.28);
  font-size: clamp(19px, 2.5cqi, 26px);
  line-height: 1;
}
label.num { cursor: text; }

@container stage (max-aspect-ratio: 1/1) and (min-height: 1100px) {
  .slider:not(.phone) { height: 320px; }
}

.slider.phone { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 88px; height: 44px; }
.phone .liquid { inset: 0 auto 0 0; width: calc(6px + (100% - 12px) * var(--level)); height: 100%; box-shadow: inset -2px 0 0 var(--c); }
.phone .mark { width: 16px; height: 16px; }
/* The page still scrolls under a thumb that moves up or down. */
.phone .slide { inset: 0 6px; align-items: center; cursor: ew-resize; touch-action: pan-y; }

.phone .track { inset: 0 -6px; }
.phone .collar { width: 12px; height: 32px; }
.phone .num { gap: 4px; font-size: 20px; }
</style>
