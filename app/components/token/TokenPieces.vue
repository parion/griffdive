<script setup lang="ts">
// A price or payout in tokens, written as loose hexagon wedges instead of words.
// Takes the surrounding text colour.
defineProps<{ count: number }>()
</script>

<template>
  <span
    class="pieces"
    role="img"
    :aria-label="`${count} Commendation${count === 1 ? '' : 's'}`"
  >
    <svg
      v-for="n in count"
      :key="n"
      viewBox="0 0 10 9"
      aria-hidden="true"
    >
      <path d="M5 0 L10 9 L0 9 Z" />
    </svg>
  </span>
</template>

<style scoped>
.pieces { display: inline-flex; align-items: center; gap: 2px; vertical-align: middle; }
svg { width: 0.8em; height: 0.72em; fill: currentColor; }
</style>
