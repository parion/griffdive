<script setup lang="ts">
import { useIntervalFn, useMediaQuery } from '@vueuse/core'
import type { HeroTranscript } from '~~/shared/engine/hero'
import { createSaveDoc } from '~~/shared/engine/saves'
import { maxStarsFor } from '~~/shared/engine/config'
import { debriefOpen, diverOptions, majorOrderFronts, operationCleared, promotionPending, squadInventories, redemptionOf } from '~~/shared/engine/selectors'
import { VARIANTS } from '~~/shared/engine/progression'
import { deriveFront, deriveMisfortune, deriveStrain } from '~~/shared/engine/wheel'
import type { CrusadeSettings, DiveState, DiverState, EngineAction, MajorOrderSelection, MissionReport } from '~~/shared/engine/types'
import { rememberDiverName, storeSeat } from '~/composables/useGameSocket'

const route = useRoute()
const slotId = computed(() => String(route.params.id))
const session = useDiveSession(slotId.value)
const saves = useSaves()
const { push: pushToast } = useToasts()
const { ownedWarbonds, specialItemIds: ownedSpecialItems, setOwned } = useOwnedWarbonds()
const { openWarbonds, warbondsOpen } = useDrawers()
const { hasSeenWarbondIntro, markWarbondIntroSeen } = useWarbondIntro()
const { hasSeenDiveIntro, markDiveIntroSeen } = useDiveIntro()
const { markJoinBriefingSeen } = useJoinBriefing()
const { isPhone, isPortrait } = usePhoneShell()
const spaciousDesktop = useMediaQuery('(min-width: 1200px) and (min-height: 800px)')

const {
  state,
  self,
  selfId,
  phase,
  canControl,
  kicked,
  opLength,
  phaseKey,
  diverName,
  setNameDraft,
  commitName,
} = useDiveView(session)

useActiveTierList(() => state.value?.tierList)

const dispatch = (action: EngineAction) => session.dispatch(action)

const { debugAllowed, debugOpen } = useDebugConsole()
useDebugHandle(session, dispatch)

// A removed diver's hello is refused, so no snapshot arrives: the server's
// refusal message is the whole screen.
const removed = computed(() =>
  session.mode === 'room' && session.lastError.value?.code === 'kicked')

const forget = useForgetDive()
const forgetting = ref<string | null>(null)
function confirmForget(code: string): void {
  forgetting.value = null
  forget(code)
  navigateTo('/')
}

// The SEAF pack lands in the Starting Kit's "?" boxes in a modal over the wheel.
const kitReveal = useKitReveal(state, self, session.awaitingJoin, session.mode === 'local')

// The old Valor readout is gone; the odds strip inside each phase carries the
// same information without a numeric total.
const variantName = computed(() =>
  VARIANTS.find(variant => variant.id === state.value?.settings?.variant)?.name ?? 'Crusade')
const crusadeLabel = computed(() => `${diverName(selfId.value)} · ${variantName.value}`)

// While a diver is still picking pacts the phase reports its live selection
// upward, so the Kit can ghost-grey the items those unsworn pacts would ban.
const pactPreview = ref<string[]>([])
const pactPreviewIds = computed(() =>
  state.value?.phase === 'pacts' && !self.value?.pactsLocked ? pactPreview.value : [])

// Spacious desktops open the Kit for the field beat; compact desktop viewports
// leave the stage focused.
const fieldKit = computed(() => phase.value === 'diving' && (spaciousDesktop.value || isPortrait.value))

// Extraction opens the debrief for the whole squad; the host's DEAL_REWARDS
// closes it and opens the draft. The draft settles in place and carries on to
// the next mission, except when the operation is cleared: that gets a screen.
// All derived from synced state, so every diver sees the same beat.
const debriefing = computed(() => Boolean(state.value && debriefOpen(state.value)))
const climbing = computed(() => Boolean(state.value && operationCleared(state.value)))

// The current host is away or has no live socket, and this browser is a
// present seated squadmate: offer the explicit Take host control. A host who
// is online but idle is still present, so this is not an AFK takeover.
const hostDiver = computed(() =>
  state.value?.divers.find(diver => diver.id === state.value?.hostId) ?? null)
const hostName = computed(() => hostDiver.value?.name || 'The host')
const takeHostReason = computed<'away' | 'offline'>(() =>
  hostDiver.value?.away ? 'away' : 'offline')
const canTakeHost = computed(() => {
  if (session.mode !== 'room' || session.status.value !== 'connected') {
    return false
  }
  const current = state.value
  const me = self.value
  const id = selfId.value
  if (!current || !id || !me || me.away || current.phase === 'complete') {
    return false
  }
  if (current.hostId === id) {
    return false
  }
  const host = current.divers.find(diver => diver.id === current.hostId)
  return !host || host.away || !session.online.value.includes(host.id)
})

// A new beat starts at its top. Without this the stage keeps the scroll the
// last beat left behind — banking from the bottom of the draft would open the
// next screen halfway down. Narrow desktops scroll the window instead.
watch([phaseKey, debriefing, climbing], () => {
  if (!import.meta.client) {
    return
  }
  document.getElementById('main-content')?.scrollTo({ top: 0 })
  window.scrollTo({ top: 0 })
})

