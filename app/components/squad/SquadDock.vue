<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { actingDiverIds, debriefOpen, redemptionOf } from '~~/shared/engine/selectors'
import type { DiveState, DiverState } from '~~/shared/engine/types'
import type { SteamLobbyInfo } from '~~/shared/types/messages'

const props = withDefaults(defineProps<{
  state: DiveState
  selfId: string | null
  online?: string[]
  mode: 'local' | 'room'
  isHost?: boolean
  canControl?: boolean
  canTakeHost?: boolean
  hostName?: string
  takeHostReason?: 'away' | 'offline'
  slotName?: string
  steam?: SteamLobbyInfo | null
  steamPanelOpen?: boolean
  // The phone squad sheet is a modal dialog: a portalled dropdown lands under
  // its overlay and stops taking taps, so host actions render inline instead.
  inlineManage?: boolean
}>(), {
  online: () => [],
  isHost: false,
  canControl: false,
  canTakeHost: false,
  hostName: '',
  takeHostReason: 'offline',
  slotName: '',
  steam: null,
  steamPanelOpen: false,
  inlineManage: false,
})

const emit = defineEmits<{
  transferHost: [diverId: string]
  takeHost: []
  kick: [diverId: string]
  copyInvite: []
  openSteam: []
}>()

const acting = computed(() => new Set(actingDiverIds(props.state)))
// Seats carry what each diver banked for as long as the draft is on screen.
const drafting = computed(() => props.state.phase === 'rewards' && !debriefOpen(props.state))
const roomCode = computed(() => (props.slotName || '').toUpperCase())
const openSeats = computed(() => Math.max(0, 4 - props.state.divers.length))
const host = computed(() => props.state.hostId)
function isSelf(diver: DiverState): boolean {
  return diver.id === props.selfId
}

function statusOf(diver: DiverState): string {
  if (diver.away) {
    return 'Away'
  }
  const hostPrefix = diver.id === host.value ? 'Host · ' : ''
  switch (props.state.phase) {
    case 'lobby': return `${hostPrefix}Starting`
    case 'spin':
    case 'decision':
    case 'strain':
    case 'deal': return diver.id === host.value ? 'Host · calling' : 'Listening'
    case 'pacts': return diver.pactsLocked ? 'Sworn ✓' : 'Swearing'
    case 'diving': {
      const redemption = redemptionOf(diver)
      return redemption.run ? `Redeeming · R${redemption.run.target}` : 'In game'
    }
    case 'rewards':
      if (debriefOpen(props.state)) return diver.id === host.value ? 'Host · debriefing' : 'Ready'
      if (diver.rewardBanned) return 'Banned'
      if (diver.pickedOptionId) return 'Banked ✓'
      return 'Drafting'
    case 'forfeit':
      if (diver.forfeitedItemId) return 'Forfeited'
      return 'Choosing'
    case 'complete': return 'Ready'
    default: return ''
  }
}

const { lit } = useRedeemedLamps()

function lampClass(diver: DiverState): string {
  if (diver.away) return 'dim'
  if (lit.value.includes(diver.id)) return 'gold pulse'
  if (props.state.phase === 'diving' && redemptionOf(diver).run) return 'gold pulse'
  return acting.value.has(diver.id) ? 'gold pulse' : 'teal'
}

function transfer(diverId: string): void {
  emit('transferHost', diverId)
}
function kick(diverId: string): void {
  emit('kick', diverId)
}
</script>

