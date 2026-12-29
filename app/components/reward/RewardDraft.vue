<script setup lang="ts">
import type { Item } from '~~/shared/data/types'
import type { RewardOption } from '~~/shared/engine/rewards'
import { bankedOptionId, tierZones } from '~~/shared/engine/rewards'
import type { RewardTier } from '~~/shared/engine/types'
import { pinDelay, revealTimeline } from '~/utils/rewardReveal'

// The loot: tap one, bank it. The same screen then settles around the pick and
// carries the squad to the next mission, so there is no page after it.
const props = withDefaults(defineProps<{
  options: RewardOption[]
  pickedId: string | null
  // The diver spent the draft on bans: settled with nothing banked.
  banned?: boolean
  // Condition ids of the broken rules, one per slot they cost.
  lostTo?: string[]
  pool: Item[]
  ownedIds: string[]
  difficulty: number
  valor: number
  tokenCount?: number
  canReroll?: boolean
  // Who a settled draft still waits on; empty when the host may move on.
  waiting?: string
  advanceLabel?: string
  phone?: boolean
}>(), {
  banned: false,
  lostTo: () => [],
  tokenCount: 0,
  canReroll: false,
  waiting: '',
  advanceLabel: 'Next mission',
  phone: false,
})

const emit = defineEmits<{
  pick: [optionId: string, choiceItemId?: string]
  reroll: []
  advance: []
}>()

const { itemById } = useTierCatalog()

const selectedId = ref<string | null>(null)
const choiceItemId = ref<string | null>(null)
const choosing = ref(false)

const bankedId = computed(() => bankedOptionId(props.options, props.pickedId))
const resolved = computed(() => props.pickedId !== null || props.banned)
const zones = computed(() => tierZones(props.difficulty, props.valor))

// A sync rebuilds `options` on every squadmate's action, so only a genuinely
// new offer clears the local pick: a teammate banking must never drop it.
const offerKey = computed(() => props.options.map(option => option.optionId).join())
watch(offerKey, () => {
  selectedId.value = null
  choiceItemId.value = null
})

function tierOf(option: RewardOption): RewardTier {
  return option.tier ?? (option.item.tier.toUpperCase() as RewardTier)
}

// Once banked, what was passed over has nothing left to say.
const shown = computed(() => props.options
  .map((option, index) => ({ option, index }))
  .filter(({ option }) => !resolved.value || bankedId.value === option.optionId))

const cues = computed(() => revealTimeline(props.options.map(tierOf)))
// A reload onto a settled draft shows it settled, with no replay.
const instant = resolved.value
// The squad's loot waits for the local reveal, or it would upstage it.
const squadDelay = computed(() => cues.value.at(-1)?.impact ?? 0)
const markers = computed(() => props.options.flatMap((option, index) =>
  typeof option.roll === 'number'
    ? [{
        key: option.optionId,
        roll: option.roll,
        tier: tierOf(option),
        delay: instant ? 0 : pinDelay(cues.value[index]!),
      }]
    : []))

const crossItem = computed(() => {
  const id = bankedId.value === null ? choiceItemId.value : props.pickedId
  return id ? itemById(id) ?? null : null
})

function choose(option: RewardOption): void {
  if (option.choice) {
    choosing.value = true
    return
  }
  selectedId.value = selectedId.value === option.optionId ? null : option.optionId
  choiceItemId.value = null
}

function chooseCross(itemId: string): void {
  choosing.value = false
  selectedId.value = props.options.find(option => option.choice)?.optionId ?? null
  choiceItemId.value = itemId
}

function go(): void {
  if (resolved.value) {
    emit('advance')
  }
  else if (selectedId.value) {
    emit('pick', selectedId.value, choiceItemId.value ?? undefined)
  }
}