const sessionMenuOpen = ref(false)
const steamOpen = ref(false)
const steamBarOpen = ref(false)
const steamBox = useTemplateRef('steamBox')
const kickTargetId = ref<string | null>(null)
const kickTarget = computed(() =>
  state.value?.divers.find(diver => diver.id === kickTargetId.value) ?? null)

// Warbonds are what each diver actually owns — declared per diver, any phase,
// and driven by the global Warbonds drawer. A local save seeds the working list
// from its own draft; a room join pushes the browser's declared list to the
// server instead of clobbering it with the seated default.
const warbondsInitialized = ref(false)

function sameDeclaration(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every(entry => b.includes(entry))
}

watch([self, selfId], ([diver, id]) => {
  if (!diver || !id || warbondsInitialized.value) {
    return
  }
  warbondsInitialized.value = true
  if (session.mode === 'local') {
    setOwned([...diver.warbondCodes], [...(diver.specialItemIds ?? [])])
    return
  }
  const local = [...ownedWarbonds.value]
  const localSpecial = [...ownedSpecialItems.value]
  const same = sameDeclaration(local, diver.warbondCodes)
    && sameDeclaration(localSpecial, diver.specialItemIds ?? [])
  if (!same) {
    dispatch({
      type: 'SET_WARBONDS',
      playerId: id,
      warbondCodes: local,
      specialItemIds: localSpecial,
    })
  }
})

watch([ownedWarbonds, ownedSpecialItems], ([codes, special]) => {
  if (!warbondsInitialized.value || !selfId.value) {
    return
  }
  const current = self.value?.warbondCodes ?? []
  const currentSpecial = self.value?.specialItemIds ?? []
  if (!sameDeclaration(current, codes) || !sameDeclaration(currentSpecial, special)) {
    dispatch({
      type: 'SET_WARBONDS',
      playerId: selfId.value,
      warbondCodes: [...codes],
      specialItemIds: [...special],
    })
  }
})

// The host tutorial teaches the host's controls, so it is a host's alone: a fresh
// browser gets it as a full page the moment it is first seated as host (right
// with no gate before it), and its Warbonds button declares ownership, so closing
// it lands straight on the dive. Squadmates read the join briefing instead, before they
// are seated, and the Tutorial control replays that for them.
const briefingOpen = ref(false)
const joinReviewOpen = ref(false)
const hostReviewOpen = ref(false)

// Only the dive's founding diver gets it unasked: a squadmate the crown later
// migrates to (the host stepped away) is mid-dive, and reaches it from the
// Tutorial control.
watch(self, (diver, previous) => {
  if (!diver || previous || briefingOpen.value || hasSeenDiveIntro.value || !session.selfIsHost.value) {
    return
  }
  if (state.value?.divers[0]?.id === diver.id) {
    briefingOpen.value = true
  }
}, { immediate: true })

function openWarbondsIntro(): void {
  if (!hasSeenWarbondIntro.value && !briefingOpen.value) {
    markWarbondIntroSeen()
    openWarbonds()
  }
}

// A dive start whose briefing was already seen still gets the one-shot
// Warbonds prompt (a browser from before the briefing, or a later crusade).
watch(self, (diver) => {
  if (!diver || briefingOpen.value || !hasSeenDiveIntro.value) {
    return
  }
  openWarbondsIntro()
}, { immediate: true })

function closeBriefing(name: string): void {
  briefingOpen.value = false
  hostReviewOpen.value = false
  markDiveIntroSeen()
  markWarbondIntroSeen()
  if (name && name !== self.value?.name) {
    setNameDraft(name)
    commitName()
  }
}

// The host's callsign is live before launch: a squadmate joining mid-setup sees
// who is leading, and a reload keeps the name rather than falling back to DIVER.
function fileHostName(name: string): void {
  if (!name || name === self.value?.name) {
    return
  }
  setNameDraft(name)
  commitName()
}

function openBriefing(): void {
  if (session.selfIsHost.value) {
    hostReviewOpen.value = true
  }
  else {
    joinReviewOpen.value = true
  }
}

// Before seating, the room is read once to tell the two first visits apart: an
// empty room is the host's own fresh dive (straight to the host tutorial),
// one that already holds a squad is a join by link (the join briefing). The
// briefing keeps the read fresh so its roster tracks the squad while it reads.
const joinPreview = ref<DiveState | null>(null)
const joinRole = ref<'probing' | 'host' | 'joiner'>('probing')

async function probeRoom(): Promise<void> {
  try {
    const res = await $fetch<{ state: DiveState }>(`/api/rooms/${slotId.value}`)
    joinPreview.value = res.state
    if (joinRole.value === 'probing') {
      joinRole.value = res.state.divers.length > 0 ? 'joiner' : 'host'
    }
  }
  catch {
    if (joinRole.value === 'probing') {
      joinRole.value = 'host'
    }
  }
}

const { pause: stopProbing, resume: startProbing } = useIntervalFn(probeRoom, 10_000, { immediate: false })

watch(() => session.awaitingJoin.value, (held) => {
  if (!held) {
    stopProbing()
    return
  }
  probeRoom()
  startProbing()
}, { immediate: true })