<template>
  <footer
    class="dock"
    :class="{ 'sheet': inlineManage, 'has-take-host': canTakeHost }"
    aria-label="Squad"
  >
    <div
      v-if="canTakeHost"
      class="take-host-bar"
      role="status"
    >
      <span class="take-host-copy">
        <b>{{ upperName(hostName) || 'The host' }} is {{ takeHostReason }}.</b>
        <span>Take the helm so the squad can keep playing — they keep their seat.</span>
      </span>
      <button
        class="link-btn take-host-btn"
        type="button"
        :aria-label="`Take host — ${upperName(hostName) || 'the host'} is ${takeHostReason}`"
        @click="emit('takeHost')"
      >
        <Icon
          name="lucide:crown"
          size="16"
        />
        <span>Take host</span>
      </button>
    </div>

    <div class="squad-side">
      <span class="cap squad-label">Squad</span>

      <div
        v-for="diver in state.divers"
        :key="diver.id"
        class="seat"
        :class="{ self: isSelf(diver), away: diver.away, redeemed: lit.includes(diver.id) }"
      >
        <span
          class="lamp"
          :class="lampClass(diver)"
          aria-hidden="true"
        />
        <span class="seat-copy">
          <b>{{ upperName(diver.name) }}</b>
          <i>{{ statusOf(diver) }}</i>
        </span>
        <SquadBankedTile
          v-if="drafting"
          :state="state"
          :diver="diver"
        />
        <TokenHex
          v-if="!canControl || isSelf(diver) || inlineManage"
          class="seat-hex"
          :count="diver.rewardTokens"
        />
        <span
          v-if="canControl && !isSelf(diver) && inlineManage"
          class="manage-inline"
        >
          <button
            class="manage-item"
            type="button"
            @click="transfer(diver.id)"
          >
            Make host
          </button>
          <button
            class="manage-item danger"
            type="button"
            @click="kick(diver.id)"
          >
            Kick diver
          </button>
        </span>
        <span
          v-else-if="canControl && !isSelf(diver)"
          class="manage-swap"
        >
          <TokenHex
            class="swap-hex"
            :count="diver.rewardTokens"
          />
          <DropdownMenuRoot>
            <DropdownMenuTrigger as-child>
              <button
                class="icon-mini"
                type="button"
                :aria-label="`Manage ${diver.name}`"
              >
                <Icon
                  name="lucide:ellipsis"
                  size="18"
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuPortal>
              <DropdownMenuContent
                class="manage-menu"
                :side-offset="6"
                align="end"
              >
                <DropdownMenuItem
                  class="manage-item"
                  @select="transfer(diver.id)"
                >
                  Make host
                </DropdownMenuItem>
                <DropdownMenuItem
                  class="manage-item danger"
                  @select="kick(diver.id)"
                >
                  Kick diver
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenuRoot>
        </span>
      </div>

      <button
        v-if="openSeats > 0"
        class="open-seat"
        type="button"
        :aria-label="mode === 'room' ? `Copy invite to ${openSeats} open seat${openSeats === 1 ? '' : 's'}` : 'Open seat'"
        @click="emit('copyInvite')"
      >
        + Open seat
      </button>
    </div>

    <div class="link-side">
      <a
        v-if="mode === 'room' && !isHost && steam"
        class="link-btn join-game cut-sm"
        :href="steam.link"
        rel="noopener"
        aria-label="Join Game"
        title="Join Game"
      >
        <Icon name="simple-icons:steam" />
        <span class="link-label">Join Game</span>
        <Icon
          name="lucide:arrow-up-right"
          class="join-arrow"
        />
      </a>
      <button
        v-else-if="mode === 'room' && isHost"
        class="link-btn"
        :class="{ open: steamPanelOpen }"
        type="button"
        aria-label="Steam lobby settings"
        title="Steam lobby"
        :aria-expanded="steamPanelOpen"
        :aria-controls="steamPanelOpen ? 'steam-lobby-bar' : undefined"
        @click="emit('openSteam')"
      >
        <Icon name="simple-icons:steam" />
        <span class="link-label">Steam lobby</span>
      </button>
      <button
        v-if="mode === 'room'"
        class="link-btn invite"
        type="button"
        :aria-label="`Copy invite link for room ${roomCode}`"
        @click="emit('copyInvite')"
      >
        <span class="code">{{ roomCode }}</span>
        <span class="link-label">Invite</span>
        <Icon
          name="lucide:copy"
          size="14"
        />
      </button>
    </div>
  </footer>
</template>

