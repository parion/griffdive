<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { maxStarsFor, sampleAvailability, sampleReportCeiling } from '~~/shared/engine/config'
import { missionHaul } from '~~/shared/engine/rewards'
import type { MissionReport, SampleCounts } from '~~/shared/engine/types'

// HD2's stats screen, copied in: stars, samples and the clock, with the credits
// they are worth moving as the host types.
const props = defineProps<{
  report: MissionReport
  difficulty: number
  // This operation's one short mission has already paid out.
  shortSpent?: boolean
  editable: boolean
  phone?: boolean
}>()

const emit = defineEmits<{ edit: [report: MissionReport] }>()

const NO_SAMPLES: SampleCounts = { common: 0, rare: 0, super: 0 }

const maxStars = computed(() => maxStarsFor(props.difficulty))
const samples = computed(() => props.report.samples ?? NO_SAMPLES)
const short = computed(() => props.report.shortMission === true)
const haul = computed(() => missionHaul(props.report))
const kinds = computed(() => {
  const spawned = sampleAvailability(props.difficulty, short.value)
  const ceiling = sampleReportCeiling(props.difficulty, short.value)
  return [
    { key: 'common' as const, label: 'Common samples', icon: '/images/svgs/Common_Sample_Icon.svg', tone: 'var(--sample-common)' },
    { key: 'rare' as const, label: 'Rare samples', icon: '/images/svgs/Rare_Sample_Icon.svg', tone: 'var(--sample-rare)' },
    { key: 'super' as const, label: 'Super samples', icon: '/images/svgs/Super_Sample_Icon.svg', tone: 'var(--sample-super)' },
  ].map(kind => ({ ...kind, full: spawned[kind.key], max: ceiling[kind.key] }))
})
</script>

<template>
  <DebriefPanel
    title="Mission report"
    :hint="editable ? 'Match HD2’s stats screen. It sets your credits.' : 'The host fills this in from HD2’s stats screen.'"
    :phone="phone"
  >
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
      <!-- The whole row is the switch, so a finger can't miss it. -->
      <SwitchRoot
        class="short"
        :model-value="short"
        :disabled="!editable || shortSpent"
        @update:model-value="emit('edit', { ...report, shortMission: $event })"
      >
        <span
          class="track"
          aria-hidden="true"
        ><SwitchThumb class="thumb" /></span>
        <span class="short-name">Short mission</span>
        <span class="short-note">{{ shortSpent ? 'Already used this operation' : short ? 'Clock waived, samples boosted' : 'One per operation: Blitz, Eradicate and the like' }}</span>
      </SwitchRoot>
      <div class="counts">
        <DebriefSlider
          v-for="kind in kinds"
          :key="kind.key"
          :model-value="samples[kind.key]"
          :label="kind.label"
          :tone="kind.tone"
          :full="kind.full"
          :max="kind.max"
          :editable="editable"
          :phone="phone"
          @update:model-value="emit('edit', { ...report, samples: { ...samples, [kind.key]: $event } })"
        >
          <template #icon>
            <img
              :src="kind.icon"
              alt=""
              draggable="false"
            >
          </template>
        </DebriefSlider>
        <DebriefSlider
          :model-value="short ? 100 : report.timePct ?? 0"
          class="time"
          label="Time remaining, percent"
          unit="%"
          tone="var(--khaki)"
          :full="100"
          :editable="editable && !short"
          :phone="phone"
          @update:model-value="emit('edit', { ...report, timePct: $event })"
        >
          <template #icon>
            <Icon name="lucide:clock" />
          </template>
        </DebriefSlider>
        <!-- For the eye: every slider already carries its full name. -->
        <span
          class="under samples"
          aria-hidden="true"
        >Samples</span>
        <span
          class="under"
          aria-hidden="true"
        >{{ short ? 'Clock waived' : 'Time remaining' }}</span>
      </div>
      <CreditAmount
        :key="haul"
        class="disp haul"
        :value="haul"
        signed
      />
    </div>
  </DebriefPanel>
</template>

<style scoped>
.report { display: grid; grid-template: 'stars haul' 56px 'short short' auto 'counts counts' auto / minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; }
.stars { grid-area: stars; height: 100%; margin-left: -6px; }
.stars :deep(.star) { flex: 0 1 68px; min-width: 0; }
.short {
  grid-area: short;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 10px;
  min-height: 44px;
  padding: 4px 10px;
  border: 0;
  background: rgba(0, 0, 0, 0.28);
  text-align: left;
  cursor: pointer;
}
.short:disabled { cursor: default; }
.short:disabled .track { opacity: 0.4; }
.track { flex: none; width: 34px; height: 18px; border: 1px solid var(--line-3); background: var(--panel); }
.thumb { display: block; width: 12px; height: 12px; margin: 2px; background: var(--khaki); transition: transform var(--dur-fast) var(--ease-out); }
.short[data-state='checked'] .track { border-color: var(--gold); background: var(--gold); }
.short[data-state='checked'] .thumb { background: var(--on-gold); transform: translateX(16px); }
.short-name { color: var(--khaki); font: 700 12px/1.1 var(--font-body); letter-spacing: 0.06em; text-transform: uppercase; }
.short-note { color: var(--dim); font: 600 12px/1.2 var(--font-body); }
.counts { grid-area: counts; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 8px; }
.under {
  padding-top: 5px;
  border-top: 1px solid var(--line-3);
  color: var(--khaki);
  font: 700 11px/1.1 var(--font-body);
  letter-spacing: 0.06em;
  text-align: center;
  text-transform: uppercase;
}
.under.samples { grid-column: span 3; }
.haul { grid-area: haul; color: var(--gold); font-size: clamp(24px, 3cqi, 34px); animation: haul-bump 0.24s var(--ease-out); }
@keyframes haul-bump { from { translate: 0 -5px; filter: brightness(1.5); } }

.report.phone { grid-template-rows: 44px auto auto; row-gap: 6px; }
.phone .stars { margin-left: -4px; }
.phone .stars :deep(.star) { flex-basis: 48px; }
.phone .counts { grid-template-columns: minmax(0, 1fr); gap: 4px; }
/* Stacked, each label still closes its own group: samples, then the clock. */
.phone .under { padding: 1px 0 4px; border: 0; }
.phone .under.samples { grid-column: auto; }
.phone .time { order: 1; }
.phone .under:last-child { order: 2; padding-bottom: 0; }
.phone .haul { font-size: 20px; }
@media (max-height: 739px) {
  .report.phone { row-gap: 3px; }
  .phone .counts { gap: 2px; }
}

@media (prefers-reduced-motion: reduce) {
  .haul { animation: none; }
}
</style>