// A host seats straight away; the host tutorial's registry takes their callsign.
watch(joinRole, (role) => {
  if (role === 'host' && session.awaitingJoin.value) {
    session.connect()
  }
})

// Hostship moves under the squad's feet (disconnect migration) with no other
// signal — announce the crown's arrival and departure.
watch(
  () => state.value?.hostId ?? null,
  (hostId, previous) => {
    if (!hostId || !previous || hostId === previous) {
      return
    }
    if (hostId === selfId.value) {
      pushToast('You are now host.')
    }
    else if (previous === selfId.value) {
      pushToast(`Host moved to ${diverName(hostId)}.`)
    }
  },
)

// A Redemption is only useful if whoever holds the reinforce hears about it:
// light every seat it calls back (whoever cleared it, and squadmates with a run
// open), and announce it.
const { light } = useRedeemedLamps()
watch(
  () => (state.value?.divers ?? []).map((diver) => {
    const { earned, run } = redemptionOf(diver)
    return { id: diver.id, earned, running: !!run }
  }),
  (now, before) => {
    const previous = new Map((before ?? []).map(entry => [entry.id, entry]))
    const winners = now.filter(entry => entry.earned > (previous.get(entry.id)?.earned ?? entry.earned))
    if (!winners.length) {
      return
    }
    const joined = now.filter(entry => !entry.running && previous.get(entry.id)?.running && !winners.includes(entry))
    const back = [...winners, ...joined].map(entry => entry.id)
    back.forEach(light)
    if (joined.some(entry => entry.id === selfId.value)) {
      pushToast(`${diverName(winners[0]!.id)} cleared it: you're redeemed.`)
    }
    else if (!winners.some(entry => entry.id === selfId.value)) {
      pushToast(`Reinforce authorized: call ${back.map(diverName).join(' and ')} in.`)
    }
  },
)

// The Steam editor is the host's dock, so the crown moving away closes it.
watch(() => session.selfIsHost.value, (isHost) => {
  if (!isHost) {
    steamBarOpen.value = false
  }
})

// A dropped socket silently pauses sync and re-seats host — say so, but only
// once per outage so auto-reconnect churn doesn't spam the stack. A server
// restart has its own standing banner instead of the alarm.
let wasConnected = false
let reportedLost = false
let rodeOutRestart = false
watch(
  () => session.status.value,
  (status) => {
    if (status === 'connected') {
      if (rodeOutRestart) {
        pushToast('Back online — your dive picked up right where it left off.')
      }
      else if (reportedLost) {
        pushToast('Reconnected.')
      }
      wasConnected = true
      reportedLost = false
      rodeOutRestart = false
    }
    else if (status === 'disconnected' && wasConnected && session.restarting.value) {
      rodeOutRestart = true
    }
    else if (status === 'disconnected' && wasConnected && !reportedLost) {
      pushToast('Connection lost — reconnecting…', 'warn')
      reportedLost = true
    }
  },
)
const restartBanner = computed(() =>
  session.restarting.value && session.status.value !== 'connected' && !session.connectionFailed.value)

function spin(): void {
  dispatch({ type: 'SPIN_WHEEL', seed: session.newSeed() })
}

function reroll(wheel: 'misfortune' | 'front' | 'strain'): void {
  const current = state.value
  if (!current?.wheel) {
    return
  }
  // Spins are seeds, but a reroll must actually move: draw fresh seeds until
  // the derived result differs from the one being replaced (the reducer refuses
  // a same-result seed too, so a hostile client can't fake it).
  let seed = session.newSeed()
  for (let attempt = 0; attempt < 32; attempt++) {
    const same = wheel === 'misfortune'
      ? deriveMisfortune(seed, squadInventories(current)).id === current.wheel.misfortuneId
      : wheel === 'front'
        ? deriveFront(seed, majorOrderFronts(current)) === current.frontId
        : deriveStrain(seed, current.difficulty, current.frontId!)?.id === current.strainId
    if (!same) {
      break
    }
    seed = session.newSeed()
  }
  dispatch({ type: 'REROLL_WHEEL', wheel, seed })
}

function decideMisfortune(accepted: boolean): void {
  dispatch({ type: 'ACCEPT_MISFORTUNE', accepted })
}

function decideStrain(accepted: boolean): void {
  dispatch({ type: 'ACCEPT_STRAIN', accepted })
}

// The host gate between the wheel decision and the pact hand.
function dealPacts(): void {
  dispatch({ type: 'DEAL_PACTS' })
}

function lockPacts(pactIds: string[]): void {
  if (selfId.value) {
    dispatch({ type: 'SET_PACTS', playerId: selfId.value, pactIds })
  }
}

// Broken pacts are marked by the diver themselves or by the host refereeing the
// squad: for good in the field, and until the roll in the debrief.
function failPact(playerId: string, pactId: string, undo = false): void {
  dispatch(undo
    ? { type: 'FAIL_PACT', playerId, pactId, undo }
    : { type: 'FAIL_PACT', playerId, pactId })
}

