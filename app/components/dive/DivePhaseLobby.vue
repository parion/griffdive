<script setup lang="ts">
import { FRONTS } from '~~/shared/data/fronts'
import { STARTING_KITS, VARIANTS } from '~~/shared/engine/progression'
import { sameTierList } from '~~/shared/engine/tierList'
import type { TierList } from '~~/shared/engine/tierList'
import type { CrusadeMode, CrusadeSettings, CrusadeVariant, DiveState, MajorOrderSelection } from '~~/shared/engine/types'
import type { SteamLobbyInfo } from '~~/shared/types/messages'

// The room's setup screen. It stands alone — no dive header or squad dock,
// since there is no crusade to report on yet — on phone and desktop alike:
// a slim hangar bar, the four bays, the shared crusade setup for the host (a
// stand-by card for everyone else) and one pinned launch bar.
const props = withDefaults(defineProps<{
  state: DiveState
  selfId: string | null
  canControl: boolean
  canTakeHost?: boolean
  takeHostReason?: 'away' | 'offline'
  roomCode: string
  lastError: string | null
  isHost?: boolean
  steam?: SteamLobbyInfo | null
}>(), {
  isHost: false,
  steam: null,
  canTakeHost: false,
  takeHostReason: 'offline',
})

const emit = defineEmits<{
  start: [settings: CrusadeSettings, majorOrder: MajorOrderSelection | null]
  setTierList: [tierList: TierList | null]
  copyInvite: []
  setSteam: [link: string]
  openMenu: []
  transferHost: [playerId: string]
  takeHost: []
  kick: [playerId: string]
  dismissError: []
}>()

const { ownedWarbonds } = useOwnedWarbonds()
const { openWarbonds } = useDrawers()
const { picked: pickedTierList } = useTierLists()

const variant = ref<CrusadeVariant>('medium')
const mode = ref<CrusadeMode>('seaf')
const {
  plan: frontPlan,
  lockedFront,
  choose: chooseFrontPlan,
  pin,
  order,
  status: orderStatus,
  pending: orderPending,
  refresh: refreshOrder,
} = useFrontPlan()

// The host edits the link in the same bar the dive docks, dropped under the
// header beside its button; squadmates get a plain link into the lobby.
const steamBarOpen = ref(false)
watch(() => props.isHost, (isHost) => {
  if (!isHost) {
    steamBarOpen.value = false
  }
})

const launched = ref(false)
let launchTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(launchTimer))

// Unlike the rest of the setup, the tier list syncs before launch: it changes
// what every diver can roll, so the squad reads it while the host decides.
watch([() => pickedTierList.value.list, () => props.canControl], ([list, control]) => {
  if (control && !launched.value && !sameTierList(list, props.state.tierList)) {
    emit('setTierList', list)
  }
}, { immediate: true })

// While the host can still change the list, a Tier Maker tab can find this
// lobby and send the diver back to it.
const route = useRoute()
useLobbyBeacon(() => (props.canControl && !launched.value ? route.path : null))

const hostName = computed(() =>
  upperName(props.state.divers.find(diver => diver.id === props.state.hostId)?.name) ?? 'The host')

const selectedVariant = computed(() => VARIANTS.find(entry => entry.id === variant.value) ?? VARIANTS[0]!)
const startDifficulty = computed(() => STARTING_KITS[variant.value].startDifficulty)
const modeActive = computed(() => startDifficulty.value >= 5)

const settings = computed<CrusadeSettings>(() => ({
  variant: variant.value,
  ...(modeActive.value ? { mode: mode.value } : {}),
  front: frontPlan.value,
}))

const frontSummary = computed(() => {
  if (frontPlan.value === 'majorOrder') {
    return 'Major Order'
  }
  if (frontPlan.value === 'locked') {
    return FRONTS.find(front => front.id === lockedFront.value)?.displayName ?? 'Locked'
  }
  return 'Rolled fronts'
})
const summary = computed(() => [
  `${selectedVariant.value.name} · ${startDifficulty.value}`,
  ...(modeActive.value ? [mode.value === 'penance' ? 'Super Penance' : 'SEAF'] : []),
  frontSummary.value,
].join(' · '))

interface Bay {
  id: string | null
  index: number
  label: string
  seated: boolean
  name: string
  initial: string
  host: boolean
  you: boolean
  away: boolean
  warbonds: number
}

