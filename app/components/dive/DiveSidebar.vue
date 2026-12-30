<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { bargainLamp, bargainsClosedReason } from '~~/shared/engine/selectors'
import type { DiverState, DiveState } from '~~/shared/engine/types'
import type { SidePanel } from '~/composables/useDrawers'

// The dive's permanent tool rail. Kit, Codex and Warbonds share one non-modal
// panel: on desktop it docks beside the stage with a slim tab rail at the right
// edge, on a portrait monitor both dock under the stage (`under`), on a phone
// the rail pins to the bottom and the panel rises over the stage (`sheet`). Brasch's Bargains is not
// a panel: it opens its own counter from the bottom of the screen. Nothing here is a rule; it only hosts the browsers.
const props = withDefaults(defineProps<{
  state: DiveState
  selfId: string | null
  self: DiverState | null
  previewPactIds?: string[]
  sheet?: boolean
  under?: boolean
  fieldKit?: boolean
}>(), { previewPactIds: () => [], sheet: false, under: false, fieldKit: false })

const { sidePanel: panel, bargainsOpen, openBargains, hostSidebar, releaseSidebar, panelLocked } = useDrawers()
onMounted(hostSidebar)
onBeforeUnmount(releaseSidebar)

const credits = computed(() => props.self?.credits ?? 0)
const bargainsClosed = computed(() => bargainsClosedReason(props.state))
const lamp = computed(() => (props.self ? bargainLamp(props.state, props.self) : 'off'))
const bargainsLabel = computed(() => {
  const base = `Brasch's Bargains, ${credits.value} credits`
  if (bargainsClosed.value) {
    return `${base} — ${bargainsClosed.value}`
  }
  return `${base}${lamp.value === 'restocked' ? ', restocked' : lamp.value === 'ready' ? ', something affordable in stock' : ''}`
})

const PANELS: Record<SidePanel, { title: string, description: string }> = {
  kit: { title: 'Kit', description: 'What each diver carries, with this mission\'s bans.' },
  codex: { title: 'Armory', description: 'Every item, tier and warbond in the catalog.' },
  warbonds: { title: 'Warbonds', description: 'Declare the warbonds and acquisition items you own — reward offers roll against your own catalog.' },
}
const current = computed(() => (panel.value ? PANELS[panel.value] : null))

// The field opens the Kit for the squad, then puts the stage back when the
// beat ends — unless the diver has since picked a panel of their own.
const autoKit = ref(false)
watch(() => props.fieldKit, (field) => {
  if (field && panel.value === null) {
    panel.value = 'kit'
    autoKit.value = true
  }
  else if (!field && autoKit.value && panel.value === 'kit') {
    panel.value = null
  }
  if (!field) {
    autoKit.value = false
  }
}, { immediate: true })

function toggle(next: SidePanel): void {
  autoKit.value = false
  panel.value = panel.value === next ? null : next
}

// The shop is its own sheet, not a panel: fold the panel slot and toggle its
// flag so the rail highlights the right control. It opens closed or not; closed,
// the tab drops its gold like the shop's sign.
function toggleBargains(): void {
  autoKit.value = false
  panel.value = null
  if (bargainsOpen.value) {
    bargainsOpen.value = false
  }
  else {
    openBargains()
  }
}

// A phone's panel overlays the stage, so a tap anywhere off the dock puts it away.
const root = useTemplateRef<HTMLElement>('root')
onClickOutside(root, () => {
  if (props.sheet && !panelLocked.value) {
    panel.value = null
  }
})
</script>

