<script setup lang="ts">
import type { DiveSessionStatus } from '~/composables/useDiveSession'
import { debriefOpen, operationCleared } from '~~/shared/engine/selectors'
import type { HeroTranscript } from '~~/shared/engine/hero'
import type { DiverState, DiveState, MissionReport } from '~~/shared/engine/types'
import type { SteamLobbyInfo } from '~~/shared/types/messages'

const props = withDefaults(defineProps<{
  state: DiveState
  selfId: string | null
  self: DiverState | null
  canControl: boolean
  opLength: number
  mode: 'local' | 'room'
  slotName: string
  status: DiveSessionStatus
  saved: boolean
  isHost: boolean
  online: string[]
  kicked: boolean
  canFork: boolean
  lastError: string | null
  steam: SteamLobbyInfo | null
  pactPreviewIds?: string[]
  canTakeHost?: boolean
  hostName?: string
  takeHostReason?: 'away' | 'offline'
}>(), {
  canTakeHost: false,
  hostName: '',
  takeHostReason: 'offline',
})

const emit = defineEmits<{
  spin: []
  decide: [accepted: boolean]
  decideStrain: [accepted: boolean]
  deal: []
  reroll: [wheel: 'misfortune' | 'front' | 'strain']
  lockPacts: [pactIds: string[]]
  preview: [pactIds: string[]]
  extracted: []
  missionFailed: []
  setReport: [report: MissionReport]
  resumeMission: []
  failPact: [playerId: string, pactId: string, undo?: boolean]
  failDirective: [undo?: boolean]
  beginRedemption: [playerId: string]
  submitRedemption: [playerId: string, seed: number, transcript: HeroTranscript]
  pick: [optionId: string, choiceItemId?: string]
  rerollRewards: []
  banReward: [optionId: string]
  spinBonus: []
  awardBonus: [playerIds: string[]]
  dealRewards: []
  advance: []
  forfeit: [itemId: string]
  kick: [diverId: string]
  transferHost: [diverId: string]
  takeHost: []
  copyInvite: []
  openSteam: []
  openTutorial: []
  leave: []
  end: []
  saveDive: []
  unsaveDive: []
  newSession: []
  dismissError: []
}>()

const { sidePanel } = useDrawers()
const phase = computed(() => props.state.phase)
const squadOpen = ref(false)
const menuOpen = ref(false)

// No squad bar on a phone, so the Steam control hands off to the join dialog.
function openSteamFromSquad(): void {
  squadOpen.value = false
  nextTick(() => emit('openSteam'))
}

function requestKick(diverId: string): void {
  squadOpen.value = false
  nextTick(() => emit('kick', diverId))
}

const debriefing = computed(() => debriefOpen(props.state))
const climbing = computed(() => operationCleared(props.state))
</script>

