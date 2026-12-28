<script setup lang="ts">
import { SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'

// One sample canister: drag or tap along it to fill it, or type the count. It
// stands upright, and lies on its side on a phone. Everyone else in the squad
// sees the same canister without the handle.
const props = defineProps<{
  label: string
  icon: string
  max: number
  tone: string
  editable: boolean
  phone?: boolean
}>()

const model = defineModel<number>({ required: true })

// This difficulty never spawns it: the slot keeps its place, dimmed.
const absent = computed(() => props.max === 0)
const live = computed(() => props.editable && !absent.value)
const level = computed(() => (absent.value ? 0 : Math.min(1, model.value / props.max)))
</script>

<template>
  <div
    class="sample"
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
        :model-value="[model]"
        :max="max"
        thumb-alignment="overflow"
        :orientation="phone ? 'horizontal' : 'vertical'"
        @update:model-value="model = $event?.[0] ?? 0"
      >
        <SliderTrack class="track" />
        <SliderThumb
          class="collar"
          :aria-label="`${label} slider`"
        />
      </SliderRoot>
    </div>
    <label
      v-if="live"
      class="num disp"
    >
      <img
        class="mark"
        :src="icon"
        alt=""
        draggable="false"
      >
      <DebriefField
        v-model="model"
        :label="label"
        :max="max"
      />
    </label>
    <span
      v-else
      class="num disp"
      role="img"
      :aria-label="`${label}: ${model}`"
    >
      <img
        class="mark"
        :src="icon"
        alt=""
        draggable="false"
      >
      <span>{{ model }}</span>
    </span>
  </div>
</template>

<style scoped>
.sample {
  display: grid;
  grid-template-rows: minmax(0, 1fr) 48px;
  min-width: 0;
  height: 196px;
  background: color-mix(in srgb, var(--c) 9%, var(--panel));
}
.sample.absent { opacity: 0.3; }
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
  object-fit: contain;
}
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
.collar:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
.num {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  background: rgba(0, 0, 0, 0.28);
  font-size: 26px;
  line-height: 1;
}
label.num { cursor: text; }

.sample.phone { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 70px; height: 52px; }
.phone .liquid { inset: 0 auto 0 0; width: calc(6px + (100% - 12px) * var(--level)); height: 100%; box-shadow: inset -2px 0 0 var(--c); }
.phone .mark { width: 16px; height: 16px; }
/* The page still scrolls under a thumb that moves up or down. */
.phone .slide { inset: 0 6px; align-items: center; cursor: ew-resize; touch-action: pan-y; }

.phone .track { inset: 0 -6px; }
.phone .collar { width: 12px; height: 32px; }
.phone .num { gap: 4px; font-size: 20px; }
@media (min-height: 740px) {
  .sample.phone { height: 44px; }
}
</style>