const bays = computed<Bay[]>(() => Array.from({ length: 4 }, (_, i) => {
  const diver = props.state.divers[i]
  return {
    id: diver?.id ?? null,
    index: i,
    label: `Bay 0${i + 1}`,
    seated: Boolean(diver),
    name: diver?.name ?? '',
    initial: (diver?.name.trim()[0] ?? '?').toUpperCase(),
    host: diver?.id === props.state.hostId,
    you: Boolean(diver) && diver?.id === props.selfId,
    away: diver?.away ?? false,
    warbonds: diver?.warbondCodes.length ?? 0,
  }
}))

function bayLabel(bay: Bay): string {
  if (!bay.seated) {
    return `${bay.label} open — copy the invite link`
  }
  const role = bay.host ? ', host' : ''
  const away = bay.away ? ', away' : ''
  if (bay.you) {
    return `${bay.label}, you${role}${away} — warbonds, ${bay.warbonds} declared`
  }
  const label = `${bay.label}, ${bay.name}${role}${away}, ${bay.warbonds} warbonds`
  return props.canControl ? `${label} — manage` : label
}

// The host manages a squadmate from their bay: hand over the host role or
// clear the seat before launch.
const managing = ref<Bay | null>(null)
const manageOpen = computed({
  get: () => managing.value !== null,
  set: (open: boolean) => {
    if (!open) {
      managing.value = null
    }
  },
})

function manage(action: 'transferHost' | 'kick'): void {
  const id = managing.value?.id
  managing.value = null
  if (!id) {
    return
  }
  if (action === 'kick') {
    nextTick(() => emit('kick', id))
  }
  else {
    emit('transferHost', id)
  }
}

function interactive(bay: Bay): boolean {
  return !bay.seated || bay.you || props.canControl
}

function pressBay(bay: Bay): void {
  if (!bay.seated) {
    emit('copyInvite')
  }
  else if (bay.you) {
    openWarbonds()
  }
  else if (props.canControl) {
    managing.value = bay
  }
}

const reduced = import.meta.client
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function launch(): void {
  if (!props.canControl || launched.value) {
    return
  }
  launched.value = true
  const launchSettings = settings.value
  const majorOrder = pin.value
  launchTimer = setTimeout(() => emit('start', launchSettings, majorOrder), reduced ? 0 : 650)
}
</script>