<template>
  <aside
    ref="root"
    class="dive-side"
    :class="{ sheet, under }"
    aria-label="Dive tools"
    @keydown.esc="panel = null"
  >
    <Transition name="side-panel">
      <section
        v-if="current"
        class="side-panel"
      >
        <header class="side-head">
          <span
            class="side-mark"
            aria-hidden="true"
          />
          <h2 class="side-title">
            {{ current.title }}
          </h2>
          <button
            class="side-hide"
            type="button"
            :aria-label="`Hide ${current.title.toLowerCase()}`"
            @click="panel = null"
          >
            Hide
            <Icon
              :name="sheet || under ? 'lucide:chevron-down' : 'lucide:chevron-right'"
              size="14"
            />
          </button>
        </header>
        <p class="side-desc">
          {{ current.description }}
        </p>
        <div class="side-body">
          <KitPanel
            v-if="panel === 'kit'"
            :state="state"
            :self-id="selfId"
            :preview-pact-ids="previewPactIds"
          />
          <CodexBrowser v-else-if="panel === 'codex'" />
          <WarbondBrowser v-else-if="panel === 'warbonds'" />
        </div>
      </section>
    </Transition>

    <nav
      class="side-rail"
      aria-label="Tools"
    >
      <button
        class="side-tab"
        type="button"
        aria-label="Kit"
        :aria-expanded="panel === 'kit'"
        @click="toggle('kit')"
      >
        <span class="tab-top"><Icon name="lucide:layout-grid" /></span>
        <span class="tab-word">Kit</span>
      </button>
      <button
        class="side-tab"
        type="button"
        aria-label="Armory"
        :aria-expanded="panel === 'codex'"
        @click="toggle('codex')"
      >
        <span class="tab-top"><Icon name="lucide:book-open" /></span>
        <span class="tab-word">Armory</span>
      </button>
      <button
        class="side-tab"
        type="button"
        aria-label="Warbonds"
        :aria-expanded="panel === 'warbonds'"
        @click="toggle('warbonds')"
      >
        <span class="tab-top"><IconWarbond /></span>
        <span class="tab-word">Warbonds</span>
      </button>
      <button
        class="side-tab"
        :class="{ credits: !bargainsClosed }"
        type="button"
        :aria-label="bargainsLabel"
        :title="bargainsClosed ?? bargainsLabel"
        :aria-expanded="bargainsOpen"
        @click="toggleBargains"
      >
        <span
          v-if="lamp !== 'off' && !bargainsClosed"
          class="tab-lamp"
          :class="{ pulse: lamp === 'restocked' }"
          aria-hidden="true"
        />
        <span class="tab-top">
          <IconCredit />
          <b class="tab-credits">{{ credits }}</b>
        </span>
        <span class="tab-word">Bargains</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.dive-side {
  position: relative;
  z-index: 2;
  display: flex;
  flex-shrink: 0;
  min-height: 0;
}

.side-panel {
  display: flex;
  flex-direction: column;
  width: clamp(340px, 32vw, 34rem);
  min-height: 0;
  background: var(--rail);
  border-left: 1px solid var(--line-2);
  box-shadow: -24px 0 60px rgba(0, 0, 0, 0.35);
}
.side-panel-enter-active { animation: panel-in var(--dur-slow) var(--ease-out); }
.side-panel-leave-active { animation: panel-out var(--dur-med) ease-in; }
.side-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px 4px;
}
.side-mark { width: 3px; height: 18px; background: var(--gold); box-shadow: 0 0 10px rgba(255, 214, 66, 0.5); }
.side-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.15rem;
  font-weight: 800;
  font-stretch: 125%;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--gold);
}
.side-hide {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  margin-left: auto;
  padding: 0 10px;
  border: 0;
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--line-3);
  color: var(--khaki);
  font: 700 var(--fs-sm) var(--font-body);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
}
.side-hide:hover { color: var(--text); box-shadow: inset 0 0 0 1px var(--line-5); }
.side-desc { margin: 0; padding: 0 18px 10px; color: var(--muted); font-size: var(--fs-sm); border-bottom: 1px solid var(--line-1); }
.side-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 18px 20px;
}

