<script setup lang="ts">
import {
  activeMisfortune,
  activeStrain,
  currentMisfortune,
  reinforceBlockersFor,
} from '~~/shared/engine/selectors'
import type { HeroTranscript } from '~~/shared/engine/hero'
import type { DiverState, DiveState } from '~~/shared/engine/types'

const props = withDefaults(defineProps<{
  state: DiveState
  selfId: string | null
  self: DiverState | null
  canControl: boolean
  isHost: boolean
  canTakeHost?: boolean
  hostName?: string
  takeHostReason?: 'away' | 'offline'
}>(), {
  canTakeHost: false,
  hostName: '',
  takeHostReason: 'offline',
})

const emit = defineEmits<{
  extracted: []
  missionFailed: []
  fail: [playerId: string, pactId: string]
  failDirective: []
  beginRedemption: [playerId: string]
  submitRedemption: [playerId: string, seed: number, transcript: HeroTranscript]
  takeHost: []
}>()

const misfortune = computed(() => activeMisfortune(props.state))
const directiveSkipped = computed(() =>
  Boolean(currentMisfortune(props.state) && !props.state.misfortuneAccepted))
const strain = computed(() => activeStrain(props.state))
const directiveFailed = computed(() => props.state.misfortuneFailed)
const blockers = computed(() => (props.self ? reinforceBlockersFor(props.state, props.self) : []))
const confirmFail = ref(false)

const ownPacts = computed(() =>
  (props.self?.pactIds ?? []).map(id => ({ id, failed: props.self?.failedPactIds.includes(id) ?? false })))

const armedPact = ref<string | null>(null)

function canMark(diverId: string): boolean {
  return props.selfId === diverId || props.isHost
}

function markPact(diverId: string, pactId: string): void {
  if (!canMark(diverId)) {
    return
  }
  const key = `${diverId}:${pactId}`
  if (armedPact.value !== key) {
    armedPact.value = key
    return
  }
  armedPact.value = null
  emit('fail', diverId, pactId)
}

function toggleFail(): void {
  if (!confirmFail.value) {
    confirmFail.value = true
    return
  }
  confirmFail.value = false
  emit('failDirective')
}
</script>

<template>
  <section class="phone-field">
    <header class="head">
      <span class="kick">On mission</span>
      <h1 class="disp title">
        Hold the line
      </h1>
      <p class="lede">
        Play the mission in Helldivers 2. If something breaks, mark it here.
      </p>
    </header>

    <article
      class="directive"
      :class="{ broken: directiveFailed }"
    >
      <div class="dc-top">
        <span class="cap">Squad directive</span>
        <span
          class="status"
          :class="directiveFailed ? 'red' : directiveSkipped ? 'skipped' : 'teal'"
        >{{ directiveFailed ? 'Broken' : directiveSkipped ? 'Skipped' : 'Active' }}</span>
      </div>
      <h2
        class="disp dc-name"
        :style="fitWord(misfortune?.name ?? (directiveSkipped ? 'Directive skipped' : 'Safe dive'))"
      >
        {{ misfortune?.name ?? (directiveSkipped ? 'Directive skipped' : 'Safe dive') }}
      </h2>
      <p class="dc-rule">
        <ConditionRule
          v-if="misfortune"
          :condition="misfortune"
        />
        <template v-else>
          No squad directive this mission.
        </template>
      </p>
      <div class="dc-foot">
        <span v-if="directiveFailed">Broken · everyone loses a loot option</span>
        <span v-else-if="misfortune">Boosting everyone’s loot</span>
        <div class="dc-actions">
          <RedemptionButton
            v-if="self && misfortune && blockers.includes(misfortune.id)"
            :state="state"
            :self="self"
            @begin="playerId => emit('beginRedemption', playerId)"
            @submit="(playerId, seed, transcript) => emit('submitRedemption', playerId, seed, transcript)"
          />
          <button
            v-if="canControl && misfortune && !directiveFailed"
            class="mark"
            :class="{ armed: confirmFail }"
            type="button"
            @click="toggleFail"
          >
            {{ confirmFail ? 'Confirm?' : 'Mark broken' }}
          </button>
        </div>
      </div>
    </article>

    <div
      v-if="strain && state.strainAccepted"
      class="strain-line"
    >
      <b>{{ strain.name }}</b>
      <span>strain · whole operation</span>
    </div>

    <PactLedger
      class="sworn"
      :state="state"
      :self-id="selfId"
      :is-host="isHost"
      @fail="(diverId, pactId) => emit('fail', diverId, pactId)"
      @begin-redemption="playerId => emit('beginRedemption', playerId)"
      @submit-redemption="(playerId, seed, transcript) => emit('submitRedemption', playerId, seed, transcript)"
    />

    <PhoneActionBar v-if="canControl">
      <template #secondary>
        <AppHoldButton
          class="fail"
          tone="red"
          label="Failed"
          hint="HOLD"
          aria-label="Mission failed"
          @confirm="emit('missionFailed')"
        />
      </template>
      <template #primary>
        <button
          class="bar-cta cta-sweep"
          type="button"
          @click="emit('extracted')"
        >
          <span class="disp">Extracted</span>
          <Icon
            name="lucide:arrow-right"
            size="20"
          />
        </button>
      </template>
    </PhoneActionBar>
    <PhoneActionBar v-else>
      <template
        v-if="canTakeHost"
        #detail
      >
        <p class="take-host-why">
          <b>{{ upperName(hostName) || 'The host' }} is {{ takeHostReason }}.</b>
          Take the helm so the squad can continue.
        </p>
      </template>
      <template #secondary>
        <button
          v-if="ownPacts.some(pact => !pact.failed)"
          class="bar-alt"
          :class="{ armed: armedPact !== null }"
          type="button"
          @click="markPact(selfId ?? '', ownPacts.find(pact => !pact.failed)?.id ?? '')"
        >
          {{ armedPact ? 'Confirm?' : 'I broke it' }}
        </button>
      </template>
      <template #primary>
        <button
          v-if="canTakeHost"
          class="bar-cta cta-sweep"
          type="button"
          :aria-label="`Take host — ${upperName(hostName) || 'the host'} is ${takeHostReason}`"
          @click="emit('takeHost')"
        >
          <span class="disp">Take host</span>
          <Icon
            name="lucide:crown"
            size="18"
          />
        </button>
        <span
          v-else
          class="bar-gate"
        >Waiting on host</span>
      </template>
    </PhoneActionBar>
  </section>
