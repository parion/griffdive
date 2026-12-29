<script setup lang="ts">
import { difficultyImageUrl } from '~~/shared/data/images'
import { MAX_DIFFICULTY, MIN_DIFFICULTY, baseTierFor } from '~~/shared/engine/config'
import { difficultyName } from '~~/shared/engine/progression'
import type { DiveState } from '~~/shared/engine/types'

// The operation is cleared: where the squad stands now, and the way on. The
// only screen between two missions, because it is the only one with news.
const props = defineProps<{
  state: DiveState
  selfId: string | null
  canControl: boolean
  phone?: boolean
}>()

const emit = defineEmits<{ advance: [] }>()

const self = computed(() => props.state.divers.find(diver => diver.id === props.selfId) ?? null)
const next = computed(() => props.state.difficulty + 1)
const rungs = Array.from({ length: MAX_DIFFICULTY - MIN_DIFFICULTY + 1 }, (_, index) => MIN_DIFFICULTY + index)
</script>

<template>
  <DiveStage
    class="climb"
    :title="`Difficulty ${next}`"
    hide-title
    :phone="phone"
  >
    <div
      class="verdict"
      :class="{ phone }"
    >
      <img
        class="emblem"
        :src="difficultyImageUrl(next)"
        alt=""
        draggable="false"
      >
      <p
        class="disp number"
        aria-hidden="true"
      >
        Difficulty {{ next }}
      </p>
      <p class="disp name">
        {{ difficultyName(next) }}
      </p>
      <ol
        class="rungs"
        :aria-label="`Difficulty ${next} of ${MAX_DIFFICULTY}`"
      >
        <li
          v-for="(rung, index) in rungs"
          :key="rung"
          class="rung disp"
          :class="{ climbed: rung < next, current: rung === next }"
          :data-tier="baseTierFor(rung)"
          :style="{ '--i': index }"
          :aria-current="rung === next ? 'step' : undefined"
        >
          {{ rung }}
        </li>
      </ol>
      <!-- Last call: the shelf restocks once the next operation starts. -->
      <BraschNote
        :state="state"
        :self="self"
      />
    </div>

    <template #foot>
      <DiveFoot
        label="Start the operation"
        :waiting="canControl ? '' : waitingLine(state, selfId)"
        :phone="phone"
        @go="emit('advance')"
      />
    </template>
  </DiveStage>
</template>

<style scoped>
.verdict {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  align-content: center;
  justify-items: center;
  gap: 28px;
}
.emblem { height: 150px; filter: drop-shadow(0 0 34px rgba(255, 214, 66, 0.45)); animation: arrive 0.6s var(--ease-impact) both; }
.number { margin: 0; color: var(--gold); font-size: 92px; line-height: 1; white-space: nowrap; animation: arrive 0.6s var(--ease-impact) 0.12s both; }
.name { margin: -12px 0 0; font-size: 28px; animation: arrive 0.5s var(--ease-out) 0.3s both; }
.rungs {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 4px;
  width: min(100%, 640px);
  margin: 0;
  padding: 0;
  list-style: none;
}
.rung { display: grid; place-items: center; height: 48px; background: var(--panel); color: var(--dim); font-size: 20px; }
.rung.climbed { background: var(--raised); color: var(--khaki); animation: step 0.3s var(--ease-out) calc(0.3s + var(--i) * 60ms) both; }
.rung.current { background: var(--gold); color: var(--on-gold); animation: arrive 0.5s var(--ease-impact) calc(0.3s + var(--i) * 60ms) both; }
@keyframes arrive { from { opacity: 0; scale: 1.35; } }
@keyframes step { from { opacity: 0; translate: 0 8px; } }

.verdict.phone { gap: 18px; }
.phone .emblem { height: 92px; }
.phone .number { font-size: min(36px, 9.6vw); }
.phone .name { margin-top: -6px; font-size: 19px; }
.phone .rung { height: 40px; font-size: 15px; }

@media (max-height: 760px) {
  .verdict:not(.phone) { gap: 20px; }
  .verdict:not(.phone) .emblem { height: 110px; }
}

@media (prefers-reduced-motion: reduce) {
  .emblem,
  .number,
  .name,
  .rung.climbed,
  .rung.current { animation: none; }
}
</style>
