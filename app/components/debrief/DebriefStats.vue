<script setup lang="ts">
import { conditionById } from '~~/shared/data/conditions'
import { statsRules } from '~~/shared/engine/selectors'
import type { StatsRule } from '~~/shared/engine/selectors'
import type { DiveState } from '~~/shared/engine/types'

// Rules only HD2's stats screen can prove, one row each. Untouched means kept,
// and a mark comes off again until the roll.
const props = defineProps<{
  state: DiveState
  selfId: string | null
  isHost: boolean
  phone?: boolean
}>()

const emit = defineEmits<{
  pact: [playerId: string, pactId: string, undo: boolean]
  directive: [undo: boolean]
}>()

const rows = computed(() => statsRules(props.state).flatMap((rule) => {
  const condition = conditionById(rule.conditionId)
  const owner = props.state.divers.find(diver => diver.id === rule.diverId)
  return condition
    ? [{
        ...rule,
        key: `${rule.diverId ?? 'squad'}:${rule.conditionId}`,
        condition,
        who: owner ? upperName(owner.name) : 'SQUAD',
        // The host referees every rule; a diver settles their own pacts.
        canMark: props.isHost || rule.diverId === props.selfId,
      }]
    : []
}))

function toggle(rule: StatsRule): void {
  if (rule.diverId) {
    emit('pact', rule.diverId, rule.conditionId, rule.broke)
  }
  else {
    emit('directive', rule.broke)
  }
}
</script>

<template>
  <DebriefPanel
    title="Rule check"
    :hint="rows.length > 0 ? 'Every rule counts as kept unless it is marked Broke.' : 'No rules to check on the stats screen this time.'"
    :phone="phone"
  >
    <ul
      v-if="rows.length > 0"
      class="stats"
      :class="{ phone }"
      aria-label="Rules the stats screen proves"
    >
      <li
        v-for="row in rows"
        :key="row.key"
        class="stat-row"
        :class="{ broke: row.broke }"
      >
        <span class="who">{{ row.who }}</span>
        <span class="text"><ConditionRule :condition="row.condition" /></span>
        <button
          v-if="row.canMark || row.broke"
          class="mark"
          type="button"
          :aria-label="`${row.who} broke ${row.condition.name}`"
          :aria-pressed="row.broke"
          :disabled="!row.canMark"
          @click="toggle(row)"
        >
          Broke
        </button>
      </li>
    </ul>
  </DebriefPanel>
</template>

<style scoped>
.stats { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.stat-row {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr) 84px;
  align-items: center;
  gap: 12px;
  min-height: 40px;
}
.who {
  overflow: hidden;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.text { color: var(--text); font-size: 15px; line-height: 1.25; }
.mark {
  height: 38px;
  border: 0;
  background: var(--raised);
  color: var(--khaki);
  font: 700 12px var(--font-body);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background-color var(--dur-fast), color var(--dur-fast), transform 0.08s;
}
.mark:hover:not(:disabled) { color: var(--red); box-shadow: inset 0 0 0 1px var(--red); }
.mark:active:not(:disabled) { transform: translateY(1px); }
.mark:disabled { cursor: default; }
.broke .text { color: var(--red); text-decoration: line-through; }
.broke .mark { background: var(--red); color: var(--ground); box-shadow: none; }

.stats.phone { gap: 4px; }
.phone .stat-row {
  grid-template: 'who mark' auto 'text mark' auto / minmax(0, 1fr) 76px;
  align-content: center;
  gap: 0 8px;
  min-height: 44px;
}
.phone .who { grid-area: who; font-size: 11px; }
.phone .text { grid-area: text; font-size: 13px; line-height: 1.2; }
.phone .mark { grid-area: mark; height: 44px; }
</style>
