<!-- The fallen diver's memorial: a battlefield cross. Helmet on a planted
     rifle, one flat silhouette on a setting sun, and nothing else. Leave the cape
     and boots off: at this size they turn it into a creature or a stick figure. The
     visor is cut through, so the light shows the helmet is empty. The sun
     answers --memorial-light (0–1) so a host can raise it on hover. -->
<script setup lang="ts">
const sunId = `${useId()}-sun`
</script>

<template>
  <svg
    viewBox="16 11 100 80"
    aria-hidden="true"
  >
    <defs>
      <linearGradient
        :id="sunId"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          class="sun-top"
          offset="0"
        />
        <stop
          class="sun-foot"
          offset="1"
        />
      </linearGradient>
    </defs>

    <!-- The sun, half set: its foot is cut off flat by the horizon. -->
    <path
      class="sun"
      d="M33.8 88A44 44 0 1 1 98.2 88Z"
      :fill="`url(#${sunId})`"
    />
    <path
      class="horizon"
      d="M16 88H116"
    />

    <g class="ink">
      <!-- Rifle, muzzle down: stock, grip, magazine, barrel. -->
      <path d="M63.4 42H68.6V55L73.4 53.6 74.4 56.6 68.6 59.4V62L76.4 60.6C77.4 64 77.2 67 76 70L68.6 68.6V77H67.4V88H64.6V77H63.4V66H62V54H63.4Z" />
      <path
        fill-rule="evenodd"
        transform="translate(66 34) scale(0.8) translate(-66 -36.5)"
        d="M66 16C54.5 16 48.5 24 48.8 35L47.8 38.5 49 46 53.5 52 60.5 57H71.5L78.5 52 83 46 84.2 38.5 83.2 35C83.5 24 77.5 16 66 16ZM52.5 35.5C60 33 72 33 79.5 35.5L78 43.5 71.5 44.3 68.3 41H63.7L60.5 44.3 54 43.5Z"
      />
    </g>
  </svg>
</template>

<style scoped>
svg {
  display: block;
  width: 6.5rem;
  height: 5.2rem;
}

.sun { opacity: var(--memorial-light, 0.8); transition: opacity var(--dur-slow) var(--ease-out); }
.sun-top { stop-color: var(--gold); }
.sun-foot { stop-color: var(--orange); stop-opacity: 0.25; }
.horizon { fill: none; stroke: color-mix(in srgb, var(--orange) 55%, var(--ground)); stroke-width: 1.2; }
.ink { fill: var(--ground); }
</style>
