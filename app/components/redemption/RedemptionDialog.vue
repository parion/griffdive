<script setup lang="ts">
import { DialogClose } from 'reka-ui'
import type { HeroTranscript } from '~~/shared/engine/hero'
import { redemptionHeroOptions, redemptionOf, redemptionsEarned, redemptionTargetFor } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  state: DiveState
  diver: DiverState
}>()

const emit = defineEmits<{
  begin: []
  submit: [seed: number, transcript: HeroTranscript]
}>()

const hero = useStratagemHero()

const redemption = computed(() => redemptionOf(props.diver))
const openRun = computed(() => redemption.value.run)
const target = computed(() => openRun.value?.target ?? redemptionTargetFor(props.state))

// The seed this screen last played, and whether a fresh one was requested.
const playedSeed = ref<number | null>(null)
const awaitingSeed = ref(false)
const submitted = ref(false)
// The squad's redemptions when this attempt began: one more, whoever cleared
// it, calls this diver in too.
const earnedAtStart = ref<number | null>(null)
const refused = ref(false)

const stage = computed<'playing' | 'missed' | 'refused' | 'earned'>(() => {
  if (earnedAtStart.value !== null && redemptionsEarned(props.state) > earnedAtStart.value) {
    return 'earned'
  }
  if (submitted.value) {
    return refused.value ? 'refused' : 'playing'
  }
  return hero.run.value?.status === 'over' ? 'missed' : 'playing'
})

function armOpenRun(): void {
  const run = openRun.value
  if (!run) {
    return
  }
  playedSeed.value = run.seed
  awaitingSeed.value = false
  hero.arm(run.seed, redemptionHeroOptions(props.state.difficulty, run.target))
}

// A run opened but never played here (a reload, or the host's screen) is
// played as dealt; otherwise a fresh seed is committed first.
function start(): void {
  submitted.value = false
  earnedAtStart.value = redemptionsEarned(props.state)
  refused.value = false
  if (openRun.value && openRun.value.seed !== playedSeed.value) {
    armOpenRun()
    return
  }
  awaitingSeed.value = true
  emit('begin')
}

watch(() => openRun.value?.seed, (seed) => {
  if (awaitingSeed.value && seed !== undefined && seed !== playedSeed.value) {
    armOpenRun()
  }
})

watch(hero.phase, (phase) => {
  const run = hero.run.value
  if (phase === 'done' && run?.status === 'cleared' && playedSeed.value !== null) {
    submitted.value = true
    emit('submit', playedSeed.value, hero.transcript())
  }
})

// A run the reducer would not verify (the mission ended, or a deploy changed
// the arcade mid-run) leaves the state untouched: stop waiting after a beat.
let refuseTimer: ReturnType<typeof setTimeout> | undefined
watch(submitted, (sent) => {
  clearTimeout(refuseTimer)
  if (sent) {
    refuseTimer = setTimeout(() => (refused.value = true), 6_000)
  }
})
onBeforeUnmount(() => clearTimeout(refuseTimer))

// A squadmate's clear ends a run still being played here.
watch(stage, (next) => {
  if (next === 'earned') {
    hero.reset()
  }
})

watch(open, (isOpen) => {
  if (isOpen) {
    start()
    return
  }
  // A run closed before its first arrow showed no codes: deal it again as is.
  if (hero.phase.value === 'ready') {
    playedSeed.value = null
  }
  hero.reset()
  awaitingSeed.value = false
  submitted.value = false
  earnedAtStart.value = null
})

// The dialog would focus its first control, Close, where a stray Enter quits.
const stageEl = useTemplateRef<HTMLElement>('stageEl')
function focusStage(event: Event): void {
  event.preventDefault()
  stageEl.value?.focus()
}

const reached = computed(() => hero.run.value?.round ?? 1)
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Redemption"
    hide-title
    :show-close="false"
    fullscreen
    content-class="redemption-dialog"
    @open-auto-focus="focusStage"
  >
    <div
      ref="stageEl"
      class="redemption"
      tabindex="-1"
    >
      <DialogClose
        class="redemption-close"
        aria-label="Close"
      >
        <Icon name="lucide:x" />
      </DialogClose>

      <StratagemHeroCabinet
        class="redemption-cabinet"
        :run="hero.run.value"
        :phase="hero.phase.value"
        :target-round="target"
        :misses="hero.misses.value"
        :over="stage !== 'playing'"
        @press="hero.press"
      >
        <template #ready>
          <p class="goal">
            Clear round {{ target }} to earn your reinforce
          </p>
        </template>

        <StratagemHeroVerdict
          v-if="stage === 'earned'"
          title="Redeemed"
          action="Call your reinforce"
          @action="open = false"
        />
        <StratagemHeroVerdict
          v-else
          :title="stage === 'refused' ? 'Run not verified' : `Round ${reached} / ${target}`"
          tone="red"
          action="Again"
          :busy="awaitingSeed"
          @action="start"
        />
      </StratagemHeroCabinet>
    </div>
  </AppDialog>
</template>

<style scoped>
.redemption {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  outline: none;
}

.redemption-cabinet {
  flex: 1;
  padding:
    calc(env(safe-area-inset-top) + var(--sp-5))
    calc(env(safe-area-inset-right) + var(--sp-5))
    calc(env(safe-area-inset-bottom) + var(--sp-5))
    calc(env(safe-area-inset-left) + var(--sp-5));
}

.goal {
  margin: 0;
  font-size: 18px;
  color: var(--khaki);
}

.redemption-close {
  position: absolute;
  z-index: 1;
  top: env(safe-area-inset-top);
  right: env(safe-area-inset-right);
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
}

.redemption-close :deep(svg) { width: 24px; height: 24px; }
.redemption-close:hover { color: var(--text); }
</style>

<style>
.redemption-dialog.app-dialog--fullscreen { background: #000; }
</style>
