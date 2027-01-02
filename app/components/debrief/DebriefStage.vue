<script setup lang="ts">
import { debriefReady, draftSizeFor, haulFor, shortMissionAvailable } from '~~/shared/engine/selectors'
import type { DiverState, DiveState, MissionReport } from '~~/shared/engine/types'

// HD2's stats screen is up: the host copies its numbers in, names Squad Honors
// and marks broken rules, while the squad watches the same screen fill in.
// Everything here can change until the roll, which is what pays the mission.
const props = withDefaults(defineProps<{
  state: DiveState
  self: DiverState | null
  selfId: string | null
  canControl: boolean
  phone?: boolean
  canTakeHost?: boolean
  hostName?: string
  takeHostReason?: 'away' | 'offline'
}>(), {
  phone: false,
  canTakeHost: false,
  hostName: '',
  takeHostReason: 'offline',
})

const emit = defineEmits<{
  setReport: [report: MissionReport]
  failPact: [playerId: string, pactId: string, undo: boolean]
  failDirective: [undo: boolean]
  spinBonus: []
  awardBonus: [playerIds: string[]]
  deal: []
  back: []
  takeHost: []
}>()

const SEND_AFTER = 300

// Only the host edits, so the host's own copy leads: a snapshot arriving
// mid-edit carries an older number and must not overwrite the one being typed.
const draft = ref<MissionReport>(props.state.lastReport!)
watch(() => props.canControl, () => {
  draft.value = props.state.lastReport ?? draft.value
})
const view = computed<DiveState>(() =>
  props.canControl ? { ...props.state, lastReport: draft.value } : props.state)

let timer: ReturnType<typeof setTimeout> | undefined

function edit(report: MissionReport): void {
  draft.value = report
  clearTimeout(timer)
  timer = setTimeout(send, SEND_AFTER)
}

function send(): void {
  clearTimeout(timer)
  timer = undefined
  emit('setReport', draft.value)
}

onBeforeUnmount(() => {
  if (timer) {
    send()
  }
})

const ready = computed(() => debriefReady(view.value))
const ctaLabel = computed(() => {
  if (!ready.value) {
    return 'Name the honors winner'
  }
  const items = props.self ? draftSizeFor(view.value, props.self) : 0
  return items === 1 ? 'Roll 1 item' : `Roll ${items} items`
})

// The deal pays whatever the engine holds, so the numbers on screen go first,
// even if an earlier send was lost with the connection.
function deal(): void {
  send()
  emit('deal')
}

function back(): void {
  clearTimeout(timer)
  timer = undefined
  emit('back')
}
</script>

<template>
  <DiveStage
    class="debrief"
    title="Debrief"
    :hide-title="phone ? 'short' : false"
    :phone="phone"
  >
    <div
      class="cols"
      :class="{ phone }"
    >
      <DebriefReport
        :report="view.lastReport ?? draft"
        :difficulty="state.difficulty"
        :haul="haulFor(state, view.lastReport ?? draft)"
        :short-spent="!shortMissionAvailable(state)"
        :editable="canControl"
        :phone="phone"
        @edit="edit"
      />
      <div class="side">
        <DebriefHonors
          :state="view"
          :is-host="canControl"
          :phone="phone"
          @spin="emit('spinBonus')"
          @award="emit('awardBonus', $event)"
        />
        <DebriefStats
          :state="view"
          :self-id="selfId"
          :is-host="canControl"
          :phone="phone"
          @pact="(playerId, pactId, undo) => emit('failPact', playerId, pactId, undo)"
          @directive="emit('failDirective', $event)"
        />
      </div>
    </div>

    <template #foot>
      <DiveFoot
        :label="ctaLabel"
        :locked="!ready"
        :waiting="canControl ? '' : waitingLine(state, selfId)"
        :alt="canControl ? 'Back' : ''"
        :phone="phone"
        :take-host="canTakeHost"
        :host-name="hostName"
        :take-host-reason="takeHostReason"
        @go="deal"
        @alt="back"
        @take-host="emit('takeHost')"
      />
    </template>
  </DiveStage>
</template>

<style scoped>
.cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
  margin: clamp(10px, 2.4vh, 32px) 0 14px;
}
.side { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 100%; }
/* With little to check, honors takes the slack so both columns end level. */
.side > :first-child { flex: 1; }
/* Tall and narrow: the report takes the full width, the checks sit under it. */
@container stage (max-aspect-ratio: 1/1) and (min-height: 1100px) {
  .cols:not(.phone) { grid-template-columns: minmax(0, 1fr); }
}
.cols.phone { grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 0; }
.phone .side { gap: 8px; }
</style>
