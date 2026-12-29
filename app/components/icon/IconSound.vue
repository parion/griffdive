<script setup lang="ts">
defineProps<{ on: boolean }>()
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    aria-hidden="true"
  >
    <path
      d="M3 9h4l5-5v16l-5-5H3z"
      fill="currentColor"
      stroke="none"
    />
    <path :d="on ? 'M15 9a4 4 0 0 1 0 6M17.5 5.5a9 9 0 0 1 0 13' : 'M15.5 9l6 6M21.5 9l-6 6'" />
  </svg>
</template>