</template>

<style scoped>
.phone-field { display: flex; flex: 1 0 auto; flex-direction: column; gap: 11px; min-width: 0; }
.head { display: flex; flex-direction: column; gap: 5px; }
.kick {
  color: var(--teal);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
.title { font-size: 34px; }
.lede { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.4; }

.directive {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 15px 16px;
  background:
    radial-gradient(ellipse 80% 80% at 20% 0%, rgba(255, 214, 66, 0.11), transparent 70%),
    var(--panel);
  box-shadow: inset 0 3px 0 var(--teal), 0 0 22px rgba(74, 215, 200, 0.12);
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
}
.directive.broken { box-shadow: inset 0 3px 0 var(--red), 0 0 20px rgba(255, 75, 62, 0.12); }
.dc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.status { padding: 4px 8px; font-size: var(--fs-sm); font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
.status.teal { background: var(--teal); color: var(--on-gold); }
.status.red { color: var(--red); box-shadow: inset 0 0 0 1px var(--red); }
.status.skipped { color: var(--khaki); box-shadow: inset 0 0 0 1px var(--line-4); }
.dc-name { font-size: min(34px, 100cqi / var(--fit-len, 1)); color: var(--gold); }
.broken .dc-name { color: var(--red); }
.dc-rule { margin: 0; color: var(--khaki); font-size: var(--fs-body); line-height: 1.4; }
.dc-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 7px;
  border-top: 1px solid var(--line-2);
  color: var(--muted);
  font-size: var(--fs-sm);
}
.dc-actions { display: flex; gap: 8px; margin-left: auto; }
.mark {
  min-width: 44px;
  min-height: 44px;
  flex-shrink: 0;
  padding: 0 8px;
  border: 0;
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--line-4);
  color: var(--khaki);
  font: 700 var(--fs-sm) var(--font-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}
.mark.armed { color: var(--red); box-shadow: inset 0 0 0 1px var(--red); }
.strain-line { display: flex; align-items: center; gap: 7px; color: var(--orange); font-size: var(--fs-sm); }
.strain-line span { color: var(--muted); font-size: var(--fs-sm); letter-spacing: 0.06em; text-transform: uppercase; }
.sworn { --ledger-pad: 12px; }
.fail { width: 100%; min-height: 56px; padding: 0 4px; }
.fail :deep(.hold-label) { font-size: 14px; letter-spacing: 0; }
.fail :deep(.hold-hint) { letter-spacing: 0; white-space: nowrap; }
.take-host-why {
  margin: 0;
  color: var(--khaki);
  font-size: var(--fs-sm);
  line-height: 1.35;
}
.take-host-why b { color: var(--gold); }
</style>