<template>
  <div
    class="hangar"
    :class="{ launched }"
  >
    <div class="top">
      <header class="bar">
        <NuxtLink
          to="/"
          class="bar-back"
          aria-label="Back to the Bridge"
        >
          <Icon
            name="lucide:chevron-left"
            size="18"
          />
        </NuxtLink>
        <div class="bar-id">
          <span class="lbl">Destroyer hangar</span>
          <h1 class="disp bar-title">
            Hellpod Bays
          </h1>
        </div>
        <button
          v-if="isHost"
          class="bar-steam"
          :class="{ open: steamBarOpen }"
          type="button"
          aria-label="Steam link settings"
          title="Steam lobby"
          :aria-expanded="steamBarOpen"
          :aria-controls="steamBarOpen ? 'steam-lobby-bar' : undefined"
          @click="steamBarOpen = !steamBarOpen"
        >
          <Icon name="simple-icons:steam" />
          <span class="bar-steam-label">Steam link</span>
        </button>
        <a
          v-else-if="steam"
          class="bar-steam join cut-sm"
          :href="steam.link"
          rel="noopener"
          aria-label="Join Game"
          title="Join Game"
        >
          <Icon name="simple-icons:steam" />
          <span class="bar-steam-label">Join Game</span>
          <Icon
            name="lucide:arrow-up-right"
            class="bar-steam-arrow"
          />
        </a>
        <button
          class="bar-room"
          type="button"
          :aria-label="`Copy invite link, room ${roomCode}`"
          @click="emit('copyInvite')"
        >
          <span class="bar-room-code">{{ roomCode }}</span>
          <Icon
            name="lucide:copy"
            aria-hidden="true"
          />
        </button>
        <button
          class="bar-icon"
          type="button"
          aria-label="Session menu"
          aria-haspopup="dialog"
          @click="emit('openMenu')"
        >
          <Icon
            name="lucide:ellipsis"
            size="20"
          />
        </button>
      </header>
      <Transition name="steam-bar">
        <SteamLobbyBar
          v-if="steamBarOpen && isHost"
          :steam="steam"
          @set-steam="emit('setSteam', $event)"
          @close="steamBarOpen = false"
        />
      </Transition>
    </div>

    <main
      id="main-content"
      class="body grid-bg"
      tabindex="-1"
    >
      <div class="inner">
        <AppBanner
          v-if="lastError"
          tone="error"
        >
          {{ lastError }}
          <template #actions>
            <button
              class="btn tiny ghost"
              type="button"
              @click="emit('dismissError')"
            >
              Dismiss
            </button>
          </template>
        </AppBanner>

        <section
          class="bays"
          aria-label="Squad"
        >
          <component
            :is="interactive(bay) ? 'button' : 'article'"
            v-for="bay in bays"
            :key="bay.index"
            class="bay"
            :class="{ seated: bay.seated, open: !bay.seated, you: bay.you, away: bay.away }"
            :type="interactive(bay) ? 'button' : undefined"
            :aria-label="bayLabel(bay)"
            @click="pressBay(bay)"
          >
            <span
              class="well"
              aria-hidden="true"
            >
              <span class="well-lamp" />
              <i class="clamp l" />
              <i class="clamp r" />
              <span
                class="pod"
                :style="{ animationDelay: `${bay.index * 110}ms` }"
              >
                <svg
                  v-if="bay.seated"
                  viewBox="0 0 84 126"
                >
                  <path
                    class="pod-fin"
                    d="M12 40 L4 50 V80 L12 88 Z M72 40 L80 50 V80 L72 88 Z"
                  />
                  <path
                    class="pod-hull"
                    d="M22 6 H62 L72 20 V88 L42 122 L12 88 V20 Z"
                  />
                  <path
                    class="pod-seam"
                    d="M12 66 H72 M42 66 V118"
                  />
                  <rect
                    class="pod-window"
                    x="22.5"
                    y="18.5"
                    width="39"
                    height="39"
                  />
                </svg>
                <svg
                  v-else
                  viewBox="0 0 84 126"
                >
                  <path
                    class="pod-ghost"
                    d="M22 6 H62 L72 20 V88 L42 122 L12 88 V20 Z"
                  />
                  <rect
                    class="pod-ghost"
                    x="22.5"
                    y="18.5"
                    width="39"
                    height="39"
                  />
                  <path
                    class="pod-plus"
                    d="M42 30 V46 M34 38 H50"
                  />
                </svg>
                <span
                  v-if="bay.seated"
                  class="pod-face disp"
                >{{ bay.initial }}</span>
              </span>
              <span class="streak" />
            </span>
            <span
              class="doors hazard-soft"
              aria-hidden="true"
            />
            <span
              class="tag"
              aria-hidden="true"
            >
              <span class="tag-bay">{{ bay.label }}</span>
              <span class="tag-name">{{ bay.seated ? bay.name : 'Open bay' }}</span>
              <span
                v-if="bay.seated"
                class="tag-meta"
              >
                <span
                  v-if="bay.away"
                  class="tag-away"
                >Away</span>
                <span
                  v-if="bay.host"
                  class="tag-host"
                >Host</span>
                <span :class="{ 'tag-wb': bay.you }">
                  <IconWarbond class="tag-wb-icon" />{{ bay.warbonds }}
                </span>
              </span>
              <span
                v-else
                class="tag-meta"
              >Invite</span>
            </span>
          </component>
        </section>

        <CrusadeSetup
          v-if="canControl"
          v-model:variant="variant"
          v-model:mode="mode"
          v-model:locked-front="lockedFront"
          :front-plan="frontPlan"
          :order="order"
          :order-status="orderStatus"
          :order-pending="orderPending"
          :disabled="launched"
          :show-risk="false"
          @update:front-plan="chooseFrontPlan"
          @refresh-order="refreshOrder"
        />

        <section
          v-else
          class="standby cut"
          aria-labelledby="standby-h"
        >
          <span class="lbl">Stand by</span>
          <h2
            id="standby-h"
            class="disp standby-title"
          >
            {{ hostName }} is setting up the run
          </h2>
          <p class="standby-copy">
            The host picks where the squad fights and where it starts, then launches everyone together.
            Rewards only come from warbonds you own, so set yours before launch.
          </p>
          <div
            v-if="canTakeHost"
            class="standby-take"
          >
            <p>
              <b>{{ hostName }} is {{ takeHostReason }}.</b>
              Take the helm to set up and launch the run — they keep their seat.
            </p>
            <button
              class="btn primary cut-sm"
              type="button"
              @click="emit('takeHost')"
            >
              Take host
            </button>
          </div>
          <p class="standby-tiers">
            <span class="lbl">Tier list</span>
            <TierListTag
              :list="state.tierList"
              show-default
            />
          </p>
          <button
            class="btn ghost cut-sm standby-cta"
            type="button"
            @click="openWarbonds()"
          >
            <IconWarbond aria-hidden="true" />
            Your warbonds · {{ ownedWarbonds.length }}
          </button>
        </section>
      </div>
    </main>

    <footer
      class="launch"
      aria-label="Launch"
    >
      <span
        class="launch-notch"
        aria-hidden="true"
      />
      <RiskSetup
        v-if="canControl"
        class="launch-risk"
        :settings="settings"
        compact
      />
      <div
        v-else
        class="launch-sum"
      >
        <span class="lbl">Waiting on the host</span>
        <span class="launch-line">{{ hostName }} launches the crusade</span>
      </div>
      <AppHoldButton
        v-if="canControl"
        class="launch-btn"
        :class="{ 'cta-sweep': !launched }"
        label="Launch crusade"
        :hint="launched ? 'DROPPING' : 'HOLD TO LAUNCH'"
        tone="gold"
        :disabled="launched"
        :aria-label="`Launch crusade: ${summary}. Press and hold.`"
        @confirm="launch"
      />
    </footer>

    <AppDialog
      v-model:open="manageOpen"
      :title="managing ? `${managing.label} · ${managing.name}` : 'Manage diver'"
      description="Hand over the host role or clear the seat before launch."
      size="sm"
    >
      <div class="manage">
        <button
          class="btn cut-sm"
          type="button"
          @click="manage('transferHost')"
        >
          Make host
        </button>
        <button
          class="btn danger cut-sm"
          type="button"
          @click="manage('kick')"
        >
          Kick diver
        </button>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.hangar {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  background: var(--ground);
  container: hangar / inline-size;
}

