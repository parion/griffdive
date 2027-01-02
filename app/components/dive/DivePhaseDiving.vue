<script setup lang="ts">
import { strainImageUrl } from '~~/shared/data/images'
import { tierZones } from '~~/shared/engine/rewards'
import {
  activeMisfortune,
  activeStrain,
  currentMisfortune,
  pactRiskOf,
  reinforceBlockersFor,
  teamRiskOf,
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
const strainImage = computed(() => (strain.value ? strainImageUrl(strain.value.id) : undefined))

const directiveFailed = computed(() => props.state.misfortuneFailed)
const blockers = computed(() => (props.self ? reinforceBlockersFor(props.state, props.self) : []))
const confirmFail = ref(false)

const lockedValor = computed(() =>
  teamRiskOf(props.state) + (props.self ? pactRiskOf(props.self, props.state.difficulty) : 0))
const zones = computed(() => tierZones(props.state.difficulty, lockedValor.value))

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
  <section class="field">
    <header class="field-head">
      <span class="kick">On mission</span>
      <h1 class="disp field-title">
        Hold the line
      </h1>
      <p class="field-sub">
        Play the mission in Helldivers 2. If something breaks, mark it here.
      </p>
    </header>

    <div class="field-grid">
      <div class="field-main">
        <article
          class="directive-card"
          :class="{ broken: directiveFailed, safe: !misfortune }"
        >
          <div class="directive-top">
            <span class="cap">Squad directive</span>
            <span
              class="status"
              :class="directiveFailed ? 'red' : directiveSkipped ? 'skipped' : 'teal'"
            >{{ directiveFailed ? 'Broken' : directiveSkipped ? 'Skipped' : 'Active' }}</span>
          </div>
          <h2
            class="disp directive-name"
            :style="fitWord(misfortune?.name ?? (directiveSkipped ? 'Directive skipped' : 'Safe dive'))"
          >
            {{ misfortune?.name ?? (directiveSkipped ? 'Directive skipped' : 'Safe dive') }}
          </h2>
          <p class="directive-rule">
            <ConditionRule
              v-if="misfortune"
              :condition="misfortune"
            />
            <template v-else>
              No squad directive this mission.
            </template>
          </p>
          <div class="directive-foot">
            <span
              v-if="directiveFailed"
              class="void"
            >Broken · everyone loses a loot option</span>
            <span
              v-else-if="misfortune"
              class="gain"
            >Boosting everyone’s loot</span>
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
                {{ confirmFail ? 'Confirm — void it?' : 'Mark broken' }}
              </button>
            </div>
          </div>
        </article>

        <div
          v-if="strain && state.strainAccepted"
          class="strain-line"
        >
          <img
            v-if="strainImage"
            :src="strainImage"
            alt=""
            width="20"
            height="20"
          >
          <b>{{ strain.name }}</b>
          <span>strain · whole operation</span>
        </div>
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

      <ValorRoll
        v-if="isHost && misfortune"
        class="field-roll"
        :zones="zones"
        label="Your loot odds"
        locked
        compact
      />
    </div>

    <div
      v-if="canControl"
      class="outcomes"
    >
      <AppHoldButton
        class="fail"
        tone="red"
        label="Mission failed"
        hint="HOLD"
        @confirm="emit('missionFailed')"
      />
      <button
        class="cta cut cta-sweep"
        type="button"
        @click="emit('extracted')"
      >
        Extracted
        <Icon
          name="lucide:chevrons-right"
          size="20"
        />
      </button>
    </div>
    <div
      v-else
      class="waiting"
    >
      <span class="cap">The host calls the result</span>
      <template v-if="canTakeHost">
        <span class="waiting-why">
          {{ upperName(hostName) || 'The host' }} is {{ takeHostReason }} — take the helm to call it.
        </span>
        <button
          class="take-host-btn"
          type="button"
          @click="emit('takeHost')"
        >
          Take host
        </button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
}
.field-head { display: flex; flex-direction: column; gap: 8px; }
.kick {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--teal);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}
.kick::before {
  content: '';
  width: 22px;
  height: 2px;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
}
.field-title { font-size: clamp(38px, 4.4vw, 60px); }
.field-sub { margin: 0; color: var(--muted); font-size: 14px; }

.field-grid {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.field-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }

