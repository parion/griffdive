<script setup lang="ts">
import { REWARD_TOKEN_CAP } from '~~/shared/engine/config'

// A diver's banked tokens: one wedge of the hexagon each, clockwise from the
// top. A full hexagon lights up.
const props = withDefaults(defineProps<{ count: number, size?: number }>(), { size: 24 })

const full = computed(() => props.count >= REWARD_TOKEN_CAP)
</script>

<template>
  <svg
    class="hex"
    :class="{ full }"
    :width="size"
    :height="size"
    viewBox="-12 -12 24 24"
    role="img"
    :aria-label="`${count} of ${REWARD_TOKEN_CAP} Commendations`"
  >
    <path
      v-for="n in REWARD_TOKEN_CAP"
      :key="n"
      class="wedge"
      :class="{ on: n <= count }"
      d="M0 0 L0 -11 L9.53 -5.5 Z"
      :transform="`rotate(${(n - 1) * 60})`"
    />
  </svg>
</template>

<style scoped>
.hex { flex: none; overflow: visible; }
.wedge {
  fill: var(--line-2);
  stroke: var(--ground);
  stroke-width: 1;
  transition: fill var(--dur-fast) var(--ease-out);
}
.wedge.on { fill: var(--gold); }
.hex.full { filter: drop-shadow(0 0 5px rgba(255, 214, 66, 0.85)); animation: hex-lit 1.6s ease-in-out infinite; }
@keyframes hex-lit { 50% { filter: drop-shadow(0 0 1px rgba(255, 214, 66, 0.4)); } }
@media (prefers-reduced-motion: reduce) {
  .hex.full { animation: none; }
}
</style>