/* Hangar bar -------------------------------------------------------------- */
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px var(--pad-page);
  border-bottom: 1px solid var(--line-2);
  background: var(--rail);
}
.bar-steam,
.bar-back,
.bar-icon,
.bar-room {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  height: 44px;
  padding: 0 10px;
  border: 1px solid var(--line-3);
  background: var(--ground);
  color: var(--khaki);
  font: inherit;
  cursor: pointer;
  transition: border-color var(--dur-fast), color var(--dur-fast);
}
.bar-steam:hover,
.bar-back:hover,
.bar-icon:hover,
.bar-room:hover { border-color: var(--gold); color: var(--gold); }
.bar-steam svg,
.bar-icon svg,
.bar-room svg { width: 18px; height: 18px; }
.bar-id { display: grid; gap: 2px; min-width: 0; margin-right: auto; padding-left: 4px; }
.bar-id .lbl { white-space: nowrap; }
.bar-title {
  margin: 0;
  overflow: hidden;
  font-size: clamp(0.95rem, 3.4cqi, 1.6rem);
  line-height: 1.1;
  color: var(--text);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bar-room-code { font-size: 0.9rem; font-weight: 700; letter-spacing: 0.2em; color: var(--text); }

.bar-steam { padding: 0 12px; text-decoration: none; }
.bar-steam-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  line-height: 1.2;
  text-transform: uppercase;
}
.bar-steam.open { border-color: var(--gold); color: var(--gold); }
/* The squad dock's Join Game, at header height. */
.bar-steam.join {
  --steam-deep: #171a21;
  gap: 8px;
  border: 0;
  background: linear-gradient(180deg, #67c1f5 0%, #417a9b 100%);
  color: var(--steam-deep);
  transition: filter var(--dur-fast) var(--ease-out);
}
.bar-steam.join:hover { color: var(--steam-deep); filter: brightness(1.08); }
.bar-steam .bar-steam-arrow { width: 14px; height: 14px; }

/* The Steam bar hangs off the header, so its seam and notch face down. */
.top { min-width: 0; }
.top :deep(.steam-bar) { border-top: 0; border-bottom: 1px solid var(--line-2); }
.top :deep(.steam-bar)::before { top: auto; bottom: -1px; }
.steam-bar-enter-active,
.steam-bar-leave-active {
  transition: transform var(--dur-fast) var(--ease-out), opacity var(--dur-fast) var(--ease-out);
}
.steam-bar-enter-from,
.steam-bar-leave-to { transform: translateY(-8px); opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .steam-bar-enter-active,
  .steam-bar-leave-active { transition: none; }
}

/* Body -------------------------------------------------------------------- */
.body {
  display: flex;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  background-size: 44px 44px;
}
.inner {
  width: 100%;
  max-width: 1120px;
  margin: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 20px;
  padding: clamp(14px, 2.4vh, 28px) var(--pad-page) 24px;
  min-width: 0;
}
/* A portrait monitor: the setup starts at the top and grows into the height,
   instead of floating as a small block in the middle. Keep the query in step
   with usePhoneShell's. */
@media (min-width: 1200px) and (min-height: 1700px) and (max-aspect-ratio: 4/5) {
  .inner { zoom: 1.28; margin-top: 0; padding-top: 40px; }
  .bay .well { height: 220px; }
}
/* Bays: four lit wells, a pod standing in each ------------------------- */
.bays { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(6px, 1.4cqi, 14px); }
.bay {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line-2);
  background: var(--panel);
  color: inherit;
  font: inherit;
  text-align: left;
}
button.bay { cursor: pointer; transition: border-color var(--dur-fast); }
button.bay:hover { border-color: var(--gold); }
.bay.you { border-color: var(--line-5); }
.bay.away { border-color: var(--line-3); }
.bay.away .tag-name,
.bay.away .pod-face { opacity: 0.55; }
.bay.open { border-style: dashed; border-color: var(--line-4); background: transparent; }

