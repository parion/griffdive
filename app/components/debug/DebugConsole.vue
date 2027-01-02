<script setup lang="ts">
import { ALL_ITEMS } from '~~/shared/data/catalog'
import { FRONTS } from '~~/shared/data/fronts'
import { MISFORTUNES } from '~~/shared/data/misfortunes'
import { PACTS, pactName } from '~~/shared/data/pacts'
import { STRAINS } from '~~/shared/data/strains'
import { CATCHUP_CAP, CREDIT_SANITIZE_CAP, MAX_DIFFICULTY, MAX_OPTIONS, MAX_PACTS, MIN_DIFFICULTY, REWARD_TOKEN_CAP, SQUAD_SIZE_MAX, missionsPerOperation } from '~~/shared/engine/config'
import { DEBUG_HAUL_LIMIT, DEBUG_REROLL_LIMIT, DEBUG_VALOR_LIMIT, DEFAULT_TUNING } from '~~/shared/engine/debug'
import { VARIANTS, difficultyName } from '~~/shared/engine/progression'
import { CEILING_LADDER } from '~~/shared/engine/rewards'
import { seatingBlocked } from '~~/shared/engine/room'
import { DEBUG_SCENES } from '~~/shared/engine/types'
import type { FrontId } from '~~/shared/data/fronts'
import type { CrusadeMode, CrusadeVariant, DebugCommand, DebugScenario, DebugScene, DebugTuning, DiveState, FrontPlan, RewardTier } from '~~/shared/engine/types'

const props = defineProps<{
  state: DiveState
  selfId: string | null
  canControl: boolean
  newSeed: () => number
}>()

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{ run: [command: DebugCommand] }>()

const SCENE_LABELS: Record<DebugScene, string> = {
  spin: 'Before the spin',
  decision: 'Directive call',
  strain: 'Strain call',
  deal: 'Ready to deal',
  pacts: 'Pact hand',
  diving: 'In the field',
  debrief: 'Debrief',
  draft: 'Loot draft',
  banked: 'Loot banked',
  cleared: 'Operation cleared',
  forfeit: 'Mission failed',
  achieved: 'Crusade won',
}

const difficulties = Array.from({ length: MAX_DIFFICULTY - MIN_DIFFICULTY + 1 }, (_, index) => MIN_DIFFICULTY + index)
const longestOperation = Math.max(...difficulties.map(missionsPerOperation))

const lastCommand = ref<DebugCommand | null>(null)

function run(command: DebugCommand): void {
  lastCommand.value = command
  emit('run', command)
}

// -- scenario. An empty field leaves the crusade's own value, or the roll, alone.

const setup = reactive({
  variant: '' as CrusadeVariant | '',
  mode: '' as CrusadeMode | 'none' | '',
  frontPlan: '' as FrontPlan | '',
  difficulty: '' as number | '',
  mission: '' as number | '',
  misfortuneId: '',
  frontId: '' as FrontId | '',
  strainId: '',
  acceptRisk: true,
  seed: '' as number | '',
})
const lastSeed = ref<number | null>(null)

const strains = computed(() => STRAINS.filter(strain => !setup.frontId || strain.frontId === setup.frontId))
watch(strains, (pool) => {
  if (setup.strainId !== 'none' && !pool.some(strain => strain.id === setup.strainId)) {
    setup.strainId = ''
  }
})

function jump(scene: DebugScene): void {
  const seed = setup.seed === '' ? props.newSeed() : setup.seed
  lastSeed.value = seed
  const scenario: DebugScenario = { scene, seed, acceptRisk: setup.acceptRisk }
  if (setup.variant) scenario.variant = setup.variant
  if (setup.mode) scenario.mode = setup.mode === 'none' ? null : setup.mode
  if (setup.frontPlan) scenario.frontPlan = setup.frontPlan
  if (setup.difficulty !== '') scenario.difficulty = setup.difficulty
  if (setup.mission !== '') scenario.missionInOperation = setup.mission
  if (setup.misfortuneId) scenario.misfortuneId = setup.misfortuneId
  if (setup.frontId) scenario.frontId = setup.frontId
  if (setup.strainId) scenario.strainId = setup.strainId === 'none' ? null : setup.strainId
  run({ op: 'scenario', scenario })
}

// -- tuning

const tuning = computed(() => props.state.debug ?? DEFAULT_TUNING)

function tune(patch: Partial<DebugTuning>): void {
  run({ op: 'tune', tuning: patch })
}

function inputNumber(event: Event): number {
  return Number((event.target as HTMLInputElement | HTMLSelectElement).value)
}

