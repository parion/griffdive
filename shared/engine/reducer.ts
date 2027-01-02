import { DEFAULT_OWNED_WARBOND_CODES } from '../data/catalog'
import type { CrusadeSettings, DiveState, DiverState, EngineAction, MajorOrderSelection, MissionReport } from './types'
import { heroReplay } from './hero'
import { ACTION_LOG_CAP, ARMOR_PACK_STREAM, MAX_DIFFICULTY, MAX_NAME_LENGTH, REWARD_TOKEN_CAP, armorPackPrice, maxStarsFor, missionsPerOperation, REWARD_BAN_COST, REWARD_REROLL_COST, bargainPinCost, rerollTokensFor } from './config'
import { applyDebug } from './debug'
import { STARTING_KITS, earnedKit, mergeKit, startingItemIds } from './progression'
import { pactConflictsWith, pactSubsumedBy } from './pacts'
import { createLobbyState, joinDiver, resolveFrontPlan, resumablePhase } from './room'
import { deriveSeed, hashString } from './rng'
import { rollSupportKit } from './support'
import { activeDivers, activeMisfortune, allDiversPicked, armorPackPoolFor, availableCaches, bargainShelfFor, bonusEligible, bonusWinners, canBuyArmorPack, canBuyItem, canPinItem, canUnpinItem, canFailMisfortune, catalogPoolFor, catchUpOptionsFor, comboKey, dealBargain, debriefOpen, debriefReady, diverOptions, forfeitOptionsFor, forfeitSettled, haulFor, isStatsPact, majorOrderFronts, misfortuneDecision, misfortuneStrandedDivers, pactOfferFor, pactsSettled, squadInventories, strainDecision, teamRiskOf, shortMissionAvailable, redemptionHeroOptions, redemptionOf, redemptionTargetFor, reinforceBlockedFor, canBanReward, canRedeemPermit } from './selectors'
import { bargainKindOf, itemPrice, rollArmorPack } from './rewards'
import { normalizeTierList, tierListOf, tieredItem } from './tierList'
import type { TierList } from './tierList'
import { normalizeSpecialItemIds, normalizeWarbondCodes } from './warbonds'
import { deriveFront, deriveMisfortune, deriveStrain } from './wheel'

export function createDiveState(
  settings: CrusadeSettings,
  hostId: string,
  hostName: string,
  warbondCodes?: string[],
  seed?: number,
  majorOrder?: MajorOrderSelection | null,
  tierList?: TierList | null,
  specialItemIds?: string[],
): DiveState {
  const lobby = joinDiver(createLobbyState(), hostId, hostName) ?? createLobbyState()
  const hostDiver = lobby.divers.find(diver => diver.id === hostId)
  // The host's own warbond selection, applied like any self-service action so
  // the action log records it.
  const seated = warbondCodes !== undefined || specialItemIds !== undefined
    ? reduce(lobby, {
        type: 'SET_WARBONDS',
        playerId: hostId,
        warbondCodes: warbondCodes ?? hostDiver?.warbondCodes ?? [...DEFAULT_OWNED_WARBOND_CODES],
        specialItemIds: specialItemIds ?? [],
      })
    : lobby
  const tiered = tierList
    ? reduce(seated, { type: 'SET_TIER_LIST', tierList })
    : seated
  return reduce(tiered, { type: 'START_DIVE', settings, seed, majorOrder })
}

function commit(state: DiveState, patch: Partial<DiveState>, action: EngineAction): DiveState {
  return {
    ...state,
    ...patch,
    actionLog: [...state.actionLog.slice(-(ACTION_LOG_CAP - 1)), action],
  }
}

// The report as the engine keeps it. wiki.gg Mission Result: a completed mission
// never awards zero stars, and higher stars unlock only at higher difficulties;
// a failed mission awards none. Time and samples are honor-system, but malformed
// numbers must not mint absurd credits.
function settledReport(state: DiveState, filed: MissionReport): MissionReport {
  const count = (value: number): number => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))
  return {
    outcome: filed.outcome,
    stars: filed.outcome === 'success'
      ? Math.min(Math.max(count(Math.round(filed.stars)), 1), maxStarsFor(state.difficulty))
      : 0,
    timePct: filed.timePct === undefined ? undefined : Math.min(count(filed.timePct), 100),
    samples: filed.samples
      ? {
          common: count(filed.samples.common),
          rare: count(filed.samples.rare),
          super: count(filed.samples.super),
        }
      : undefined,
    shortMission: filed.shortMission === true && shortMissionAvailable(state) ? true : undefined,
  }
}

function sameReport(a: MissionReport, b: MissionReport): boolean {
  return a.stars === b.stars
    && a.timePct === b.timePct
    && a.shortMission === b.shortMission
    && a.samples?.common === b.samples?.common
    && a.samples?.rare === b.samples?.rare
    && a.samples?.super === b.samples?.super
}

function applyStart(
  state: DiveState,
  requested: CrusadeSettings,
  seed: number | undefined,
  order: MajorOrderSelection | null | undefined,
): Partial<DiveState> {
  const { front, majorOrder } = resolveFrontPlan(requested.front, order)
  const settings: CrusadeSettings = front ? { ...requested, front } : requested
  const kit = STARTING_KITS[settings.variant]
  // Every seated diver rolls their own SEAF Support Package against the
  // warbonds they have declared by launch.
  const personalInventories: Record<string, string[]> = {}
  const supported = state.divers.map((diver) => {
    const supportKit = rollSupportKit(
      settings,
      diver.id,
      diver.warbondCodes,
      state.tierList,
      diver.specialItemIds ?? [],
    )
    personalInventories[diver.id] = mergeKit(startingItemIds(settings.variant), supportKit)
    return { ...diver, supportKit }
  })
  // The first mission's Brasch's Bargains deal. A caller that injects no seed
  // still gets a deterministic shelf, keyed to the host.
  const stocked = { ...state, personalInventories }
  const divers = supported.map(diver => ({ ...diver, bargain: dealBargain(stocked, diver, null, true) }))
  return {
    divers,
    bargainSeed: typeof seed === 'number' && Number.isFinite(seed) ? seed : hashString(state.hostId ?? ''),
    settings,
    difficulty: kit.startDifficulty,
    phase: 'spin',
    rerollTokens: rerollTokensFor(majorOrder),
    misfortuneHistory: [],
    frontId: null,
    strainId: null,
    strainAccepted: false,
    strainDecided: false,
    majorOrder,
    personalInventories,
  }
}