.well {
  position: relative;
  height: clamp(118px, 19vh, 176px);
  overflow: hidden;
  background:
    radial-gradient(70% 60% at 50% 0%, rgba(84, 230, 205, 0.08), transparent 70%),
    var(--ground);
}
.bay.you .well { background: radial-gradient(70% 60% at 50% 0%, rgba(255, 214, 66, 0.12), transparent 70%), var(--ground); }
.bay.open .well { background: none; }
.well-lamp {
  position: absolute;
  left: 50%;
  top: 0;
  width: 28%;
  height: 3px;
  transform: translateX(-50%);
  background: var(--teal);
  box-shadow: 0 0 12px var(--teal);
}
.bay.you .well-lamp { background: var(--gold); box-shadow: 0 0 12px var(--gold); }
.bay.open .well-lamp { background: var(--line-4); box-shadow: none; }
.clamp { position: absolute; top: 42%; width: 10%; height: 5px; background: var(--line-4); }
.clamp.l { left: 6%; }
.clamp.r { right: 6%; }
.bay.open .clamp { background: var(--line-2); }

.pod {
  position: absolute;
  left: 50%;
  bottom: 6px;
  height: 82%;
  aspect-ratio: 84 / 126;
  translate: -50% 0;
}
.pod svg { display: block; width: 100%; height: 100%; overflow: visible; }
.pod-fin,
.pod-hull { fill: var(--raised); stroke: var(--dim); stroke-width: 1.5; }
.pod-seam { fill: none; stroke: var(--line-3); stroke-width: 1; }
.pod-window { fill: var(--ground); stroke: var(--line-3); }
.bay.you .pod-fin,
.bay.you .pod-hull { stroke: var(--gold); }
.pod-ghost { fill: none; stroke: var(--line-5); stroke-width: 1.5; stroke-dasharray: 5 4; }
.pod-plus { stroke: var(--muted); stroke-width: 2; }
button.bay.open:hover .pod-ghost { stroke: var(--gold); }
button.bay.open:hover .pod-plus { stroke: var(--gold); }
.pod-face {
  position: absolute;
  left: 26.8%;
  top: 14.7%;
  width: 46.4%;
  height: 31%;
  display: grid;
  place-items: center;
  container-type: inline-size;
  font-size: clamp(0.8rem, 55cqi, 1.3rem);
  background: var(--line-2);
  color: var(--text);
}
.bay.you .pod-face { background: var(--gold); color: var(--on-gold); }
.streak {
  position: absolute;
  left: 50%;
  top: 0;
  width: 2px;
  height: 100%;
  margin-left: -1px;
  background: linear-gradient(180deg, transparent, var(--gold));
  opacity: 0;
}

