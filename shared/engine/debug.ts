import { ALL_ITEMS, ITEMS_BY_ID } from '../data/catalog'
import { FRONTS } from '../data/fronts'
import { MISFORTUNES } from '../data/misfortunes'
import { PACTS } from '../data/pacts'
import {
  CATCHUP_CAP,
  CREDIT_SANITIZE_CAP,
  MAX_DIFFICULTY,
  MAX_OPTIONS,
  MAX_PACTS,
  MIN_DIFFICULTY,
  REWARD_TOKEN_CAP,
  SQUAD_SIZE_MAX,
  maxStarsFor,
  missionsPerOperation,
  sampleAvailability,
} from './config'
import { applyPactToggle } from './pacts'
import { STARTING_KITS, VARIANTS, mergeKit, startingItemIds } from './progression'
import { reduce, resetOperation } from './reducer'
import { CEILING_LADDER } from './rewards'
import { deriveSeed } from './rng'
import { createLobbyState, joinDiver, resolveFrontPlan } from './room'
import {
  activeDivers,
  catalogPoolFor,
  dealBargain,
  debriefOpen,
  diverOptions,
  earnedItemsOf,
  forfeitOptionsFor,
  honorsDue,
  pactOfferFor,
  rewardPoolFor,
  teamRiskBreakdown,
} from './selectors'
import { tierListOf } from './tierList'
import { DEBUG_SCENES } from './types'
import type { CrusadeSettings, DebugCommand, DebugScenario, DebugTuning, DiveState, DiverState } from './types'
import { eligibleStrains, strainById } from './wheel'

// Test tooling, never a game rule: the debug console builds any moment of a
// crusade and bends the live numbers. Scenarios are played through the real
// reducer, so what they land on is a state a squad could reach. Every command
// may arrive off the wire, so each one is clamped or ignored, never trusted.

export const DEFAULT_TUNING: Readonly<DebugTuning> = {
  extraValor: 0,
  pactOffer: null,
  pactIds: [],
  draftOptions: null,
  lootTier: null,
  haulMultiplier: 1,
  honorsEveryMission: false,
}

export const DEBUG_VALOR_LIMIT = 20
export const DEBUG_HAUL_LIMIT = 100
export const DEBUG_REROLL_LIMIT = 10

// Gear handed to a diver with nothing to lose, so a forfeit has something to take.
const FORFEIT_STAKE = 4

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clamp(value, min, max, fallback))
}

function tuned(current: DebugTuning, patch: Partial<DebugTuning>): DebugTuning {
  const next = { ...current, ...patch }
  return {
    extraValor: clampInt(next.extraValor, -DEBUG_VALOR_LIMIT, DEBUG_VALOR_LIMIT, 0),
    pactOffer: next.pactOffer === null ? null : clampInt(next.pactOffer, 1, MAX_PACTS, 1),
    pactIds: Array.isArray(next.pactIds)
      ? PACTS.map(pact => pact.id).filter(id => next.pactIds.includes(id)).slice(0, MAX_PACTS)
      : [],
    draftOptions: next.draftOptions === null ? null : clampInt(next.draftOptions, 1, MAX_OPTIONS, 1),
    lootTier: next.lootTier && CEILING_LADDER.includes(next.lootTier) ? next.lootTier : null,
    haulMultiplier: clamp(next.haulMultiplier, 0, DEBUG_HAUL_LIMIT, 1),
    honorsEveryMission: next.honorsEveryMission === true,
  }
}

function retune(state: DiveState, tuning: DebugTuning): DiveState {
  const next = { ...state, debug: tuning }
  // A dealt draft froze its team risk; move it too, so an open draft answers.
  return state.offerTeamRisk === null
    ? next
    : { ...next, offerTeamRisk: teamRiskBreakdown(next).total }
}

function patchDiver(state: DiveState, playerId: string, patch: Partial<DiverState>): DiveState {
  return {
    ...state,
    divers: state.divers.map(diver => diver.id === playerId ? { ...diver, ...patch } : diver),
  }
}

// -- autoplay ----------------------------------------------------------------

function swearPacts(state: DiveState, diver: DiverState, accept: boolean): DiveState {
  const offer = pactOfferFor(state, diver.id).map(pact => pact.id)
  const pactIds = accept
    ? offer.reduce<string[]>((picked, id) => picked.includes(id) ? picked : applyPactToggle(offer, picked, id), [])
    : []
  return reduce(state, { type: 'SET_PACTS', playerId: diver.id, pactIds })
}

