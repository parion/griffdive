<script setup lang="ts">
import { DEFAULT_OWNED_WARBOND_CODES } from '~~/shared/data/catalog'
import { missionsPerOperation } from '~~/shared/engine/config'
import {
  allDiversPicked,
  canBanReward,
  canRerollRewards,
  catalogPoolFor,
  diverOptions,
  diverValor,
  optionsLostTo,
} from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

const props = defineProps<{
  state: DiveState
  selfId: string | null
  self: DiverState | null
  canControl: boolean
  phone?: boolean
}>()

const emit = defineEmits<{
  pick: [optionId: string, choiceItemId?: string]
  reroll: []
  ban: [optionId: string]
  advance: []
}>()

const options = computed(() => (props.self ? diverOptions(props.state, props.self) : []))
const banIds = computed(() => options.value
  .filter(option => props.self && canBanReward(props.state, props.self, option.optionId).allowed)
  .map(option => option.optionId))
const bannedIds = computed(() => options.value
  .filter(option => !option.choice && props.self?.bannedItemIds.includes(option.item.id))
  .map(option => option.optionId))
const pool = computed(() => {
  if (!props.self) {
    return []
  }
  const banned = new Set(props.self.bannedItemIds)
  return catalogPoolFor(
    props.self.warbondCodes ?? DEFAULT_OWNED_WARBOND_CODES,
    props.state.tierList,
    props.state.difficulty,
    props.self.specialItemIds ?? [],
  ).filter(item => !banned.has(item.id))
})
const squadmates = computed(() => props.state.divers.filter(diver => diver.id !== props.selfId))
const waiting = computed(() =>
  allDiversPicked(props.state) && props.canControl ? '' : waitingLine(props.state, props.selfId))
// A cleared operation gets its own screen, so the only operation end that
// settles here is the crusade's last.
const advanceLabel = computed(() =>
  props.state.missionInOperation >= missionsPerOperation(props.state.difficulty)
    ? 'Finish the crusade'
    : 'Next mission')
</script>

<template>
  <RewardDraft
    :options="options"
    :picked-id="self?.pickedOptionId ?? null"
    :banned="self?.rewardBanned ?? false"
    :lost-to="self ? optionsLostTo(state, self) : []"
    :pool="pool"
    :owned-ids="state.personalInventories[selfId ?? ''] ?? []"
    :difficulty="state.difficulty"
    :valor="self ? diverValor(state, self) : 0"
    :ban-ids="banIds"
    :banned-ids="bannedIds"
    :can-reroll="self ? canRerollRewards(state, self).allowed : false"
    :waiting="waiting"
    :advance-label="advanceLabel"
    :phone="phone"
    @pick="(optionId, choiceItemId) => emit('pick', optionId, choiceItemId)"
    @reroll="emit('reroll')"
    @ban="optionId => emit('ban', optionId)"
    @advance="emit('advance')"
  >
    <template #banked>
      <BraschNote
        :state="state"
        :self="self"
      />
    </template>
    <template
      v-if="squadmates.length"
      #squad
    >
      <SquadOffers
        :state="state"
        :divers="squadmates"
        :phone="phone"
      />
    </template>
  </RewardDraft>
</template>
