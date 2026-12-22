<script setup lang="ts">
import { heroStratagem } from '~~/shared/data/stratagemCodes'
import { HERO_ROUND_MS } from '~~/shared/engine/config'
import { heroCodeOf } from '~~/shared/engine/hero'
import type { Arrow, HeroRun } from '~~/shared/engine/hero'
import type { HeroPhase } from '~/composables/useStratagemHero'

const props = defineProps<{
  run: HeroRun | null
  phase: HeroPhase
  targetRound: number | null
  misses: number
  wrong?: boolean
  untimed?: boolean
  showScore?: boolean
}>()

const QUEUE = 4
const ARROW_WORDS: Readonly<Record<Arrow, string>> = { U: 'up', D: 'down', L: 'left', R: 'right' }

const currentId = computed(() => props.run?.codes[props.run.codeIndex] ?? null)
const current = computed(() => (currentId.value ? heroStratagem(currentId.value) : null))
const code = computed(() => (currentId.value ? heroCodeOf(currentId.value) : ''))
const arrows = computed(() => [...code.value] as Arrow[])
const upcoming = computed(() =>
  props.run ? props.run.codes.slice(props.run.codeIndex + 1, props.run.codeIndex + 1 + QUEUE) : [])
const round = computed(() => props.run?.round ?? 1)
const timePct = computed(() => (props.run ? Math.max(0, props.run.remainingMs / HERO_ROUND_MS) * 100 : 100))
const low = computed(() => !props.untimed && timePct.value < 30)
const playing = computed(() => props.run?.status === 'playing')
// The target round's clear holds here too, until the reducer verifies the run.
const cleared = computed(() => props.run?.status === 'intermission' || props.run?.status === 'cleared')

// Screen readers hear the code to type whenever it changes.
const announcement = computed(() => {
  if (props.phase === 'ready') {
    return 'Press any arrow'
  }
  if (cleared.value) {
    return `Round ${round.value} clear`
  }
  return playing.value && current.value
    ? `${current.value.name}: ${arrows.value.map(arrow => ARROW_WORDS[arrow]).join(', ')}`
    : ''
})

const codeRow = useTemplateRef<HTMLElement>('codeRow')
watch(() => props.misses, () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  codeRow.value?.animate(
    [0, -14, 14, -8, 8, 0].map(x => ({ transform: `translateX(${x}px)` })),
    { duration: 240 },
  )
})
</script>

<template>
  <div
    class="board"
    :data-round="round"
    :data-code="playing ? code : ''"
    :data-status="run?.status ?? phase"
  >
    <div
      v-if="!run"
      class="board-big"
    >
      <p class="disp big">
        Round {{ round }}
      </p>
      <slot name="ready" />
      <p
        class="disp prompt"
        :class="{ waiting: phase !== 'ready' }"
      >
        Press any arrow
      </p>
    </div>

    <div
      v-else-if="cleared"
      class="board-big"
    >
      <p class="disp big slam">
        Round {{ round }}<br>clear
      </p>
    </div>

    <template v-else-if="current">
      <div class="hud disp">
        <span>Round <b>{{ round }}</b><template v-if="targetRound"> / {{ targetRound }}</template></span>
        <span
          v-if="showScore"
          class="score"
        >{{ run.score }}</span>
      </div>
      <div class="queue">
        <div class="tile now">
          <StratagemHeroIcon :stratagem-id="current.id" />
        </div>
        <div
          v-for="slot in QUEUE"
          :key="slot"
          class="tile"
        >
          <StratagemHeroIcon
            v-if="upcoming[slot - 1]"
            :stratagem-id="upcoming[slot - 1]!"
          />
        </div>
      </div>
      <p class="name">
        {{ current.name }}
      </p>
      <div
        ref="codeRow"
        class="code"
        :class="{ wrong }"
      >
        <StratagemHeroArrow
          v-for="(arrow, index) in arrows"
          :key="index"
          :arrow="arrow"
          :state="index < run.progress ? 'done' : 'pending'"
        />
      </div>
      <div
        class="timer"
        :class="{ low, untimed }"
        aria-hidden="true"
      >
        <span :style="{ width: `${timePct}%` }" />
      </div>
    </template>

    <p
      class="sr-only"
      aria-live="polite"
    >
      {{ announcement }}
    </p>
  </div>
</template>

<style scoped>
/* Every size below hangs off the board's own width, never off the stratagem on
   show, so nothing shifts from one code to the next. The height is the play
   layout's, which holds the pad still between rounds. */
.board {
  --tile: clamp(40px, max(min(14cqi, 64px), 10.5cqi), 88px);
  --arrow: min(88px, calc((100cqi - 16px) / 9));
  container-type: inline-size;
  flex: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 20px;
  width: min(100%, 640px);
  min-height: 300px;
}

@media (min-width: 640px) { .board { min-height: 360px; } }

@media (min-width: 900px) and (min-height: 640px) {
  .board { width: min(100%, 840px); min-height: 480px; }
}

@media (orientation: landscape) and (max-height: 520px) {
  .board { flex: 0 1 640px; gap: 12px; min-height: 0; }
}

.board-big {
  display: grid;
  justify-items: center;
  gap: 20px;
  text-align: center;
}

.big {
  margin: 0;
  font-size: clamp(40px, 15cqi, 120px);
  color: var(--gold);
}

.slam { animation: slam 420ms var(--ease-impact) both; }
.prompt { margin: 0; font-size: clamp(20px, 3.4cqi, 28px); }
.prompt.waiting { visibility: hidden; }

.hud {
  display: flex;
  justify-content: space-between;
  font-size: clamp(22px, 3.6cqi, 30px);
  line-height: 1;
}

.hud b { color: var(--gold); font-weight: inherit; }
.score { color: var(--gold); }

.queue {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 6px;
}

.tile {
  flex: none;
  width: var(--tile);
  height: var(--tile);
  opacity: 0.5;
}

.tile.now {
  width: calc(var(--tile) * 2);
  height: calc(var(--tile) * 2);
  margin-right: 6px;
  outline: 3px solid var(--gold);
  opacity: 1;
}

.name {
  margin: 0;
  overflow: hidden;
  font-size: clamp(14px, max(min(4.4cqi, 20px), 3.2cqi), 28px);
  font-weight: 700;
  line-height: 1.7;
  letter-spacing: 0.08em;
  text-align: center;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--on-gold);
  background: var(--gold);
}

.code {
  display: flex;
  justify-content: center;
  gap: 2px;
  height: var(--arrow);
  font-size: var(--arrow);
}

.code.wrong :deep(.arrow) { fill: var(--red); }

.timer { height: clamp(18px, 3cqi, 26px); background: var(--raised); }
.timer.untimed { visibility: hidden; }

.timer span {
  display: block;
  height: 100%;
  background: var(--gold);
}

.timer.low span { background: var(--red); }
</style>
