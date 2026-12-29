<script setup lang="ts">
import { BONUS_STATS } from '~~/shared/engine/config'
import type { BonusStat } from '~~/shared/engine/config'
import { HONORS_REEL_MS, HONORS_TITLE_MS } from '~/utils/motion'

// The Squad Honors slot reel. Presentation only: the stat is the engine's
// seeded result; this strip just winds down onto it when it arrives.
const props = defineProps<{
  stat: BonusStat | null
  phone?: boolean
}>()
const emit = defineEmits<{ landed: [] }>()

// Presentation-only glyph per end-of-mission stat; `BONUS_STATS` stays the
// engine's contract.
const STAT_ICONS: Readonly<Record<string, string>> = {
  kills: 'M13 2L4 14h6l-1 8 9-12h-6z',
  accuracy: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7.5a4.5 4.5 0 1 0 0 9M12 12h.01',
  shotsFired: 'M3 12h13M13 8l4 4-4 4M3 8v8',
  shotsHit: 'M12 3v18M3 12h18M12 7a5 5 0 1 0 0 10M12 12h.01',
  deaths: 'M12 3a7 7 0 0 0-7 7v4l2 2v3h10v-3l2-2v-4a7 7 0 0 0-7-7M9.5 11h.01M14.5 11h.01M10 16h4',
  stimsUsed: 'M14 3l7 7M16.5 5.5L12 10M11 9l4 4M6 14l4 4M4 20l6-6-4-4-6 6z',
  accidentals: 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8',
  samplesExtracted: 'M5 21L19 7M13 3c3 0 6 2 7 5M11 3c-1 0-2 .5-3 1.5M8 6l10 10',
  stratagemsUsed: 'M6 3l6 5 6-5M6 12l6 5 6-5',
  meleeKills: 'M4 20l7-7M11 13L20 4l-1-1-9 9M18 11l2 2M15 8l2 2',
  timesReinforcing: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  friendlyFireDamage: 'M12 3l9 16H3zM12 10v4M12 17h.01',
}

// The strip opens on its own title, so the band never rests on a stat it has
// not drawn, then runs the pool past often enough to read as a spin.
const LAPS = 4
const TITLE = 'Squad Honors'
const rows = [
  { id: 'title', label: TITLE },
  ...Array.from({ length: LAPS + 1 }, () => BONUS_STATS).flat(),
]

const position = ref(0)
const landed = ref(false)
const spinning = ref(false)

const reduced = import.meta.client
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches
let timer: ReturnType<typeof setTimeout> | undefined

function settle(): void {
  spinning.value = false
  landed.value = true
  emit('landed')
}

function spinTo(row: number): void {
  position.value = row
  if (reduced) {
    settle()
    return
  }
  spinning.value = true
  timer = setTimeout(settle, HONORS_REEL_MS)
}

watch(() => props.stat, (stat, before) => {
  clearTimeout(timer)
  landed.value = false
  spinning.value = false
  position.value = 0
  if (!stat) {
    return
  }
  const win = Math.max(0, BONUS_STATS.findIndex(entry => entry.id === stat.id))
  const row = 1 + BONUS_STATS.length * LAPS + win
  // Already drawn when the page opens (a reload, a late screen, Back): the title
  // still gets its beat, or the spin would be spent under the page's entrance.
  // Reduced motion keeps the beat too, so the stat is seen to arrive.
  timer = setTimeout(() => spinTo(row), before === undefined || reduced ? HONORS_TITLE_MS : 0)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div
    class="reel"
    :class="{ landed, spinning, phone }"
  >
    <div
      class="view"
      aria-hidden="true"
    >
      <div
        class="strip"
        :style="{ '--at': position, 'transitionDuration': spinning ? `${HONORS_REEL_MS}ms` : '0ms' }"
      >
        <div
          v-for="(entry, index) in rows"
          :key="`${entry.id}-${index}`"
          class="row"
          :class="{ title: index === 0, win: landed && index === position }"
          :style="{ '--len': entry.label.length }"
        >
          <svg
            v-if="index > 0"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          ><path :d="STAT_ICONS[entry.id] ?? ''" /></svg>
          <span class="disp label">{{ entry.label }}</span>
        </div>
      </div>
    </div>
    <span
      class="band"
      aria-hidden="true"
    />
    <span
      class="tri left"
      aria-hidden="true"
    />
    <span
      class="tri right"
      aria-hidden="true"
    />
    <span
      class="sr-only"
      aria-live="polite"
    >{{ landed && stat ? `Squad Honors stat: ${stat.label}` : '' }}</span>
  </div>
</template>

<style scoped>
.reel {
  --row-h: 36px;
  /* Rows showing above and below the band. */
  --peek: 1;
  position: relative;
  overflow: hidden;
  min-width: 0;
  container-type: inline-size;
  height: calc(var(--row-h) * (1 + 2 * var(--peek)));
  background: rgba(0, 0, 0, 0.32);
}
.view {
  position: absolute;
  inset: 0;
  overflow: hidden;
  mask-image: linear-gradient(180deg, transparent 0, #000 30%, #000 70%, transparent 100%);
}
.strip {
  transform: translateY(calc(var(--row-h) * (var(--peek) - var(--at))));
  transition-property: transform;
  /* Full speed at once, then the last few stats tick by one at a time. */
  transition-timing-function: cubic-bezier(0.2, 0.45, 0.4, 1);
}
.row {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 12px;
  height: var(--row-h);
  padding: 0 36px 0 40px;
  color: var(--khaki);
  opacity: 0.5;
  transition: opacity var(--dur-med);
}
.spinning .row { color: var(--text); opacity: 1; }
.row.title,
.row.win { color: var(--gold); opacity: 1; }
.row.win .label,
.row.win svg { animation: reel-land 0.45s var(--ease-snap); }
@keyframes reel-land { from { scale: 1.22; filter: brightness(1.8); } }
.row svg { flex: none; }
.label {
  min-width: 0;
  /* One line whatever the stat: the longest runs to 26 wide capitals. */
  font-size: min(1.1rem, (100cqi - 116px) / (var(--len) * 0.85));
  line-height: 1;
  white-space: nowrap;
  transform-origin: left center;
}
.band {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(var(--row-h) * var(--peek));
  height: var(--row-h);
  border-top: 1px solid var(--line-4);
  border-bottom: 1px solid var(--line-4);
  background: color-mix(in srgb, var(--gold) 9%, transparent);
  pointer-events: none;
}
.reel.spinning .band { border-color: var(--gold); }
.reel.landed .band { animation: bandFlash 0.5s ease-out both; }
.tri {
  position: absolute;
  top: calc(var(--row-h) * (var(--peek) + 0.5) - 8px);
  width: 11px;
  height: 16px;
  background: var(--gold);
}
.tri.left { left: 10px; clip-path: polygon(0 0, 100% 50%, 0 100%); }
.tri.right { right: 10px; clip-path: polygon(100% 0, 0 50%, 100% 100%); }

@media (max-height: 760px) {
  .reel:not(.phone) { --row-h: 32px; }
}

.phone .row { padding: 0 30px 0 34px; }
/* A short phone has no height for the neighbours. */
@media (max-height: 739px) {
  .phone { --row-h: 44px; --peek: 0; }
  .phone .view { mask-image: none; }
}

@media (prefers-reduced-motion: reduce) {
  .row.win .label,
  .row.win svg,
  .reel.landed .band { animation: none; }
}
</style>