function resetDivers(state: DiveState): DiverState[] {
  return state.divers.map(diver => ({
    ...diver,
    pactsLocked: false,
    pactIds: [],
    failedPactIds: [],
    pickedOptionId: null,
    forfeitedItemId: null,
    rewardRerollSeed: null,
    rewardBanned: false,
    draftExcludedIds: null,
    redemption: undefined,
  }))
}

function resetForNextMission(state: DiveState): Partial<DiveState> {
  return {
    offerTeamRisk: null,
    offerSeed: null,
    lastReport: null,
    bonusSeed: null,
    bonusWinnerIds: [],
    misfortuneFailed: false,
    divers: resetDivers(state),
  }
}

export function resetOperation(state: DiveState): Partial<DiveState> {
  return {
    ...resetForNextMission(state),
    missionInOperation: 1,
    rerollTokens: rerollTokensFor(state.majorOrder),
    misfortuneHistory: [],
    // A restarted operation keeps its front and strain but draws a fresh
    // misfortune per mission, and the strain decision reopens — the retry
    // begins at the spin, like every mission.
    wheel: null,
    misfortuneAccepted: false,
    strainAccepted: false,
    strainDecided: false,
    phase: 'spin',
  }
}

// Brasch restocks at every mission start, a failure restart included: a fresh
// seed off the mission just played and a fresh deal per diver against their
// current holdings. What the crusade already spent — a bought kind until the
// next operation, the Armor Packs opened for good — stays spent.
function redealBargains(
  state: DiveState,
  divers: DiverState[],
  newOperation: boolean,
): Pick<DiveState, 'divers' | 'bargainSeed'> {
  return {
    bargainSeed: deriveSeed(state.wheel?.seed ?? state.bargainSeed ?? 0, state.missionIndex + 1),
    divers: divers.map(diver => ({
      ...diver,
      bargain: dealBargain(state, diver, diver.bargain, newOperation),
    })),
  }
}

// The failure's loss lands once every diver owing an item has chosen: each
// chosen item leaves its owner's kit together, then the operation restarts.
// Holding the removal back keeps every offer (derived from the live kit) stable
// while the squad is still choosing.
function resolveForfeit(state: DiveState): DiveState {
  const personalInventories = { ...state.personalInventories }
  for (const diver of state.divers) {
    if (diver.forfeitedItemId) {
      personalInventories[diver.id] = (personalInventories[diver.id] ?? [])
        .filter(id => id !== diver.forfeitedItemId)
    }
  }
  const stripped = { ...state, personalInventories }
  const restarted = resetOperation(stripped)
  return { ...stripped, ...restarted, ...redealBargains(stripped, restarted.divers!, false) }
}

// A pick, a departure or a step away can each leave the forfeit with nobody
// left to wait on.
function settleForfeit(state: DiveState): DiveState {
  return state.phase === 'forfeit' && forfeitSettled(state) ? resolveForfeit(state) : state
}

// The strain is an operation-long commitment: it is decided once, on the
// operation's first mission, before pacts roll. It may be answered before or
// after the misfortune; the phase only advances once both calls are in.
function needsStrainDecision(state: DiveState): boolean {
  return state.missionInOperation === 1 && state.strainId !== null && !state.strainDecided
}

// A departed diver (kicked or left) parks their earned gear as a legacy cache:
// a late joiner may claim it instead of their Field Promotion, and the same
// diver rejoining reclaims it. The last diver can never leave: a room is never
// abandoned or reset — the crusade waits for whoever comes back to it.
function removeDiver(state: DiveState, diverId: string, action: EngineAction): DiveState {
  const diver = state.divers.find(candidate => candidate.id === diverId)
  if (!diver) {
    return state
  }
  const earned = state.settings
    ? earnedKit(state.personalInventories[diver.id] ?? [], state.settings.variant, diver.supportKit)
    : []
  const legacyCaches = earned.length > 0
    ? { ...state.legacyCaches, [diver.id]: { name: diver.name, itemIds: earned } }
    : state.legacyCaches
  const personalInventories = Object.fromEntries(
    Object.entries(state.personalInventories).filter(([id]) => id !== diver.id),
  )
  const divers = state.divers.filter(candidate => candidate.id !== diver.id)
  if (!divers.some(candidate => !candidate.bot)) {
    return state
  }
  const phase = state.phase === 'pacts' && pactsSettled(divers)
    ? 'diving'
    : state.phase
  if (diver.id !== state.hostId) {
    return settleForfeit(commit(state, { divers, personalInventories, legacyCaches, phase }, action))
  }
  // The host anchors the squad — hostship moves to the earliest present joiner,
  // mirroring the server's disconnect migration.
  const nextHost = divers.find(entry => !entry.away && !entry.bot)
    ?? divers.find(entry => !entry.bot)!
  return settleForfeit(commit(state, {
    divers: divers.map(entry => ({ ...entry, isHost: entry.id === nextHost.id })),
    hostId: nextHost.id,
    personalInventories,
    legacyCaches,
    phase,
  }, action))
}