// Redemption: a fresh seed commits each run before a code is shown; the
// reducer replays the submitted run against it.
function beginRedemption(playerId: string): void {
  dispatch({ type: 'BEGIN_REDEMPTION', playerId, seed: session.newSeed() })
}

function submitRedemption(playerId: string, seed: number, transcript: HeroTranscript): void {
  dispatch({ type: 'SUBMIT_REDEMPTION', playerId, seed, transcript })
}

function dealRewards(): void {
  dispatch({ type: 'DEAL_REWARDS' })
}

// The host referees the squad's team directive: broken, its shared risk is
// voided for everyone.
function failDirective(undo = false): void {
  dispatch(undo ? { type: 'FAIL_MISFORTUNE', undo } : { type: 'FAIL_MISFORTUNE' })
}

// The debrief opens on the best result this difficulty allows, so a clean clear
// needs no star taps; samples and the clock start empty.
function extracted(): void {
  dispatch({
    type: 'REPORT_RESULT',
    outcome: 'success',
    stars: maxStarsFor(state.value?.difficulty ?? 0),
    timePct: 0,
    samples: { common: 0, rare: 0, super: 0 },
  })
}

function missionFailed(): void {
  dispatch({ type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
}

function setReport({ stars, timePct, samples, shortMission }: MissionReport): void {
  dispatch({ type: 'SET_REPORT', stars, timePct, samples, shortMission })
}

function resumeMission(): void {
  dispatch({ type: 'RESUME_MISSION' })
}

function pick(optionId: string, choiceItemId?: string): void {
  if (!selfId.value) {
    return
  }
  dispatch(choiceItemId
    ? { type: 'PICK_REWARD', playerId: selfId.value, optionId, choiceItemId }
    : { type: 'PICK_REWARD', playerId: selfId.value, optionId })
}

function banReward(optionId: string): void {
  if (selfId.value) {
    dispatch({ type: 'BAN_REWARDS', playerId: selfId.value, optionIds: [optionId] })
  }
}

// A reward reroll spends tokens and must move: draw fresh seeds until the
// offer actually changes (the reducer refuses a same-offer seed too).
function rerollRewards(): void {
  const current = state.value
  const diver = self.value
  if (!current || !diver) {
    return
  }
  const offerKey = (entry: DiverState): string =>
    diverOptions(current, entry).map(option => option.optionId).join('|')
  const currentKey = offerKey(diver)
  let seed = session.newSeed()
  for (let attempt = 0; attempt < 32; attempt++) {
    if (offerKey({ ...diver, rewardRerollSeed: seed }) !== currentKey) {
      break
    }
    seed = session.newSeed()
  }
  dispatch({ type: 'REROLL_REWARDS', playerId: diver.id, seed })
}

// Brasch's Bargains: one shelf item per mission, paid in credits (self-service).
function buyItem(itemId: string): void {
  if (selfId.value) {
    dispatch({ type: 'BUY_ITEM', playerId: selfId.value, itemId })
  }
}

function redeemPermit(itemId: string): void {
  if (selfId.value) {
    dispatch({ type: 'REDEEM_PERMIT', playerId: selfId.value, itemId })
  }
}

function pinItem(itemId: string): void {
  if (selfId.value) {
    dispatch({ type: 'PIN_ITEM', playerId: selfId.value, itemId })
  }
}

function unpinItem(itemId: string): void {
  if (selfId.value) {
    dispatch({ type: 'UNPIN_ITEM', playerId: selfId.value, itemId })
  }
}

// The Armor Pack is side stock: repeatable, at a rising price, from the same purse.
function openPack(): void {
  if (selfId.value) {
    dispatch({ type: 'BUY_ARMOR_PACK', playerId: selfId.value })
  }
}

// The reel is a seed like every spin, so only that syncs.
function spinBonus(): void {
  dispatch({ type: 'SPIN_BONUS', seed: session.newSeed() })
}

function awardBonus(playerIds: string[]): void {
  dispatch({ type: 'AWARD_BONUS', playerIds })
}

// A mid-crusade joiner settles their Field Promotion before they dive — held
// back until the join gate, the briefing (tutorial or Field manual) and the
// Warbonds drawer are done, as the offer draws from the warbonds the diver
// declares there.
const promotionGateOpen = computed(() =>
  !!state.value
  && !!self.value
  && !kicked.value
  && !briefingOpen.value
  && !hostReviewOpen.value
  && !joinReviewOpen.value
  && !warbondsOpen.value
  && !kitReveal.active.value
  && !session.awaitingJoin.value
  && promotionPending(state.value, self.value))

// Held behind the host tutorial and the Warbonds drawer so one modal shows at a time.
const kitRevealOpen = computed({
  get: () => kitReveal.active.value && !briefingOpen.value && !warbondsOpen.value && !session.awaitingJoin.value,
  set: (open) => {
    if (!open) {
      kitReveal.dismiss()
    }
  },
})

function claimCatchUpOption(optionId: string): void {
  if (selfId.value) {
    dispatch({ type: 'CLAIM_CATCHUP_OPTION', playerId: selfId.value, optionId })
  }
}

function claimCache(cacheOwnerId: string): void {
  if (selfId.value) {
    dispatch({ type: 'CLAIM_CACHE', playerId: selfId.value, cacheOwnerId })
  }
}

function advance(): void {
  dispatch({ type: 'ADVANCE' })
}

// Each diver surrenders their own item from the offer they were dealt.
function forfeit(itemId: string): void {
  if (selfId.value) {
    dispatch({ type: 'FORFEIT_ITEM', playerId: selfId.value, itemId })
  }
}

function endDive(): void {
  dispatch({ type: 'END_DIVE' })
}

// Ending a crusade is ending the session: any seated diver can reopen it where
// it stopped (achieved runs stay complete until endless mode).
function resumeCrusade(): void {
  dispatch({ type: 'RESUME_CRUSADE' })
}

// Leaving steps away: the seat, kit and purse stay in the room, the squad
// just stops waiting on this diver. Coming back through RESUME (or the invite
// link) picks up exactly where they left.
async function leaveDive(): Promise<void> {
  const id = selfId.value
  if (id && session.mode === 'room') {
    dispatch({ type: 'SET_AWAY', playerId: id, away: true })
    // Wait for the server to apply it, so the Bridge never reads the room
    // before the step-away lands.
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, 2000)
      const stop = watch(
        () => state.value?.divers.find(diver => diver.id === id)?.away ?? true,
        (away) => {
          if (away) {
            done()
          }
        },
      )
      function done(): void {
        clearTimeout(timer)
        stop()
        resolve()
      }
    })
  }
  navigateTo('/')
}

