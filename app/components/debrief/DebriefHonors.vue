<script setup lang="ts">
import { bonusFor, honorsDue, honorsStatus } from '~~/shared/engine/selectors'
import type { DiveState } from '~~/shared/engine/types'
import { HONORS_AUTO_ROLL_MS } from '~/utils/motion'

// Squad Honors: the reel names a stat, the host taps whoever leads it on HD2's
// stats screen. Ties take several taps, and a tap undoes itself until the roll.
const props = defineProps<{
  state: DiveState
  isHost: boolean
  phone?: boolean
}>()

const emit = defineEmits<{
  spin: []
  award: [playerIds: string[]]
}>()

const status = computed(() => honorsStatus(props.state))
const due = computed(() => status.value.kind === 'due')
const offLine = computed(() => {
  const now = status.value
  if (now.kind === 'stars') {
    return now.stars === 1 ? 'Squad Honors need 1 star' : `Squad Honors need ${now.stars} stars`
  }
  if (now.kind === 'cadence') {
    return now.missions === 1 ? 'Squad Honors next mission' : `Squad Honors in ${now.missions} missions`
  }
  return ''
})

let spinTimer: ReturnType<typeof setTimeout> | undefined
const reduced = import.meta.client
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches
watch(
  () => props.isHost && honorsDue(props.state) && props.state.bonusSeed === null,
  (spinNow) => {
    clearTimeout(spinTimer)
    if (spinNow) {
      spinTimer = setTimeout(() => emit('spin'), reduced ? 0 : HONORS_AUTO_ROLL_MS)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(spinTimer))

const landed = ref(false)
const present = computed(() => props.state.divers.filter(diver => !diver.away))
const namable = computed(() => props.isHost && landed.value && present.value.length > 1)

const hint = computed(() => props.isHost && due.value && present.value.length > 1
  ? 'Tap whoever leads this stat for a reward token.'
  : 'Whoever leads the stat earns a reward token.')

function named(diverId: string): boolean {
  return landed.value && props.state.bonusWinnerIds.includes(diverId)
}

function toggle(diverId: string): void {
  const winners = props.state.bonusWinnerIds
  emit('award', winners.includes(diverId)
    ? winners.filter(id => id !== diverId)
    : [...winners, diverId])
}
</script>

<template>
  <DebriefPanel
    class="honors"
    :class="{ phone }"
    title="Squad Honors"
    :hint="hint"
    :phone="phone"
  >
    <!-- Kept mounted while hidden: dropping a star and putting it back must
           not replay a reel that already landed. -->
    <HonorsReel
      v-show="due"
      :stat="bonusFor(state)"
      :phone="phone"
      @landed="landed = true"
    />
    <p
      v-if="!due"
      class="disp off"
    >
      {{ offLine }}
    </p>
    <div
      v-if="due"
      class="names"
      :class="{ waiting: !landed }"
      role="group"
      aria-label="Honors winners"
    >
      <button
        v-for="diver in present"
        :key="diver.id"
        class="name"
        type="button"
        :aria-pressed="named(diver.id)"
        :disabled="!namable"
        @click="toggle(diver.id)"
      >
        <span class="name-text">{{ upperName(diver.name) }}</span>
        <span
          v-if="named(diver.id)"
          class="token"
          role="img"
          aria-label="plus one reward token"
        >+1</span>
      </button>
    </div>
  </DebriefPanel>
</template>

<style scoped>
.off {
  display: grid;
  align-items: center;
  flex: 1 0 44px;
  margin: 0;
  padding: 0 16px;
  background: rgba(0, 0, 0, 0.32);
  color: var(--dim);
  font-size: 18px;
}
.names { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.name {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  height: 44px;
  padding: 0 6px;
  border: 0;
  background: var(--raised);
  color: var(--khaki);
  font: 700 13px var(--font-body);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background-color var(--dur-fast), color var(--dur-fast), opacity var(--dur-med), transform 0.08s;
}
.name:hover:not(:disabled) { color: var(--text); box-shadow: inset 0 0 0 1px var(--line-5); }
.name:active:not(:disabled) { transform: translateY(1px); }
.name:disabled { cursor: default; }
/* Nobody can be named until the reel lands. */
.names.waiting .name { opacity: 0.45; }
.name[aria-pressed='true'] { background: var(--gold); color: var(--on-gold); }
.name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.token {
  display: grid;
  flex: none;
  place-items: center;
  width: 26px;
  height: 28px;
  background: var(--on-gold);
  color: var(--gold);
  font: 800 11px var(--font-display);
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  animation: token-in 0.35s var(--ease-snap);
}
@keyframes token-in { from { scale: 0.3; opacity: 0; } }

.phone .off { padding: 0 12px; font-size: 13px; }
.phone .names { gap: 4px; }
.phone .name { font-size: 12px; }
/* Four names on a phone leave no room for the token; the gold key says it. */
.phone .token { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.phone .name { position: relative; }

@media (prefers-reduced-motion: reduce) {
  .token { animation: none; }
}
</style>