const title = computed(() => {
  if (!resolved.value) {
    return 'Bank one'
  }
  return props.banned ? 'Banned' : 'Banked'
})
const footLabel = computed(() => {
  if (resolved.value) {
    return props.advanceLabel
  }
  return selectedId.value ? 'Bank it' : 'Pick one'
})
const rerollLabel = computed(() => {
  if (resolved.value || !props.canReroll) {
    return ''
  }
  return props.phone ? 'Reroll' : `Reroll (${props.tokenCount})`
})
</script>

<template>
  <DiveStage
    class="loot"
    :title="title"
    :phone="phone"
  >
    <ValorRoll
      v-if="!phone && !resolved && options.length"
      :zones="zones"
      :markers="markers"
      label="Loot odds"
      compact
      bare
    />

    <div
      class="cards"
      :class="{ phone, settled: resolved }"
      role="group"
      aria-label="Loot"
    >
      <RewardReveal
        v-for="{ option, index } in shown"
        :key="`${offerKey}:${option.optionId}`"
        class="slot"
        :cue="cues[index]!"
        :instant="instant"
      >
        <RewardCard
          :option="option"
          :chosen="option.choice ? crossItem : null"
          :selected="!resolved && selectedId === option.optionId"
          :banked="bankedId === option.optionId"
          :disabled="resolved"
          :row="phone && !resolved"
          :instant="instant"
          @choose="choose(option)"
        />
      </RewardReveal>
      <div
        v-for="conditionId in resolved ? [] : lostTo"
        :key="conditionId"
        class="slot"
      >
        <RewardCard
          :lost-to="conditionId"
          :row="phone"
        />
      </div>
    </div>

    <slot
      v-if="resolved"
      name="banked"
    />
    <div
      v-if="$slots.squad"
      class="squad"
      :style="{ '--after': instant ? '0ms' : `${squadDelay}ms` }"
    >
      <slot name="squad" />
    </div>

    <RewardDiversChoicePicker
      :open="choosing"
      :pool="pool"
      :owned-ids="ownedIds"
      @close="choosing = false"
      @choose="chooseCross"
    />

    <template #foot>
      <DiveFoot
        :label="footLabel"
        :locked="!resolved && !selectedId"
        :waiting="resolved ? waiting : ''"
        :alt="rerollLabel"
        :phone="phone"
        @go="go"
        @alt="emit('reroll')"
      />
    </template>
  </DiveStage>
</template>

<style scoped>
.cards {
  display: flex;
  flex: 1 1 0;
  justify-content: center;
  gap: 16px;
  min-height: 200px;
  /* Leaves the squad's strip its room, solo or not, so cards never change size. */
  max-height: clamp(200px, 100cqh - 316px, 368px);
  margin: 16px 0;
}
/* Always a quarter of the track: a short offer leaves a gap, never a bigger card. */
.slot { flex: none; width: calc((100% - 48px) / 4); min-width: 0; }

@container stage (max-aspect-ratio: 1/1) and (min-height: 1100px) {
  .cards:not(.phone) { max-height: 520px; margin-block: 40px; }
  .cards.settled:not(.phone) { margin-block: auto 12px; }
  .settled:not(.phone) .slot { width: 320px; height: 440px; }
}

.cards.phone { flex: none; flex-direction: column; gap: 6px; max-height: none; min-height: 0; margin: 8px 0 0; }
.phone .slot { width: 100%; height: clamp(84px, 11vh, 104px); }

/* The verdict: the pick alone, the same upright card on every screen. */
.cards.settled { align-items: center; margin-block: auto 12px; }
.settled .slot { width: 220px; height: min(100%, 300px); animation: settle 0.4s var(--ease-snap); }
.cards.phone.settled { flex: 1 1 0; justify-content: center; margin-top: 10px; }

.squad { flex: none; margin-top: 12px; animation: squad-in 0.4s var(--ease-out) var(--after) backwards; }
.settled ~ .squad { margin-block: auto 0; padding-top: 12px; }
@keyframes squad-in { from { opacity: 0; } }
@keyframes settle { from { scale: 0.94; } }
@media (prefers-reduced-motion: reduce) {
  .settled .slot,
  .squad { animation: none; }
}
</style>