function abandonSlot(): void {
  if (session.mode === 'local') {
    saves.deleteSlot(slotId.value)
  }
  navigateTo('/')
}

// Saving pins the shared room server-side so the squad can resume after the
// idle timeout — and after a browser clears its own storage. Any diver may pin;
// removing the pin is host moderation.
function saveDive(): void {
  if (session.status.value !== 'connected') {
    pushToast('Reconnect before saving', 'warn')
    return
  }
  session.saveDive()
  pushToast('Dive saved')
}

function unsaveDive(): void {
  if (session.status.value !== 'connected') {
    pushToast('Reconnect first', 'warn')
    return
  }
  session.unsaveDive()
  pushToast('Save removed')
}

// Any seated diver can continue the crusade as host of a brand-new session:
// the server seats them where the save stopped and parks the divers who aren't
// here as claimable caches. The current dive is untouched.
const newSessionOpen = ref(false)
const canFork = computed(() =>
  session.mode === 'room'
  && !!self.value
  && !!state.value
  && state.value.phase !== 'lobby'
  && !(state.value.phase === 'complete' && state.value.achieved))

async function startNewSession(): Promise<void> {
  const current = state.value
  const id = selfId.value
  if (!current || !id) {
    return
  }
  newSessionOpen.value = false
  try {
    const res = await $fetch<{ code: string, selfId: string | null }>('/api/rooms', {
      method: 'POST',
      body: {
        save: { ...createSaveDoc(current, session.slotName.value, new Date().toISOString()), ownerId: id },
        name: self.value?.name ?? '',
      },
    })
    if (res.selfId) {
      storeSeat(res.code, res.selfId)
    }
    pushToast('New session started')
    navigateTo(`/dive/${res.code}`)
  }
  catch {
    pushToast('Could not start a new session', 'warn')
  }
}

function copyInvite(): void {
  if (!import.meta.client) {
    return
  }
  if (!navigator.clipboard?.writeText) {
    pushToast('Could not copy the invite')
    return
  }
  navigator.clipboard
    .writeText(location.href)
    .then(() => pushToast('Invite copied'))
    .catch(() => pushToast('Could not copy the invite'))
}

// Host-owned: desktop toggles the dock bar; a phone opens the dialog because
// there is no squad bar to dock above.
function openSteam(): void {
  if (!session.selfIsHost.value) {
    return
  }
  if (isPhone.value) {
    steamOpen.value = true
    return
  }
  steamBarOpen.value = !steamBarOpen.value
}

// Host moderation always confirms the target and makes network blocking an
// explicit opt-in, so an ordinary kick cannot bar a household's fresh joiner.
function requestKick(diverId: string): void {
  const target = state.value?.divers.find(diver => diver.id === diverId)
  if (!canControl.value || !target || target.id === state.value?.hostId) {
    return
  }
  kickTargetId.value = diverId
}

function confirmKick(blockNetwork: boolean): void {
  const diverId = kickTargetId.value
  kickTargetId.value = null
  if (!diverId || !canControl.value) {
    return
  }
  dispatch({ type: 'KICK_DIVER', playerId: diverId, blockNetwork })
  pushToast(blockNetwork
    ? 'Diver removed — their network is blocked from new joins'
    : 'Diver removed — this dive will not seat them again')
}

function transferHost(diverId: string): void {
  dispatch({ type: 'TRANSFER_HOST', playerId: diverId })
}

function takeHost(): void {
  if (!selfId.value || !canTakeHost.value) {
    return
  }
  dispatch({ type: 'TRANSFER_HOST', playerId: selfId.value })
}

// The gate runs before joining: confirm stores the name so the first hello
// seats this diver named, then the connection opens.
function confirmJoinName(name: string): void {
  rememberDiverName(name)
  session.connect()
}