function bankReward(state: DiveState, diver: DiverState): DiveState {
  const options = diverOptions(state, diver)
  const option = options.find(entry => !entry.choice) ?? options[0]
  if (!option) {
    return state
  }
  const held = new Set([...(state.personalInventories[diver.id] ?? []), ...diver.bannedItemIds])
  const choiceItemId = option.choice
    ? catalogPoolFor(diver.warbondCodes, tierListOf(state), state.difficulty, diver.specialItemIds)
      .find(item => !held.has(item.id))?.id
    : undefined
  return reduce(state, { type: 'PICK_REWARD', playerId: diver.id, optionId: option.optionId, choiceItemId })
}

// Whatever this diver still owes the squad right now: a pact hand, a draft pick
// or a forfeit.
function playTurn(state: DiveState, playerId: string, accept = true): DiveState {
  const diver = state.divers.find(entry => entry.id === playerId)
  if (!diver || diver.away) {
    return state
  }
  if (state.phase === 'pacts' && !diver.pactsLocked) {
    return swearPacts(state, diver, accept)
  }
  if (state.phase === 'rewards' && !debriefOpen(state) && !diver.pickedOptionId && !diver.rewardBanned) {
    return bankReward(state, diver)
  }
  if (state.phase === 'forfeit' && !diver.forfeitedItemId) {
    const item = forfeitOptionsFor(state, diver)[0]
    return item ? reduce(state, { type: 'FORFEIT_ITEM', playerId, itemId: item.id }) : state
  }
  return state
}

function playEveryone(state: DiveState, accept = true): DiveState {
  return activeDivers(state).reduce((next, diver) => playTurn(next, diver.id, accept), state)
}

// -- scenarios ---------------------------------------------------------------

// Launches the crusade, or relaunches it when the start itself changed: the
// variant and mode decide every diver's kit.
function launched(state: DiveState, scenario: DebugScenario): DiveState {
  const variant = VARIANTS.find(entry => entry.id === scenario.variant)?.id
    ?? state.settings?.variant
    ?? 'medium'
  const asked = scenario.mode === undefined ? state.settings?.mode : scenario.mode
  const mode = STARTING_KITS[variant].startDifficulty > MIN_DIFFICULTY && (asked === 'seaf' || asked === 'penance')
    ? asked
    : undefined
  if (state.settings && state.settings.variant === variant && state.settings.mode === mode) {
    return state
  }
  const settings: CrusadeSettings = { variant, ...(mode ? { mode } : {}), front: state.settings?.front ?? 'rolled' }
  const lobby: DiveState = {
    ...createLobbyState(),
    divers: state.divers,
    hostId: state.hostId,
    tierList: state.tierList,
    debug: state.debug,
  }
  return reduce(lobby, { type: 'START_DIVE', settings, seed: scenario.seed, majorOrder: state.majorOrder })
}

function withFrontPlan(state: DiveState, scenario: DebugScenario): DiveState {
  const plan = scenario.frontPlan
  if (!plan || !state.settings) {
    return state
  }
  const fronts = [scenario.frontId ?? state.majorOrder?.fronts[0] ?? FRONTS[0]!.id]
  // A real order already on the crusade keeps its planets and title.
  const order = plan === 'majorOrder' && state.majorOrder?.live && !scenario.frontId
    ? state.majorOrder
    : { fronts, live: plan === 'majorOrder', title: 'Debug order' }
  const { front, majorOrder } = resolveFrontPlan(plan, order)
  return { ...state, settings: { ...state.settings, front }, majorOrder }
}

// Missions flown to reach this point of the climb; the honors cadence reads it.
function missionsBefore(startDifficulty: number, difficulty: number, missionInOperation: number): number {
  let missions = missionInOperation - 1
  for (let level = startDifficulty; level < difficulty; level++) {
    missions += missionsPerOperation(level)
  }
  return missions
}