// An empty choice hands the rule back to the engine.
function inputOverride(event: Event): number | null {
  return (event.target as HTMLSelectElement).value === '' ? null : inputNumber(event)
}

function forcePact(event: Event): void {
  const select = event.target as HTMLSelectElement
  tune({ pactIds: [...tuning.value.pactIds, select.value] })
  select.value = ''
}

// -- squad and divers

const bots = computed(() => props.state.divers.filter(diver => diver.bot).length)
const botSeats = computed(() => SQUAD_SIZE_MAX - props.state.divers.length + bots.value)
const botsBlocked = computed(() => props.state.divers.length < SQUAD_SIZE_MAX && seatingBlocked(props.state) !== null)

const pickedDiver = ref('')
const diver = computed(() =>
  props.state.divers.find(entry => entry.id === pickedDiver.value)
  ?? props.state.divers.find(entry => entry.id === props.selfId)
  ?? props.state.divers[0]
  ?? null)

const itemName = ref('')
const item = computed(() => {
  const name = itemName.value.trim().toLowerCase()
  return ALL_ITEMS.find(entry => entry.displayName.toLowerCase() === name) ?? null
})
const held = computed(() => diver.value ? props.state.personalInventories[diver.value.id] ?? [] : [])

function changeItem(change: 'add' | 'remove'): void {
  if (!diver.value || !item.value) {
    return
  }
  run({ op: 'kit', playerId: diver.value.id, change, itemId: item.value.id })
  itemName.value = ''
}

function setTier(event: Event): void {
  tune({ lootTier: ((event.target as HTMLSelectElement).value || null) as RewardTier | null })
}
</script>

