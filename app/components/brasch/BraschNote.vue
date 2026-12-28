<script setup lang="ts">
import { bargainsClosedReason } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

// Loot is banked, so the purse is the next thing to spend: one line to the
// counter while it is open, or why it is shut.
const props = defineProps<{ state: DiveState, self: DiverState | null }>()

const { openBargains } = useDrawers()

const closed = computed(() => bargainsClosedReason(props.state))
</script>

<template>
  <p
    v-if="closed"
    class="note shut"
  >
    <b>Brasch’s Bargains</b> <span>{{ closed }}</span>
  </p>
  <button
    v-else
    class="note"
    type="button"
    @click="openBargains()"
  >
    <IconPack class="mark" />
    <span class="copy"><b>Brasch’s Bargains</b> <i>Open</i></span>
    <CreditAmount
      class="purse disp"
      :value="self?.credits ?? 0"
    />
    <span class="go">Shop</span>
  </button>
</template>

<style scoped>
.note {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  width: min(100%, 440px);
  height: 48px;
  margin: 0 auto;
  padding: 0 0 0 14px;
  border: 0;
  background: var(--panel);
  box-shadow: inset 0 0 0 1px var(--line-3);
  color: var(--text);
  font: 400 13px var(--font-body);
  text-align: left;
  cursor: pointer;
  transition: box-shadow var(--dur-fast);
}
.note:hover:not(.shut) { box-shadow: inset 0 0 0 1px var(--gold); }
.mark { flex: none; color: var(--gold); }
.copy { display: flex; flex: 1; flex-wrap: wrap; gap: 0 8px; min-width: 0; line-height: 1.25; }
.copy i { color: var(--teal); font-style: normal; }
.purse { color: var(--gold); font-size: 16px; }
.go {
  display: grid;
  align-self: stretch;
  place-items: center;
  padding: 0 16px;
  background: var(--raised);
  color: var(--gold);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.shut {
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 8px;
  height: auto;
  min-height: 24px;
  padding: 0;
  background: none;
  box-shadow: none;
  color: var(--muted);
  cursor: default;
}
.shut b { font-weight: 600; }
</style>