.directive-card {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 26px 28px 22px;
  background:
    radial-gradient(ellipse 80% 80% at 20% 0%, rgba(74, 215, 200, 0.1), transparent 70%),
    var(--panel);
  box-shadow: inset 0 3px 0 var(--teal), 0 0 36px rgba(74, 215, 200, 0.18);
  clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px);
}
.directive-card.safe {
  background: radial-gradient(ellipse 80% 80% at 20% 0%, rgba(255, 214, 66, 0.08), transparent 70%), var(--panel);
  box-shadow: inset 0 3px 0 var(--line-4), 0 0 24px rgba(255, 214, 66, 0.06);
}
.directive-card.broken {
  background:
    radial-gradient(ellipse 70% 70% at 20% 0%, rgba(255, 75, 62, 0.1), transparent 70%),
    var(--panel);
  box-shadow: inset 0 3px 0 var(--red), 0 0 30px rgba(255, 75, 62, 0.16);
}
.directive-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.status {
  padding: 4px 8px;
  font-size: var(--fs-sm);
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.status.teal { color: var(--on-gold); background: var(--teal); box-shadow: 0 0 12px rgba(74, 215, 200, 0.4); }
.status.red { color: var(--red); background: var(--ground); box-shadow: inset 0 0 0 1px var(--red); }
.status.skipped { color: var(--khaki); background: var(--ground); box-shadow: inset 0 0 0 1px var(--line-4); }
.directive-name {
  font-size: min(clamp(36px, 4vw, 52px), 100cqi / var(--fit-len, 1));
  line-height: 0.95;
  color: var(--gold);
}
.broken .directive-name { color: var(--red); text-decoration: line-through; text-decoration-thickness: 3px; }
.directive-rule { margin: 0; color: var(--khaki); font-size: 16px; line-height: 1.4; }
.directive-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 8px;
}
.gain { color: var(--muted); font-size: 12px; }
.void { color: var(--red); font-size: 12px; }
.dc-actions { display: flex; gap: 8px; margin-left: auto; }
.mark {
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--red) 55%, var(--line-3));
  color: var(--red);
  font: 700 var(--fs-sm) var(--font-body);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background-color var(--dur-fast), box-shadow var(--dur-fast);
}
.mark:hover,
.mark.armed { box-shadow: inset 0 0 0 1px var(--red); background: rgba(255, 75, 62, 0.1); }
.mark.armed { animation: shake 0.3s ease-out; }

.strain-line {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 30px;
  padding: 0 4px;
  color: var(--text);
  font-size: 13px;
}
.strain-line img { object-fit: contain; }
.strain-line span { color: var(--muted); font-size: 12px; }

.outcomes {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 14px;
  width: min(100%, 680px);
  margin-inline: auto;
  /* The ledger can outgrow the stage; the call on the mission stays in reach. */
  position: sticky;
  bottom: calc(-1 * var(--stage-foot, 0px));
  z-index: 5;
  margin-bottom: calc(-1 * var(--stage-foot, 0px));
  padding: 16px 0 var(--stage-foot, 0px);
  background: linear-gradient(180deg, transparent, var(--ground) 16px);
}
.fail { min-height: 60px; padding: 0 8px; }
.fail :deep(.hold-label) { font-size: 15px; letter-spacing: 0; }
.cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 60px;
  padding: 0 24px;
  border: 0;
  background: linear-gradient(180deg, #ffe57a 0%, var(--gold) 45%, #f0bf1a 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), inset 0 -3px 0 rgba(110, 80, 0, 0.35), 0 0 34px rgba(255, 214, 66, 0.22);
  color: var(--on-gold);
  font: 800 19px var(--font-display);
  font-stretch: 125%;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
}
.cta:hover { filter: brightness(1.06); }

.waiting {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  min-height: 48px;
  width: min(100%, 680px);
  margin-inline: auto;
}
.waiting-why { color: var(--khaki); font-size: var(--fs-sm); }
.take-host-btn {
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  background: var(--gold);
  color: var(--on-gold);
  font: 800 12px var(--font-body);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.take-host-btn:hover { filter: brightness(1.08); }

@media (max-width: 860px) {
  .field-title { font-size: 38px; }
}

@container stage (max-aspect-ratio: 1/1) and (min-height: 1100px) {
  .field { max-width: 900px; gap: 32px; }
  .outcomes, .waiting { width: 100%; }
  .field-grid { gap: 26px; }
  .directive-card { gap: 16px; padding: 40px 40px 34px; }
}
</style>