<template>
  <div class="debug">
    <button
      v-if="canControl && !open"
      class="tab"
      type="button"
      aria-label="Open debug console"
      @click="open = true"
    >
      Debug
    </button>
    <span
      v-else-if="!canControl"
      class="tab"
      role="status"
    >Debug run</span>

    <aside
      v-if="canControl && open"
      class="console"
      aria-label="Debug console"
    >
      <header class="row spread head">
        <h2 class="lbl gold">
          Debug console
        </h2>
        <button
          class="btn tiny ghost"
          type="button"
          aria-label="Close debug console"
          @click="open = false"
        >
          Close
        </button>
      </header>

      <div class="body">
        <details open>
          <summary class="lbl">
            Scenario
          </summary>
          <div class="fields">
            <label><span>Start</span>
              <select v-model="setup.variant">
                <option value="">Current</option>
                <option
                  v-for="variant in VARIANTS"
                  :key="variant.id"
                  :value="variant.id"
                >{{ variant.name }}</option>
              </select>
            </label>
            <label><span>Mode (Hard and up)</span>
              <select v-model="setup.mode">
                <option value="">Current</option>
                <option value="none">None</option>
                <option value="seaf">SEAF Support</option>
                <option value="penance">Super Penance</option>
              </select>
            </label>
            <label><span>Difficulty</span>
              <select v-model="setup.difficulty">
                <option value="">Current</option>
                <option
                  v-for="level in difficulties"
                  :key="level"
                  :value="level"
                >{{ level }} · {{ difficultyName(level) }}</option>
              </select>
            </label>
            <label><span>Mission</span>
              <select v-model="setup.mission">
                <option value="">Current</option>
                <option
                  v-for="mission in longestOperation"
                  :key="mission"
                  :value="mission"
                >{{ mission }}</option>
              </select>
            </label>
            <label><span>Front plan</span>
              <select v-model="setup.frontPlan">
                <option value="">Current</option>
                <option value="rolled">Rolled</option>
                <option value="locked">Locked</option>
                <option value="majorOrder">Live Major Order</option>
              </select>
            </label>
            <label><span>Front</span>
              <select v-model="setup.frontId">
                <option value="">Random</option>
                <option
                  v-for="front in FRONTS"
                  :key="front.id"
                  :value="front.id"
                >{{ front.displayName }}</option>
              </select>
            </label>
            <label><span>Directive</span>
              <select v-model="setup.misfortuneId">
                <option value="">Random</option>
                <option
                  v-for="misfortune in MISFORTUNES"
                  :key="misfortune.id"
                  :value="misfortune.id"
                >{{ misfortune.name }}</option>
              </select>
            </label>
            <label><span>Strain</span>
              <select v-model="setup.strainId">
                <option value="">Random</option>
                <option value="none">None</option>
                <option
                  v-for="strain in strains"
                  :key="strain.id"
                  :value="strain.id"
                >{{ strain.name }}</option>
              </select>
            </label>
            <label><span>Seed</span>
              <input
                v-model.number="setup.seed"
                type="number"
                min="0"
                placeholder="Random"
              >
            </label>
            <label class="check">
              <input
                v-model="setup.acceptRisk"
                type="checkbox"
              >
              <span>Take every risk on the way</span>
            </label>
          </div>
          <button
            v-if="lastSeed !== null && setup.seed === ''"
            class="btn tiny ghost"
            type="button"
            @click="setup.seed = lastSeed"
          >
            Keep seed {{ lastSeed }}
          </button>
          <div
            class="scenes"
            role="group"
            aria-label="Jump to"
          >
            <button
              v-for="scene in DEBUG_SCENES"
              :key="scene"
              class="btn tiny"
              type="button"
              @click="jump(scene)"
            >
              {{ SCENE_LABELS[scene] }}
            </button>
          </div>
        </details>

        <details open>
          <summary class="lbl">
            Scaling
          </summary>
          <div class="fields">
            <label><span>Extra Valor</span>
              <input
                type="number"
                :min="-DEBUG_VALOR_LIMIT"
                :max="DEBUG_VALOR_LIMIT"
                :value="tuning.extraValor"
                @change="tune({ extraValor: inputNumber($event) })"
              >
            </label>
            <label><span>Credit multiplier</span>
              <input
                type="number"
                min="0"
                :max="DEBUG_HAUL_LIMIT"
                step="0.5"
                :value="tuning.haulMultiplier"
                @change="tune({ haulMultiplier: inputNumber($event) })"
              >
            </label>
            <label><span>Loot tier</span>
              <select
                :value="tuning.lootTier ?? ''"
                @change="setTier"
              >
                <option value="">Rolled</option>
                <option
                  v-for="tier in CEILING_LADDER"
                  :key="tier"
                >{{ tier }}</option>
              </select>
            </label>
            <label><span>Loot options</span>
              <select
                :value="tuning.draftOptions ?? ''"
                @change="tune({ draftOptions: inputOverride($event) })"
              >
                <option value="">From stars</option>
                <option
                  v-for="count in MAX_OPTIONS"
                  :key="count"
                >{{ count }}</option>
              </select>
            </label>
            <label><span>Pacts offered</span>
              <select
                :value="tuning.pactOffer ?? ''"
                @change="tune({ pactOffer: inputOverride($event) })"
              >
                <option value="">By difficulty</option>
                <option
                  v-for="count in MAX_PACTS"
                  :key="count"
                >{{ count }}</option>
              </select>
            </label>
            <label><span>Offer this pact</span>
              <select
                :disabled="tuning.pactIds.length >= MAX_PACTS"
                @change="forcePact"
              >
                <option value="">Add a pact…</option>
                <option
                  v-for="pact in PACTS.filter(entry => !tuning.pactIds.includes(entry.id))"
                  :key="pact.id"
                  :value="pact.id"
                >{{ pact.name }}</option>
              </select>
            </label>
            <label class="check">
              <input
                type="checkbox"
                :checked="tuning.honorsEveryMission"
                @change="tune({ honorsEveryMission: ($event.target as HTMLInputElement).checked })"
              >
              <span>Squad Honors every mission</span>
            </label>
          </div>
          <div class="row chips">
            <button
              v-for="id in tuning.pactIds"
              :key="id"
              class="btn tiny ghost"
              type="button"
              :aria-label="`Stop offering ${pactName(id)}`"
              @click="tune({ pactIds: tuning.pactIds.filter(entry => entry !== id) })"
            >
              {{ pactName(id) }} ×
            </button>
          </div>
          <button
            class="btn tiny"
            type="button"
            @click="run({ op: 'resetTuning' })"
          >
            Back to normal rules
          </button>
        </details>

        <details open>
          <summary class="lbl">
            Squad
          </summary>
          <div class="fields">
            <label><span>Bot divers</span>
              <select
                :value="bots"
                @change="run({ op: 'bots', count: inputNumber($event) })"
              >
                <option
                  v-for="count in botSeats + 1"
                  :key="count"
                  :value="count - 1"
                  :disabled="botsBlocked && count - 1 > bots"
                >{{ count - 1 }}</option>
              </select>
            </label>
            <label><span>Wheel rerolls</span>
              <input
                type="number"
                min="0"
                :max="DEBUG_REROLL_LIMIT"
                :value="state.rerollTokens"
                @change="run({ op: 'rerolls', count: inputNumber($event) })"
              >
            </label>
          </div>
          <p
            v-if="botsBlocked"
            class="muted small"
          >
            Bots can only join between missions.
          </p>
          <button
            class="btn tiny"
            type="button"
            :disabled="bots === 0"
            @click="run({ op: 'playBots' })"
          >
            Play the bots' turns
          </button>
        </details>

        <details v-if="diver">
          <summary class="lbl">
            Diver
          </summary>
          <div class="fields">
            <label class="wide"><span>Who</span>
              <select
                :value="diver.id"
                @change="pickedDiver = ($event.target as HTMLSelectElement).value"
              >
                <option
                  v-for="entry in state.divers"
                  :key="entry.id"
                  :value="entry.id"
                >{{ entry.name }}</option>
              </select>
            </label>
            <label><span>Credits</span>
              <input
                type="number"
                min="0"
                :max="CREDIT_SANITIZE_CAP"
                :value="diver.credits"
                @change="run({ op: 'purse', playerId: diver.id, credits: inputNumber($event) })"
              >
            </label>
            <label><span>Reward tokens</span>
              <input
                type="number"
                min="0"
                :max="REWARD_TOKEN_CAP"
                :value="diver.rewardTokens"
                @change="run({ op: 'purse', playerId: diver.id, rewardTokens: inputNumber($event) })"
              >
            </label>
            <label><span>Field Promotions owed</span>
              <input
                type="number"
                min="0"
                :max="CATCHUP_CAP"
                :value="diver.catchUpOwed"
                @change="run({ op: 'purse', playerId: diver.id, promotions: inputNumber($event) })"
              >
            </label>
            <label class="wide"><span>Item</span>
              <input
                v-model="itemName"
                type="text"
                list="debug-items"
                placeholder="Item name"
              >
            </label>
          </div>
          <datalist id="debug-items">
            <option
              v-for="entry in ALL_ITEMS"
              :key="entry.id"
              :value="entry.displayName"
            />
          </datalist>
          <div class="row chips">
            <button
              class="btn tiny"
              type="button"
              :disabled="!item || held.includes(item.id)"
              @click="changeItem('add')"
            >
              Grant
            </button>
            <button
              class="btn tiny"
              type="button"
              :disabled="!item || !held.includes(item.id)"
              @click="changeItem('remove')"
            >
              Take away
            </button>
            <button
              class="btn tiny"
              type="button"
              @click="run({ op: 'kit', playerId: diver.id, change: 'everything' })"
            >
              Grant everything
            </button>
            <button
              class="btn tiny"
              type="button"
              @click="run({ op: 'kit', playerId: diver.id, change: 'surplus' })"
            >
              Starting kit only
            </button>
          </div>
        </details>

        <details v-if="lastCommand">
          <summary class="lbl">
            Last command
          </summary>
          <pre class="mono small">{{ JSON.stringify(lastCommand) }}</pre>
        </details>
      </div>
    </aside>
  </div>