<style scoped>
.dock {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 24px;
  padding: 10px var(--pad-page);
  background: var(--rail);
  box-shadow: inset 0 1px 0 var(--line-1);
  min-width: 0;
}
.squad-side,
.link-side {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.squad-label { margin-right: 4px; }

.take-host-bar {
  flex: 1 1 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 8px 12px;
  background: color-mix(in srgb, var(--gold) 8%, var(--panel));
  box-shadow: inset 0 0 0 1px var(--line-4);
}
.take-host-copy {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  color: var(--khaki);
  font-size: var(--fs-sm);
  line-height: 1.35;
}
.take-host-copy b {
  color: var(--gold);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.link-btn.take-host-btn {
  background: var(--gold);
  color: var(--on-gold);
  box-shadow: none;
  font-weight: 800;
}
.link-btn.take-host-btn:hover {
  background: var(--gold);
  color: var(--on-gold);
  box-shadow: none;
  filter: brightness(1.08);
}

.seat {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  width: 224px;
  padding: 0 6px 0 14px;
  background: var(--panel);
  box-shadow: inset 0 0 0 1px var(--line-2);
  min-width: 0;
}
.seat.self { box-shadow: inset 0 0 0 1px var(--line-4); }
.seat.away { opacity: 0.55; }
.seat.redeemed {
  background: color-mix(in srgb, var(--gold) 20%, var(--panel));
  box-shadow: inset 0 0 0 2px var(--gold), 0 0 18px rgba(255, 214, 66, 0.55);
}
.seat-copy { display: flex; flex-direction: column; gap: 1px; flex: 1; line-height: 1.2; min-width: 0; }
.seat-copy > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.seat-copy b { font-size: 14px; font-weight: 700; color: var(--text); }
.seat-copy i {
  color: var(--muted);
  font-size: var(--fs-sm);
  font-style: normal;
  letter-spacing: 0.06em;
}
.lamp {
  width: 8px;
  height: 8px;
  flex: none;
  background: var(--teal);
}
.lamp.gold { background: var(--gold); box-shadow: 0 0 8px rgba(255, 214, 66, 0.75); }
.lamp.teal { background: var(--teal); }
.lamp.dim { background: var(--line-4); box-shadow: none; }
.pulse { animation: lamp-pulse 1.6s ease-in-out infinite; }
@keyframes lamp-pulse { 50% { opacity: 0.45; } }

.icon-mini {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  background: none;
  color: var(--dim);
  cursor: pointer;
}
.icon-mini:disabled { opacity: 0.3; cursor: not-allowed; }
.icon-mini:hover:not(:disabled) { color: var(--text); }

/* The host's seats show tokens until they are pointed at or focused, then the
   manage button takes the same spot. */
.seat-hex { margin-right: 10px; }
.manage-swap { display: grid; flex: none; place-items: center; }
.manage-swap > * { grid-area: 1 / 1; }
.swap-hex { pointer-events: none; }
.manage-swap .icon-mini { opacity: 0; }
.seat:hover .icon-mini,
.manage-swap .icon-mini:focus-visible,
.manage-swap .icon-mini[data-state='open'] { opacity: 1; }
.seat:hover .swap-hex,
.manage-swap:has(.icon-mini:focus-visible, .icon-mini[data-state='open']) .swap-hex { visibility: hidden; }
@media (hover: none) {
  .manage-swap { display: flex; align-items: center; }
  .manage-swap .icon-mini { opacity: 1; }
  .seat:hover .swap-hex { visibility: visible; }
}

.open-seat {
  min-height: 48px;
  padding: 0 14px;
  border: 0;
  background: repeating-linear-gradient(-45deg, #101209 0 6px, var(--rail) 6px 12px);
  box-shadow: inset 0 0 0 1px var(--line-2);
  color: var(--dim);
  font: 600 10px var(--font-body);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
}
.open-seat:hover { color: var(--khaki); }

.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 13px;
  border: 0;
  background: var(--panel);
  box-shadow: inset 0 0 0 1px var(--line-3);
  color: var(--khaki);
  font: 600 11px var(--font-body);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.link-btn:hover { color: var(--text); box-shadow: inset 0 0 0 1px var(--line-5); }
.link-btn.open { color: var(--text); box-shadow: inset 0 0 0 1px var(--line-5); }
.link-btn.join-game {
  --steam-deep: #171a21;
  background: linear-gradient(180deg, #67c1f5 0%, #417a9b 100%);
  color: var(--steam-deep);
  box-shadow: none;
  transition: filter var(--dur-fast) var(--ease-out);
}
.link-btn.join-game:hover {
  color: var(--steam-deep);
  box-shadow: none;
  filter: brightness(1.08);
}
.link-btn.join-game .join-arrow { width: 14px; height: 14px; }
.link-btn.invite .code { color: var(--text); font-weight: 700; letter-spacing: 0.06em; }
.link-btn svg { width: 16px; height: 16px; }

.manage-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  margin-left: auto;
}
.manage-inline .manage-item {
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  background: var(--panel);
  box-shadow: inset 0 0 0 1px var(--line-3);
  color: var(--khaki);
  font: 700 10px var(--font-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
}
.manage-inline .manage-item.danger { color: var(--red); }
/* Dropdown content is portaled to <body>, outside this component's scope. */
:global(.manage-menu) {
  z-index: 100;
  min-width: 150px;
  padding: 4px;
  background: var(--raised);
  box-shadow: inset 0 0 0 1px var(--line-4), 0 10px 28px rgba(0, 0, 0, 0.6);
}
:global(.manage-menu .manage-item) {
  padding: 9px 11px;
  color: var(--text);
  font-size: 13px;
  cursor: pointer;
  outline: none;
}
:global(.manage-menu .manage-item[data-highlighted]) { background: var(--panel); color: var(--gold); }
:global(.manage-menu .manage-item.danger) { color: var(--red); }

/* One row at any squad size: a second would eat the stage above it. */
.dock:not(.sheet),
.dock:not(.sheet) .squad-side { flex-wrap: nowrap; }
.dock:not(.sheet).has-take-host { flex-wrap: wrap; }
.dock:not(.sheet) .squad-side { flex: 1 1 auto; }
.dock:not(.sheet) .seat { flex: 0 1 224px; }
.dock:not(.sheet) .link-side { flex: none; }
.dock:not(.sheet) .open-seat { flex: none; }
@media (max-width: 1200px) {
  .link-label { display: none; }
  .link-btn { min-width: 44px; justify-content: center; }
}
/* The phone's squad sheet lists seats full width, host actions included. */
.sheet .seat { flex-wrap: wrap; width: 100%; }
.dock.sheet { padding-top: 8px; padding-bottom: 8px; }
@media (prefers-reduced-motion: reduce) {
  .pulse { animation: none; }
}
</style>