<template>
  <PhoneShell>
    <template #header>
      <PhoneTopBar
        :state="state"
        :mode="mode"
        :slot-name="slotName"
        :can-control="canControl"
        :is-host="isHost"
        @open-squad="squadOpen = true"
        @open-menu="menuOpen = true"
      />
    </template>

    <div class="phone-scroll">
      <AppBanner
        v-if="kicked"
        tone="error"
      >
        You were removed from this dive by the host. This dive will not seat you again.
      </AppBanner>

      <AppBanner
        v-if="lastError"
        tone="error"
      >
        {{ lastError }}
        <template #actions>
          <button
            class="btn tiny ghost"
            type="button"
            @click="emit('dismissError')"
          >
            Dismiss
          </button>
        </template>
      </AppBanner>

      <template v-if="!kicked">
        <PhoneWheel
          v-if="phase === 'spin' || phase === 'decision' || phase === 'strain' || phase === 'deal'"
          :state="state"
          :self-id="selfId"
          :can-control="canControl"
          @spin="emit('spin')"
          @decide="emit('decide', $event)"
          @decide-strain="emit('decideStrain', $event)"
          @deal="emit('deal')"
          @reroll="emit('reroll', $event)"
          @open-kit="sidePanel = 'kit'"
        />

        <PhonePacts
          v-else-if="phase === 'pacts'"
          :state="state"
          :self-id="selfId"
          :self="self"
          :can-control="canControl"
          @lock="emit('lockPacts', $event)"
          @preview="emit('preview', $event)"
        />

        <PhoneDiving
          v-else-if="phase === 'diving'"
          :state="state"
          :self-id="selfId"
          :self="self"
          :can-control="canControl"
          :is-host="isHost"
          :can-take-host="canTakeHost"
          :host-name="hostName"
          :take-host-reason="takeHostReason"
          @extracted="emit('extracted')"
          @mission-failed="emit('missionFailed')"
          @fail="(playerId, pactId) => emit('failPact', playerId, pactId)"
          @fail-directive="emit('failDirective')"
          @begin-redemption="emit('beginRedemption', $event)"
          @submit-redemption="(playerId, seed, transcript) => emit('submitRedemption', playerId, seed, transcript)"
          @take-host="emit('takeHost')"
        />

        <DebriefStage
          v-else-if="debriefing"
          :key="state.wheel?.seed"
          :state="state"
          :self="self"
          :self-id="selfId"
          :can-control="canControl"
          :can-take-host="canTakeHost"
          :host-name="hostName"
          :take-host-reason="takeHostReason"
          phone
          @set-report="emit('setReport', $event)"
          @back="emit('resumeMission')"
          @fail-pact="(playerId, pactId, undo) => emit('failPact', playerId, pactId, undo)"
          @fail-directive="emit('failDirective', $event)"
          @spin-bonus="emit('spinBonus')"
          @award-bonus="emit('awardBonus', $event)"
          @deal="emit('dealRewards')"
          @take-host="emit('takeHost')"
        />

        <ClimbCleared
          v-else-if="climbing"
          :state="state"
          :self-id="selfId"
          :can-control="canControl"
          phone
          @advance="emit('advance')"
        />

        <DivePhaseRewards
          v-else-if="phase === 'rewards'"
          :state="state"
          :self-id="selfId"
          :self="self"
          :can-control="canControl"
          phone
          @pick="(optionId, choiceItemId) => emit('pick', optionId, choiceItemId)"
          @reroll="emit('rerollRewards')"
          @ban="optionId => emit('banReward', optionId)"
          @advance="emit('advance')"
        />

        <DivePhaseForfeit
          v-else-if="phase === 'forfeit'"
          :state="state"
          :self-id="selfId"
          :self="self"
          phone
          @forfeit="emit('forfeit', $event)"
        />
      </template>
    </div>

    <template #dock>
      <DiveSidebar
        :state="state"
        :self-id="selfId"
        :self="self"
        :preview-pact-ids="pactPreviewIds"
        sheet
      />
    </template>
  </PhoneShell>

  <AppDialog
    v-model:open="squadOpen"
    title="Squad"
    description="Seats, status, and host controls."
    size="lg"
  >
    <SquadDock
      :state="state"
      :self-id="selfId"
      :online="online"
      :mode="mode"
      :is-host="isHost"
      :can-control="canControl"
      :can-take-host="canTakeHost"
      :host-name="hostName"
      :take-host-reason="takeHostReason"
      :slot-name="slotName"
      :steam="steam"
      inline-manage
      @transfer-host="emit('transferHost', $event)"
      @take-host="emit('takeHost')"
      @kick="requestKick"
      @copy-invite="emit('copyInvite')"
      @open-steam="openSteamFromSquad"
    />
  </AppDialog>

  <DiveMenu
    v-model:open="menuOpen"
    :mode="mode"
    :saved="saved"
    :can-fork="canFork"
    :can-control="canControl"
    :can-take-host="canTakeHost"
    :host-name="hostName"
    :take-host-reason="takeHostReason"
    :is-host="isHost"
    :lone-host="state.divers.length === 1"
    :room-code="slotName"
    @open-tutorial="emit('openTutorial')"
    @copy-invite="emit('copyInvite')"
    @save-dive="emit('saveDive')"
    @unsave-dive="emit('unsaveDive')"
    @new-session="emit('newSession')"
    @take-host="emit('takeHost')"
    @leave="emit('leave')"
    @end="emit('end')"
  />
</template>

<style scoped>
.phone-scroll {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 12px 0;
}
</style>