// The crusade at the top of the asked mission: wheel unspun, nothing carried
// over from wherever it was.
function openMission(state: DiveState, scenario: DebugScenario): DiveState {
  const lastMission = scenario.scene === 'cleared' || scenario.scene === 'achieved'
  let difficulty = clampInt(scenario.difficulty, MIN_DIFFICULTY, MAX_DIFFICULTY, state.difficulty)
  if (scenario.scene === 'achieved') {
    difficulty = MAX_DIFFICULTY
  }
  else if (scenario.scene === 'cleared') {
    // The top of the ladder has no operation after it, so nothing to clear into.
    difficulty = Math.min(difficulty, MAX_DIFFICULTY - 1)
  }
  const missions = missionsPerOperation(difficulty)
  let missionInOperation = clampInt(scenario.missionInOperation, 1, missions, Math.min(state.missionInOperation, missions))
  if (lastMission) {
    missionInOperation = missions
  }
  else if (scenario.scene === 'strain') {
    missionInOperation = 1
  }
  const { resumePhase: _resumePhase, ...running } = state
  const missionIndex = missionsBefore(STARTING_KITS[state.settings!.variant].startDifficulty, difficulty, missionInOperation)
  const opened: DiveState = {
    ...running,
    ...resetOperation(running),
    achieved: false,
    difficulty,
    missionInOperation,
    missionIndex,
    frontId: null,
    strainId: null,
    shortMissionsPaid: undefined,
    bargainSeed: deriveSeed(scenario.seed, missionIndex + 1),
  }
  return {
    ...opened,
    divers: opened.divers.map(diver => ({
      ...diver,
      bargain: dealBargain(opened, diver, diver.bargain, true),
    })),
  }
}

function spun(state: DiveState, scenario: DebugScenario): DiveState {
  const strain = strainById(scenario.strainId)
  const askedFront = FRONTS.find(front => front.id === scenario.frontId)?.id
  // A strain belongs to one front, so naming it names the front too.
  const spin = reduce(
    { ...state, frontId: strain?.frontId ?? askedFront ?? null },
    { type: 'SPIN_WHEEL', seed: scenario.seed },
  )
  const misfortune = MISFORTUNES.find(entry => entry.id === scenario.misfortuneId)
  let strainId = spin.strainId
  if (strain || scenario.strainId === null) {
    strainId = strain?.id ?? null
  }
  if (scenario.scene === 'strain') {
    strainId ??= eligibleStrains(spin.difficulty, spin.frontId!)[0]?.id ?? null
  }
  return {
    ...spin,
    strainId,
    strainAccepted: false,
    strainDecided: false,
    ...(misfortune
      ? { wheel: { ...spin.wheel!, misfortuneId: misfortune.id }, misfortuneHistory: [misfortune.id] }
      : {}),
  }
}

function stakeGear(state: DiveState): DiveState {
  const personalInventories = { ...state.personalInventories }
  for (const diver of activeDivers(state)) {
    if (earnedItemsOf(state, diver).length > 0) {
      continue
    }
    const held = personalInventories[diver.id] ?? []
    const stake = rewardPoolFor(diver.warbondCodes, tierListOf(state), state.difficulty, diver.specialItemIds)
      .map(item => item.id)
      .filter(id => !held.includes(id))
      .slice(0, FORFEIT_STAKE)
    personalInventories[diver.id] = mergeKit(held, stake)
  }
  return { ...state, personalInventories }
}