</template>

<style scoped>
/* Under dialogs and drawers: the game stays live beside it. */
.tab {
  position: fixed;
  left: 0;
  top: 50%;
  z-index: 38;
  translate: 0 -50%;
  padding: 12px 5px;
  border: 1px solid var(--purple);
  border-left: 0;
  background: var(--ground);
  color: var(--purple);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  writing-mode: vertical-rl;
}
button.tab { cursor: pointer; }
span.tab { pointer-events: none; }

.console {
  position: fixed;
  inset-block: 0;
  left: 0;
  z-index: 38;
  display: flex;
  flex-direction: column;
  width: 340px;
  background: var(--panel);
  border-right: 1px solid var(--purple);
}
.head {
  padding: 10px 14px;
  border-bottom: 1px solid var(--line-2);
}
.head h2 { margin: 0; color: var(--purple); }
.body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

details { padding: 12px 14px; border-bottom: 1px solid var(--line-1); }
summary { cursor: pointer; }
details[open] > summary { margin-bottom: 10px; }

.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
.fields label { display: grid; gap: 3px; min-width: 0; font-size: 11px; color: var(--muted); }
.fields input:not([type='checkbox']),
.fields select { width: 100%; min-width: 0; padding: 6px 8px; font-size: 13px; }
.fields .wide,
.fields .check { grid-column: 1 / -1; }
.fields .check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); }

.scenes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
.chips { gap: 6px; margin-bottom: 8px; }
pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }

/* Room to spare: the dive moves over instead of hiding behind the console. */
@media (min-width: 1200px) {
  :global(.dive-page:has(aside.console)) { padding-left: 340px; }
}

@media (max-width: 700px) {
  .console {
    inset: auto 0 0;
    width: auto;
    height: 60dvh;
    border-right: 0;
    border-top: 1px solid var(--purple);
  }
}
</style>