.side-rail {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 52px;
  overflow-y: auto;
  background: var(--rail);
  border-left: 1px solid var(--line-2);
}
.side-tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 0;
  border: 0;
  border-bottom: 1px solid var(--line-1);
  background: transparent;
  color: var(--khaki);
  font: 700 var(--fs-sm) var(--font-body);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
}
.side-tab :deep(svg) { width: 18px; height: 18px; }
.tab-top { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.tab-word { writing-mode: vertical-rl; }
.side-tab:hover:not(:disabled) { color: var(--gold); background: var(--panel); }
.side-tab[aria-expanded='true'] {
  color: var(--gold);
  background: var(--panel);
  box-shadow: inset -2px 0 0 var(--gold);
}
.side-tab:disabled { opacity: 0.45; cursor: not-allowed; }
.credits { color: var(--gold); }
.tab-credits {
  max-width: 46px;
  overflow: hidden;
  color: var(--text);
  font-size: 12px;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
}
.tab-lamp {
  position: absolute;
  top: 6px;
  right: 8px;
  width: 6px;
  height: 6px;
  background: var(--gold);
  box-shadow: 0 0 8px var(--gold);
}

@keyframes panel-in {
  from { translate: 100% 0; }
}
@keyframes panel-out {
  to { translate: 100% 0; }
}

/* A portrait monitor docks the tools under the stage: the panel takes its own
   share of the height, so the stage keeps the full width. The aside clips the
   panel as it slides in from behind the rail. */
.dive-side.under { flex-direction: column; overflow: hidden; }
.under .side-panel {
  width: auto;
  height: clamp(360px, 42vh, 1080px);
  border-left: 0;
  border-top: 1px solid var(--line-3);
  box-shadow: none;
}
.under .side-head { padding-inline: var(--pad-page); }
.under .side-desc { padding-inline: var(--pad-page); }
.under .side-body { padding-inline: var(--pad-page); }

/* A phone has no right edge to spare: the rail pins above the action bar and
   the panel rises out of it over the stage. The aside makes no stacking
   context of its own, so the panel paints under the rail and the shell's
   action bar (later in the tree) and slides in and out from behind them. */
.dive-side.sheet { display: block; z-index: auto; }
.sheet .side-panel {
  position: absolute;
  inset: auto 0 100%;
  width: auto;
  max-height: 64dvh;
  border-left: 0;
  border-top: 1px solid var(--line-3);
  box-shadow: 0 -18px 40px rgba(0, 0, 0, 0.55);
}
:is(.sheet, .under) .side-panel-enter-active { animation-name: sheet-rise; }
:is(.sheet, .under) .side-panel-leave-active { animation-name: sheet-fall; }
.sheet .side-head { padding: 12px 14px 2px; }
.sheet .side-desc { padding: 0 14px 8px; }
.sheet .side-body { padding: 0 14px 16px; }
:is(.sheet, .under) .side-rail {
  position: relative;
  z-index: 1;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  width: auto;
  overflow: visible;
  border-left: 0;
  border-top: 1px solid var(--line-2);
}
:is(.sheet, .under) .side-tab {
  justify-content: center;
  gap: 3px;
  min-height: 52px;
  padding: 6px 0;
  border-bottom: 0;
  border-left: 1px solid var(--line-1);
  font-size: var(--fs-sm);
  letter-spacing: 0.06em;
}
:is(.sheet, .under) .side-tab:first-child { border-left: 0; }
:is(.sheet, .under) .side-tab[aria-expanded='true'] { box-shadow: inset 0 2px 0 var(--gold); }
:is(.sheet, .under) .tab-top { flex-direction: row; gap: 5px; }
:is(.sheet, .under) .tab-word { writing-mode: horizontal-tb; }
:is(.sheet, .under) .tab-lamp { top: 5px; right: 10px; }

@keyframes sheet-rise {
  from { translate: 0 100%; }
}
@keyframes sheet-fall {
  to { translate: 0 100%; }
}
</style>
