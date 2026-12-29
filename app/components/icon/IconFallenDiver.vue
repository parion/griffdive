<!-- The fallen diver's memorial: a battlefield cross. Their helmet rests on
     their rifle, planted muzzle down over the cape, inside a laurel wreath with
     Liberty's light behind. The visor is dark: nobody is home. The light answers
     --memorial-light (0–1) so a host can raise it on hover. -->
<script setup lang="ts">
const uid = useId()
const paint = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${paint(name)})`

const CX = 64
const LIGHT_Y = 44

// Rays alternate long and short, each a thin wedge from the helmet's centre.
const RAY_COUNT = 28
const rays = Array.from({ length: RAY_COUNT }, (_, i) => {
  const angle = (i / RAY_COUNT) * Math.PI * 2 - Math.PI / 2
  const reach = i % 2 ? 50 : 62
  const point = (a: number) => `${(CX + Math.cos(a) * reach).toFixed(1)} ${(LIGHT_Y + Math.sin(a) * reach).toFixed(1)}`
  return `M${CX} ${LIGHT_Y}L${point(angle - 0.045)}L${point(angle + 0.045)}Z`
}).join('')

// One branch of the wreath, foot to tip: leaves grow in pairs off the stem and
// shrink toward the tip. The other branch is its mirror.
const WREATH_Y = 62
const WREATH_R = 49
const LEAF_PAIRS = 8
const leaves = Array.from({ length: LEAF_PAIRS }, (_, i) => {
  const degrees = 128 + i * 12.5
  const angle = degrees * Math.PI / 180
  const at = `translate(${(CX + Math.cos(angle) * WREATH_R).toFixed(1)} ${(WREATH_Y + Math.sin(angle) * WREATH_R).toFixed(1)})`
  const size = (1.08 - i * 0.045).toFixed(2)
  return {
    outer: `${at} rotate(${degrees + 58}) scale(${size})`,
    inner: `${at} rotate(${degrees + 124}) scale(${size})`,
  }
})
const LEAF = 'M0 0C3-4.4 9-4.6 13.5 0 9 3.6 3 3.4 0 0Z'
</script>

<template>
  <svg
    viewBox="0 0 128 122"
    aria-hidden="true"
  >
    <defs>
      <radialGradient
        :id="paint('light')"
        gradientUnits="userSpaceOnUse"
        :cx="CX"
        :cy="LIGHT_Y"
        r="62"
      >
        <stop
          class="light-core"
          offset="0.3"
        />
        <stop
          class="light-edge"
          offset="1"
        />
      </radialGradient>
      <linearGradient
        :id="paint('gold')"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          class="gold-hi"
          offset="0"
        />
        <stop
          class="gold-lo"
          offset="1"
        />
      </linearGradient>
      <linearGradient
        :id="paint('shell')"
        x1="0.15"
        y1="0"
        x2="0.85"
        y2="1"
      >
        <stop
          class="shell-hi"
          offset="0"
        />
        <stop
          class="shell-lo"
          offset="0.75"
        />
      </linearGradient>
      <linearGradient
        :id="paint('cape')"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          class="cape-hi"
          offset="0"
        />
        <stop
          class="cape-lo"
          offset="1"
        />
      </linearGradient>
    </defs>

    <g class="light">
      <circle
        :cx="CX"
        :cy="LIGHT_Y"
        r="62"
        :fill="url('light')"
        opacity="0.45"
      />
      <path
        :d="rays"
        :fill="url('light')"
      />
    </g>

    <g
      v-for="side in 2"
      :key="side"
      :transform="side === 2 ? `translate(${CX * 2} 0) scale(-1 1)` : undefined"
    >
      <path
        class="stem"
        d="M40 105A49 49 0 0 1 24.6 32.8"
      />
      <template
        v-for="(leaf, i) in leaves"
        :key="i"
      >
        <path
          class="leaf-inner"
          :d="LEAF"
          :transform="leaf.inner"
        />
        <path
          class="leaf-outer"
          :d="LEAF"
          :transform="leaf.outer"
        />
      </template>
    </g>

    <path
      class="ground"
      d="M34 121C43 114.5 54 112.5 64 112.5S85 114.5 94 121Z"
    />

    <path
      :fill="url('cape')"
      class="cape"
      d="M49 70H79L89 109 80.5 106 73 111 64 107 55 111 47.5 106 39 109Z"
    />
    <path
      class="fold"
      d="M53 80 48.5 103M75 80 79.5 103"
    />

    <path
      class="rifle"
      d="M57.5 72H70.5V79.5C74 80 77 79.5 80 77.5L83 85.5C79 88.5 75 89.5 70.5 89.5V94H67.5V104H69.5V108H67.5V116H60.5V94H57.5V86L49.5 89 47.5 83.5 57.5 79.5Z"
    />
    <path
      class="rifle-lit"
      d="M60.5 80V91M63 97V114"
    />

    <g transform="translate(6.4 3.4) scale(0.9)">
      <path
        class="shell"
        :fill="url('shell')"
        d="M64 11C46 11 36 24 36.5 42L35 47.5 36.5 60 43 70.5 54 79H74L85 70.5 91.5 60 93 47.5 91.5 42C92 24 82 11 64 11Z"
      />
      <path
        :fill="url('gold')"
        d="M58.5 11.3Q64 10.6 69.5 11.3L71.5 34.5H56.5Z"
      />
      <path
        class="shine"
        d="M41.5 31C43 23.5 47 18.5 53 16"
      />
      <path
        class="visor"
        d="M40 42.5C50 38.5 78 38.5 88 42.5L85.5 56 73.5 57.5 67.5 52H60.5L54.5 57.5 42.5 56Z"
      />
      <path
        class="glint"
        d="M45 43.8 52 42.2 48.5 54.5 45.8 54.2ZM54.5 41.8 56.5 41.6 53.2 54.8 51.5 54.7Z"
      />
      <path
        class="brow"
        d="M38 37.5C48 32.5 80 32.5 90 37.5L89 43C79 38.5 49 38.5 39 43Z"
      />
      <path
        class="mask"
        d="M61 54.5H67L73 60 75.5 75 72.5 80.5H55.5L52.5 75 55 60Z"
      />
      <path
        class="slots"
        d="M60 67H68M60 71H68M61 75H67"
      />
      <path
        class="vent"
        d="M41.5 60 51.5 61 49.5 72.5 45 69ZM86.5 60 76.5 61 78.5 72.5 83 69Z"
      />
    </g>
  </svg>
</template>

<style scoped>
svg {
  display: block;
  width: 6rem;
  height: auto;
  overflow: visible;
}

.light-core { stop-color: var(--gold); stop-opacity: 0.55; }
.light-edge { stop-color: var(--gold); stop-opacity: 0; }
.light { opacity: var(--memorial-light, 0.7); transition: opacity var(--dur-slow) var(--ease-out); }

.gold-hi { stop-color: var(--gold-bright); }
.gold-lo { stop-color: color-mix(in srgb, var(--gold) 82%, var(--ground)); }

.stem { fill: none; stroke: color-mix(in srgb, var(--gold) 55%, var(--ground)); stroke-width: 1.4; stroke-linecap: round; }
.leaf-outer { fill: var(--gold); }
.leaf-inner { fill: color-mix(in srgb, var(--gold) 62%, var(--ground)); }

.ground { fill: var(--line-3); }
.cape { stroke: var(--gold); stroke-width: 1.4; stroke-linejoin: round; }
.cape-hi { stop-color: var(--ground); }
.cape-lo { stop-color: var(--line-3); }
.fold { fill: none; stroke: var(--line-5); stroke-width: 1.2; stroke-linecap: round; }

.rifle { fill: var(--line-5); stroke: var(--ground); stroke-width: 1.6; stroke-linejoin: round; paint-order: stroke; }
.rifle-lit { fill: none; stroke: var(--khaki); stroke-width: 1.2; }

.shell { stroke: var(--ground); stroke-width: 2.4; stroke-linejoin: round; paint-order: stroke; }
.shell-hi { stop-color: var(--text); }
.shell-lo { stop-color: color-mix(in srgb, var(--khaki) 62%, var(--ground)); }
.shine { fill: none; stroke: white; stroke-width: 1.8; stroke-linecap: round; opacity: 0.7; }
.brow { fill: var(--text); stroke: var(--ground); stroke-width: 1.1; stroke-linejoin: round; }
.visor { fill: var(--ground); }
.glint { fill: var(--khaki); opacity: 0.4; }
.mask { fill: var(--khaki); stroke: var(--ground); stroke-width: 1.4; stroke-linejoin: round; }
.slots { fill: none; stroke: var(--ground); stroke-width: 1.6; }
.vent { fill: var(--ground); stroke: var(--gold); stroke-width: 1.4; stroke-linejoin: round; }
</style>
