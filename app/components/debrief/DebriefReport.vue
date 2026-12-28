<script setup lang="ts">
import { maxStarsFor, sampleAvailability, sampleReportCeiling } from '~~/shared/engine/config'
import { missionHaul } from '~~/shared/engine/rewards'
import type { MissionReport, SampleCounts } from '~~/shared/engine/types'

// HD2's stats screen, copied in: stars, samples and the clock, with the credits
// they are worth moving as the host types.
const props = defineProps<{
  report: MissionReport
  difficulty: number
  editable: boolean
  phone?: boolean
}>()

const emit = defineEmits<{ edit: [report: MissionReport] }>()

const NO_SAMPLES: SampleCounts = { common: 0, rare: 0, super: 0 }

const maxStars = computed(() => maxStarsFor(props.difficulty))
const samples = computed(() => props.report.samples ?? NO_SAMPLES)
const haul = computed(() => missionHaul(props.report))
const kinds = computed(() => {
  const spawned = sampleAvailability(props.difficulty)
  const ceiling = sampleReportCeiling(props.difficulty)
  return [
    { key: 'common' as const, label: 'Common samples', icon: '/images/svgs/Common_Sample_Icon.svg', tone: 'var(--sample-common)' },
    { key: 'rare' as const, label: 'Rare samples', icon: '/images/svgs/Rare_Sample_Icon.svg', tone: 'var(--sample-rare)' },
    { key: 'super' as const, label: 'Super samples', icon: '/images/svgs/Super_Sample_Icon.svg', tone: 'var(--sample-super)' },
  ].map(kind => ({ ...kind, full: spawned[kind.key], max: ceiling[kind.key] }))
})
</script>

<template>
  <div
    class="report"
    :class="{ phone }"
  >
    <AppStarRating
      class="stars"
      :model-value="report.stars"
      :length="maxStars"
      :disabled="!editable"
      size="lg"
      @update:model-value="emit('edit', { ...report, stars: $event })"
    />
    <div class="counts">
      <DebriefCount
        v-for="kind in kinds"
        :key="kind.key"
        :model-value="samples[kind.key]"
        :label="kind.label"
        :icon="kind.icon"
        :tone="kind.tone"
        :full="kind.full"
        :max="kind.max"
        :absent="kind.max === 0"
        :editable="editable"
        :phone="phone"
        @update:model-value="emit('edit', { ...report, samples: { ...samples, [kind.key]: $event } })"
      />
      <DebriefCount
        :model-value="report.timePct ?? 0"
        label="Time left, percent"
        unit="%"
        tone="var(--khaki)"
        :full="100"
        :max="100"
        :step="5"
        :editable="editable"
        :phone="phone"
        @update:model-value="emit('edit', { ...report, timePct: $event })"
      />
    </div>
    <CreditAmount
      :key="haul"
      class="disp haul"
      :value="haul"
      signed
    />
  </div>
</template>

<style scoped>
.report { display: grid; align-content: start; }
.stars { height: 72px; margin-bottom: 28px; }
.counts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.haul { justify-self: end; margin-top: 18px; color: var(--gold); font-size: 40px; animation: haul-bump 0.24s var(--ease-out); }
@keyframes haul-bump { from { translate: 0 -5px; filter: brightness(1.5); } }

.report.phone { grid-template: 'stars haul' 44px 'counts counts' auto / minmax(0, 1fr) auto; align-items: center; row-gap: 6px; }
.phone .stars { grid-area: stars; height: 44px; margin: 0 0 0 -4px; }
.phone .counts { grid-area: counts; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.phone .haul { grid-area: haul; margin: 0; font-size: 20px; }

@media (prefers-reduced-motion: reduce) {
  .haul { animation: none; }
}
</style>