// The join briefing covers warbond ownership and the tutorial's ground, so a
// squadmate who read it lands on the dive with nothing else popping up.
function confirmJoinBriefing(name: string): void {
  markJoinBriefingSeen()
  markWarbondIntroSeen()
  confirmJoinName(name)
}

function launchCrusade(settings: CrusadeSettings, majorOrder: MajorOrderSelection | null): void {
  commitName()
  dispatch({ type: 'START_DIVE', settings, seed: session.newSeed(), majorOrder })
}
</script>

<template>
  <div class="dive-page">
    <AppBanner
      v-if="restartBanner"
      floating
      live
      title="Griffdive is doing a quick restart."
    >
      Your dive is saved and picks up right where it left off — hang tight.
    </AppBanner>
    <template v-if="session.awaitingJoin.value">
      <BriefingJoin
        v-if="joinRole === 'joiner'"
        :state="joinPreview"
        :room-code="session.slotName.value"
        @confirm="confirmJoinBriefing"
      />
      <AppBootScreen v-else />
    </template>
    <BriefingHost
      v-else-if="briefingOpen && state"
      :state="state"
      :room-code="session.slotName.value"
      :self-name="self?.name ?? ''"
      @name="fileHostName"
      @close="closeBriefing"
    />
    <section
      v-else-if="removed"
      class="panel page"
    >
      <h2>Removed from this dive</h2>
      <p>{{ session.lastError.value?.message }}</p>
      <p class="muted small">
        The host's removal stands for this dive. Joining a different dive is unaffected.
      </p>
      <NuxtLink
        class="btn"
        to="/"
      >
        Back to base
      </NuxtLink>
      <button
        class="btn ghost"
        type="button"
        @click="forgetting = slotId"
      >
        Forget this dive
      </button>
      <DiveForgetDialog
        :code="forgetting"
        @confirm="confirmForget"
        @cancel="forgetting = null"
      />
    </section>
    <p
      v-else-if="session.loadError.value"
      class="panel page"
    >
      Dive not found. <NuxtLink to="/">Back to base</NuxtLink>
    </p>
    <section
      v-else-if="session.mode === 'room' && session.connectionFailed.value"
      class="panel page"
    >
      <h2>Can't reach the dive server</h2>
      <p class="muted small">
        Live dives sync over a WebSocket, and this browser couldn't hold a connection to
        <span class="mono">{{ session.slotName.value }}</span>. Check your network, then retry —
        solo crusades run fully offline.
      </p>
      <div class="row">
        <button
          class="btn primary"
          type="button"
          @click="session.connect()"
        >
          Reconnect
        </button>
        <NuxtLink
          class="btn"
          to="/"
        >Back to base</NuxtLink>
      </div>
    </section>

    <DiveCompleteOverlay
      v-else-if="state && state.phase === 'complete'"
      :state="state"
      :self-id="selfId"
      :crusade-label="crusadeLabel"
      :mode="session.mode"
      :slot-name="session.slotName.value"
      :can-continue="!state.achieved"
      @continue="resumeCrusade"
      @abandon-slot="abandonSlot"
    />

    <DivePhaseLobby
      v-else-if="state && state.phase === 'lobby' && !kicked"
      :state="state"
      :self-id="selfId"
      :can-control="canControl"
      :can-take-host="canTakeHost"
      :take-host-reason="takeHostReason"
      :room-code="session.slotName.value"
      :last-error="session.lastError.value?.message ?? null"
      :is-host="session.selfIsHost.value"
      :steam="session.steam.value"
      @set-steam="session.setSteam"
      @start="launchCrusade"
      @set-tier-list="dispatch({ type: 'SET_TIER_LIST', tierList: $event })"
      @copy-invite="copyInvite"
      @open-menu="sessionMenuOpen = true"
      @transfer-host="transferHost"
      @take-host="takeHost"
      @kick="requestKick"
      @dismiss-error="session.dismissError()"
    />

    <DivePhone
      v-else-if="state && isPhone"
      :state="state"
      :self-id="selfId"
      :self="self"
      :can-control="canControl"
      :op-length="opLength"
      :mode="session.mode"
      :slot-name="session.slotName.value"
      :status="session.status.value"
      :saved="Boolean(session.saved.value)"
      :is-host="session.selfIsHost.value"
      :online="session.online.value"
      :can-take-host="canTakeHost"
      :host-name="hostName"
      :take-host-reason="takeHostReason"
      :kicked="kicked"
      :can-fork="canFork"
      :last-error="session.lastError.value?.message ?? null"
      :steam="session.steam.value"
      :pact-preview-ids="pactPreviewIds"
      @spin="spin"
      @decide="decideMisfortune"
      @decide-strain="decideStrain"
      @deal="dealPacts"
      @reroll="reroll"
      @lock-pacts="lockPacts"
      @preview="pactPreview = $event"
      @extracted="extracted"
      @mission-failed="missionFailed"
      @set-report="setReport"
      @resume-mission="resumeMission"
      @fail-pact="failPact"
      @fail-directive="failDirective"
      @begin-redemption="beginRedemption"
      @submit-redemption="submitRedemption"
      @deal-rewards="dealRewards"
      @pick="pick"
      @reroll-rewards="rerollRewards"
      @ban-reward="banReward"
      @spin-bonus="spinBonus"
      @award-bonus="awardBonus"
      @advance="advance"
      @forfeit="forfeit"
      @kick="requestKick"
      @transfer-host="transferHost"
      @take-host="takeHost"
      @copy-invite="copyInvite"
      @open-steam="openSteam"
      @open-tutorial="openBriefing"
      @leave="leaveDive"
      @end="endDive"
      @save-dive="saveDive"
      @unsave-dive="unsaveDive"
      @new-session="newSessionOpen = true"
      @dismiss-error="session.dismissError()"
    />

    <DiveFrame
      v-else-if="state"
      :portrait="isPortrait"
    >
      <template #header>
        <DiveTopBar
          :state="state"
          :phase="state.phase"
          :mode="session.mode"
          :slot-name="session.slotName.value"
          :status="session.status.value"
          :saved="Boolean(session.saved.value)"
          :can-control="canControl"
          :is-host="session.selfIsHost.value"
          @open-tutorial="openBriefing"
          @open-menu="sessionMenuOpen = true"
        />
      </template>

      <AppBanner
        v-if="kicked"
        tone="error"
      >
        You were removed from this dive by the host. This dive will not seat you again.
        <template #actions>
          <NuxtLink
            class="btn tiny ghost"
            to="/"
          >
            Back to base
          </NuxtLink>
        </template>
      </AppBanner>

      <AppBanner
        v-if="session.lastError.value"
        tone="error"
      >
        {{ session.lastError.value.message }}
        <template #actions>
          <button
            class="btn tiny ghost"
            type="button"
            @click="session.dismissError()"
          >
            Dismiss
          </button>
        </template>
      </AppBanner>

      <Transition
        v-if="!kicked"
        name="phase"
        mode="out-in"
      >
        <div
          :key="phaseKey"
          class="phase-stack"
        >
          <DivePhaseWheel
            v-if="phase === 'spin' || phase === 'decision' || phase === 'strain' || phase === 'deal'"
            :state="state"
            :self-id="selfId"
            :self="self"
            :can-control="canControl"
            @spin="spin"
            @decide="decideMisfortune"
            @decide-strain="decideStrain"
            @deal="dealPacts"
            @reroll="reroll"
          />

          <PactScreen
            v-else-if="phase === 'pacts'"
            :state="state"
            :self-id="selfId"
            :self="self"
            :can-control="canControl"
            @lock="lockPacts"
            @preview="pactPreview = $event"
          />

          <DivePhaseDiving
            v-if="phase === 'diving'"
            :state="state"
            :self-id="selfId"
            :self="self"
            :can-control="canControl"
            :is-host="session.selfIsHost.value"
            :can-take-host="canTakeHost"
            :host-name="hostName"
            :take-host-reason="takeHostReason"
            @extracted="extracted"
            @mission-failed="missionFailed"
            @fail="failPact"
            @fail-directive="failDirective"
            @begin-redemption="beginRedemption"
            @submit-redemption="submitRedemption"
            @take-host="takeHost"
          />

          <Transition
            v-if="phase === 'rewards'"
            name="phase"
            mode="out-in"
          >
            <DebriefStage
              v-if="debriefing"
              :key="state.wheel?.seed"
              :state="state"
              :self="self"
              :self-id="selfId"
              :can-control="canControl"
              :can-take-host="canTakeHost"
              :host-name="hostName"
              :take-host-reason="takeHostReason"
              @set-report="setReport"
              @back="resumeMission"
              @fail-pact="failPact"
              @fail-directive="failDirective"
              @spin-bonus="spinBonus"
              @award-bonus="awardBonus"
              @deal="dealRewards"
              @take-host="takeHost"
            />
            <ClimbCleared
              v-else-if="climbing"
              :state="state"
              :self-id="selfId"
              :can-control="canControl"
              @advance="advance"
            />
            <DivePhaseRewards
              v-else
              :state="state"
              :self-id="selfId"
              :self="self"
              :can-control="canControl"
              @pick="pick"
              @reroll="rerollRewards"
              @ban="banReward"
              @advance="advance"
            />
          </Transition>

          <DivePhaseForfeit
            v-if="phase === 'forfeit'"
            :state="state"
            :self-id="selfId"
            :self="self"
            @forfeit="forfeit"
          />
        </div>
      </Transition>

      <template #aside>
        <DiveSidebar
          :state="state"
          :self-id="selfId"
          :self="self"
          :preview-pact-ids="pactPreviewIds"
          :field-kit="fieldKit"
          :under="isPortrait"
        />
      </template>

      <template #dock>
        <div class="dock-stack">
          <Transition name="steam-bar">
            <SteamLobbyBar
              v-if="steamBarOpen && session.mode === 'room' && session.selfIsHost.value"
              :steam="session.steam.value"
              @set-steam="session.setSteam"
              @close="steamBarOpen = false"
            />
          </Transition>
          <SquadDock
            :state="state"
            :self-id="selfId"
            :online="session.online.value"
            :mode="session.mode"
            :is-host="session.selfIsHost.value"
            :can-control="canControl"
            :can-take-host="canTakeHost"
            :host-name="hostName"
            :take-host-reason="takeHostReason"
            :slot-name="session.slotName.value"
            :steam="session.steam.value"
            :steam-panel-open="steamBarOpen"
            @transfer-host="transferHost"
            @take-host="takeHost"
            @kick="requestKick"
            @copy-invite="copyInvite"
            @open-steam="openSteam"
          />
        </div>
      </template>
    </DiveFrame>
    <AppBootScreen v-else />

    <DiveMenu
      v-if="state"
      v-model:open="sessionMenuOpen"
      :mode="session.mode"
      :saved="Boolean(session.saved.value)"
      :can-fork="canFork"
      :can-control="canControl"
      :can-take-host="canTakeHost"
      :host-name="hostName"
      :take-host-reason="takeHostReason"
      :is-host="session.selfIsHost.value"
      :lone-host="state.divers.length === 1"
      :room-code="session.slotName.value"
      @open-tutorial="openBriefing"
      @copy-invite="copyInvite"
      @save-dive="saveDive"
      @unsave-dive="unsaveDive"
      @new-session="newSessionOpen = true"
      @take-host="takeHost"
      @leave="leaveDive"
      @end="endDive"
    />

    <SquadKickDialog
      v-if="kickTarget"
      :diver="kickTarget"
      @confirm="confirmKick"
      @cancel="kickTargetId = null"
    />

    <AppDialog
      v-if="state"
      v-model:open="steamOpen"
      title="Steam lobby"
      description="Paste the join link from Helldivers 2 so the squad can meet in-game."
      size="sm"
      @open-auto-focus="steamBox?.focusEmpty($event)"
    >
      <SteamLobbyBox
        ref="steamBox"
        :steam="session.steam.value"
        @set-steam="session.setSteam"
      />
    </AppDialog>

    <AppDialog
      v-if="state && session.selfIsHost.value"
      v-model:open="hostReviewOpen"
      title="Host tutorial"
      description="What the host does, and where your gear lives."
      size="lg"
    >
      <BriefingHost
        :state="state"
        :room-code="session.slotName.value"
        :self-name="self?.name ?? ''"
        review
        @close="closeBriefing"
      />
    </AppDialog>

    <KitReveal
      v-if="state?.settings && self?.supportKit?.length && state.phase !== 'lobby'"
      :open="kitRevealOpen"
      :variant="state.settings.variant"
      :mode="state.settings.mode"
      :support="self.supportKit"
      @update:open="kitRevealOpen = $event"
    />

    <FieldPromotionGate
      v-if="state && self"
      :open="promotionGateOpen"
      :state="state"
      :diver="self"
      @claim-option="claimCatchUpOption"
      @claim-cache="claimCache"
      @open-warbonds="openWarbonds"
    />

    <AppDialog
      v-if="state && !session.selfIsHost.value"
      v-model:open="joinReviewOpen"
      title="Field manual"
      description="What a squadmate does, and where your gear lives."
      size="lg"
    >
      <BriefingJoin
        :state="state"
        :room-code="session.slotName.value"
        :self-name="self?.name ?? ''"
        review
        @close="joinReviewOpen = false"
      />
    </AppDialog>

    <AppDialog
      v-model:open="newSessionOpen"
      title="Start a new session?"
      description="Continue this crusade as host in a fresh room with a new code. Divers who aren't here leave the squad and their kits become claimable caches; this dive stays intact."
    >
      <div class="row">
        <button
          class="btn primary"
          type="button"
          @click="startNewSession"
        >
          Start new session
        </button>
        <button
          class="btn ghost"
          type="button"
          @click="newSessionOpen = false"
        >
          Cancel
        </button>
      </div>
    </AppDialog>

    <BraschBargains
      v-if="state"
      :state="state"
      :self="self"
      @buy="buyItem"
      @redeem="redeemPermit"
      @open-pack="openPack"
      @pin="pinItem"
      @unpin="unpinItem"
    />

    <!-- Squadmates only get the tag that marks the crusade as a test. -->
    <LazyDebugConsole
      v-if="state && debugAllowed && (state.debug || (debugOpen && canControl))"
      v-model:open="debugOpen"
      :state="state"
      :self-id="selfId"
      :can-control="canControl"
      :new-seed="session.newSeed"
      @run="dispatch({ type: 'DEBUG', command: $event })"
    />
  </div>
</template>

<style scoped>
.dive-page { min-height: 100vh; }

.phase-stack { display: grid; gap: var(--gap-panel); }

.dock-stack {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.steam-bar-enter-active,
.steam-bar-leave-active {
  transition: opacity var(--dur-med) var(--ease-out), translate var(--dur-med) var(--ease-out);
}
.steam-bar-enter-from,
.steam-bar-leave-to {
  opacity: 0;
  translate: 0 10px;
}

/* Everything below the squad list is bottom-anchored in the left rail. */
.rail-lower {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: var(--gap-panel);
  min-width: 0;
}

@media (prefers-reduced-motion: reduce) {
  .steam-bar-enter-active,
  .steam-bar-leave-active { transition: none; }
}
</style>
