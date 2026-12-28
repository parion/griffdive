<script setup lang="ts">
import { maxStarsFor, sampleReportCeiling } from '~~/shared/engine/config'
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
  const ceiling = sampleReportCeiling(props.difficulty)
  return [
    { key: 'common' as const, label: 'Common samples', icon: '/images/svgs/Common_Sample_Icon.svg', tone: 'var(--sample-common)' },
    { key: 'rare' as const, label: 'Rare samples', icon: '/images/svgs/Rare_Sample_Icon.svg', tone: 'var(--sample-rare)' },
    { key: 'super' as const, label: 'Super samples', icon: '/images/svgs/Super_Sample_Icon.svg', tone: 'var(--sample-super)' },
  ].map(kind => ({ ...kind, max: ceiling[kind.key] }))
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
      <DebriefSample
        v-for="kind in kinds"
        :key="kind.key"
        :model-value="samples[kind.key]"
        :label="kind.label"
        :icon="kind.icon"
        :tone="kind.tone"
        :max="kind.max"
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
.report { display: grid; grid-template: 'stars haul' 72px 'counts counts' auto / minmax(0, 1fr) auto; align-content: start; align-items: center; gap: 16px 12px; }
.stars { grid-area: stars; height: 100%; margin-left: -6px; }
.stars :deep(.star) { flex: 0 1 68px; min-width: 0; }
.counts { grid-area: counts; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.haul { grid-area: haul; color: var(--gold); font-size: clamp(24px, 3cqi, 34px); animation: haul-bump 0.24s var(--ease-out); }
@keyframes haul-bump { from { translate: 0 -5px; filter: brightness(1.5); } }

.report.phone { grid-template-rows: 44px auto; row-gap: 6px; }
.phone .stars { margin-left: -4px; }
.phone .stars :deep(.star) { flex-basis: 48px; }
.phone .counts { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.phone .haul { font-size: 20px; }
/* A tall phone gives each slider the full width; a short one pairs them up. */
@media (min-height: 740px) {
  .phone .counts { grid-template-columns: minmax(0, 1fr); }
}

@media (prefers-reduced-motion: reduce) {
  .haul { animation: none; }
}
</style>