function playScenario(start: DiveState, scenario: DebugScenario): DiveState {
  const { scene } = scenario
  const accept = scenario.acceptRisk !== false
  let state = openMission(withFrontPlan(launched(start, scenario), scenario), scenario)
  if (scene === 'spin') {
    return state
  }
  state = spun(state, scenario)
  if (scene === 'decision') {
    return state
  }
  // A directive the squad cannot field is refused, as it is for players; the
  // scenario carries on with it skipped.
  const called = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: accept })
  state = called === state ? reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false }) : called
  if (scene === 'strain') {
    return state
  }
  if (state.phase === 'strain') {
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: accept })
  }
  else if (state.strainId) {
    // Past the operation's first mission the strain call is already history.
    state = { ...state, strainAccepted: accept, strainDecided: true }
  }
  if (scene === 'deal') {
    return state
  }
  state = reduce(state, { type: 'DEAL_PACTS' })
  if (scene === 'pacts') {
    return state
  }
  state = playEveryone(state, accept)
  if (scene === 'diving') {
    return state
  }
  if (scene === 'forfeit') {
    return reduce(stakeGear(state), { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
  }
  state = reduce(state, {
    type: 'REPORT_RESULT',
    outcome: 'success',
    stars: maxStarsFor(state.difficulty),
    timePct: 50,
    samples: { ...sampleAvailability(state.difficulty) },
  })
  if (scene === 'debrief') {
    return state
  }
  if (honorsDue(state)) {
    state = reduce(state, { type: 'SPIN_BONUS', seed: scenario.seed })
    state = reduce(state, { type: 'AWARD_BONUS', playerIds: [state.hostId!] })
  }
  state = reduce(state, { type: 'DEAL_REWARDS' })
  if (scene === 'draft') {
    return state
  }
  state = playEveryone(state)
  return scene === 'achieved' ? reduce(state, { type: 'ADVANCE' }) : state
}

// -- squad -------------------------------------------------------------------

function seatBots(state: DiveState, count: number): DiveState {
  const people = state.divers.filter(diver => !diver.bot).length
  const target = clampInt(count, 0, SQUAD_SIZE_MAX - people, 0)
  let next = state
  for (const bot of state.divers.filter(diver => diver.bot).slice(target)) {
    next = reduce(next, { type: 'LEAVE_DIVE', playerId: bot.id })
    const { [bot.id]: _parked, ...legacyCaches } = next.legacyCaches
    next = { ...next, legacyCaches }
  }
  for (let slot = 1; next.divers.filter(diver => diver.bot).length < target; slot++) {
    const id = `bot-${slot}`
    if (next.divers.some(diver => diver.id === id)) {
      continue
    }
    const seated = joinDiver(next, id, `Bot ${slot}`)
    if (!seated) {
      break
    }
    // A bot never claims its Field Promotion, so it is never owed one.
    next = patchDiver(seated, id, { bot: true, catchUpGranted: 0, catchUpOwed: 0 })
  }
  return next
}

function changeKit(state: DiveState, command: Extract<DebugCommand, { op: 'kit' }>): DiveState {
  const diver = state.divers.find(entry => entry.id === command.playerId)
  if (!diver || !state.settings) {
    return state
  }
  const held = state.personalInventories[diver.id] ?? []
  let kit: string[]
  switch (command.change) {
    case 'add':
      if (!ITEMS_BY_ID.has(command.itemId)) {
        return state
      }
      kit = mergeKit(held, [command.itemId])
      break
    case 'remove':
      kit = held.filter(id => id !== command.itemId)
      break
    case 'everything':
      kit = mergeKit(held, ALL_ITEMS.map(item => item.id))
      break
    case 'surplus':
      kit = mergeKit(startingItemIds(state.settings.variant), diver.supportKit ?? [])
      break
    default:
      return state
  }
  return { ...state, personalInventories: { ...state.personalInventories, [diver.id]: kit } }
}

function setPurse(state: DiveState, command: Extract<DebugCommand, { op: 'purse' }>): DiveState {
  const diver = state.divers.find(entry => entry.id === command.playerId)
  if (!diver) {
    return state
  }
  const promotions = command.promotions === undefined
    ? null
    : clampInt(command.promotions, 0, CATCHUP_CAP, 0)
  return patchDiver(state, diver.id, {
    credits: clampInt(command.credits, 0, CREDIT_SANITIZE_CAP, diver.credits),
    rewardTokens: clampInt(command.rewardTokens, 0, REWARD_TOKEN_CAP, diver.rewardTokens),
    ...(promotions === null ? {} : { catchUpGranted: promotions, catchUpOwed: promotions }),
  })
}

export function applyDebug(state: DiveState, command: DebugCommand): DiveState {
  const marked: DiveState = state.debug ? state : { ...state, debug: { ...DEFAULT_TUNING } }
  switch (command.op) {
    case 'scenario':
      return DEBUG_SCENES.includes(command.scenario.scene)
        && Number.isFinite(command.scenario.seed)
        && activeDivers(state).length > 0
        ? playScenario(marked, command.scenario)
        : state
    case 'tune':
      return retune(marked, tuned(marked.debug!, command.tuning))
    case 'resetTuning':
      return retune(marked, { ...DEFAULT_TUNING })
    case 'bots':
      return seatBots(marked, command.count)
    case 'playBots':
      return marked.divers
        .filter(diver => diver.bot)
        .reduce((next, bot) => playTurn(next, bot.id), marked)
    case 'purse':
      return setPurse(marked, command)
    case 'rerolls':
      return { ...marked, rerollTokens: clampInt(command.count, 0, DEBUG_REROLL_LIMIT, marked.rerollTokens) }
    case 'kit':
      return changeKit(marked, command)
    default:
      return state
  }
}