export function reduce(state: DiveState, action: EngineAction): DiveState {
  switch (action.type) {
    case 'START_DIVE': {
      if (state.settings) {
        return state
      }
      return commit(state, applyStart(state, action.settings, action.seed, action.majorOrder), action)
    }

    case 'SET_TIER_LIST': {
      // The list is the squad's to read before launch, then frozen: every
      // roll of the crusade resolves against the one the host launched with.
      if (state.phase !== 'lobby' || state.settings) {
        return state
      }
      const tierList = normalizeTierList(action.tierList)
      if (!tierList && !state.tierList) {
        return state
      }
      return commit(state, { tierList }, { type: 'SET_TIER_LIST', tierList })
    }

    case 'SPIN_WHEEL': {
      if (state.phase !== 'spin' || !state.settings) {
        return state
      }
      // Every mission draws its own misfortune; the front and its strain are
      // drawn once per operation, with the first spin, and persist across its
      // missions. A Major Order (or a locked front) pins the front pool to the
      // fronts chosen at setup — and a pinned front has no random subfaction:
      // the front is the order, so no strain is drawn (or offered) for it.
      const frontId = state.frontId ?? deriveFront(action.seed, majorOrderFronts(state))
      const drawingOperation = state.frontId === null
      const misfortune = deriveMisfortune(
        action.seed,
        squadInventories(state),
        state.misfortuneHistory ?? [],
      )
      return commit(state, {
        wheel: { seed: action.seed, misfortuneId: misfortune.id },
        misfortuneHistory: [...(state.misfortuneHistory ?? []), misfortune.id],
        frontId,
        strainId: state.majorOrder
          ? null
          : state.strainId ?? deriveStrain(action.seed, state.difficulty, frontId)?.id ?? null,
        // The misfortune is a draw, not a verdict — the squad decides before
        // any pact offer exists. A fresh operation reopens the strain decision
        // too (a failure restart has already reset it).
        misfortuneAccepted: false,
        misfortuneFailed: false,
        ...(drawingOperation ? { strainAccepted: false, strainDecided: false } : {}),
        phase: 'decision',
        seedHistory: [...state.seedHistory, action.seed],
      }, action)
    }

    case 'ACCEPT_MISFORTUNE': {
      if (!state.wheel) {
        return state
      }
      // The first call decides (the spin leaves the squad in 'decision'), and
      // on the operation's first mission it hands over to the strain decision
      // before pacts roll. Afterwards the call may still flip while nobody has
      // locked pacts — team risk is shared, so it freezes at the first lock.
      const deciding = state.phase === 'decision'
      const switching = (state.phase === 'strain' || state.phase === 'deal' || state.phase === 'pacts')
        && !state.divers.some(diver => diver.pactsLocked)
      if (!deciding && !switching) {
        return state
      }
      if (switching && action.accepted === state.misfortuneAccepted) {
        return state
      }
      // A misfortune the squad cannot field is not a risk, it is a dead end:
      // accepting it would strand a diver below HD2's four required stratagems
      // and nobody could ready up. Refuse the accept; opting out and rerolling
      // stay open. (AGENTS.md: Mandatory four stratagems.)
      if (action.accepted && misfortuneStrandedDivers(state).length > 0) {
        return state
      }
      return commit(state, {
        misfortuneAccepted: action.accepted,
        // Both calls in: hold on the wheel screen until the host deals the
        // hand ('deal'). A pending strain keeps the squad in the strain phase.
        ...(deciding ? { phase: needsStrainDecision(state) ? 'strain' : 'deal' } : {}),
      }, action)
    }

    case 'ACCEPT_STRAIN': {
      // The strain is an optional, operation-long commitment: accepting it
      // adds its team risk to every mission of the operation. It carries no
      // loadout rule, so there is no strand check — declining is always safe.
      // It is answered on the operation's first mission, independently of the
      // misfortune (either call may come first); the phase only advances once
      // both are in. Like the misfortune it may still flip until the first
      // pact lock.
      if (!state.strainId || state.missionInOperation > 1) {
        return state
      }
      const deciding = state.phase === 'decision' || state.phase === 'strain'
      const switching = (state.phase === 'deal' || state.phase === 'pacts')
        && !state.divers.some(diver => diver.pactsLocked)
      if (!deciding && !switching) {
        return state
      }
      // A reroll can reopen the strain call after it was answered; re-answering
      // an open call must register even when the value matches the stale one.
      if (switching && state.strainDecided && action.accepted === state.strainAccepted) {
        return state
      }
      return commit(state, {
        strainAccepted: action.accepted,
        strainDecided: true,
        // Answering the strain from the strain phase completes the wheel
        // decision; from the decision phase the misfortune still gates it, and
        // from 'deal'/'pacts' the squad stays put (a flip or a re-answer).
        ...(state.phase === 'strain' ? { phase: 'deal' } : {}),
      }, action)
    }

    case 'DEAL_PACTS': {
      // The host-only gate between the wheel decision and the pact hand: the
      // squad holds on the wheel until the host deals. Refuse while either call
      // is still open or a pact is already locked.
      if (state.phase !== 'deal' || !state.wheel) {
        return state
      }
      if (state.divers.some(diver => diver.pactsLocked)) {
        return state
      }
      if (!misfortuneDecision(state).decided || !strainDecision(state).decided) {
        return state
      }
      return commit(state, { phase: 'pacts' }, action)
    }

    case 'REROLL_WHEEL': {
      if (
        (state.phase !== 'decision' && state.phase !== 'strain' && state.phase !== 'deal' && state.phase !== 'pacts')
        || !state.wheel
        || !state.frontId
      ) {
        return state
      }
      if (state.divers.some(diver => diver.pactsLocked)) {
        return state
      }
      // The front and its strain lock in with the operation — mission-1
      // decision window only.
      if (action.wheel !== 'misfortune' && state.missionInOperation > 1) {
        return state
      }
      if (action.wheel === 'strain' && !state.strainId) {
        return state
      }
      // "Spins are seeds", but a reroll must actually move: refuse a seed that
      // lands on the result it would replace, so a paid reroll never returns
      // the same outcome. Directive history normally excludes it already; the
      // guard still applies when the exhausted pool falls back to every rule.
      const nextMisfortuneId = action.wheel === 'misfortune'
        ? deriveMisfortune(
          action.seed,
          squadInventories(state),
          state.misfortuneHistory ?? [],
        ).id
        : null
      const sameResult = action.wheel === 'misfortune'
        ? nextMisfortuneId === state.wheel.misfortuneId
        : action.wheel === 'front'
          ? deriveFront(action.seed, majorOrderFronts(state)) === state.frontId
          : deriveStrain(action.seed, state.difficulty, state.frontId)?.id === state.strainId
      if (sameResult) {
        return state
      }
      if (state.rerollTokens < 1) {
        return state
      }
      const rerollTokens = state.rerollTokens - 1
      const seedHistory = [...state.seedHistory, action.seed]
      // A misfortune reroll redraws that mission's draw and reopens its
      // decision; a front or strain reroll (mission 1 only) reopens the strain
      // decision — a new front brings a new subfaction.
      if (action.wheel === 'misfortune') {
        return commit(state, {
          wheel: { seed: action.seed, misfortuneId: nextMisfortuneId! },
          misfortuneHistory: [...(state.misfortuneHistory ?? []), nextMisfortuneId!],
          misfortuneAccepted: false,
          misfortuneFailed: false,
          phase: 'decision',
          rerollTokens,
          seedHistory,
        }, action)
      }
      if (action.wheel === 'front') {
        const frontId = deriveFront(action.seed, majorOrderFronts(state))
        return commit(state, {
          frontId,
          // A Major Order front carries no strain; only an unordered front draws one.
          strainId: state.majorOrder
            ? null
            : deriveStrain(action.seed, state.difficulty, frontId)?.id ?? null,
          strainAccepted: false,
          strainDecided: false,
          rerollTokens,
          seedHistory,
        }, action)
      }
      return commit(state, {
        strainId: deriveStrain(action.seed, state.difficulty, state.frontId)?.id ?? null,
        strainAccepted: false,
        strainDecided: false,
        rerollTokens,
        seedHistory,
      }, action)
    }

    case 'SET_PACTS': {
      // Pacts only exist after the wheel decision — the offer is rolled from
      // the decided draw.
      if (state.phase !== 'pacts') {
        return state
      }
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.pactsLocked) {
        return state
      }
      // A diver may only lock pacts from their own rolled offer — the offer
      // already filters whatever the accepted misfortune blocks.
      const offer = pactOfferFor(state, action.playerId)
      if (!action.pactIds.every(id => offer.some(pact => pact.id === id))) {
        return state
      }
      const pactIds = action.pactIds
      // Redundant picks never stack risk (AGENTS.md: Personal layer — pacts):
      // a pact another pick already covers is refused outright.
      if (pactIds.some(id => pactSubsumedBy(id, pactIds))) {
        return state
      }
      // Same-axis restrictions are mutually exclusive — two stratagem-category
      // bans would tax the same strength and can strand the loadout.
      if (pactIds.some(id => pactConflictsWith(id, pactIds))) {
        return state
      }
      // The four-stratagem floor is advisory for personal pacts: a pick that
      // projects a shortfall is accepted, and the pact screen warns the diver
      // to check their loadout (AGENTS.md: Mandatory four stratagems).
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? { ...candidate, pactIds, pactsLocked: true }
          : candidate,
      )
      return commit(state, {
        divers,
        phase: pactsSettled(divers) ? 'diving' : 'pacts',
      }, action)
    }

    case 'FAIL_PACT': {
      // Broken pacts are marked while the mission runs. A stats-verified pact
      // can only be proven once HD2's stats screen is up, so its window is the
      // debrief, before the deal. Either way the mark is the same: the pact's
      // risk is voided and the draft loses an option. A debrief mark comes off
      // again with `undo`; a field mark is final while the mission runs.
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || !diver.pactIds.includes(action.pactId)) {
        return state
      }
      const settling = debriefOpen(state) && isStatsPact(action.pactId)
      const failed = diver.failedPactIds.includes(action.pactId)
      if (action.undo) {
        return settling && failed
          ? commit(state, {
              divers: state.divers.map(candidate => candidate.id === diver.id
                ? { ...candidate, failedPactIds: candidate.failedPactIds.filter(id => id !== action.pactId) }
                : candidate),
            }, action)
          : state
      }
      if (failed || (state.phase !== 'diving' && !settling)) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? { ...candidate, failedPactIds: [...candidate.failedPactIds, action.pactId] }
          : candidate,
      )
      return commit(state, { divers }, action)
    }

    case 'FAIL_MISFORTUNE': {
      // A team directive broken is marked once, by the host: in the field while
      // the mission runs, or — for a stats-verified directive — at the debrief,
      // before the deal. The squad still dove under the rule, but its shared
      // risk is voided and every diver forfeits a reward option. As with pacts,
      // only the debrief's mark can be undone.
      const settling = debriefOpen(state) && activeMisfortune(state)?.accountability === 'stats'
      if (action.undo) {
        return settling && state.misfortuneFailed
          ? commit(state, { misfortuneFailed: false }, action)
          : state
      }
      if (state.misfortuneFailed || (!canFailMisfortune(state) && !settling)) {
        return state
      }
      return commit(state, { misfortuneFailed: true }, action)
    }

    case 'BEGIN_REDEMPTION': {
      // Opening a run commits its seed, so the attempt is on record before the
      // diver sees a code. A new run replaces an open one: retries are free.
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || !Number.isInteger(action.seed) || !reinforceBlockedFor(state, diver)) {
        return state
      }
      const current = redemptionOf(diver)
      const run = {
        seed: action.seed >>> 0,
        target: redemptionTargetFor(state),
        tries: (current.run?.tries ?? 0) + 1,
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, redemption: { ...current, run } } : candidate)
      return commit(state, { divers, seedHistory: [...state.seedHistory, run.seed] }, { ...action, seed: run.seed })
    }

    case 'SUBMIT_REDEMPTION': {
      // The server replays the run through the same arcade rules the client
      // played; only a clear of the committed target counts. Redemption is
      // free: pacts, the directive, Valor and options are untouched.
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      const current = diver ? redemptionOf(diver) : null
      const run = current?.run
      if (!diver || !current || !run || state.phase !== 'diving' || run.seed !== action.seed || !action.transcript) {
        return state
      }
      const replay = heroReplay(run.seed, redemptionHeroOptions(state.difficulty, run.target), action.transcript)
      if (!replay.ok || replay.run?.status !== 'cleared') {
        return state
      }
      // A reinforce calls in every diver who is down, so one clear closes the
      // squadmates' open runs too. It counts once, for whoever cleared it.
      const divers = state.divers.map((candidate) => {
        if (candidate.id === diver.id) {
          return { ...candidate, redemption: { earned: current.earned + 1, run: null } }
        }
        const other = redemptionOf(candidate)
        return other.run ? { ...candidate, redemption: { ...other, run: null } } : candidate
      })
      // The transcript is verified, not kept: the seed already fixes the run,
      // and the log rides every save.
      return commit(state, { divers }, { ...action, transcript: null })
    }

    case 'SET_WARBONDS': {
      // Warbonds are what each diver actually owns — declared personally and
      // valid in any phase, like SET_NAME. Reward pools read them at offer
      // time; PICK_REWARD re-validates options, so no phase gate is needed.
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver) {
        return state
      }
      const codes = normalizeWarbondCodes(action.warbondCodes)
      const specialItemIds = action.specialItemIds === undefined
        ? normalizeSpecialItemIds(diver.specialItemIds)
        : normalizeSpecialItemIds(action.specialItemIds)
      return commit(state, {
        divers: state.divers.map(candidate =>
          candidate.id === diver.id ? { ...candidate, warbondCodes: codes, specialItemIds } : candidate,
        ),
      }, action)
    }

    case 'REPORT_RESULT': {
      if (state.phase !== 'diving' || !state.wheel || !state.frontId) {
        return state
      }
      const report = settledReport(state, action)
      if (action.outcome === 'success') {
        // Extraction only opens the debrief. Its numbers stay editable and
        // nothing is paid until the host's DEAL_REWARDS closes it.
        return commit(state, { phase: 'rewards', lastReport: report }, action)
      }
      // A failure deals every diver their forfeit offer, rolled like a draft off
      // the mission's offer seed. With nothing owed (empty kits) the operation
      // restarts at once.
      const failed = commit(state, {
        phase: 'forfeit',
        lastReport: report,
        offerTeamRisk: teamRiskOf(state),
        offerSeed: deriveSeed(state.wheel.seed, state.missionIndex),
        // A contest spun before the host went back to the field dies with it.
        bonusSeed: null,
        bonusWinnerIds: [],
      }, action)
      return settleForfeit(failed)
    }

    case 'SET_REPORT': {
      // The host copies HD2's stats screen into the open debrief. Every tap is
      // an edit of the same report, so a run of them keeps one log entry
      // instead of pushing real play out of the capped log.
      if (!debriefOpen(state) || !state.lastReport) {
        return state
      }
      const report = settledReport(state, {
        outcome: 'success',
        stars: action.stars,
        timePct: action.timePct,
        samples: action.samples,
        shortMission: action.shortMission,
      })
      if (sameReport(report, state.lastReport)) {
        return state
      }
      const editing = state.actionLog.at(-1)?.type === 'SET_REPORT'
      const base = editing ? { ...state, actionLog: state.actionLog.slice(0, -1) } : state
      return commit(base, { lastReport: report }, action)
    }

    case 'RESUME_MISSION': {
      // A mistaken Extracted goes back to the field with nothing paid. The
      // honors contest and its winners stay, so leaving and coming back can
      // never fish for a different one.
      if (!debriefOpen(state)) {
        return state
      }
      return commit(state, { phase: 'diving', lastReport: null }, action)
    }

    case 'RESUME_CRUSADE': {
      // Ending a crusade closes the session, not the run: any seated diver can
      // reopen the ended state where END_DIVE stopped it. Achieved runs stay
      // complete (endless mode is post-v1).
      if (state.phase !== 'complete' || state.achieved) {
        return state
      }
      const { resumePhase: _resumePhase, ...resumed } = state
      return settleForfeit(commit(resumed, { phase: resumablePhase(state) }, action))
    }

    case 'FORFEIT_ITEM': {
      if (state.phase !== 'forfeit') {
        return state
      }
      // Self-service: each diver surrenders one item, and only from the offer
      // the engine dealt them — never one of their own choosing.
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.forfeitedItemId) {
        return state
      }
      if (!forfeitOptionsFor(state, diver).some(item => item.id === action.itemId)) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, forfeitedItemId: action.itemId } : candidate,
      )
      return settleForfeit(commit(state, { divers }, action))
    }

    case 'PICK_REWARD': {
      if (state.phase !== 'rewards' || state.offerSeed === null) {
        return state
      }
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.pickedOptionId || diver.rewardBanned) {
        return state
      }
      const option = diverOptions(state, diver).find(
        candidate => candidate.optionId === action.optionId,
      )
      if (!option || (!option.choice && diver.bannedItemIds.includes(option.item.id))) {
        return state
      }
      // Liberty's Cross banks the item the diver named; every other option is
      // the item itself (optionId === item id). pickedOptionId always records
      // the banked item's id.
      const itemId = option.choice ? action.choiceItemId : action.optionId
      if (!itemId) {
        return state
      }
      const item = tieredItem(itemId, tierListOf(state))
      if (!item) {
        return state
      }
      // The offer is frozen at the deal, so an item gained since (a catch-up
      // claim) can still sit in it — never bank a duplicate.
      if ((state.personalInventories[diver.id] ?? []).includes(item.id)) {
        return state
      }
      if (option.choice) {
        // The free pick still honors the personal-catalog rules: only items
        // from the diver's own warbonds, nothing owned or banned.
        const owned = new Set(state.personalInventories[diver.id] ?? [])
        const pool = catalogPoolFor(
          diver.warbondCodes ?? DEFAULT_OWNED_WARBOND_CODES,
          tierListOf(state),
          state.difficulty,
          diver.specialItemIds ?? [],
        )
        if (
          owned.has(item.id)
          || diver.bannedItemIds.includes(item.id)
          || !pool.some(entry => entry.id === item.id)
        ) {
          return state
        }
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, pickedOptionId: itemId } : candidate,
      )
      // Every reward is personal — stratagems included (no shared pool).
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: [...(state.personalInventories[diver.id] ?? []), item.id],
      }
      return commit(state, { divers, personalInventories }, action)
    }

    case 'BUY_ITEM': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver?.bargain) {
        return state
      }
      // The shelf, the price, the purse and the one-buy limit are all engine
      // rules: re-derive the shelf server-side and reject anything the diver
      // cannot buy.
      if (!canBuyItem(state, diver, action.itemId).allowed) {
        return state
      }
      // Priced at the crusade's tier for the item, as the shelf showed it.
      const item = tieredItem(action.itemId, tierListOf(state))
      if (!item) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? {
              ...candidate,
              credits: candidate.credits - itemPrice(item),
              bargain: {
                ...diver.bargain!,
                boughtItemId: item.id,
                boughtKinds: [...diver.bargain!.boughtKinds, bargainKindOf(item)!],
                packs: diver.bargain!.packs,
              },
            }
          : candidate,
      )
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: [...(state.personalInventories[diver.id] ?? []), item.id],
      }
      return commit(state, { divers, personalInventories }, action)
    }

    case 'REDEEM_PERMIT': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver?.bargain || !canRedeemPermit(state, diver, action.itemId).allowed) {
        return state
      }
      const bargain = { ...diver.bargain, permitItemIds: [...(diver.bargain.permitItemIds ?? []), action.itemId] }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? { ...candidate, rewardTokens: candidate.rewardTokens - REWARD_TOKEN_CAP, bargain }
          : candidate,
      )
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: [...(state.personalInventories[diver.id] ?? []), action.itemId],
      }
      return commit(state, { divers, personalInventories }, action)
    }

    case 'PIN_ITEM':
    case 'UNPIN_ITEM': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver?.bargain) {
        return state
      }
      const pinning = action.type === 'PIN_ITEM'
      const verdict = pinning
        ? canPinItem(state, diver, action.itemId)
        : canUnpinItem(state, diver, action.itemId)
      if (!verdict.allowed) {
        return state
      }
      const slot = bargainShelfFor(state, diver).find(entry => entry.item?.id === action.itemId)!
      const { slotId } = slot
      const pins = pinning
        ? { ...diver.bargain.pins, [slotId]: action.itemId }
        : Object.fromEntries(Object.entries(diver.bargain.pins ?? {}).filter(([slot]) => slot !== slotId))
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? {
              ...candidate,
              rewardTokens: candidate.rewardTokens - (pinning ? bargainPinCost(slot.item!.tier) : 0),
              bargain: { ...diver.bargain!, pins },
            }
          : candidate,
      )
      return commit(state, { divers }, action)
    }

    case 'BUY_ARMOR_PACK': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver?.bargain || state.bargainSeed === null) {
        return state
      }
      if (!canBuyArmorPack(state, diver).allowed) {
        return state
      }
      // The pack is derived from the mission's seed and its place in the
      // operation, not a purchase-time seed: a client can't reroll the paid pull
      // by choosing a number, and each pack in the same mission draws a
      // different hand. The pull is stored, so the shelf and a reload show the
      // same cards.
      const packs = diver.bargain.packs
      const seed = deriveSeed(
        deriveSeed(state.bargainSeed, ARMOR_PACK_STREAM),
        hashString(`${diver.id}:${packs.length}`),
      )
      const items = rollArmorPack(seed, state.difficulty, armorPackPoolFor(state, diver), new Set())
      if (items.length === 0) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? {
              ...candidate,
              credits: candidate.credits - armorPackPrice(state.difficulty, packs.length),
              bargain: {
                ...diver.bargain!,
                packs: [...packs, { seed, itemIds: items.map(item => item.id) }],
              },
            }
          : candidate,
      )
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: mergeKit(
          state.personalInventories[diver.id] ?? [],
          items.map(item => item.id),
        ),
      }
      return commit(state, { divers, personalInventories }, action)
    }

    case 'DEAL_REWARDS': {
      // The debrief's close, and the only place a cleared mission pays: the
      // report, the winners and every break are final from here. The haul banks
      // into every purse (a mid-mission joiner dove too), honors tokens land in
      // time for this very draft, and the offer's risk, seed and exclusions
      // freeze together.
      if (!debriefReady(state) || !state.wheel || !state.frontId) {
        return state
      }
      const haul = haulFor(state, state.lastReport)
      const honored = bonusEligible(state) ? bonusWinners(state).map(diver => diver.id) : []
      return commit(state, {
        offerTeamRisk: teamRiskOf(state),
        offerSeed: deriveSeed(state.wheel.seed, state.missionIndex),
        bonusSeed: honored.length > 0 ? state.bonusSeed : null,
        bonusWinnerIds: honored,
        shortMissionsPaid: state.lastReport?.shortMission
          ? (state.shortMissionsPaid ?? 0) + 1
          : state.shortMissionsPaid,
        divers: state.divers.map(diver => ({
          ...diver,
          credits: diver.credits + haul,
          rewardTokens: honored.includes(diver.id)
            ? Math.min(REWARD_TOKEN_CAP, diver.rewardTokens + 1)
            : diver.rewardTokens,
          draftExcludedIds: [...(state.personalInventories[diver.id] ?? []), ...diver.bannedItemIds],
        })),
        completedCombos: [
          ...state.completedCombos,
          comboKey(state.wheel.misfortuneId, state.frontId, state.strainId),
        ],
      }, action)
    }

    case 'ADVANCE': {
      // The squad moves on once every draft is banked; honors and the stats
      // check were settled before the deal.
      if (state.phase !== 'rewards' || state.offerSeed === null || !allDiversPicked(state)) {
        return state
      }
      const missionIndex = state.missionIndex + 1
      const missionInOperation = state.missionInOperation + 1
      if (missionInOperation > missionsPerOperation(state.difficulty)) {
        const nextDifficulty = state.difficulty + 1
        if (nextDifficulty > MAX_DIFFICULTY) {
          return commit(state, {
            missionIndex,
            difficulty: MAX_DIFFICULTY,
            phase: 'complete',
            achieved: true,
            ...resetForNextMission(state),
            misfortuneHistory: [],
            wheel: null,
            frontId: null,
            strainId: null,
            strainAccepted: false,
            strainDecided: false,
          }, action)
        }
        // Operation completed: a fresh operation draws a new front with its
        // first spin. The setup's front pin is a run-long commitment, so it
        // stays pinned, and so do the rerolls a live order is worth.
        const next = resetForNextMission(state)
        return commit(state, {
          missionIndex,
          difficulty: nextDifficulty,
          missionInOperation: 1,
          rerollTokens: rerollTokensFor(state.majorOrder),
          // Not reset by resetOperation: a failure restart can't buy more.
          shortMissionsPaid: undefined,
          ...next,
          ...redealBargains(state, next.divers!, true),
          misfortuneHistory: [],
          wheel: null,
          frontId: null,
          strainId: null,
          strainAccepted: false,
          strainDecided: false,
          misfortuneAccepted: false,
          phase: 'spin',
        }, action)
      }
      // Same operation: the front and its strain persist, but every mission
      // draws a fresh misfortune — the next mission begins at the spin.
      const next = resetForNextMission(state)
      return commit(state, {
        missionIndex,
        missionInOperation,
        ...next,
        ...redealBargains(state, next.divers!, false),
        wheel: null,
        misfortuneAccepted: false,
        phase: 'spin',
      }, action)
    }

    case 'END_DIVE': {
      if (state.phase === 'complete') {
        return state
      }
      return commit(state, { phase: 'complete', resumePhase: state.phase }, action)
    }

    case 'KICK_DIVER': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      // The host anchors the squad — transfer host first to remove them.
      // A kicked diver's pending pact lock or reward pick stops blocking
      // the squad; their inventory parks as a legacy cache.
      if (!diver || diver.id === state.hostId) {
        return state
      }
      return removeDiver(state, diver.id, action)
    }

    case 'LEAVE_DIVE': {
      return removeDiver(state, action.playerId, action)
    }

    case 'CLAIM_CATCHUP_OPTION': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.catchUpOwed <= 0) {
        return state
      }
      // Options roll at the base tier with zero Valor, so no option is ever
      // Liberty's Cross — the item is the option.
      const option = catchUpOptionsFor(state, diver).find(
        candidate => candidate.optionId === action.optionId,
      )
      if (!option) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, catchUpOwed: candidate.catchUpOwed - 1 } : candidate,
      )
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: [...(state.personalInventories[diver.id] ?? []), option.item.id],
      }
      return commit(state, { divers, personalInventories }, action)
    }

    case 'CLAIM_CACHE': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      const cache = availableCaches(state).find(entry => entry.ownerId === action.cacheOwnerId)?.itemIds
      // The cache replaces the promotion wholesale: claiming after rolling
      // options would stack both, so only an untouched promotion allows it.
      if (
        !diver
        || diver.catchUpOwed <= 0
        || diver.catchUpOwed !== diver.catchUpGranted
        || !cache
      ) {
        return state
      }
      const legacyCaches = Object.fromEntries(
        Object.entries(state.legacyCaches).filter(([id]) => id !== action.cacheOwnerId),
      )
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, catchUpOwed: 0 } : candidate,
      )
      const personalInventories = {
        ...state.personalInventories,
        [diver.id]: mergeKit(state.personalInventories[diver.id] ?? [], cache),
      }
      return commit(state, { divers, legacyCaches, personalInventories }, action)
    }

    case 'REROLL_REWARDS': {
      if (state.phase !== 'rewards' || state.offerSeed === null) {
        return state
      }
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.pickedOptionId || diver.rewardBanned || diver.rewardTokens < REWARD_REROLL_COST) {
        return state
      }
      // A redraw must not deal back what the diver banned from this draft.
      const draftExcludedIds = diver.draftExcludedIds
        ? [...new Set([...diver.draftExcludedIds, ...diver.bannedItemIds])]
        : diver.draftExcludedIds
      // "Spins are seeds", but a reroll must actually move: refuse a seed that
      // re-derives the offer it would replace (mirrors REROLL_WHEEL).
      const current = diverOptions(state, diver).map(option => option.optionId).join('|')
      const rerolled = diverOptions(state, { ...diver, draftExcludedIds, rewardRerollSeed: action.seed })
        .map(option => option.optionId)
        .join('|')
      if (rerolled === current) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? {
              ...candidate,
              rewardTokens: candidate.rewardTokens - REWARD_REROLL_COST,
              rewardRerollSeed: action.seed,
              draftExcludedIds,
            }
          : candidate,
      )
      return commit(state, { divers }, action)
    }

    case 'BAN_REWARDS': {
      if (state.phase !== 'rewards' || state.offerSeed === null) {
        return state
      }
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.pickedOptionId || diver.rewardBanned) {
        return state
      }
      const targets = [...new Set(action.optionIds)]
      const cost = targets.length * REWARD_BAN_COST
      if (targets.length === 0 || diver.rewardTokens < cost
        || !targets.every(id => canBanReward(state, diver, id).allowed)) {
        return state
      }
      // The pick survives a ban, so one option has to stay pickable or the
      // draft could never resolve.
      const owned = new Set(state.personalInventories[diver.id] ?? [])
      const left = diverOptions(state, diver).filter(option => option.choice
        || (!targets.includes(option.optionId) && !diver.bannedItemIds.includes(option.item.id) && !owned.has(option.item.id)))
      if (left.length === 0) {
        return state
      }
      const divers = state.divers.map(candidate =>
        candidate.id === diver.id
          ? {
              ...candidate,
              rewardTokens: candidate.rewardTokens - cost,
              bannedItemIds: [...candidate.bannedItemIds, ...targets],
            }
          : candidate,
      )
      return commit(state, { divers }, action)
    }

    case 'SPIN_BONUS': {
      // Host-only, like the Wheel: the seed is what syncs (spins are seeds).
      // One contest per mission, however the stars are edited afterwards.
      if (!debriefOpen(state) || state.bonusSeed !== null || !bonusEligible(state)) {
        return state
      }
      // A lone diver is always the winner, so there is nobody to name.
      const candidates = activeDivers(state)
      return commit(state, {
        bonusSeed: action.seed,
        bonusWinnerIds: candidates.length === 1 ? [candidates[0]!.id] : [],
      }, action)
    }

    case 'AWARD_BONUS': {
      // Host-only: the host reads HD2's stats screen and names the winners of
      // the spun contest. Ties are common, so the action carries the whole
      // list, and it can be renamed until the deal pays the tokens.
      if (!debriefOpen(state) || state.bonusSeed === null) {
        return state
      }
      const winnerIds = [...new Set(action.playerIds)]
      if (!winnerIds.every(id => state.divers.some(diver => diver.id === id))) {
        return state
      }
      const named = state.bonusWinnerIds
      if (winnerIds.length === named.length && winnerIds.every(id => named.includes(id))) {
        return state
      }
      return commit(state, { bonusWinnerIds: winnerIds }, action)
    }

    case 'SET_NAME': {
      const name = action.name.trim().slice(0, MAX_NAME_LENGTH)
      if (!name || !state.divers.some(diver => diver.id === action.playerId)) {
        return state
      }
      return commit(state, {
        divers: state.divers.map(diver =>
          diver.id === action.playerId ? { ...diver, name } : diver,
        ),
      }, action)
    }

    // Presence, not play: stepping away keeps the seat and everything on it,
    // but the squad stops waiting on the diver. The host role moves to a
    // present diver when there is one. Not logged — it is not a game action.
    case 'SET_AWAY': {
      const diver = state.divers.find(candidate => candidate.id === action.playerId)
      if (!diver || diver.away === action.away) {
        return state
      }
      let divers = state.divers.map(candidate =>
        candidate.id === diver.id ? { ...candidate, away: action.away } : candidate,
      )
      let hostId = state.hostId
      if (action.away && hostId === diver.id) {
        const nextHost = divers.find(candidate => !candidate.away && !candidate.bot)
        if (nextHost) {
          hostId = nextHost.id
          divers = divers.map(candidate => ({ ...candidate, isHost: candidate.id === nextHost.id }))
        }
      }
      const phase = state.phase === 'pacts' && pactsSettled(divers) ? 'diving' : state.phase
      return settleForfeit({ ...state, divers, hostId, phase })
    }

    case 'TRANSFER_HOST': {
      if (!state.divers.some(diver => diver.id === action.playerId && !diver.bot)) {
        return state
      }
      return commit(state, {
        hostId: action.playerId,
        divers: state.divers.map(diver => ({ ...diver, isHost: diver.id === action.playerId })),
      }, action)
    }

    // Test tooling. The reducer applies it anywhere, so whoever feeds the
    // reducer decides who may send it: the server refuses it outright where the
    // console is off (shared/debug-access.ts).
    case 'DEBUG': {
      const next = applyDebug(state, action.command)
      // A scenario plays real actions on the way; the log keeps the one command
      // that reproduces them.
      return next === state ? state : commit({ ...next, actionLog: state.actionLog }, {}, action)
    }

    // The union is exhaustive, but a malformed message can reach the reducer
    // at runtime (the server also whitelists): unknown actions are no-ops, not
    // undefined — never let a bad message corrupt state.
    default:
      return state
  }
}
