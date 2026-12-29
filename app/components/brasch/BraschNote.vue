<script setup lang="ts">
import { bargainsClosedReason } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'

// Loot is banked, so the purse is the next thing to spend. The shop's own sign
// on a button: lettering, purse and brass rail. Shut, it is the same sign unlit
// behind a shutter, with the reason on it.
const props = defineProps<{ state: DiveState, self: DiverState | null }>()

const { openBargains } = useDrawers()

const closed = computed(() => bargainsClosedReason(props.state))
</script>

<template>
  <component
    :is="closed ? 'div' : 'button'"
    class="counter"
    :class="{ shut: closed }"
    :type="closed ? undefined : 'button'"
    @click="!closed && openBargains()"
  >
    <span class="words">
      <BraschSign
        class="title"
        :unlit="Boolean(closed)"
      />
      <span
        v-if="closed"
        class="reason"
      >{{ closed }}</span>
    </span>
    <CreditAmount
      class="purse disp"
      :value="self?.credits ?? 0"
    />
  </component>
</template>

<style scoped>
.counter {
  position: relative;
  container-type: inline-size;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: min(100%, 460px);
  height: 60px;
  margin: 0 auto;
  padding: 0 10px 4px 16px;
  border: 1px solid color-mix(in srgb, var(--gold) 34%, var(--line-3));
  background:
    radial-gradient(ellipse 70% 130% at 24% -20%, color-mix(in srgb, var(--gold) 20%, transparent), transparent 70%),
    radial-gradient(ellipse 45% 100% at 96% 10%, color-mix(in srgb, var(--orange) 12%, transparent), transparent 70%),
    linear-gradient(180deg, #171910, #0b0c09);
  color: var(--text);
  font: 400 13px var(--font-body);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--dur-fast), box-shadow var(--dur-fast), transform 0.08s;
}
/* The brass rail that runs under the shop's sign. */
.counter::after {
  position: absolute;
  inset: auto 0 0;
  height: 4px;
  background:
    repeating-linear-gradient(90deg, transparent 0 9px, var(--ground) 9px 10px),
    color-mix(in srgb, var(--gold) 62%, var(--line-3));
  content: '';
  transition: background-color var(--dur-fast);
}
.counter:hover:not(.shut) { border-color: var(--gold); box-shadow: 0 0 26px color-mix(in srgb, var(--gold) 18%, transparent); }
.counter:hover:not(.shut)::after { background-color: var(--gold); }
.counter:active:not(.shut) { transform: translateY(1px); }
.words { display: grid; gap: 6px; min-width: 0; }
.title { font-size: min(21px, (100cqi - 100px) / 13.6); white-space: nowrap; }
.purse {
  flex: none;
  height: 36px;
  padding: 0 10px;
  background:
    repeating-linear-gradient(135deg, color-mix(in srgb, var(--gold) 12%, transparent) 0 6px, transparent 6px 14px),
    color-mix(in srgb, var(--gold) 9%, var(--rail));
  color: var(--gold);
  font-size: min(20px, 5.4cqi);
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
}

/* Slats of a roller shutter over the same sign. */
.shut {
  border-color: var(--line-2);
  background: repeating-linear-gradient(180deg, #14160f 0 7px, #0d0e0a 7px 8px);
  cursor: default;
}
.shut::after { background-color: var(--line-3); }
.shut .title { font-size: min(17px, (100cqi - 100px) / 13.6); }
.reason { color: var(--khaki); font-size: 12px; line-height: 1.1; }
.shut .purse { background: var(--ground); color: var(--muted); font-size: min(16px, 5cqi); }
</style>