.doors { height: 8px; flex-shrink: 0; background-color: var(--raised); }
.bay.open .doors { opacity: 0.4; }

.tag { display: grid; gap: 3px; min-width: 0; padding: 8px 10px 10px; }
.tag-bay { font-size: 9px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); }
.tag-name {
  overflow: hidden;
  font-size: 0.92rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bay.open .tag-name { color: var(--khaki); font-size: 0.78rem; letter-spacing: 0.08em; text-transform: uppercase; }
button.bay.open:hover .tag-name { color: var(--gold); }
.tag-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 10px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.tag-meta > span { display: inline-flex; align-items: center; gap: 4px; }
.tag-host { color: var(--gold); }
.tag-away { color: var(--orange); }
.tag-wb { color: var(--gold); }
.tag-wb-icon { width: 12px; height: 12px; }

.launched .bay.seated .pod { animation: podDrop 0.6s cubic-bezier(0.5, 0, 0.85, 0.25) both; }
.launched .bay.seated .streak { animation: streak 0.6s ease-out both; }

/* Manage ------------------------------------------------------------------ */
.manage { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.manage .btn { min-height: 48px; }

/* Stand by ---------------------------------------------------------------- */
.standby {
  display: grid;
  justify-items: start;
  gap: 10px;
  padding: clamp(16px, 3vw, 28px);
  border: 1px solid var(--line-3);
  background: var(--panel);
}
.standby-title { margin: 0; font-size: clamp(1.2rem, 4cqi, 1.9rem); color: var(--text); }
.standby-copy { margin: 0; max-width: 56ch; color: var(--khaki); line-height: 1.45; }
.standby-take {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  margin-top: 2px;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--gold) 8%, var(--panel));
  box-shadow: inset 0 0 0 1px var(--line-4);
}
.standby-take p {
  flex: 1 1 220px;
  margin: 0;
  color: var(--khaki);
  font-size: var(--fs-sm);
  line-height: 1.4;
}
.standby-take b { color: var(--gold); }
.standby-tiers { display: flex; align-items: center; gap: 10px; margin: 0; min-width: 0; }
.standby-cta { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; }
.standby-cta svg { width: 18px; height: 18px; }

/* Launch ------------------------------------------------------------------ */
.launch {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px var(--pad-page) calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line-2);
  background: var(--rail);
}
.launch-notch { position: absolute; left: 0; top: -1px; width: 64px; height: 3px; background: var(--gold); }
.launch-sum { display: grid; gap: 4px; min-width: 0; margin-right: auto; }
.launch-risk { flex: 1 1 auto; min-width: 0; margin-right: auto; }
.launch-line {
  overflow: hidden;
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--text);
}
.launch-btn { flex-shrink: 0; width: min(24rem, 42cqi); min-height: 60px; }

@container hangar (max-width: 720px) {
  .well { height: clamp(100px, 15vh, 132px); }
  .launch { flex-direction: column; align-items: stretch; gap: 10px; }
  .launch-btn { width: 100%; min-height: 56px; }
  .launch-risk { margin-right: 0; }
  .launch-line { font-size: 0.8rem; }
}
@container hangar (max-width: 420px) {
  .bar { gap: 6px; padding-inline: 10px; }
  .bar-id .lbl { display: none; }
  .bar-title { line-height: 1.05; white-space: normal; }
  .bar-room { padding: 0 8px; }
  .bar-room-code { font-size: 0.78rem; letter-spacing: 0.12em; }
  .bar-room svg { display: none; }
  /* The words stay, under the mark, so the title keeps its room. */
  .bar-steam { flex-direction: column; gap: 1px; padding: 0 4px; }
  .bar-steam-label { width: min-content; font-size: 8px; letter-spacing: 0.08em; line-height: 1.05; text-align: center; }
  .bar-steam svg { width: 14px; height: 14px; }
  .bar-steam .bar-steam-arrow { display: none; }
  .bar-title { font-size: clamp(0.8rem, 3.8cqi, 0.95rem); }
  .tag { padding: 6px 6px 8px; }
  .tag-bay { display: none; }
  .tag-name { font-size: 0.74rem; }
  .bay.open .tag-name { font-size: 0.66rem; }
  .tag-meta { font-size: 9px; letter-spacing: 0.08em; }
}
</style>
