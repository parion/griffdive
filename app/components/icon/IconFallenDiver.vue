<!-- The fallen diver's memorial: a battlefield cross at dusk. Their helmet,
     head bowed, rests on their rifle, planted muzzle down with the cape still
     caught in the wind; the squad's other dead stand on the ridge behind.
     Drawn as a backlit silhouette (no outlines, gold only where light lands) and
     faded into the surface on its right edge. The low sun answers
     --memorial-light (0–1) so a host can raise it on hover. -->
<script setup lang="ts">
const uid = useId()
const paint = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${paint(name)})`

// Traced over the B-01 Tactical in three-quarter view, in its own large space.
const HELMET = 'M234 122C230 82 200 52 150 52 108 52 76 78 67 130L48 158 52 182 68 206 82 222 102 226 136 239 182 247 222 240 231 210 227 188 216 158Z'

// The graves on the ridge: x, foot, scale.
const GRAVES = [[25, 89, 1], [38, 88.5, 0.72], [101, 87.5, 0.95], [114, 88, 0.7]]
</script>

<template>
  <svg
    viewBox="10 8 118 98"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    <defs>
      <radialGradient
        :id="paint('dusk')"
        gradientUnits="userSpaceOnUse"
        cx="66"
        cy="68"
        r="66"
      >
        <stop
          class="dusk-core"
          offset="0"
        />
        <stop
          class="dusk-mid"
          offset="0.4"
        />
        <stop
          class="dusk-edge"
          offset="1"
        />
      </radialGradient>
      <radialGradient :id="paint('sun')">
        <stop
          class="sun-core"
          offset="0"
        />
        <stop
          class="sun-limb"
          offset="0.86"
        />
        <stop
          class="dusk-edge"
          offset="1"
        />
      </radialGradient>
      <linearGradient
        :id="paint('rim')"
        x1="0"
        y1="0"
        x2="1"
        y2="1"
      >
        <stop
          class="rim-hi"
          offset="0"
        />
        <stop
          class="rim-lo"
          offset="0.7"
        />
      </linearGradient>
      <linearGradient
        :id="paint('shell')"
        x1="0"
        y1="0"
        x2="0.6"
        y2="1"
      >
        <stop
          class="shell-hi"
          offset="0"
        />
        <stop
          class="shell-lo"
          offset="0.65"
        />
      </linearGradient>
      <linearGradient
        :id="paint('cape')"
        x1="1"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          class="shell-lo"
          offset="0.2"
        />
        <stop
          class="cape-lit"
          offset="1"
        />
      </linearGradient>
      <clipPath :id="paint('helmet')">
        <path :d="HELMET" />
      </clipPath>
    </defs>

    <g class="light">
      <rect
        x="-60"
        y="-40"
        width="260"
        height="160"
        :fill="url('dusk')"
      />
      <circle
        cx="66"
        cy="59"
        r="29"
        :fill="url('sun')"
      />
    </g>

    <g class="ridge">
      <path d="M-60 92C-20 87 18 89 45 87.5S96 85.5 114 87.5 170 88 200 90V120H-60Z" />
      <path
        v-for="[x, y, scale] in GRAVES"
        :key="x"
        :transform="`translate(${x} ${y}) scale(${scale})`"
        d="M-.5 1V-7.5L-2-8.3-1.9-9.8C-1.7-11.8-.7-12.6.5-12.6S2.5-11.6 2.6-10L2.2-7.5H.7V-5.8L2.2-6V-4.6L.7-4.8V1Z"
      />
    </g>

    <path
      class="ink"
      d="M-60 106C-10 97 36 94.5 66 94.5S130 97 200 104V120H-60Z"
    />

    <path
      :fill="url('cape')"
      d="M66 45C59 49 57 57 53 65 48.5 74 41 80.5 29 83.5 33 85.5 36.5 85.5 40 85 38.5 87.5 36.5 89 34 90.5 40 91 45 89.5 49 87 48.5 89 47.5 90.5 46 92 56 88.5 62 79 66.5 69Z"
    />
    <path
      class="folds"
      d="M61.5 53C58 63 52 77 40 85M64 58C61 69 56 80 49 87"
    />
    <path
      class="cape-rim"
      :stroke="url('rim')"
      d="M66 45C59 49 57 57 53 65 48.5 74 41 80.5 29 83.5"
    />

    <!-- Rifle in profile, muzzle down: stock, grip, magazine, barrel, sight. -->
    <path
      class="ink"
      d="M64 40H69L68.5 52.5 73.8 51.3 74.5 53.8 69 56V59.5L76.3 58.7C76.8 61.2 76.5 63.5 75.5 65.7L69 64.7V76.5H67.7V86L69.8 86.8V88.3H67.7V96H65.6V76.5H64V68.5H62.9V56H64Z"
    />
    <path
      class="rifle-rim"
      d="M64.2 48V56H63.1V68.5M64.2 68.5V76.5M65.8 76.5V93.5"
    />

    <!-- Dog tags, hung from the grip. -->
    <path
      class="chain"
      d="M71 54.8C72.8 60 72.5 67 71.9 71.5"
    />
    <path
      class="tag"
      d="M71 71.3H72.9V74.3Q71.950 75.2 71 74.3Z"
    />

    <g transform="translate(67 32) rotate(11) scale(0.158) translate(-145 -150)">
      <path
        :d="HELMET"
        :fill="url('rim')"
      />
      <g :clip-path="url('helmet')">
        <path
          :d="HELMET"
          :fill="url('shell')"
          transform="translate(6 7)"
        />
        <path
          class="stripe"
          d="M135 58C170 57 198 72 214 114H186C177 86 160 67 135 58Z"
        />
        <path
          class="brow"
          d="M124 122Q180 108 238 118V128Q180 118 126 132Z"
        />
        <path
          class="visor"
          d="M130 134Q180 121 236 130L226 168 212 152 202 170 142 160Z"
        />
        <path
          class="glint"
          d="M136 137Q160 131 180 129L166 160 146 157Z"
        />
        <path
          class="seam"
          d="M100 164 150 182 160 240M60 168 88 172 94 204 72 202"
        />
        <path
          class="vent"
          d="M160 206 172 200 180 237 164 235Z"
        />
      </g>
    </g>
  </svg>
</template>

<style scoped>
svg {
  display: block;
  width: 9rem;
  height: 7.5rem;
  mask-image: linear-gradient(to right, black 62%, transparent);
}

.light { opacity: var(--memorial-light, 0.72); transition: opacity var(--dur-slow) var(--ease-out); }
.dusk-core { stop-color: var(--orange); stop-opacity: 0.55; }
.dusk-mid { stop-color: var(--orange); stop-opacity: 0.2; }
.dusk-edge { stop-color: var(--orange); stop-opacity: 0; }
.sun-core { stop-color: var(--gold-bright); stop-opacity: 0.95; }
.sun-limb { stop-color: var(--orange); stop-opacity: 0.5; }

.ridge { fill: color-mix(in srgb, var(--orange) 9%, var(--ground)); }
.ink { fill: var(--ground); }

.rim-hi { stop-color: var(--gold-bright); }
.rim-lo { stop-color: var(--orange); stop-opacity: 0.45; }
.shell-hi { stop-color: var(--line-3); }
.shell-lo { stop-color: var(--ground); }

.cape-lit { stop-color: color-mix(in srgb, var(--orange) 16%, var(--ground)); }
.folds { fill: none; stroke: var(--orange); stroke-width: 0.6; opacity: 0.28; }
.cape-rim { fill: none; stroke-width: 0.9; }
.rifle-rim { fill: none; stroke: var(--gold-bright); stroke-width: 0.6; opacity: 0.8; }

.chain { fill: none; stroke: var(--khaki); stroke-width: 0.35; }
.tag { fill: var(--gold-bright); }

.stripe { fill: var(--gold); opacity: 0.5; }
.brow { fill: var(--line-4); }
.visor { fill: black; }
.glint { fill: var(--orange); opacity: 0.2; }
.seam { fill: none; stroke: var(--line-4); stroke-width: 3.5; opacity: 0.8; }
.vent { fill: var(--gold); opacity: 0.4; }
</style>
