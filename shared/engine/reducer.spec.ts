import { describe, expect, it } from 'vitest'
import { ALL_ITEMS, ALL_WARBOND_CODES, ITEMS_BY_ID } from '../data/catalog'
import type { FrontId } from '../data/fronts'
import { PACTS } from '../data/pacts'
import { BONUS_STATS, FRONT_ROLL_RISK, MAJOR_ORDER_RISK, PENANCE_VALOR, REWARD_TOKEN_CAP, STRAIN_RISK, baseTierFor, directiveValorAt, maxStarsFor, armorPackPrice, seafSupportValorAt, missionsPerOperation, MAJOR_ORDER_REROLL_TOKENS, bargainPinCost } from './config'
import { startingItemIds } from './progression'
import { rollSupportKit } from './support'
import { DIVERS_CHOICE_OPTION_ID, bargainKindOf, itemPrice, maxCeiling } from './rewards'
import { createDiveState, reduce } from './reducer'
import { createLobbyState, joinDiver } from './room'
import { BLOCKED_UNDER_MISFORTUNE } from './pacts'
import { eligibleMisfortunes, deriveFront, deriveMisfortune, deriveStrain } from './wheel'
import { actingDiverIds, activeMisfortune, allDiversPicked, armorPackOfferFor, availableCaches, awaitingDiverIds, bargainShelfFor, bargainSlotKinds, bonusEligible, bonusFor, canRerollWheel, catalogPoolFor, catchUpOptionsFor, comboKey, diverCeiling, diverRolledCeiling, draftSizeFor, draftSummaryFor, diverValor, diverOptions, forfeitOptionsFor, modeValorOf, pactOfferFor, setupRiskOf, pactRiskOf, promotionPending, rewardPoolFor, squadSize, debriefOpen, debriefReady, honorsDue, honorsStatus, operationCleared, optionsLostTo, statsRules, teamRiskOf } from './selectors'
import type { DiveState, DiverState, EngineAction } from './types'

const SETTINGS = { variant: 'medium' as const }

function freshState(): DiveState {
  return createDiveState(SETTINGS, 'p1', 'Griffin')
}

function spunState(seed = 42): DiveState {
  return reduce(freshState(), { type: 'SPIN_WHEEL', seed })
}

// The strain decision follows the misfortune on the operation's first mission.
// These tests are about the misfortune/pact economy, so the helper declines
// the strain and leaves team risk to the misfortune alone.
function decidedState(seed = 42, accepted = true): DiveState {
  const decided = reduce(spunState(seed), { type: 'ACCEPT_MISFORTUNE', accepted })
  const answered = decided.phase === 'strain'
    ? reduce(decided, { type: 'ACCEPT_STRAIN', accepted: false })
    : decided
  // The wheel decision holds on the wheel screen until the host deals the hand.
  return answered.phase === 'deal'
    ? reduce(answered, { type: 'DEAL_PACTS' })
    : answered
}

function offerPacts(state: DiveState, diverId = 'p1'): string[] {
  return pactOfferFor(state, diverId).map(pact => pact.id)
}

function outsideOffer(state: DiveState, diverId = 'p1'): string {
  const offered = new Set(offerPacts(state, diverId))
  const outside = PACTS.map(pact => pact.id).find(id => !offered.has(id))
  if (!outside) {
    throw new Error('expected a pact outside the rolled offer')
  }
  return outside
}

function divingState(seed = 42, pactIds: string[] = []): DiveState {
  const decided = decidedState(seed)
  // Only pacts the wheel offered can lock — intersect the requested pick.
  const offered = new Set(offerPacts(decided))
  return reduce(decided, {
    type: 'SET_PACTS',
    playerId: 'p1',
    pactIds: pactIds.filter(id => offered.has(id)),
  })
}

// Settles the debrief the way an honest squad does: the honors contest rolled
// and awarded to the first diver, then the host deals the draft — so a test can
// reach it. Stats rules are held by default.
function settleDebrief(state: DiveState): DiveState {
  let next = state
  if (honorsDue(next)) {
    next = reduce(next, { type: 'SPIN_BONUS', seed: 4242 })
    if (honorsDue(next)) {
      next = reduce(next, { type: 'AWARD_BONUS', playerIds: [state.divers[0]!.id] })
    }
  }
  return reduce(next, { type: 'DEAL_REWARDS' })
}

function withTokens(state: DiveState, playerId: string, tokens: number): DiveState {
  return {
    ...state,
    divers: state.divers.map(diver =>
      diver.id === playerId ? { ...diver, rewardTokens: tokens } : diver,
    ),
  }
}

// Marks the honors contest closed without banking a token — for specs about
// the draft itself, which open only once honors are resolved.
function withHonorsClosed(state: DiveState): DiveState {
  return {
    ...state,
    bonusSeed: state.bonusSeed ?? 1,
    bonusWinnerIds: state.bonusWinnerIds.length > 0 ? state.bonusWinnerIds : [state.divers[0]!.id],
  }
}

function requireDiver(state: DiveState): DiverState {
  const diver = state.divers[0]
  if (!diver) {
    throw new Error('expected the host diver to exist')
  }
  return diver
}

function requireId(value: string | undefined): string {
  if (value === undefined) {
    throw new Error('expected an item id')
  }
  return value
}

// The diver surrenders the first item of their dealt forfeit offer.
function surrender(state: DiveState, playerId = 'p1'): DiveState {
  const diver = state.divers.find(candidate => candidate.id === playerId)
  const item = forfeitOptionsFor(state, diver!)[0]
  if (!item) {
    throw new Error('expected a forfeit offer')
  }
  return reduce(state, { type: 'FORFEIT_ITEM', playerId, itemId: item.id })
}

// Gear a diver earned beyond the starting kit — the only thing a failure can
// take. Reward-pool items the medium start doesn't hand out.
function withEarnedGear(state: DiveState, diverIds: string[] = ['p1'], count = 6): DiveState {
  const starting = new Set(startingItemIds(SETTINGS.variant))
  const earned = rewardPoolFor(ALL_WARBOND_CODES, undefined, 10)
    .filter(item => !starting.has(item.id))
    .slice(0, count)
    .map(item => item.id)
  const personalInventories = { ...state.personalInventories }
  for (const id of diverIds) {
    personalInventories[id] = [...startingItemIds(SETTINGS.variant), ...earned]
  }
  return { ...state, personalInventories }
}

// A diver who won gear beyond the starting kit — only that gear ever parks.
function withEarned(state: DiveState, playerId: string, itemIds: string[]): DiveState {
  return {
    ...state,
    personalInventories: {
      ...state.personalInventories,
      [playerId]: [...(state.personalInventories[playerId] ?? []), ...itemIds],
    },
  }
}

function twoDiverState(): DiveState {
  return {
    ...freshState(),
    divers: [
      { id: 'p1', name: 'A', isHost: true, pactsLocked: false, pactIds: [], failedPactIds: [], pickedOptionId: null, warbondCodes: [], catchUpGranted: 0, catchUpOwed: 0, rewardTokens: 0, credits: 0, bargain: null, bannedItemIds: [], rewardRerollSeed: null, rewardBanned: false, away: false },
      { id: 'p2', name: 'B', isHost: false, pactsLocked: false, pactIds: [], failedPactIds: [], pickedOptionId: null, warbondCodes: [], catchUpGranted: 0, catchUpOwed: 0, rewardTokens: 0, credits: 0, bargain: null, bannedItemIds: [], rewardRerollSeed: null, rewardBanned: false, away: false },
    ],
    personalInventories: {
      p1: startingItemIds(SETTINGS.variant),
      p2: startingItemIds(SETTINGS.variant),
    },
  }
}

function twoDiverDivingState(seed = 42): DiveState {
  let state = reduce(twoDiverState(), { type: 'SPIN_WHEEL', seed })
  state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
  if (state.phase === 'strain') {
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
  }
  state = reduce(state, { type: 'DEAL_PACTS' })
  state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
  return reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
}

const skeletonActions: EngineAction[] = [
  { type: 'START_DIVE', settings: SETTINGS },
  { type: 'SPIN_WHEEL', seed: 1 },
  { type: 'ACCEPT_MISFORTUNE', accepted: true },
  { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 2 },
  { type: 'DEAL_PACTS' },
  { type: 'SET_PACTS', playerId: 'p1', pactIds: ['thirsty'] },
  { type: 'FAIL_PACT', playerId: 'p1', pactId: 'thirsty' },
  { type: 'FAIL_MISFORTUNE' },
  { type: 'SET_WARBONDS', playerId: 'p1', warbondCodes: ['warbond3'] },
  { type: 'REPORT_RESULT', outcome: 'success', stars: 5 },
  { type: 'REPORT_RESULT', outcome: 'failure', stars: 2, timePct: 0.5 },
  { type: 'SET_REPORT', stars: 3 },
  { type: 'RESUME_MISSION' },
  { type: 'RESUME_CRUSADE' },
  { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: 'cqc1onetrueflag' },
  { type: 'PICK_REWARD', playerId: 'p1', optionId: 'x' },
  { type: 'ADVANCE' },
  { type: 'END_DIVE' },
  { type: 'KICK_DIVER', playerId: 'p2' },
  { type: 'SET_NAME', playerId: 'p1', name: 'Griffin' },
  { type: 'TRANSFER_HOST', playerId: 'p2' },
]

describe('reduce (purity + no-op safety)', () => {
  it('never mutates state, even when actions are invalid', () => {
    const frozen = Object.freeze({ ...freshState() })
    for (const action of skeletonActions) {
      expect(() => reduce(frozen, action)).not.toThrow()
    }
  })

  it('treats actions in the wrong phase as no-ops', () => {
    const base = freshState()
    expect(reduce(base, { type: 'ACCEPT_MISFORTUNE', accepted: true })).toBe(base)
    expect(settleDebrief(reduce(base, { type: 'REPORT_RESULT', outcome: 'success', stars: 5 }))).toBe(base)
    expect(reduce(base, { type: 'PICK_REWARD', playerId: 'p1', optionId: 'x' })).toBe(base)
    expect(reduce(base, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: 'cqc1onetrueflag' })).toBe(base)
    expect(reduce(base, { type: 'ADVANCE' })).toBe(base)
    // No pact locks before the wheel decision.
    const spun = spunState(42)
    expect(reduce(spun, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })).toBe(spun)
    const diving = divingState(42)
    expect(reduce(diving, { type: 'SPIN_WHEEL', seed: 1 })).toBe(diving)
    expect(reduce(diving, { type: 'ACCEPT_MISFORTUNE', accepted: false })).toBe(diving)
    expect(reduce(diving, { type: 'REROLL_WHEEL', wheel: 'front', seed: 2 })).toBe(diving)
  })
})

describe('START_DIVE', () => {
  it('applies the variant kit and enters the spin phase', () => {
    const state = freshState()
    expect(state.phase).toBe('spin')
    expect(state.difficulty).toBe(3)
    // Every diver owns the full starting kit — stratagems included.
    expect(state.personalInventories.p1).toEqual(startingItemIds('medium'))
    expect(state.rerollTokens).toBe(1)
  })

  it('is idempotent once settings exist', () => {
    const state = freshState()
    const spun = reduce(state, { type: 'SPIN_WHEEL', seed: 5 })
    const restarted = reduce(spun, { type: 'START_DIVE', settings: SETTINGS })
    expect(restarted).toBe(spun)
  })

  it('grants the SEAF Support Package gear and Valor only in the seaf mode', () => {
    const seaf = createDiveState({ variant: 'suicide', mode: 'seaf' }, 'p1', 'Griffin')
    const pack = requireDiver(seaf).supportKit!
    expect(pack).toHaveLength(11)
    expect(pack).toEqual(rollSupportKit({ variant: 'suicide', mode: 'seaf' }, 'p1', requireDiver(seaf).warbondCodes))
    expect(seaf.personalInventories.p1).toEqual([...startingItemIds('suicide'), ...pack])
    expect(modeValorOf(seaf)).toBe(seafSupportValorAt(7))
    expect(teamRiskOf(seaf)).toBe(seafSupportValorAt(7))

    const penance = createDiveState({ variant: 'suicide', mode: 'penance' }, 'p1', 'Griffin')
    expect(penance.personalInventories.p1).toEqual(startingItemIds('suicide'))
    expect(requireDiver(penance).supportKit).toEqual([])
    expect(modeValorOf(penance)).toBe(PENANCE_VALOR[7])
    expect(teamRiskOf(penance)).toBe(PENANCE_VALOR[7])
  })
})

describe('SPIN_WHEEL / REROLL_WHEEL', () => {
  it('derives the wheel and stores the seed', () => {
    const state = spunState(42)
    // The draw opens the decision window, not the pact window.
    expect(state.phase).toBe('decision')
    expect(state.wheel?.seed).toBe(42)
    expect(state.seedHistory).toEqual([42])
  })

  it('spends a team reroll', () => {
    const state = spunState(42)
    const rerolled = reduce(state, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 44 })
    expect(rerolled.rerollTokens).toBe(0)
    expect(rerolled.seedHistory).toEqual([42, 44])
  })

  it('refuses a reroll that would return the replaced result', () => {
    const state = spunState(42)
    // An exhausted pool falls back to the unfiltered derivation, so the same
    // seed would be a no-op and must not spend the token.
    const exhausted: DiveState = {
      ...state,
      misfortuneHistory: eligibleMisfortunes([startingItemIds('medium')]).map(misfortune => misfortune.id),
    }
    const sameRoll = reduce(exhausted, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 42 })
    expect(sameRoll).toBe(exhausted)
    expect(sameRoll.rerollTokens).toBe(1)
    const sameFront = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed: 42 })
    expect(sameFront).toBe(state)
  })

  it('rejects a reroll with none left', () => {
    const state = reduce(spunState(42), { type: 'REROLL_WHEEL', wheel: 'front', seed: 43 })
    const blocked = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed: 44 })
    expect(blocked).toBe(state)
    expect(canRerollWheel(blocked, 'front').allowed).toBe(false)
  })

  it('charges a reroll even for an already completed combo', () => {
    const state = spunState(42)
    const marked: DiveState = {
      ...state,
      completedCombos: [comboKey(state.wheel!.misfortuneId, state.frontId!, state.strainId)],
    }
    const rerolled = reduce(marked, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 44 })
    expect(rerolled.rerollTokens).toBe(0)
    expect(reduce({ ...marked, rerollTokens: 0 }, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 44 }).wheel?.seed).toBe(42)
  })

  it('rejects rerolls after pacts are locked', () => {
    const state = divingState(42)
    const blocked = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed: 44 })
    expect(blocked).toBe(state)
  })

  it('locks the front after the operation starts; the misfortune stays rerollable', () => {
    let state = divingState(42, ['stimAbstinent'])
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const options = diverOptions(state, requireDiver(state))
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: options[0]!.optionId })
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.missionIndex).toBe(1)
    // Mission 2 begins at the spin — only after the fresh draw is decided does
    // the pact window open, and in it the front reroll is refused.
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 60 })
    expect(state.phase).toBe('decision')

    const blocked = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed: 43 })
    expect(blocked).toBe(state)
    expect(canRerollWheel(state, 'front')).toMatchObject({
      allowed: false,
      reason: 'The front locks in for the whole operation',
    })
    expect(canRerollWheel(state, 'misfortune').allowed).toBe(true)
  })

  it('reopens the front reroll at the start of a new operation', () => {
    // ADVANCE keeps missionIndex climbing while resetting missionInOperation to
    // 1; the opening mission draws a fresh front, so the gate must be
    // per-operation, not global.
    const state: DiveState = { ...spunState(42), missionIndex: 12, missionInOperation: 1 }
    expect(canRerollWheel(state, 'front').allowed).toBe(true)
    const rerolled = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed: 43 })
    expect(rerolled.seedHistory).toEqual([42, 43])
  })

  it('rerolls away from every directive already drawn this operation', () => {
    const state = spunState(42)
    const inventories = [startingItemIds('medium')]
    const current = state.wheel!.misfortuneId
    let priorSeed = 1
    while (deriveMisfortune(priorSeed, inventories).id === current) {
      priorSeed++
    }
    const prior = deriveMisfortune(priorSeed, inventories).id
    let seed = 100
    while (deriveMisfortune(seed, inventories).id !== prior) {
      seed++
    }
    const withHistory: DiveState = { ...state, misfortuneHistory: [current, prior] }
    const rerolled = reduce(withHistory, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed })
    expect(rerolled.wheel?.misfortuneId).not.toBe(current)
    expect(rerolled.wheel?.misfortuneId).not.toBe(prior)
    expect(rerolled.misfortuneHistory).toEqual([current, prior, rerolled.wheel!.misfortuneId])
  })

  it('does not repeat a skipped directive between missions and resets for a new operation', () => {
    const playSuccess = (from: DiveState): DiveState => {
      let next = reduce(from, { type: 'ACCEPT_MISFORTUNE', accepted: false })
      if (next.phase === 'strain') {
        next = reduce(next, { type: 'ACCEPT_STRAIN', accepted: false })
      }
      next = reduce(next, { type: 'DEAL_PACTS' })
      next = reduce(next, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      next = settleDebrief(reduce(next, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
      next = reduce(next, {
        type: 'PICK_REWARD',
        playerId: 'p1',
        optionId: diverOptions(next, requireDiver(next))[0]!.optionId,
      })
      return reduce(next, { type: 'ADVANCE' })
    }

    let state = spunState(11)
    const first = state.wheel!.misfortuneId
    expect(state.misfortuneHistory).toEqual([first])
    state = playSuccess(state)
    expect(state.misfortuneHistory).toEqual([first])

    state = reduce(state, { type: 'SPIN_WHEEL', seed: 12 })
    const second = state.wheel!.misfortuneId
    expect(second).not.toBe(first)
    expect(state.misfortuneHistory).toEqual([first, second])
    state = playSuccess(state)
    expect(state.missionInOperation).toBe(1)
    expect(state.misfortuneHistory).toEqual([])

    state = reduce(state, { type: 'SPIN_WHEEL', seed: 13 })
    expect(state.misfortuneHistory).toEqual([state.wheel!.misfortuneId])
  })

  it('falls back to the full eligible pool only after every directive was drawn', () => {
    const inventories = [startingItemIds('medium')]
    const eligible = eligibleMisfortunes(inventories).map(misfortune => misfortune.id)
    const exhausted: DiveState = { ...freshState(), misfortuneHistory: eligible }
    const state = reduce(exhausted, { type: 'SPIN_WHEEL', seed: 42 })
    expect(state.wheel?.misfortuneId).toBe(deriveMisfortune(42, inventories).id)
    expect(state.misfortuneHistory).toEqual([...eligible, state.wheel!.misfortuneId])
  })

  it('resets directive history on a failure restart', () => {
    const diving = divingState(42)
    const first = diving.wheel!.misfortuneId
    let state = reduce(diving, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    expect(state.phase).toBe('spin')
    expect(state.misfortuneHistory).toEqual([])
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    expect(state.wheel?.misfortuneId).toBe(first)
  })
})

describe('ACCEPT_MISFORTUNE (optional team risk)', () => {
  it('moves the squad from decision to the strain call, then to the host deal', () => {
    const state = spunState(42)
    expect(state.phase).toBe('decision')
    // The operation's first mission hands over to the strain decision, which
    // carries the operation-long commitment.
    const accepted = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    expect(accepted.misfortuneAccepted).toBe(true)
    expect(accepted.phase).toBe('strain')
    expect(accepted.strainId).not.toBeNull()
    const declined = reduce(accepted, { type: 'ACCEPT_STRAIN', accepted: false })
    expect(declined.strainAccepted).toBe(false)
    // The wheel decision holds until the host deals the hand.
    expect(declined.phase).toBe('deal')
    expect(reduce(declined, { type: 'DEAL_PACTS' }).phase).toBe('pacts')
    // The misfortune can still be flipped in the strain window.
    const flipped = reduce(accepted, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    expect(flipped.misfortuneAccepted).toBe(false)
    expect(flipped.phase).toBe('strain')
  })

  it('skips the strain call when no subfaction was drawn', () => {
    const state: DiveState = { ...spunState(42), strainId: null }
    const decided = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    expect(decided.phase).toBe('deal')
    expect(reduce(decided, { type: 'DEAL_PACTS' }).phase).toBe('pacts')
  })

  it('freezes the decision once any pact is locked', () => {
    const locked = divingState(42)
    expect(reduce(locked, { type: 'ACCEPT_MISFORTUNE', accepted: !locked.misfortuneAccepted })).toBe(locked)
  })

  it('resets the decision on a reroll', () => {
    const accepted = decidedState(42)
    const rerolled = reduce(accepted, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 44 })
    expect(rerolled.misfortuneAccepted).toBe(false)
    expect(rerolled.phase).toBe('decision')
    expect(rerolled.wheel?.seed).toBe(44)
  })

  it('refuses a misfortune that would strand a diver below four stratagems', () => {
    // The standard kit fields three airstrikes; Oops, All Airstrikes needs
    // four, so accepting is impossible — declining and rerolling stay open.
    const state: DiveState = {
      ...freshState(),
      difficulty: 6,
      wheel: { seed: 1, misfortuneId: 'oopsAllAirstrikes' },
      phase: 'decision',
    }
    expect(reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })).toBe(state)
    const declined = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    expect(declined.misfortuneAccepted).toBe(false)
    expect(declined.phase).toBe('deal')
  })

  it('accepts a misfortune the squad can field', () => {
    // One more red stratagem than the surplus clears the four-airstrike floor.
    const fresh = freshState()
    const state: DiveState = {
      ...fresh,
      personalInventories: { p1: [...fresh.personalInventories.p1!, 'orbitalprecisionstrike'] },
      difficulty: 6,
      wheel: { seed: 1, misfortuneId: 'oopsAllAirstrikes' },
      phase: 'decision',
    }
    const accepted = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    expect(accepted.misfortuneAccepted).toBe(true)
    expect(accepted.phase).toBe('deal')
  })
})

describe('ACCEPT_STRAIN (optional operation-long team risk)', () => {
  function strainDrawn(seed = 42): DiveState {
    const state = spunState(seed)
    if (!state.strainId) {
      throw new Error('expected a strain draw')
    }
    return state
  }

  function strainDecided(seed = 42, accepted = true): DiveState {
    const decided = reduce(
      reduce(strainDrawn(seed), { type: 'ACCEPT_MISFORTUNE', accepted: true }),
      { type: 'ACCEPT_STRAIN', accepted },
    )
    return reduce(decided, { type: 'DEAL_PACTS' })
  }

  it('adds its team risk to every mission of the operation', () => {
    const decided = strainDecided(42, true)
    expect(decided.phase).toBe('pacts')
    const strainRisk = STRAIN_RISK[decided.strainId!] ?? 0
    const misfortuneRisk = directiveValorAt(decided.wheel!.misfortuneId, decided.difficulty, decided.divers.length)
    expect(strainRisk).toBeGreaterThan(0)
    expect(teamRiskOf(decided)).toBe(misfortuneRisk + strainRisk)

    let state = reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    state = reduce(state, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: requireId(diverOptions(state, requireDiver(state))[0]?.optionId),
    })
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.missionInOperation).toBe(2)

    // Mission 2 inherits the accepted strain: same draw, same risk.
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 60 })
    const missionTwo = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    expect(missionTwo.strainId).toBe(decided.strainId)
    expect(missionTwo.strainAccepted).toBe(true)
    expect(teamRiskOf(missionTwo)).toBe(strainRisk)
    // Later missions never reopen the strain call.
    expect(reduce(missionTwo, { type: 'ACCEPT_STRAIN', accepted: false })).toBe(missionTwo)
  })

  it('declines for free: only the misfortune keeps staking risk', () => {
    const declined = strainDecided(42, false)
    expect(declined.phase).toBe('pacts')
    expect(declined.strainAccepted).toBe(false)
    expect(teamRiskOf(declined)).toBe(directiveValorAt(declined.wheel!.misfortuneId, declined.difficulty, declined.divers.length))
  })

  it('reopens on a failure restart with the same draw', () => {
    let state = reduce(strainDecided(42, true), { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    const strainId = state.strainId
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 1 })
    expect(state.phase).toBe('spin')
    expect(state.strainAccepted).toBe(false)
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 60 })
    expect(state.strainId).toBe(strainId)
    const redecided = reduce(
      reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false }),
      { type: 'ACCEPT_STRAIN', accepted: true },
    )
    expect(redecided.strainAccepted).toBe(true)
  })

  it('clears the strain when the operation completes', () => {
    let state = reduce(strainDecided(42, true), { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    // Medium runs two-mission operations.
    for (let mission = 0; mission < 2; mission++) {
      state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
      state = reduce(state, {
        type: 'PICK_REWARD',
        playerId: 'p1',
        optionId: requireId(diverOptions(state, requireDiver(state))[0]?.optionId),
      })
      state = reduce(state, { type: 'ADVANCE' })
      if (mission === 0) {
        expect(state.strainId).not.toBeNull()
        expect(state.strainAccepted).toBe(true)
        state = reduce(state, { type: 'SPIN_WHEEL', seed: 60 })
        state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
        state = reduce(state, { type: 'DEAL_PACTS' })
        state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      }
    }
    expect(state.difficulty).toBe(4)
    expect(state.frontId).toBeNull()
    expect(state.strainId).toBeNull()
    expect(state.strainAccepted).toBe(false)
  })

  it('rerolls the strain for a token and reopens the call', () => {
    const state = strainDrawn(42)
    let seed = 0
    while (deriveStrain(seed, state.difficulty, state.frontId!)?.id === state.strainId) {
      seed++
    }
    const rerolled = reduce(state, { type: 'REROLL_WHEEL', wheel: 'strain', seed })
    expect(rerolled.strainId).not.toBe(state.strainId)
    expect(rerolled.strainId).toBe(deriveStrain(seed, state.difficulty, state.frontId!)?.id)
    expect(rerolled.strainAccepted).toBe(false)
    expect(rerolled.rerollTokens).toBe(0)
    expect(rerolled.phase).toBe('decision')
  })

  it('refuses a strain reroll that would return the same subfaction', () => {
    const state = strainDrawn(42)
    expect(reduce(state, { type: 'REROLL_WHEEL', wheel: 'strain', seed: 42 })).toBe(state)
    expect(state.rerollTokens).toBe(1)
  })

  it('redraws the strain when the front rerolls', () => {
    const state = strainDrawn(42)
    let seed = 0
    while (deriveFront(seed) === state.frontId) {
      seed++
    }
    const rerolled = reduce(state, { type: 'REROLL_WHEEL', wheel: 'front', seed })
    expect(rerolled.frontId).not.toBe(state.frontId)
    expect(rerolled.strainAccepted).toBe(false)
    expect(rerolled.strainId)
      .toBe(deriveStrain(seed, state.difficulty, rerolled.frontId!)?.id ?? null)
  })

  it('refuses the call once pacts are locked', () => {
    const locked = divingState(42)
    expect(reduce(locked, { type: 'ACCEPT_STRAIN', accepted: true })).toBe(locked)
  })

  it('answers the strain before the misfortune when it is locked first', () => {
    const state = strainDrawn(42)
    const strainFirst = reduce(state, { type: 'ACCEPT_STRAIN', accepted: true })
    // The strain call is answered, but the misfortune still gates pacts.
    expect(strainFirst.phase).toBe('decision')
    expect(strainFirst.strainDecided).toBe(true)
    expect(strainFirst.strainAccepted).toBe(true)
    expect(strainFirst.misfortuneAccepted).toBe(false)

    const both = reduce(strainFirst, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    expect(both.phase).toBe('deal')
    expect(teamRiskOf(both)).toBe(STRAIN_RISK[both.strainId!] ?? 0)
  })
})

describe('DEAL_PACTS (the host gate before the hand)', () => {
  it('deals only once the wheel decision is in', () => {
    const spun = spunState(42)
    expect(reduce(spun, { type: 'DEAL_PACTS' })).toBe(spun)
    const accepting = reduce(spun, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    expect(accepting.phase).toBe('strain')
    // The strain call is still open — nothing to deal yet.
    expect(reduce(accepting, { type: 'DEAL_PACTS' })).toBe(accepting)
  })

  it('moves the held wheel to the pact hand, and SET_PACTS only works after', () => {
    const accepted = reduce(spunState(42), { type: 'ACCEPT_MISFORTUNE', accepted: true })
    const declined = reduce(accepted, { type: 'ACCEPT_STRAIN', accepted: false })
    expect(declined.phase).toBe('deal')
    // The hand cannot be locked while the wheel is still held.
    expect(reduce(declined, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })).toBe(declined)
    const dealt = reduce(declined, { type: 'DEAL_PACTS' })
    expect(dealt.phase).toBe('pacts')
    expect(reduce(dealt, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] }).phase).toBe('diving')
  })

  it('is a no-op outside the held window', () => {
    const dealt = decidedState(42)
    expect(reduce(dealt, { type: 'DEAL_PACTS' })).toBe(dealt)
    const diving = divingState(42)
    expect(reduce(diving, { type: 'DEAL_PACTS' })).toBe(diving)
  })

  it('reopens the gate when a reroll redraws the call', () => {
    const dealt = decidedState(42)
    const rerolled = reduce(dealt, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 7 })
    expect(rerolled.phase).toBe('decision')
    expect(reduce(rerolled, { type: 'DEAL_PACTS' })).toBe(rerolled)
  })
})

describe('SET_PACTS', () => {
  it('locks pacts from the rolled offer and moves to diving (solo)', () => {
    const decided = decidedState(42)
    const pactIds = offerPacts(decided).slice(0, 2)
    expect(pactIds.length).toBeGreaterThan(0)
    const state = reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds })
    expect(state.phase).toBe('diving')
    expect(state.divers[0]?.pactsLocked).toBe(true)
    expect(state.divers[0]?.pactIds).toEqual(pactIds)
  })

  it('rejects pacts outside the diver\'s rolled offer', () => {
    const decided = decidedState(42)
    expect(reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [outsideOffer(decided)] })).toBe(decided)
  })

  it('is a no-op before the wheel decision', () => {
    const spun = spunState(42)
    expect(reduce(spun, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })).toBe(spun)
  })

  it('rejects pacts blocked by the accepted misfortune', () => {
    const accepted = decidedState(42)
    const misfortuneId = accepted.wheel!.misfortuneId
    const blocked = (BLOCKED_UNDER_MISFORTUNE[misfortuneId] ?? [])[0]
    if (!blocked) {
      return
    }
    expect(reduce(accepted, { type: 'SET_PACTS', playerId: 'p1', pactIds: [blocked] })).toBe(accepted)
  })

  it('rejects more pacts than the offer holds, and unknown ids', () => {
    const decided = decidedState(42)
    const tooMany = reduce(decided, {
      type: 'SET_PACTS',
      playerId: 'p1',
      pactIds: PACTS.map(pact => pact.id),
    })
    expect(tooMany).toBe(decided)
    expect(reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: ['ghostPact'] })).toBe(decided)
  })

  it('accepts a pick that projects below the four-slot floor after a directive removed reserve utility', () => {
    // Each seed draws the named directive and offers the named pact. The
    // directive is fieldable on its own; the pact then drops the tracked kit
    // below four. Personal pacts warn instead of refusing the pick.
    const cases = [
      [84, 'noOrbitals', 'primaryConcern'],
      [30, 'noOrbitals', 'antiTankAbstinent'],
      [1, 'noEagles', 'primaryConcern'],
    ] as const
    for (const [seed, misfortuneId, pactId] of cases) {
      const decided = decidedState(seed)
      expect(decided.phase).toBe('pacts')
      expect(decided.wheel?.misfortuneId).toBe(misfortuneId)
      expect(offerPacts(decided)).toContain(pactId)
      const state = reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [pactId] })
      expect(state.phase).toBe('diving')
      expect(state.divers[0]?.pactsLocked).toBe(true)
      expect(state.divers[0]?.pactIds).toEqual([pactId])
    }
  })
})

describe('FAIL_PACT (broken pacts in the field)', () => {
  function divingWithHeldPact(seed = 42): { state: DiveState, pactId: string } {
    const decided = decidedState(seed)
    const pactId = offerPacts(decided)[0]!
    return { state: reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [pactId] }), pactId }
  }

  it('marks a held pact failed during the diving phase', () => {
    const { state, pactId } = divingWithHeldPact()
    expect(state.phase).toBe('diving')
    const failed = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId })
    expect(failed.divers[0]?.failedPactIds).toEqual([pactId])
    // The mark does not move the mission along or unlock anything.
    expect(failed.phase).toBe('diving')
    expect(failed.divers[0]?.pactsLocked).toBe(true)
  })

  it('is a no-op outside diving, for unheld pacts, ghosts, and double marks', () => {
    const decided = decidedState(42)
    const held = offerPacts(decided)[0]!
    expect(reduce(decided, { type: 'FAIL_PACT', playerId: 'p1', pactId: held })).toBe(decided)
    const { state, pactId } = divingWithHeldPact()
    expect(reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: outsideOffer(state) })).toBe(state)
    expect(reduce(state, { type: 'FAIL_PACT', playerId: 'ghost', pactId: pactId })).toBe(state)
    const once = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: pactId })
    expect(reduce(once, { type: 'FAIL_PACT', playerId: 'p1', pactId: pactId })).toBe(once)
  })

  it('voids the failed pact\'s risk in Valor and ceiling', () => {
    const { state, pactId } = divingWithHeldPact()
    const diver = requireDiver(state)
    expect(pactRiskOf(diver, state.difficulty)).toBeGreaterThan(0)
    const failed = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId })
    const failedDiver = requireDiver(failed)
    expect(pactRiskOf(failedDiver, failed.difficulty)).toBe(0)
    expect(diverValor(failed, failedDiver)).toBe(teamRiskOf(failed))
    expect(diverCeiling(failed, failedDiver)).toBe(maxCeiling(failed.difficulty, teamRiskOf(failed)))
  })

  it('forfeits one reward option per failed pact, never below one', () => {
    const decided = decidedState(42)
    const pactIds = offerPacts(decided)
    expect(pactIds.length).toBeGreaterThan(0)
    // Same mission, same report: the only difference is the broken pacts.
    const clean = reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    const cleanReported = settleDebrief(reduce(clean, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const cleanCount = diverOptions(cleanReported, requireDiver(cleanReported)).length
    const broken = pactIds.reduce(
      (state, pactId) => reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId }),
      reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds }),
    )
    const brokenReported = settleDebrief(reduce(broken, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const brokenOptions = diverOptions(brokenReported, requireDiver(brokenReported))
    expect(brokenOptions.length).toBe(Math.max(1, cleanCount - pactIds.length))
    // The draft still completes: a thinner offer never deadlocks ADVANCE.
    const picked = brokenOptions[0]!
    const done = reduce(brokenReported, { type: 'PICK_REWARD', playerId: 'p1', optionId: picked.optionId })
    expect(allDiversPicked(done)).toBe(true)
    expect(reduce(done, { type: 'ADVANCE' }).phase).toBe('spin')
  })

  it('clears failed pacts with the rest of the mission state on advance', () => {
    const { state, pactId } = divingWithHeldPact()
    let next = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId })
    next = settleDebrief(reduce(next, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const option = diverOptions(next, requireDiver(next))[0]
    if (!option) {
      throw new Error('expected at least one reward option')
    }
    next = reduce(next, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })
    next = reduce(next, { type: 'ADVANCE' })
    expect(next.divers[0]?.failedPactIds).toEqual([])
    expect(next.divers[0]?.pactIds).toEqual([])
  })

  it('leaves a zero-Valor failure at the difficulty\'s base tier', () => {
    const { state, pactId } = divingWithHeldPact()
    const failed = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId })
    // Declined wheel: team risk is zero too, so only the base tier remains.
    const declined = { ...failed, misfortuneAccepted: false }
    expect(diverCeiling(declined, requireDiver(declined))).toBe(baseTierFor(declined.difficulty))
  })
})

describe('FAIL_MISFORTUNE (broken team directives in the field)', () => {
  function divingAccepted(seed = 42): DiveState {
    return reduce(decidedState(seed), { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
  }

  it('marks the accepted directive failed once, during the diving phase', () => {
    const state = divingAccepted()
    expect(state.phase).toBe('diving')
    expect(state.misfortuneAccepted).toBe(true)
    const failed = reduce(state, { type: 'FAIL_MISFORTUNE' })
    expect(failed.misfortuneFailed).toBe(true)
    // The mark does not move the mission along or lift the directive's bans.
    expect(failed.phase).toBe('diving')
    expect(activeMisfortune(failed)?.id).toBe(failed.wheel?.misfortuneId)
  })

  it('is a no-op outside diving, on a declined draw, and on a double mark', () => {
    const decided = decidedState(42)
    expect(reduce(decided, { type: 'FAIL_MISFORTUNE' })).toBe(decided)
    const declined: DiveState = { ...divingAccepted(), misfortuneAccepted: false }
    expect(reduce(declined, { type: 'FAIL_MISFORTUNE' })).toBe(declined)
    const once = reduce(divingAccepted(), { type: 'FAIL_MISFORTUNE' })
    expect(reduce(once, { type: 'FAIL_MISFORTUNE' })).toBe(once)
  })

  it('voids the shared risk for the whole squad', () => {
    const state = divingAccepted()
    expect(teamRiskOf(state)).toBeGreaterThan(0)
    const failed = reduce(state, { type: 'FAIL_MISFORTUNE' })
    expect(teamRiskOf(failed)).toBe(0)
  })

  it('forfeits one reward option per diver, never below one', () => {
    const state = divingAccepted()
    const failed = reduce(state, { type: 'FAIL_MISFORTUNE' })
    // Same mission, same report seed: the only difference is the broken
    // directive. At diff 3 a lone team rule never reaches S+, so the star count
    // is unchanged and the cost is exactly one option.
    const clean = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const broken = settleDebrief(reduce(failed, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const cleanCount = diverOptions(clean, requireDiver(clean)).length
    const brokenCount = diverOptions(broken, requireDiver(broken)).length
    expect(brokenCount).toBe(Math.max(1, cleanCount - 1))
    // The draft still completes: a thinner offer never deadlocks ADVANCE.
    const picked = diverOptions(broken, requireDiver(broken))[0]!
    const done = reduce(broken, { type: 'PICK_REWARD', playerId: 'p1', optionId: picked.optionId })
    expect(allDiversPicked(done)).toBe(true)
    expect(reduce(done, { type: 'ADVANCE' }).phase).toBe('spin')
  })

  it('clears the failure mark with the mission reset', () => {
    let state = reduce(divingAccepted(), { type: 'FAIL_MISFORTUNE' })
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const option = diverOptions(state, requireDiver(state))[0]
    if (!option) {
      throw new Error('expected a reward option')
    }
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.misfortuneFailed).toBe(false)
  })
})

describe('SET_WARBONDS (personal ownership)', () => {
  it('defaults every diver to the progression warbonds and no acquisition items', () => {
    const state = freshState()
    expect(state.divers[0]?.warbondCodes.length).toBeGreaterThan(0)
    expect(state.divers[0]?.warbondCodes).not.toContain('warbond0')
    expect(state.divers[0]?.warbondCodes).not.toContain('warbond1')
    expect(state.divers[0]?.specialItemIds).toEqual([])
  })

  it('sets a diver\'s codes and filters unknown ones', () => {
    const state = reduce(freshState(), {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: ['warbond3', 'ghostBond', 'warbond3'],
    })
    expect(state.divers[0]?.warbondCodes).toEqual(['warbond3'])
  })

  it('keeps special channels out of whole warbond codes and filters item ids', () => {
    const state = reduce(freshState(), {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: ['warbond3', 'warbond0', 'warbond1', 'ghostBond'],
      specialItemIds: ['doublefreedom', 'doublefreedom', 'ghostItem', 'sg8punisher', 'warbond3'],
    })
    expect(state.divers[0]?.warbondCodes).toEqual(['warbond3'])
    expect(state.divers[0]?.specialItemIds).toEqual(['doublefreedom'])
  })

  it('preserves special items when a declaration omits them, and clears on an explicit empty list', () => {
    let state = reduce(freshState(), {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: ['warbond3'],
      specialItemIds: ['doublefreedom'],
    })
    state = reduce(state, { type: 'SET_WARBONDS', playerId: 'p1', warbondCodes: ['warbond4'] })
    expect(state.divers[0]?.specialItemIds).toEqual(['doublefreedom'])
    state = reduce(state, {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: ['warbond4'],
      specialItemIds: [],
    })
    expect(state.divers[0]?.specialItemIds).toEqual([])
  })

  it('works in the lobby phase and in any mission phase', () => {
    const lobby = createLobbyState()
    const seated = reduce(joinDiver(lobby, 'p1', 'Griffin')!, {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: ['warbond3'],
    })
    expect(seated.divers[0]?.warbondCodes).toEqual(['warbond3'])
    const diving = divingState(42)
    const changed = reduce(diving, { type: 'SET_WARBONDS', playerId: 'p1', warbondCodes: [] })
    expect(changed.divers[0]?.warbondCodes).toEqual([])
  })

  it('ignores unknown divers', () => {
    const state = freshState()
    expect(reduce(state, { type: 'SET_WARBONDS', playerId: 'ghost', warbondCodes: [] })).toBe(state)
  })
})

describe('REPORT_RESULT (success) → rewards → ADVANCE', () => {
  it('clamps stars to what the difficulty offers', () => {
    const state = divingState(42)
    const maxed = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 5 }))
    expect(maxed.lastReport?.stars).toBe(3)
    const floored = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 0 }))
    expect(floored.lastReport?.stars).toBe(1)
    const failed = reduce(withEarnedGear(state), { type: 'REPORT_RESULT', outcome: 'failure', stars: 5 })
    expect(failed.lastReport?.stars).toBe(0)
  })

  it('generates an offer, records the combo, and advances', () => {
    let state = divingState(42, ['stimAbstinent'])
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 5 }))
    expect(state.phase).toBe('rewards')
    expect(state.lastReport?.stars).toBe(3)
    expect(state.offerSeed).not.toBeNull()
    expect(state.completedCombos).toContain(
      comboKey(state.wheel!.misfortuneId, state.frontId!, state.strainId),
    )

    const options = diverOptions(state, requireDiver(state))
    expect(options.length).toBeGreaterThan(0)
    expect(options.length).toBeLessThanOrEqual(3)

    const picked = options[0]
    if (!picked) {
      throw new Error('expected at least one reward option')
    }
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: picked.optionId })
    expect(allDiversPicked(state)).toBe(true)
    // Stratagems are personal too — every reward lands in the picker's kit.
    expect(state.personalInventories.p1).toContain(picked.item.id)

    state = reduce(state, { type: 'ADVANCE' })
    expect(state.missionIndex).toBe(1)
    expect(state.missionInOperation).toBe(2)
    // The front persists for the whole operation, but mission 2 begins at the
    // spin: a fresh misfortune awaits the squad's decision.
    expect(state.phase).toBe('spin')
    expect(state.wheel).toBeNull()
    expect(state.frontId).not.toBeNull()
    expect(state.divers[0]?.pactIds).toEqual([])
  })

  it('freezes draft options and their odds when divers step away, rejoin or leave', () => {
    const diving = twoDiverDivingState()
    const reported = settleDebrief(reduce(diving, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    const options = reported.divers.map(diver => diverOptions(reported, diver))
    expect(reported.offerTeamRisk).toBe(teamRiskOf(diving))

    const away = reduce(reported, { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(away.divers.map(diver => diverOptions(away, diver))).toEqual(options)
    expect(teamRiskOf(away)).toBe(reported.offerTeamRisk)

    const rejoined = reduce(away, { type: 'SET_AWAY', playerId: 'p2', away: false })
    expect(rejoined.divers.map(diver => diverOptions(rejoined, diver))).toEqual(options)
    expect(teamRiskOf(rejoined)).toBe(reported.offerTeamRisk)

    const kicked = reduce(reported, { type: 'KICK_DIVER', playerId: 'p2' })
    expect(diverOptions(kicked, kicked.divers[0]!)).toEqual(options[0])
    expect(teamRiskOf(kicked)).toBe(reported.offerTeamRisk)

    const legacy: DiveState = { ...away, offerTeamRisk: null }
    expect(teamRiskOf(legacy)).toBeLessThan(reported.offerTeamRisk!)
  })

  it('re-spins only when the operation completes', () => {
    let state = divingState(1)
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    let options = diverOptions(state, requireDiver(state))
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: options[0]!.optionId })
    state = reduce(state, { type: 'ADVANCE' })
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 98 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = settleDebrief(settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 })))
    options = diverOptions(state, requireDiver(state))
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: options[0]!.optionId })
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.difficulty).toBe(4)
    expect(state.missionInOperation).toBe(1)
    expect(state.phase).toBe('spin')
    expect(state.wheel).toBeNull()
    expect(state.frontId).toBeNull()
    expect(state.rerollTokens).toBe(1)
  })

  it('bumps the difficulty after a full operation and completes at 10', () => {
    const base = freshState()
    expect(reduce(base, { type: 'ADVANCE' })).toBe(base)

    let state = divingState(1)
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    // Medium runs 2-mission operations; the front carries over the retry and
    // every mission — retries included — draws a fresh misfortune, so the
    // squad returns to the spin phase.
    for (let i = 0; i < 2; i++) {
      state = reduce(state, { type: 'SPIN_WHEEL', seed: 50 + i })
      state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
      state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
      state = reduce(state, { type: 'DEAL_PACTS' })
      state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 5 }))
      const options = diverOptions(state, requireDiver(state))
      const optionId = options[0]?.optionId
      if (!optionId) {
        throw new Error('expected at least one reward option')
      }
      state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId })
      state = reduce(state, { type: 'ADVANCE' })
    }
    expect(state.difficulty).toBe(4)
    expect(state.missionInOperation).toBe(1)
    expect(state.rerollTokens).toBe(1)
  })
})

describe('Brasch\'s Bargains: credit haul banking and BUY_ITEM', () => {
  const rich = (state: DiveState, credits = 100_000): DiveState =>
    ({ ...state, divers: state.divers.map(diver => ({ ...diver, credits })) })

  // Bargains stays shut until the squad has completed an operation.
  const opened = (state: DiveState): DiveState => ({ ...state, difficulty: state.difficulty + 1 })

  it('banks the sample haul as credits into every diver when the draft is dealt', () => {
    let state = twoDiverState()
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3, timePct: 100, samples: { common: 18, rare: 0, super: 0 } })
    expect(state.phase).toBe('rewards')
    expect(state.divers.map(diver => diver.credits)).toEqual([0, 0])
    state = settleDebrief(state)
    expect(state.divers.map(diver => diver.credits)).toEqual([18, 18])
  })

  it('banks nothing on a failed report', () => {
    const failed = reduce(divingState(42), {
      type: 'REPORT_RESULT',
      outcome: 'failure',
      stars: 1,
      samples: { common: 40, rare: 0, super: 0 },
    })
    expect(requireDiver(failed).credits).toBe(0)
  })

  it('deals every diver a shelf at the crusade start', () => {
    const state = freshState()
    expect(state.bargainSeed).not.toBeNull()
    expect(requireDiver(state).bargain).toEqual({ excludedIds: state.personalInventories.p1, boughtItemId: null, boughtKinds: [], packs: [] })
    expect(bargainShelfFor(state, requireDiver(state))).toHaveLength(3)
  })

  it('buys one item per mission, then offers nothing else', () => {
    let state = rich(opened(freshState()), 500)
    const shelf = bargainShelfFor(state, requireDiver(state))
    const affordable = shelf.find(slot => slot.item && itemPrice(slot.item) <= 500)!.item!
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: affordable.id })
    expect(requireDiver(state).credits).toBe(500 - itemPrice(affordable))
    expect(state.personalInventories.p1).toContain(affordable.id)
    expect(requireDiver(state).bargain).toMatchObject({ boughtItemId: affordable.id, boughtKinds: [bargainKindOf(affordable)] })
    // The shelf keeps its layout: the buy is marked, everything else locks.
    const after = bargainShelfFor(state, requireDiver(state))
    expect(after.map(slot => slot.item?.id)).toEqual(shelf.map(slot => slot.item?.id))
    expect(after.find(slot => slot.item?.id === affordable.id)?.status).toBe('bought')
    expect(after.filter(slot => slot.status === 'locked')).toHaveLength(shelf.length - 1)
    const other = shelf.find(slot => slot.item && slot.item.id !== affordable.id)!.item!
    expect(reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: other.id })).toBe(state)
  })

  it('refuses a buy before the first operation, in the field, without funds, or off the shelf', () => {
    const early = rich(freshState())
    const earlyItem = bargainShelfFor(early, requireDiver(early))[0]!.item!
    expect(reduce(early, { type: 'BUY_ITEM', playerId: 'p1', itemId: earlyItem.id })).toBe(early)
    const state = opened(freshState())
    const item = bargainShelfFor(state, requireDiver(state))[0]!.item!
    expect(reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: item.id })).toBe(state)
    const diving = rich(divingState(42))
    expect(reduce(diving, { type: 'BUY_ITEM', playerId: 'p1', itemId: item.id })).toBe(diving)
    const flush = rich(state)
    expect(reduce(flush, { type: 'BUY_ITEM', playerId: 'p1', itemId: 'definitely-not-stocked' })).toBe(flush)
    expect(reduce(flush, { type: 'BUY_ITEM', playerId: 'p1', itemId: item.id })).not.toBe(flush)
  })

  const tokened = (state: DiveState, rewardTokens = 2): DiveState =>
    ({ ...state, divers: state.divers.map(diver => ({ ...diver, rewardTokens })) })

  const restock = (state: DiveState, seed: number): DiveState =>
    reduce({
      ...state,
      phase: 'rewards',
      offerSeed: seed,
      divers: state.divers.map(diver => ({ ...diver, rewardBanned: true })),
    }, { type: 'ADVANCE' })

  const shelfOf = (state: DiveState) => bargainShelfFor(state, requireDiver(state))

  it('pins a shelf item for a token without moving the rest, and keeps it through restocks', () => {
    let state = tokened(opened(freshState()), 2)
    state = { ...state, difficulty: 7 }
    const before = shelfOf(state)
    const target = before.at(-1)!
    state = reduce(state, { type: 'PIN_ITEM', playerId: 'p1', itemId: target.item!.id })
    expect(requireDiver(state).rewardTokens).toBe(2 - bargainPinCost(target.item!.tier))
    expect(shelfOf(state).map(slot => slot.item?.id)).toEqual(before.map(slot => slot.item?.id))
    expect(shelfOf(state).filter(slot => slot.pinned).map(slot => slot.slotId)).toEqual([target.slotId])
    expect(reduce(state, { type: 'PIN_ITEM', playerId: 'p1', itemId: target.item!.id })).toBe(state)
    for (const seed of [11, 22, 33]) {
      state = restock(state, seed)
      const shelf = shelfOf(state)
      expect(shelf.find(slot => slot.slotId === target.slotId)).toMatchObject({ pinned: true, item: { id: target.item!.id } })
      expect(new Set(shelf.map(slot => slot.item?.id)).size).toBe(shelf.length)
    }
  })

  it('refuses a pin without a token or with the shop shut', () => {
    const broke = opened(freshState())
    const itemId = shelfOf(broke)[0]!.item!.id
    expect(reduce(broke, { type: 'PIN_ITEM', playerId: 'p1', itemId })).toBe(broke)
    const early = tokened(freshState())
    expect(reduce(early, { type: 'PIN_ITEM', playerId: 'p1', itemId })).toBe(early)
  })

  it('pins a locked slot, and ends the pin once the item is bought', () => {
    let state = tokened(rich(opened(freshState())))
    const [first, second] = shelfOf(state)
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: first!.item!.id })
    state = reduce(state, { type: 'PIN_ITEM', playerId: 'p1', itemId: second!.item!.id })
    expect(shelfOf(state)[1]).toMatchObject({ pinned: true, status: 'locked' })
    state = restock(state, 11)
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: second!.item!.id })
    expect(shelfOf(state)[1]).toMatchObject({ status: 'bought', item: { id: second!.item!.id } })
    state = restock(state, 22)
    expect(requireDiver(state).bargain!.pins).toBeUndefined()
  })

  it('keeps a pinned item on show while its kind is held back', () => {
    let state = tokened(rich({ ...freshState(), difficulty: 7 }))
    const stratagems = shelfOf(state).filter(slot => slot.kind === 'stratagem')
    const pinned = stratagems[1]!.item!.id
    state = reduce(state, { type: 'PIN_ITEM', playerId: 'p1', itemId: pinned })
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: stratagems[0]!.item!.id })
    state = restock(state, 11)
    expect(shelfOf(state).find(slot => slot.item?.id === pinned)).toMatchObject({ pinned: true, status: 'heldBack' })
    expect(reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: pinned })).toBe(state)
  })

  it('unpins without refunding the token', () => {
    let state = tokened(opened(freshState()))
    const itemId = shelfOf(state)[0]!.item!.id
    state = reduce(state, { type: 'PIN_ITEM', playerId: 'p1', itemId })
    state = reduce(state, { type: 'UNPIN_ITEM', playerId: 'p1', itemId })
    expect(shelfOf(state).some(slot => slot.pinned)).toBe(false)
    expect(requireDiver(state).rewardTokens).toBe(2 - bargainPinCost(shelfOf(state)[0]!.item!.tier))
  })

  it('restocks every mission, holding a bought kind back until the next operation', () => {
    const playMission = (from: DiveState, seed: number): DiveState => {
      let state = reduce(from, { type: 'SPIN_WHEEL', seed })
      state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
      if (state.phase === 'strain') {
        state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
      }
      state = reduce(state, { type: 'DEAL_PACTS' })
      state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
      return reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: diverOptions(state, requireDiver(state))[0]!.optionId })
    }
    let state = rich(opened(freshState()))
    const primary = bargainShelfFor(state, requireDiver(state)).find(slot => slot.kind === 'primary')!.item!
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: primary.id })

    state = playMission(state, 42)
    const seed = state.bargainSeed
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.missionInOperation).toBe(2)
    expect(state.bargainSeed).not.toBe(seed)
    // A fresh shelf, minus the kind bought this operation.
    const second = bargainShelfFor(state, requireDiver(state))
    expect(second.map(slot => [slot.kind, slot.status])).toEqual([
      ['primary', 'heldBack'],
      ['secondary', 'open'],
      ['throwable', 'open'],
    ])
    expect(second[0]!.item).toBeNull()
    expect(requireDiver(state).bargain).toMatchObject({ boughtItemId: null, boughtKinds: ['primary'] })

    // A new operation brings every kind back.
    state = playMission(state, 43)
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.difficulty).toBe(opened(freshState()).difficulty + 1)
    expect(requireDiver(state).bargain?.boughtKinds).toEqual([])
    expect(bargainShelfFor(state, requireDiver(state)).map(slot => slot.kind)).toEqual(bargainSlotKinds(state.difficulty))
    expect(requireDiver(state).bargain?.excludedIds).toContain(primary.id)
  })

  it('restocks on a failure restart but keeps the operation\'s bought kinds', () => {
    let state = rich(opened(freshState()))
    const primary = bargainShelfFor(state, requireDiver(state)).find(slot => slot.kind === 'primary')!.item!
    state = reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: primary.id })
    const seed = state.bargainSeed
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    if (state.phase === 'strain') {
      state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    }
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    if (state.phase === 'forfeit') {
      state = surrender(state)
    }
    expect(state.phase).toBe('spin')
    expect(state.bargainSeed).not.toBe(seed)
    expect(requireDiver(state).bargain).toMatchObject({ boughtItemId: null, boughtKinds: ['primary'] })
  })

  it('opens repeat Armor Packs at an escalating price and leaves the shelf buyable', () => {
    let state = rich(opened(freshState()))
    const firstPrice = armorPackPrice(state.difficulty, 0)
    const secondPrice = armorPackPrice(state.difficulty, 1)
    const before = new Set(state.personalInventories.p1)
    expect(secondPrice).toBeGreaterThan(firstPrice)

    state = reduce(state, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })
    expect(requireDiver(state).credits).toBe(100_000 - firstPrice)
    const first = requireDiver(state).bargain!.packs[0]!
    expect(first.itemIds).toHaveLength(3)
    expect(new Set(first.itemIds).size).toBe(3)
    expect(first.itemIds.every(id => ITEMS_BY_ID.get(id)?.category === 'armorPassive')).toBe(true)
    for (const id of first.itemIds) {
      expect(before.has(id)).toBe(false)
      expect(state.personalInventories.p1).toContain(id)
    }
    // Side stock, not a shelf slot: the one-buy limit is untouched.
    expect(requireDiver(state).bargain!.boughtItemId).toBeNull()
    expect(bargainShelfFor(state, requireDiver(state)).every(slot => slot.status === 'open')).toBe(true)

    // A second pack in the same operation costs more and never repeats a card.
    state = reduce(state, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })
    expect(requireDiver(state).credits).toBe(100_000 - firstPrice - secondPrice)
    const packs = requireDiver(state).bargain!.packs
    expect(packs).toHaveLength(2)
    const pulled = packs.flatMap(pack => pack.itemIds)
    expect(pulled).toHaveLength(6)
    expect(new Set(pulled).size).toBe(6)

    const shelfItem = bargainShelfFor(state, requireDiver(state))[0]!.item!
    expect(reduce(state, { type: 'BUY_ITEM', playerId: 'p1', itemId: shelfItem.id })).not.toBe(state)
  })

  it('refuses an Armor Pack before the first operation, in the field, or without funds', () => {
    const early = rich(freshState())
    expect(reduce(early, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })).toBe(early)
    const diving = rich(divingState(42))
    expect(reduce(diving, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })).toBe(diving)
    const broke = opened(freshState())
    expect(reduce(broke, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })).toBe(broke)
  })

  it('keeps the packs and their rising price across the operation boundary', () => {
    const playMission = (from: DiveState, seed: number): DiveState => {
      let state = reduce(from, { type: 'SPIN_WHEEL', seed })
      state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
      if (state.phase === 'strain') {
        state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
      }
      state = reduce(state, { type: 'DEAL_PACTS' })
      state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
      return reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: diverOptions(state, requireDiver(state))[0]!.optionId })
    }
    let state = reduce(rich(opened(freshState())), { type: 'BUY_ARMOR_PACK', playerId: 'p1' })
    state = reduce(state, { type: 'BUY_ARMOR_PACK', playerId: 'p1' })
    const packs = requireDiver(state).bargain!.packs
    expect(packs).toHaveLength(2)

    state = settleDebrief(playMission(state, 42))
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.missionInOperation).toBe(2)
    expect(requireDiver(state).bargain!.packs).toEqual(packs)

    state = settleDebrief(playMission(state, 43))
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.difficulty).toBe(opened(freshState()).difficulty + 1)
    // The new operation restocks the shelf, not the pack tally: the next pack
    // keeps climbing instead of falling back to the band's base price.
    expect(requireDiver(state).bargain!.packs).toEqual(packs)
    const offer = armorPackOfferFor(state, requireDiver(state))
    expect(offer).toMatchObject({ packsOpened: 2, price: armorPackPrice(state.difficulty, 2) })
    expect(offer.price).toBeGreaterThan(armorPackPrice(state.difficulty, 0))
  })
})

describe('REPORT_RESULT (failure) → forfeit', () => {
  function failedState(seed = 42): DiveState {
    return reduce(withEarnedGear(divingState(seed)), { type: 'REPORT_RESULT', outcome: 'failure', stars: 2 })
  }

  function failedSquad(): DiveState {
    const base = twoDiverState()
    const state: DiveState = {
      ...withEarnedGear(base, ['p1', 'p2']),
      phase: 'diving',
      wheel: { seed: 9, misfortuneId: 'noBackpacks' },
      frontId: 'terminids',
    }
    return reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 1 })
  }

  it('deals each diver an offer of earned gear and restarts the operation once they choose', () => {
    let state = failedState()
    const frontBefore = state.frontId
    expect(state.phase).toBe('forfeit')
    const kit = state.personalInventories.p1 ?? []
    const starting = new Set(startingItemIds(SETTINGS.variant))
    const offer = forfeitOptionsFor(state, requireDiver(state))
    expect(offer.length).toBeGreaterThan(0)
    for (const item of offer) {
      expect(kit).toContain(item.id)
      expect(starting.has(item.id)).toBe(false)
    }

    const chosen = offer[0]!
    state = reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: chosen.id })
    expect(state.personalInventories.p1).not.toContain(chosen.id)
    expect(state.personalInventories.p1).toHaveLength(kit.length - 1)
    expect(state.phase).toBe('spin')
    expect(state.wheel).toBeNull()
    expect(state.frontId).toBe(frontBefore)
    expect(state.missionInOperation).toBe(1)
    expect(state.rerollTokens).toBe(1)
    expect(requireDiver(state).forfeitedItemId).toBeNull()
  })

  it('rolls every squadmate their own pack from their own warbonds', () => {
    const lobby = joinDiver(createLobbyState(), 'p1', 'Griffin')!
    const squad = joinDiver(lobby, 'p2', 'Ash')!
    const owned = reduce(squad, { type: 'SET_WARBONDS', playerId: 'p2', warbondCodes: ['warbond3'] })
    const started = reduce(owned, { type: 'START_DIVE', settings: { variant: 'hard', mode: 'seaf' }, seed: 1 })
    const [first, second] = started.divers
    expect(first!.supportKit).not.toEqual(second!.supportKit)
    for (const id of second!.supportKit!) {
      const code = ITEMS_BY_ID.get(id)!.warbondCode
      expect(code === 'none' || code === 'warbond3').toBe(true)
    }
  })

  it('puts the SEAF support pack on the block before any reward is banked', () => {
    const settings = { variant: 'hard' as const, mode: 'seaf' as const }
    const base = reduce(createDiveState(settings, 'p1', 'Griffin'), { type: 'SPIN_WHEEL', seed: 42 })
    const diving: DiveState = { ...base, phase: 'diving' }
    const support = new Set(requireDiver(base).supportKit)
    const state = reduce(diving, { type: 'REPORT_RESULT', outcome: 'failure', stars: 1 })
    expect(state.phase).toBe('forfeit')
    const offer = forfeitOptionsFor(state, requireDiver(state))
    expect(offer.length).toBeGreaterThan(0)
    for (const item of offer) {
      expect(support.has(item.id)).toBe(true)
    }
  })

  it('never puts the starting kit on the block', () => {
    const state = failedState()
    const starting = new Set(startingItemIds(SETTINGS.variant))
    const earned = (state.personalInventories.p1 ?? []).filter(id => !starting.has(id))
    for (const item of forfeitOptionsFor(state, requireDiver(state))) {
      expect(earned).toContain(item.id)
    }
  })

  it('offers up to one item per star the difficulty can award, never repeating one', () => {
    const state = failedState()
    const offer = forfeitOptionsFor(state, requireDiver(state))
    expect(offer).toHaveLength(maxStarsFor(state.difficulty))
    expect(new Set(offer.map(item => item.id)).size).toBe(offer.length)
  })

  it('derives the same offer on every client and varies it per diver', () => {
    const state = failedSquad()
    const [first, second] = state.divers
    expect(forfeitOptionsFor(state, first!)).toEqual(forfeitOptionsFor({ ...state }, { ...first! }))
    expect(forfeitOptionsFor(state, second!).map(item => item.id))
      .not.toEqual(forfeitOptionsFor(state, first!).map(item => item.id))
  })

  it('caps the offer at the diver\'s rolled Valor ceiling', () => {
    const state = failedState()
    const diver = requireDiver(state)
    const rank: Record<string, number> = { c: 0, b: 1, a: 2, s: 3 }
    const ceiling = diverRolledCeiling(state, diver)
    const ceilingRank = rank[ceiling === 'S+' ? 's' : ceiling.toLowerCase()]!
    // Earned gear in every tier: only what the ceiling reaches may be offered.
    const starting = new Set(startingItemIds(SETTINGS.variant))
    const rich = rewardPoolFor(ALL_WARBOND_CODES, undefined, 10).filter(item => !starting.has(item.id)).map(item => item.id)
    const stocked = { ...state, personalInventories: { p1: rich } }
    const offer = forfeitOptionsFor(stocked, diver)
    expect(offer.length).toBeGreaterThan(0)
    for (const item of offer) {
      expect(rank[item.tier]).toBeLessThanOrEqual(ceilingRank)
    }
  })

  it('refuses an item outside the offer, a repeat pick or an unknown diver', () => {
    const state = failedState()
    const offered = new Set(forfeitOptionsFor(state, requireDiver(state)).map(item => item.id))
    const outside = (state.personalInventories.p1 ?? []).find(id => !offered.has(id))
    expect(outside).toBeDefined()
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: outside! })).toBe(state)
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: startingItemIds(SETTINGS.variant)[0]! })).toBe(state)
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: 'ghostgun' })).toBe(state)
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'ghost', itemId: 'cqc1onetrueflag' })).toBe(state)
  })

  it('waits for every present diver, then removes each pick together', () => {
    let state = failedSquad()
    expect(state.phase).toBe('forfeit')
    expect(awaitingDiverIds(state).sort()).toEqual(['p1', 'p2'])
    const kitSize = state.personalInventories.p1!.length

    const p1Offer = forfeitOptionsFor(state, state.divers[0]!)
    state = surrender(state, 'p1')
    // The first pick holds: p2 is still choosing and nothing left any kit yet.
    expect(state.phase).toBe('forfeit')
    expect(awaitingDiverIds(state)).toEqual(['p2'])
    expect(state.personalInventories.p1).toHaveLength(kitSize)
    // A diver cannot swap their choice once made.
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: p1Offer[1]!.id })).toBe(state)

    state = surrender(state, 'p2')
    expect(state.phase).toBe('spin')
    expect(state.personalInventories.p1).toHaveLength(kitSize - 1)
    expect(state.personalInventories.p2).toHaveLength(kitSize - 1)
  })

  it('stops waiting on a diver who steps away, and they keep their kit', () => {
    let state = failedSquad()
    const kitSize = state.personalInventories.p2!.length
    state = surrender(state, 'p1')
    state = reduce(state, { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(state.phase).toBe('spin')
    expect(state.personalInventories.p1).toHaveLength(kitSize - 1)
    expect(state.personalInventories.p2).toHaveLength(kitSize)
  })

  it('restarts at once when no diver has earned anything', () => {
    const reported = reduce(divingState(42), { type: 'REPORT_RESULT', outcome: 'failure', stars: 1 })
    expect(reported.phase).toBe('spin')
    expect(reported.wheel).toBeNull()
    expect(reported.frontId).not.toBeNull()
    expect(reported.personalInventories.p1).toEqual(startingItemIds(SETTINGS.variant))
  })

  it('still deals an offer to a forfeit-phase state saved before failures rolled an offer seed', () => {
    const state = failedState()
    const legacy: DiveState = { ...state, offerSeed: null }
    expect(forfeitOptionsFor(legacy, requireDiver(legacy)).map(item => item.id))
      .toEqual(forfeitOptionsFor(state, requireDiver(state)).map(item => item.id))
  })

  it('deals a mid-mission joiner a forfeit offer from the gear they earned', () => {
    let state = twoDiverState()
    state = {
      ...state,
      phase: 'diving',
      wheel: { seed: 9, misfortuneId: 'noBackpacks' },
      frontId: 'terminids',
    }
    state = joinDiver(state, 'late', 'Latecomer')!
    state = withEarnedGear(state, ['late'])
    const failed = reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 1 })
    expect(failed.phase).toBe('forfeit')
    const late = failed.divers.find(diver => diver.id === 'late')
    if (!late) {
      throw new Error('expected the late joiner to be seated')
    }
    expect(forfeitOptionsFor(failed, late).length).toBeGreaterThan(0)
    expect(awaitingDiverIds(failed)).toContain('late')
  })

  it('cannot forfeit outside the forfeit phase', () => {
    const state = divingState(42)
    expect(reduce(state, { type: 'FORFEIT_ITEM', playerId: 'p1', itemId: 'cqc1onetrueflag' })).toBe(state)
  })
})

describe('identity actions', () => {
  it('SET_NAME updates the diver', () => {
    const state = reduce(freshState(), { type: 'SET_NAME', playerId: 'p1', name: '  Diver One  ' })
    expect(state.divers[0]?.name).toBe('Diver One')
    const blank = freshState()
    expect(reduce(blank, { type: 'SET_NAME', playerId: 'p1', name: '   ' })).toBe(blank)
  })

  it('TRANSFER_HOST moves host flags', () => {
    const withTwo: DiveState = {
      ...freshState(),
      divers: [
        { id: 'p1', name: 'A', isHost: true, pactsLocked: false, pactIds: [], failedPactIds: [], pickedOptionId: null, warbondCodes: [], catchUpGranted: 0, catchUpOwed: 0, rewardTokens: 0, credits: 0, bargain: null, bannedItemIds: [], rewardRerollSeed: null, rewardBanned: false, away: false },
        { id: 'p2', name: 'B', isHost: false, pactsLocked: false, pactIds: [], failedPactIds: [], pickedOptionId: null, warbondCodes: [], catchUpGranted: 0, catchUpOwed: 0, rewardTokens: 0, credits: 0, bargain: null, bannedItemIds: [], rewardRerollSeed: null, rewardBanned: false, away: false },
      ],
    }
    const moved = reduce(withTwo, { type: 'TRANSFER_HOST', playerId: 'p2' })
    expect(moved.hostId).toBe('p2')
    expect(moved.divers.map(diver => diver.isHost)).toEqual([false, true])
  })

  it('END_DIVE ends the session and RESUME_CRUSADE reopens it where it stopped', () => {
    const live = reduce(freshState(), { type: 'SPIN_WHEEL', seed: 42 })
    const state = reduce(live, { type: 'END_DIVE' })
    expect(state.phase).toBe('complete')
    expect(state.resumePhase).toBe(live.phase)
    expect(reduce(state, { type: 'END_DIVE' })).toBe(state)
    const resumed = reduce(state, { type: 'RESUME_CRUSADE' })
    expect(resumed.phase).toBe(live.phase)
    expect(resumed.wheel).toEqual(live.wheel)
    expect(resumed.resumePhase).toBeUndefined()
    expect(reduce(resumed, { type: 'RESUME_CRUSADE' })).toBe(resumed)
  })

  it('refuses to resume an achieved crusade', () => {
    const achieved: DiveState = { ...freshState(), phase: 'complete', achieved: true }
    expect(reduce(achieved, { type: 'RESUME_CRUSADE' })).toBe(achieved)
  })

  it('reopens an older ended save without resumePhase from a safe phase', () => {
    const live = reduce(freshState(), { type: 'SPIN_WHEEL', seed: 42 })
    const legacy = { ...live, phase: 'complete' as const }
    const resumed = reduce(legacy, { type: 'RESUME_CRUSADE' })
    expect(resumed.phase).toBe(live.phase)
    expect(resumed.wheel).toEqual(live.wheel)
  })
})

describe('KICK_DIVER', () => {
  it('removes the diver, parks their earned gear as a legacy cache', () => {
    const state = reduce(withEarned(twoDiverState(), 'p2', ['uavrecon']), { type: 'KICK_DIVER', playerId: 'p2' })
    expect(state.divers.map(diver => diver.id)).toEqual(['p1'])
    expect(state.personalInventories.p2).toBeUndefined()
    expect(state.legacyCaches.p2).toEqual({ name: 'B', itemIds: ['uavrecon'] })
    expect(state.personalInventories.p1?.length).toBeGreaterThan(0)
  })

  it('cannot kick the host or a diver who is not seated', () => {
    const base = twoDiverState()
    expect(reduce(base, { type: 'KICK_DIVER', playerId: 'p1' })).toBe(base)
    expect(reduce(base, { type: 'KICK_DIVER', playerId: 'ghost' })).toBe(base)
  })

  it('kicks from the lobby before the crusade starts', () => {
    const lobby = joinDiver(joinDiver(createLobbyState(), 'p1', 'A')!, 'p2', 'B')
    if (!lobby) {
      throw new Error('expected both divers seated')
    }
    const kicked = reduce(lobby, { type: 'KICK_DIVER', playerId: 'p2' })
    expect(kicked.divers).toHaveLength(1)
    const started = reduce(kicked, { type: 'START_DIVE', settings: SETTINGS })
    expect(started.phase).toBe('spin')
    expect(Object.keys(started.personalInventories)).toEqual(['p1'])
  })

  it('a kicked diver no longer blocks the pact window', () => {
    const spun = reduce(twoDiverState(), { type: 'SPIN_WHEEL', seed: 42 })
    const decided = reduce(
      reduce(
        reduce(spun, { type: 'ACCEPT_MISFORTUNE', accepted: true }),
        { type: 'ACCEPT_STRAIN', accepted: false },
      ),
      { type: 'DEAL_PACTS' },
    )
    const halfLocked = reduce(decided, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    expect(halfLocked.phase).toBe('pacts')
    const kicked = reduce(halfLocked, { type: 'KICK_DIVER', playerId: 'p2' })
    expect(kicked.phase).toBe('diving')

    const stillDeciding = reduce(spun, { type: 'KICK_DIVER', playerId: 'p2' })
    expect(stillDeciding.phase).toBe('decision')
  })

  it('a kicked diver no longer blocks the reward draft', () => {
    let state = reduce(twoDiverState(), { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
    state = settleDebrief(reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
    expect(state.phase).toBe('rewards')
    const options = diverOptions(state, requireDiver(state))
    state = reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: requireId(options[0]?.optionId) })
    expect(reduce(state, { type: 'ADVANCE' })).toBe(state)
    state = reduce(state, { type: 'KICK_DIVER', playerId: 'p2' })
    state = reduce(state, { type: 'ADVANCE' })
    expect(state.phase).toBe('spin')
  })
})

describe('LEAVE_DIVE', () => {
  it('parks the leaver\u2019s earned gear as a legacy cache and frees the squad', () => {
    const state = reduce(withEarned(twoDiverState(), 'p2', ['uavrecon', 'uavrecon']), { type: 'LEAVE_DIVE', playerId: 'p2' })
    expect(state.divers.map(diver => diver.id)).toEqual(['p1'])
    expect(state.legacyCaches.p2).toEqual({ name: 'B', itemIds: ['uavrecon'] })
    expect(state.personalInventories.p2).toBeUndefined()
  })

  it('parks nothing for a leaver who only held the starting kit', () => {
    const state = reduce(twoDiverState(), { type: 'LEAVE_DIVE', playerId: 'p2' })
    expect(state.legacyCaches).toEqual({})
  })

  it('transfers host to the earliest joiner when the host leaves', () => {
    const state = reduce(withEarned(twoDiverState(), 'p1', ['uavrecon']), { type: 'LEAVE_DIVE', playerId: 'p1' })
    expect(state.divers.map(diver => diver.id)).toEqual(['p2'])
    expect(state.hostId).toBe('p2')
    expect(state.divers[0]?.isHost).toBe(true)
    expect(state.legacyCaches.p1).toEqual({ name: 'A', itemIds: ['uavrecon'] })
  })

  it('never empties the room: the last diver cannot leave', () => {
    const state = reduce(twoDiverState(), { type: 'LEAVE_DIVE', playerId: 'p1' })
    expect(reduce(state, { type: 'LEAVE_DIVE', playerId: 'p2' })).toBe(state)
  })

  it('parks no empty cache from a lobby departure', () => {
    const lobby = joinDiver(joinDiver(createLobbyState(), 'p1', 'A')!, 'p2', 'B')
    if (!lobby) {
      throw new Error('expected both divers seated')
    }
    const left = reduce(lobby, { type: 'LEAVE_DIVE', playerId: 'p2' })
    expect(left.divers.map(diver => diver.id)).toEqual(['p1'])
    expect(left.legacyCaches).toEqual({})
  })

  it('a departing unknown diver is a no-op', () => {
    const base = twoDiverState()
    expect(reduce(base, { type: 'LEAVE_DIVE', playerId: 'ghost' })).toBe(base)
  })
})

describe('Field Promotion (mid-crusade catch-up)', () => {
  // Fixture shortcut: drive the crusade to difficulty 7 (standard starts at
  // 3 → four operations behind), then seat a late joiner at the spin.
  function catchUpState(difficulty = 7): DiveState {
    let state = createDiveState(SETTINGS, 'p1', 'Griffin')
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = { ...state, difficulty, missionIndex: 9, phase: 'spin', wheel: null }
    return joinDiver(state, 'late', 'Latecomer')!
  }

  function lateDiver(state: DiveState): DiverState {
    const diver = state.divers.find(candidate => candidate.id === 'late')
    if (!diver) {
      throw new Error('expected the late joiner to be seated')
    }
    return diver
  }

  it('banks one base-tier option per pick until the promotion is spent', () => {
    const state = catchUpState()
    expect(lateDiver(state).catchUpOwed).toBe(4)
    let updated = state
    // Every claim re-rolls a fresh, full-size offer that excludes held items.
    const offers: string[][] = []
    for (let pick = 0; pick < 4; pick++) {
      const options = catchUpOptionsFor(updated, lateDiver(updated))
      expect(options).toHaveLength(lateDiver(state).catchUpGranted)
      expect(options.map(candidate => candidate.optionId))
        .not.toContain(updated.personalInventories.late!.at(-1))
      offers.push(options.map(candidate => candidate.optionId))
      const option = options[0]
      if (!option) {
        throw new Error('expected a catch-up option')
      }
      updated = reduce(updated, {
        type: 'CLAIM_CATCHUP_OPTION',
        playerId: 'late',
        optionId: option.optionId,
      })
    }
    expect(new Set(offers.map(offer => offer.join()))).toHaveProperty('size', 4)
    expect(lateDiver(updated).catchUpOwed).toBe(0)
    expect(catchUpOptionsFor(updated, lateDiver(updated))).toEqual([])
    expect(updated.personalInventories.late!.length).toBeGreaterThan(startingItemIds(SETTINGS.variant).length)
  })

  it('rejects options outside the rolled offer and picks when not owed', () => {
    const state = catchUpState()
    const offered = new Set(catchUpOptionsFor(state, lateDiver(state)).map(option => option.optionId))
    const outside = ALL_ITEMS.map(item => item.id).find(id => !offered.has(id))
    if (!outside) {
      throw new Error('expected an item outside the offer')
    }
    expect(reduce(state, { type: 'CLAIM_CATCHUP_OPTION', playerId: 'late', optionId: outside })).toBe(state)
    expect(reduce(state, { type: 'CLAIM_CATCHUP_OPTION', playerId: 'p1', optionId: requireId(offered.values().next().value) })).toBe(state)
  })

  it('never rolls above the base tier, whatever the seed', () => {
    // Difficulty 5: base tier C — every option must carry the c tier.
    for (let seed = 0; seed < 200; seed++) {
      const state = { ...catchUpState(5), seedHistory: [seed] }
      const options = catchUpOptionsFor(state, lateDiver(state))
      expect(options.length).toBeGreaterThan(0)
      for (const option of options) {
        expect(option.choice).toBeUndefined()
        expect(option.item.tier).toBe('c')
      }
    }
  })

  it('claims a legacy cache wholesale instead of the promotion', () => {
    let state = catchUpState()
    state = { ...state, legacyCaches: { ...state.legacyCaches, departed: { name: 'Departed', itemIds: ['uavrecon'] } } }
    const claimed = reduce(state, { type: 'CLAIM_CACHE', playerId: 'late', cacheOwnerId: 'departed' })
    expect(claimed.legacyCaches).toEqual({})
    expect(lateDiver(claimed).catchUpOwed).toBe(0)
    expect(claimed.personalInventories.late).toEqual([...startingItemIds(SETTINGS.variant), 'uavrecon'])
  })

  it('never stacks a cache\u2019s items onto ones the joiner already holds', () => {
    let state = catchUpState()
    const starter = startingItemIds(SETTINGS.variant)[0]!
    state = { ...state, legacyCaches: { departed: { name: 'Departed', itemIds: ['uavrecon', starter, 'uavrecon'] } } }
    const claimed = reduce(state, { type: 'CLAIM_CACHE', playerId: 'late', cacheOwnerId: 'departed' })
    const kit = claimed.personalInventories.late!
    expect(new Set(kit).size).toBe(kit.length)
    expect(kit).toContain('uavrecon')
  })

  it('keeps caches closed until the squad has completed an operation', () => {
    let state = createDiveState(SETTINGS, 'p1', 'Griffin')
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = { ...state, phase: 'spin', wheel: null, legacyCaches: { departed: { name: 'Departed', itemIds: ['uavrecon'] } } }
    state = joinDiver(state, 'late', 'Latecomer')!
    expect(availableCaches(state)).toEqual([])
    expect(promotionPending(state, lateDiver(state))).toBe(false)
    expect(reduce(state, { type: 'CLAIM_CACHE', playerId: 'late', cacheOwnerId: 'departed' })).toBe(state)

    const climbed = catchUpState(4)
    const withCache = { ...climbed, legacyCaches: { departed: { name: 'Departed', itemIds: ['uavrecon'] } } }
    expect(availableCaches(withCache)).toEqual([{ ownerId: 'departed', name: 'Departed', itemIds: ['uavrecon'] }])
  })

  it('freezes the offer: wheel spins and rerolls never reshuffle it', () => {
    const state = catchUpState()
    const before = catchUpOptionsFor(state, lateDiver(state)).map(option => option.optionId)
    let spun = reduce(state, { type: 'SPIN_WHEEL', seed: 999 })
    spun = reduce(spun, { type: 'REROLL_WHEEL', wheel: 'misfortune', seed: 4242 })
    expect(spun.seedHistory.length).toBeGreaterThan(state.seedHistory.length)
    expect(catchUpOptionsFor(spun, lateDiver(spun)).map(option => option.optionId)).toEqual(before)
    // A click made against the offer the joiner saw still lands.
    const claimed = reduce(spun, { type: 'CLAIM_CATCHUP_OPTION', playerId: 'late', optionId: before[0]! })
    expect(claimed.personalInventories.late).toContain(before[0])
  })

  it('stops holding the joiner once the promotion is settled', () => {
    let state = catchUpState()
    expect(promotionPending(state, lateDiver(state))).toBe(true)
    while (lateDiver(state).catchUpOwed > 0) {
      const option = catchUpOptionsFor(state, lateDiver(state))[0]!
      state = reduce(state, { type: 'CLAIM_CATCHUP_OPTION', playerId: 'late', optionId: option.optionId })
    }
    expect(promotionPending(state, lateDiver(state))).toBe(false)
    expect(promotionPending({ ...catchUpState(), phase: 'complete' }, lateDiver(catchUpState()))).toBe(false)
  })

  it('refuses a cache after promotion options were already rolled', () => {
    let state = catchUpState()
    state = { ...state, legacyCaches: { ...state.legacyCaches, departed: { name: 'Departed', itemIds: ['uavrecon'] } } }
    const option = catchUpOptionsFor(state, lateDiver(state))[0]
    if (!option) {
      throw new Error('expected a catch-up option')
    }
    state = reduce(state, { type: 'CLAIM_CATCHUP_OPTION', playerId: 'late', optionId: option.optionId })
    expect(reduce(state, { type: 'CLAIM_CACHE', playerId: 'late', cacheOwnerId: 'departed' })).toBe(state)
    expect(state.legacyCaches.departed?.itemIds).toEqual(['uavrecon'])
  })

  it('a joiner seated mid-mission drafts the mission they dropped into', () => {
    let state = twoDiverState()
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
    // 'late' drops into the mission while the squad is diving.
    state = { ...state, phase: 'diving' }
    state = joinDiver(state, 'late', 'Latecomer')!
    state = reduce(state, {
      type: 'REPORT_RESULT',
      outcome: 'success',
      stars: 3,
      timePct: 100,
      samples: { common: 10, rare: 0, super: 0 },
    })
    state = settleDebrief(state)
    const late = state.divers.find(diver => diver.id === 'late')
    if (!late) {
      throw new Error('expected the late joiner to be seated')
    }
    // They fought that mission, so they draft it like everyone else — and bank
    // the same sample haul for it.
    expect(diverOptions(state, late).length).toBeGreaterThan(0)
    expect(late.credits).toBe(10)
    // The draft waits on them too: no pick, no ADVANCE.
    for (const diver of state.divers) {
      const option = diverOptions(state, diver)[0]
      if (!option) {
        throw new Error('expected a reward option')
      }
      state = reduce(state, { type: 'PICK_REWARD', playerId: diver.id, optionId: option.optionId })
    }
    expect(allDiversPicked(state)).toBe(true)
    expect(reduce(state, { type: 'ADVANCE' }).phase).toBe('spin')
  })
})

describe('PICK_REWARD — Diver\'s Choice (S+)', () => {
  // The S+ ceiling is a rare roll, so the fixture searches offer seeds through
  // the real selector until one produces the choice slot — deterministic, no
  // runtime randomness, and the phase/offerSeed shape matches a real report.
  function choiceState(): DiveState {
    // S+ is gated behind real Valor (S_PLUS_VALOR_FLOOR), so the fixture fields
    // a heavy misfortune and two 3-risk pacts: Valor 5 + 3 + 3 = 11.
    const base = divingState(42, PACTS.map(pact => pact.id))
    const heavy: DiveState = {
      ...base,
      difficulty: 10,
      wheel: { seed: 42, misfortuneId: 'noStratagems' },
      misfortuneAccepted: true,
      divers: base.divers.map(entry =>
        entry.id === base.divers[0]?.id
          ? { ...entry, pactIds: ['stimAbstinent', 'untouchable'], failedPactIds: [] }
          : entry),
    }
    const diver = requireDiver(heavy)
    for (let offerSeed = 0; offerSeed < 40000; offerSeed++) {
      const candidate: DiveState = {
        ...heavy,
        phase: 'rewards',
        offerSeed,
        lastReport: { outcome: 'success', stars: 3 },
      }
      if (diverOptions(candidate, diver).some(option => option.choice)) {
        return withHonorsClosed(candidate)
      }
    }
    throw new Error('no offer seed produced a Diver\'s Choice offer')
  }

  function claimableId(state: DiveState): string {
    const diver = requireDiver(state)
    const owned = new Set(state.personalInventories[diver.id] ?? [])
    const item = catalogPoolFor(
      diver.warbondCodes ?? [],
      undefined,
      state.difficulty,
      diver.specialItemIds ?? [],
    ).find(entry => !owned.has(entry.id))
    if (!item) {
      throw new Error('expected a claimable item')
    }
    return item.id
  }

  it('banks the item the diver names', () => {
    const state = choiceState()
    const itemId = claimableId(state)
    const picked = reduce(state, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: itemId,
    })
    expect(picked.divers[0]?.pickedOptionId).toBe(itemId)
    expect(picked.personalInventories.p1).toContain(itemId)
    expect(allDiversPicked(picked)).toBe(true)
    // A catalog item was banked — the sentinel never enters the inventory.
    expect(ITEMS_BY_ID.has(itemId)).toBe(true)
  })

  it('refuses a choice pick that names no item', () => {
    const state = choiceState()
    expect(reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: DIVERS_CHOICE_OPTION_ID })).toBe(state)
    expect(reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: DIVERS_CHOICE_OPTION_ID, choiceItemId: 'ghostgun' })).toBe(state)
  })

  it('refuses items outside the diver\'s own warbonds', () => {
    const state = reduce(choiceState(), { type: 'SET_WARBONDS', playerId: 'p1', warbondCodes: [] })
    const foreign = ALL_ITEMS.find(item => item.warbondCode !== 'none')
    if (!foreign) {
      throw new Error('expected a warbond-gated item')
    }
    expect(reduce(state, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: foreign.id,
    })).toBe(state)
  })

  it('refuses acquisition items unless they are individually declared', () => {
    const state = choiceState()
    const base = reduce(state, {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: [],
      specialItemIds: [],
    })
    expect(reduce(base, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: 'doublefreedom',
    })).toBe(base)
    const owned = reduce(base, {
      type: 'SET_WARBONDS',
      playerId: 'p1',
      warbondCodes: [],
      specialItemIds: ['doublefreedom'],
    })
    const picked = reduce(owned, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: 'doublefreedom',
    })
    expect(picked.personalInventories.p1).toContain('doublefreedom')
    // A different Superstore item stays outside the pool.
    expect(reduce(owned, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: 'las12sai',
    })).toBe(owned)
  })

  it('refuses items the diver already owns', () => {
    const state = choiceState()
    const owned = requireId(state.personalInventories.p1?.[0])
    expect(reduce(state, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: DIVERS_CHOICE_OPTION_ID,
      choiceItemId: owned,
    })).toBe(state)
  })
})

describe('reward tokens + bonus honors', () => {
  function rewardsState(seed = 42, pactIds: string[] = []): DiveState {
    return reduce(divingState(seed, pactIds), {
      type: 'REPORT_RESULT',
      outcome: 'success',
      stars: 5,
    })
  }

  // The draft itself: honors closed and the offer dealt, open to pick from.
  const draftState = (seed = 42, pactIds: string[] = []): DiveState =>
    reduce(withHonorsClosed(rewardsState(seed, pactIds)), { type: 'DEAL_REWARDS' })

  function pickFirst(state: DiveState): DiveState {
    const option = diverOptions(state, requireDiver(state))[0]
    if (!option) {
      throw new Error('expected a reward option')
    }
    return reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })
  }

  function spun(state: DiveState, seed = 7): DiveState {
    return reduce(state, { type: 'SPIN_BONUS', seed })
  }

  it('freezes the dealt offer so a pick or a purchase never reshuffles it', () => {
    const state = draftState()
    const dealt = diverOptions(state, requireDiver(state))
    expect(requireDiver(state).draftExcludedIds).toEqual(
      expect.arrayContaining(state.personalInventories.p1 ?? []),
    )
    const picked = pickFirst(state)
    expect(diverOptions(picked, requireDiver(picked))).toEqual(dealt)
    const flush = { ...picked, difficulty: picked.difficulty + 1, divers: picked.divers.map(diver => ({ ...diver, credits: 100_000 })) }
    const stocked = bargainShelfFor(flush, requireDiver(flush))[0]?.item
    expect(stocked).toBeDefined()
    const bought = reduce(flush, { type: 'BUY_ITEM', playerId: 'p1', itemId: stocked!.id })
    expect(bought).not.toBe(flush)
    expect(diverOptions(bought, requireDiver(bought))).toEqual(diverOptions(flush, requireDiver(flush)))
    expect(reduce(bought, { type: 'ADVANCE' }).divers[0]?.draftExcludedIds).toBeNull()
  })

  it('summarizes a diver\'s draft for the squad: offer, ceiling and outcome', () => {
    const state = withTokens(draftState(), 'p1', 1)
    const open = draftSummaryFor(state, requireDiver(state))
    expect(open.status).toBe('choosing')
    expect(open.ceiling).toBe(open.options.map(option => option.tier).sort((a, b) => ['C', 'B', 'A', 'S', 'S+'].indexOf(b!) - ['C', 'B', 'A', 'S', 'S+'].indexOf(a!))[0])
    expect(open.bankedOptionId).toBeNull()

    const picked = pickFirst(state)
    const banked = draftSummaryFor(picked, requireDiver(picked))
    expect(banked.status).toBe('banked')
    expect(banked.options).toEqual(open.options)
    expect(banked.bankedOptionId).toBe(open.options[0]!.optionId)

    const target = open.options.find(option => !option.choice)!
    const purged = reduce(state, { type: 'BAN_REWARDS', playerId: 'p1', optionIds: [target.optionId] })
    const banned = draftSummaryFor(purged, requireDiver(purged))
    expect(banned.status).toBe('choosing')
    expect(banned.bannedOptionIds).toEqual([target.optionId])
  })

  it('refuses to bank a dealt item the diver has since gained', () => {
    const state = draftState()
    const option = diverOptions(state, requireDiver(state)).find(entry => !entry.choice)!
    const gained = {
      ...state,
      personalInventories: { ...state.personalInventories, p1: [...(state.personalInventories.p1 ?? []), option.item.id] },
    }
    expect(reduce(gained, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })).toBe(gained)
  })

  it('reveals no contest until the host spins it at the debrief', () => {
    const state = rewardsState()
    // Nothing is drawn before the spin.
    expect(bonusFor(state)).toBeNull()
    // The contest rolls at the debrief, before anyone drafts.
    const spunState = spun(state, 7)
    const contest = bonusFor(spunState)
    expect(contest).not.toBeNull()
    expect(BONUS_STATS).toContainEqual(contest)
    expect(bonusFor(spunState)).toEqual(contest)
    // One spin per mission.
    expect(reduce(spunState, { type: 'SPIN_BONUS', seed: 8 })).toBe(spunState)
  })

  it('withholds honors unless a full-star clear lands on the cadence', () => {
    // Solo cadence is every third mission: mission 1 (index 0) is due.
    const due = rewardsState()
    expect(bonusEligible(due)).toBe(true)
    // A non-perfect clear earns no honors.
    const imperfect: DiveState = {
      ...due,
      lastReport: { outcome: 'success', stars: 1 },
    }
    expect(bonusEligible(imperfect)).toBe(false)
    expect(reduce(imperfect, { type: 'SPIN_BONUS', seed: 7 })).toBe(imperfect)
    // Off-cadence: solo index 1 is not due, index 3 is again.
    expect(bonusEligible({ ...due, missionIndex: 1 })).toBe(false)
    expect(reduce({ ...due, missionIndex: 1 }, { type: 'SPIN_BONUS', seed: 7 }))
      .toEqual({ ...due, missionIndex: 1 })
    expect(bonusEligible({ ...due, missionIndex: 3 })).toBe(true)
  })

  // Two divers back from a full-star clear — the host still has a winner to name.
  function twoDiverRewards(): DiveState {
    let state = twoDiverState()
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
    return reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 5 })
  }

  function everyoneDrafts(start: DiveState): DiveState {
    let state = start
    for (const id of ['p1', 'p2']) {
      const diver = state.divers.find(entry => entry.id === id)
      const option = diver ? diverOptions(state, diver)[0] : undefined
      if (!option) {
        throw new Error('expected a reward option')
      }
      state = reduce(state, { type: 'PICK_REWARD', playerId: id, optionId: option.optionId })
    }
    return state
  }

  it('names a lone diver at the spin and pays the token at the deal', () => {
    const before = rewardsState()
    expect(honorsDue(before)).toBe(true)
    expect(reduce(before, { type: 'ADVANCE' })).toBe(before)
    const state = spun(before, 7)
    expect(state.bonusWinnerIds).toEqual(['p1'])
    expect(state.divers[0]?.rewardTokens).toBe(0)
    expect(reduce(state, { type: 'AWARD_BONUS', playerIds: ['p1'] })).toBe(state)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    expect(dealt.divers[0]?.rewardTokens).toBe(1)
    expect(pickFirst(dealt).divers[0]?.pickedOptionId).not.toBeNull()
  })

  it('pays no honors when the stars drop below a full clear before the deal', () => {
    const state = reduce(spun(rewardsState()), { type: 'SET_REPORT', stars: 1 })
    expect(honorsDue(state)).toBe(false)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    expect(dealt.divers[0]?.rewardTokens).toBe(0)
    expect(dealt.bonusSeed).toBeNull()
    expect(dealt.bonusWinnerIds).toEqual([])
    // Raising them again brings the same contest back.
    const raised = reduce(state, { type: 'SET_REPORT', stars: 5 })
    expect(raised.bonusSeed).toBe(state.bonusSeed)
    expect(reduce(raised, { type: 'DEAL_REWARDS' }).divers[0]?.rewardTokens).toBe(1)
  })

  it('refuses a spin outside the debrief', () => {
    const diving = divingState()
    expect(reduce(diving, { type: 'SPIN_BONUS', seed: 7 })).toBe(diving)
    const dealt = draftState()
    expect(reduce(dealt, { type: 'SPIN_BONUS', seed: 7 })).toBe(dealt)
    expect(reduce(dealt, { type: 'AWARD_BONUS', playerIds: [] })).toBe(dealt)
  })

  it('says where honors stand: due, on a later mission, or short of stars', () => {
    const due = rewardsState()
    expect(honorsStatus(due)).toEqual({ kind: 'due' })
    expect(honorsStatus({ ...due, missionIndex: 1 })).toEqual({ kind: 'cadence', missions: 2 })
    const low = reduce(due, { type: 'SET_REPORT', stars: 1 })
    expect(honorsStatus(low)).toEqual({ kind: 'stars', stars: maxStarsFor(low.difficulty) })
    // The cadence wins: more stars would not bring this one any closer.
    expect(honorsStatus({ ...low, missionIndex: 1 })).toEqual({ kind: 'cadence', missions: 2 })
  })

  it('leaves selection to the host when more than one diver can win', () => {
    let state = twoDiverRewards()
    state = reduce(state, { type: 'SPIN_BONUS', seed: 7 })
    expect(state.bonusWinnerIds).toEqual([])
    expect(state.divers.every(diver => diver.rewardTokens === 0)).toBe(true)
    expect(reduce(state, { type: 'AWARD_BONUS', playerIds: ['ghost'] })).toBe(state)
    const awarded = reduce(state, { type: 'AWARD_BONUS', playerIds: ['p2'] })
    expect(awarded.bonusWinnerIds).toEqual(['p2'])
    // Renamed freely until the deal, which pays only the final winner.
    const renamed = reduce(awarded, { type: 'AWARD_BONUS', playerIds: ['p1'] })
    expect(renamed.bonusWinnerIds).toEqual(['p1'])
    expect(renamed.divers.every(diver => diver.rewardTokens === 0)).toBe(true)
    const dealt = reduce(renamed, { type: 'DEAL_REWARDS' })
    expect(dealt.divers.map(diver => diver.rewardTokens)).toEqual([1, 0])
  })

  it('lets a mid-mission joiner win the squad honors', () => {
    let state = twoDiverState()
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p2', pactIds: [] })
    state = { ...state, phase: 'diving' }
    state = joinDiver(state, 'late', 'Latecomer')!
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 })
    // Three present divers on the mission: the cadence is due at index 0.
    expect(bonusEligible(state)).toBe(true)
    state = reduce(state, { type: 'SPIN_BONUS', seed: 7 })
    // Three candidates, so the host names the winner — the joiner is one.
    expect(state.bonusWinnerIds).toEqual([])
    const awarded = reduce(state, { type: 'AWARD_BONUS', playerIds: ['late'] })
    expect(awarded.bonusWinnerIds).toEqual(['late'])
    const dealt = reduce(awarded, { type: 'DEAL_REWARDS' })
    expect(dealt.divers.find(diver => diver.id === 'late')?.rewardTokens).toBe(1)
  })

  it('lets a tie honor every tied diver at once', () => {
    let state = twoDiverRewards()
    state = reduce(state, { type: 'SPIN_BONUS', seed: 7 })
    const awarded = reduce(state, { type: 'AWARD_BONUS', playerIds: ['p1', 'p2', 'p1'] })
    expect(awarded.bonusWinnerIds).toEqual(['p1', 'p2'])
    const dealt = reduce(awarded, { type: 'DEAL_REWARDS' })
    expect(dealt.divers.map(diver => diver.rewardTokens)).toEqual([1, 1])
  })

  it('holds the deal again when the last winner is untapped, and ignores strangers', () => {
    const state = reduce(reduce(twoDiverRewards(), { type: 'SPIN_BONUS', seed: 7 }), { type: 'AWARD_BONUS', playerIds: ['p1'] })
    expect(debriefReady(state)).toBe(true)
    const cleared = reduce(state, { type: 'AWARD_BONUS', playerIds: [] })
    expect(debriefReady(cleared)).toBe(false)
    expect(reduce(state, { type: 'AWARD_BONUS', playerIds: ['p1', 'ghost'] })).toBe(state)
  })

  it('needs a new winner when the named diver leaves before the deal', () => {
    let state = reduce(twoDiverRewards(), { type: 'SPIN_BONUS', seed: 7 })
    state = reduce(state, { type: 'AWARD_BONUS', playerIds: ['p2'] })
    state = reduce(state, { type: 'KICK_DIVER', playerId: 'p2' })
    expect(honorsDue(state)).toBe(true)
    state = reduce(state, { type: 'AWARD_BONUS', playerIds: ['p1'] })
    expect(reduce(state, { type: 'DEAL_REWARDS' }).divers[0]?.rewardTokens).toBe(1)
  })

  it('refuses to award before the contest is spun', () => {
    const state = twoDiverRewards()
    expect(reduce(state, { type: 'AWARD_BONUS', playerIds: ['p2'] })).toBe(state)
  })

  it('caps banked tokens', () => {
    const state = reduce(spun(withTokens(rewardsState(), 'p1', REWARD_TOKEN_CAP)), { type: 'DEAL_REWARDS' })
    expect(state.bonusWinnerIds).toEqual(['p1'])
    expect(state.divers[0]?.rewardTokens).toBe(REWARD_TOKEN_CAP)
  })

  it('spends two tokens to reroll the offer, and refuses a same-offer seed', () => {
    const state = withTokens(draftState(), 'p1', 2)
    const short = withTokens(draftState(), 'p1', 1)
    expect(reduce(short, { type: 'REROLL_REWARDS', playerId: 'p1', seed: 7 })).toBe(short)
    const diver = requireDiver(state)
    const offerKey = (entry: DiverState): string =>
      diverOptions(state, entry).map(option => option.optionId).join('|')
    const current = offerKey(diver)
    let moved = -1
    for (let seed = 0; seed < 200; seed++) {
      if (offerKey({ ...diver, rewardRerollSeed: seed }) !== current) {
        moved = seed
        break
      }
    }
    if (moved < 0) {
      throw new Error('expected a seed that moves the offer')
    }
    const rerolled = reduce(state, { type: 'REROLL_REWARDS', playerId: 'p1', seed: moved })
    expect(rerolled.divers[0]?.rewardTokens).toBe(0)
    expect(rerolled.divers[0]?.rewardRerollSeed).toBe(moved)
    // A spent-out diver cannot reroll again.
    expect(reduce(rerolled, { type: 'REROLL_REWARDS', playerId: 'p1', seed: moved + 1 })).toBe(rerolled)
  })

  it('refuses a reroll that would re-derive the same offer', () => {
    // The diver already rerolled under seed 7; spending a token on seed 7 again
    // re-derives exactly the offer in hand and must be refused.
    const base = withTokens(draftState(), 'p1', 2)
    const state: DiveState = {
      ...base,
      divers: base.divers.map(diver =>
        diver.id === 'p1' ? { ...diver, rewardRerollSeed: 7 } : diver,
      ),
    }
    const diver = requireDiver(state)
    const current = diverOptions(state, diver).map(option => option.optionId).join('|')
    const same = diverOptions(state, { ...diver, rewardRerollSeed: 7 })
      .map(option => option.optionId)
      .join('|')
    expect(same).toBe(current)
    expect(reduce(state, { type: 'REROLL_REWARDS', playerId: 'p1', seed: 7 })).toBe(state)
    // The tokens are not spent on a refused reroll.
    expect(state.divers[0]?.rewardTokens).toBe(2)
  })

  it('bans an offered item for a token and keeps the pick', () => {
    const state = withTokens(draftState(), 'p1', 2)
    const options = diverOptions(state, requireDiver(state))
    const target = options.find(option => !option.choice)!
    const banned = reduce(state, { type: 'BAN_REWARDS', playerId: 'p1', optionIds: [target.optionId] })
    expect(requireDiver(banned).rewardTokens).toBe(1)
    expect(requireDiver(banned).rewardBanned).toBe(false)
    // The dealt offer stays put; the banned item just can't be taken.
    expect(diverOptions(banned, requireDiver(banned))).toEqual(options)
    expect(reduce(banned, { type: 'PICK_REWARD', playerId: 'p1', optionId: target.optionId })).toBe(banned)
    expect(reduce(banned, { type: 'BAN_REWARDS', playerId: 'p1', optionIds: [target.optionId] })).toBe(banned)
    expect(allDiversPicked(pickFirst({ ...banned, divers: state.divers }))).toBe(true)
    // A redraw never deals it back.
    const funded = withTokens(banned, 'p1', 2)
    for (let seed = 0; seed < 50; seed++) {
      const redrawn = reduce(funded, { type: 'REROLL_REWARDS', playerId: 'p1', seed })
      expect(diverOptions(redrawn, requireDiver(redrawn)).some(option => !option.choice && option.item.id === target.item.id)).toBe(false)
    }
  })

  it('never bans the last pickable option', () => {
    const state = withTokens(draftState(), 'p1', 6)
    const targets = diverOptions(state, requireDiver(state)).map(option => option.optionId)
    expect(reduce(state, { type: 'BAN_REWARDS', playerId: 'p1', optionIds: targets })).toBe(state)
  })

  it('refuses a ban with no token, an empty selection, or a resolved draft', () => {
    const noTokens = withTokens(draftState(), 'p1', 0)
    const first = diverOptions(noTokens, requireDiver(noTokens))[0]!
    expect(reduce(noTokens, {
      type: 'BAN_REWARDS',
      playerId: 'p1',
      optionIds: [first.optionId],
    })).toBe(noTokens)

    const withToken = withTokens(draftState(), 'p1', 1)
    expect(reduce(withToken, { type: 'BAN_REWARDS', playerId: 'p1', optionIds: [] })).toBe(withToken)
    // Already picked → resolved.
    const picked = pickFirst(withToken)
    expect(reduce(picked, {
      type: 'BAN_REWARDS',
      playerId: 'p1',
      optionIds: [first.optionId],
    })).toBe(picked)
  })

  it('never bans Liberty’s Cross', () => {
    // S+ is Valor-gated, so the fixture fields a heavy misfortune and two
    // 3-risk pacts (Valor 5 + 3 + 3 = 11) before searching for the choice slot.
    const base = divingState(42, PACTS.map(pact => pact.id))
    const heavy: DiveState = {
      ...base,
      difficulty: 10,
      wheel: { seed: 42, misfortuneId: 'noStratagems' },
      misfortuneAccepted: true,
      divers: base.divers.map(entry =>
        entry.id === base.divers[0]?.id
          ? { ...entry, pactIds: ['stimAbstinent', 'untouchable'], failedPactIds: [], heldPactIds: ['stimAbstinent'] }
          : entry),
    }
    const diver = requireDiver(heavy)
    let state: DiveState | null = null
    for (let offerSeed = 0; offerSeed < 40000 && !state; offerSeed++) {
      const candidate: DiveState = {
        ...heavy,
        phase: 'rewards',
        offerSeed,
        lastReport: { outcome: 'success', stars: 3 },
      }
      if (diverOptions(candidate, diver).some(option => option.choice)) {
        state = withTokens(withHonorsClosed(candidate), 'p1', 1)
      }
    }
    if (!state) {
      throw new Error('no offer seed produced a choice offer')
    }
    const before = state.divers[0]!.rewardTokens
    expect(reduce(state, {
      type: 'BAN_REWARDS',
      playerId: 'p1',
      optionIds: [DIVERS_CHOICE_OPTION_ID],
    })).toBe(state)
    expect(state.divers[0]?.rewardTokens).toBe(before)
  })

  it('holds the deal until the winner is named, then drafts with the token in hand', () => {
    const start = twoDiverRewards()
    // Due: the debrief is open and the draft is shut.
    expect(honorsDue(start)).toBe(true)
    expect(reduce(start, { type: 'DEAL_REWARDS' })).toBe(start)
    // Rolled, nobody named yet: still shut.
    const rolled = reduce(start, { type: 'SPIN_BONUS', seed: 7 })
    expect(debriefReady(rolled)).toBe(false)
    expect(reduce(rolled, { type: 'DEAL_REWARDS' })).toBe(rolled)
    // Named: the host can deal, and the winner's token is already banked.
    const awarded = reduce(rolled, { type: 'AWARD_BONUS', playerIds: ['p2'] })
    expect(honorsDue(awarded)).toBe(false)
    const dealt = reduce(awarded, { type: 'DEAL_REWARDS' })
    expect(dealt.divers.find(diver => diver.id === 'p2')?.rewardTokens).toBe(1)
    const drafted = everyoneDrafts(dealt)
    expect(reduce(drafted, { type: 'ADVANCE' }).phase).toBe('spin')
  })

  it('deals at once when the mission is not on the honors cadence', () => {
    const off = { ...twoDiverRewards(), missionIndex: 1 }
    expect(honorsDue(off)).toBe(false)
    const dealt = reduce(off, { type: 'DEAL_REWARDS' })
    expect(reduce(everyoneDrafts(dealt), { type: 'ADVANCE' }).phase).toBe('spin')
  })

  it('resets the bonus ceremony and the ban flag on advance', () => {
    const state = pickFirst(reduce(spun(rewardsState()), { type: 'DEAL_REWARDS' }))
    const advanced = reduce(state, { type: 'ADVANCE' })
    expect(advanced.bonusSeed).toBeNull()
    expect(advanced.bonusWinnerIds).toEqual([])
    expect(advanced.divers[0]?.rewardBanned).toBe(false)
  })
})

describe('unknown actions', () => {
  it('are no-ops, never corrupting state', () => {
    const state = freshState()
    const bogus = { type: 'NOT_AN_ACTION' } as unknown as EngineAction
    expect(reduce(state, bogus)).toBe(state)
  })
})

describe('front plan (chosen at crusade setup)', () => {
  function withOrder(front: FrontId): DiveState {
    return createDiveState({ ...SETTINGS, front: 'locked' }, 'p1', 'Griffin', undefined, undefined, { fronts: [front] })
  }

  function withLiveOrder(...fronts: FrontId[]): DiveState {
    return createDiveState({ ...SETTINGS, front: 'majorOrder' }, 'p1', 'Griffin', undefined, undefined, { fronts, live: true })
  }

  function rolled(): DiveState {
    return createDiveState({ ...SETTINGS, front: 'rolled' }, 'p1', 'Griffin')
  }

  function playOperation(state: DiveState, seeds: number[]): DiveState {
    let next = state
    for (const seed of seeds) {
      next = reduce(next, { type: 'SPIN_WHEEL', seed })
      next = reduce(next, { type: 'ACCEPT_MISFORTUNE', accepted: false })
      if (next.phase === 'strain') {
        next = reduce(next, { type: 'ACCEPT_STRAIN', accepted: false })
      }
      next = reduce(next, { type: 'DEAL_PACTS' })
      next = reduce(next, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
      next = settleDebrief(reduce(next, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 }))
      const option = diverOptions(next, requireDiver(next))[0]
      if (!option) {
        throw new Error('expected a reward option')
      }
      next = reduce(next, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })
      next = reduce(next, { type: 'ADVANCE' })
    }
    return next
  }

  it('pins the operation front draw to the locked front', () => {
    for (const front of ['terminids', 'automatons', 'illuminate'] as const) {
      const set = withOrder(front)
      expect(set.settings?.front).toBe('locked')
      expect(set.majorOrder).toEqual({ fronts: [front] })
      for (let seed = 0; seed < 40; seed++) {
        expect(reduce(set, { type: 'SPIN_WHEEL', seed }).frontId).toBe(front)
      }
    }
  })

  it('draws no strain for a pinned front', () => {
    const spun = reduce(withOrder('terminids'), { type: 'SPIN_WHEEL', seed: 5 })
    expect(spun.strainId).toBeNull()
    expect(spun.phase).toBe('decision')
    // No strain means no strain call: the misfortune decision goes straight to
    // the host deal, and the operation carries no subfaction risk.
    const decided = reduce(spun, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    expect(decided.phase).toBe('deal')
  })

  it('previews the same setup risk the run then charges on its first mission', () => {
    const plans = [
      { front: 'majorOrder' as const, order: { fronts: ['terminids' as const], live: true } },
      { front: 'locked' as const, order: { fronts: ['terminids' as const] } },
      { front: 'rolled' as const, order: null },
    ]
    for (const variant of ['medium', 'hard', 'suicide'] as const) {
      for (const mode of [undefined, 'seaf', 'penance'] as const) {
        for (const { front, order } of plans) {
          const settings = { variant, ...(mode ? { mode } : {}), front }
          const spun = reduce(
            createDiveState(settings, 'p1', 'Griffin', undefined, undefined, order),
            { type: 'SPIN_WHEEL', seed: 5 },
          )
          expect(teamRiskOf(spun), `${variant}/${mode}/${front}`).toBe(setupRiskOf(settings))
        }
      }
    }
  })

  it('prices each plan: live order, locked front, rolled front', () => {
    const live = reduce(withLiveOrder('terminids'), { type: 'SPIN_WHEEL', seed: 5 })
    expect(teamRiskOf(live)).toBe(MAJOR_ORDER_RISK)
    // A manual front lock pins the front but carries no risk (and no carrot).
    const manual = reduce(withOrder('terminids'), { type: 'SPIN_WHEEL', seed: 5 })
    expect(teamRiskOf(manual)).toBe(0)
    // Rolling the front every operation carries its own fixed risk.
    const roll = reduce(rolled(), { type: 'SPIN_WHEEL', seed: 5 })
    expect(roll.majorOrder).toBeNull()
    expect(roll.strainId).not.toBeNull()
    expect(teamRiskOf(roll)).toBe(FRONT_ROLL_RISK)
    // A run started before the setup choice rolls without it.
    expect(teamRiskOf(spunState(5))).toBe(0)
  })

  it('keeps the rolled-front risk on every mission of every operation', () => {
    const next = playOperation(rolled(), [11, 22])
    expect(next.difficulty).toBe(4)
    expect(teamRiskOf(reduce(next, { type: 'SPIN_WHEEL', seed: 33 }))).toBe(FRONT_ROLL_RISK)
  })

  it('degrades a plan without a valid pin to a rolled front', () => {
    const noOrder = createDiveState({ ...SETTINGS, front: 'majorOrder' }, 'p1', 'Griffin')
    expect(noOrder.settings?.front).toBe('rolled')
    expect(noOrder.majorOrder).toBeNull()
    const manualAsLive = createDiveState({ ...SETTINGS, front: 'majorOrder' }, 'p1', 'Griffin', undefined, undefined, { fronts: ['terminids'] })
    expect(manualAsLive.settings?.front).toBe('rolled')
    const unknown = createDiveState({ ...SETTINGS, front: 'locked' }, 'p1', 'Griffin', undefined, undefined, { fronts: ['bogus' as FrontId] })
    expect(unknown.settings?.front).toBe('rolled')
    const wideLock = createDiveState({ ...SETTINGS, front: 'locked' }, 'p1', 'Griffin', undefined, undefined, { fronts: ['terminids', 'automatons'] })
    expect(wideLock.settings?.front).toBe('rolled')
    // A lock never banks the live carrot, whatever the client claimed.
    const liveLock = createDiveState({ ...SETTINGS, front: 'locked' }, 'p1', 'Griffin', undefined, undefined, { fronts: ['terminids'], live: true })
    expect(liveLock.majorOrder).toEqual({ fronts: ['terminids'] })
    // A rolled plan carries no pin even if one was sent.
    const rolledWithOrder = createDiveState({ ...SETTINGS, front: 'rolled' }, 'p1', 'Griffin', undefined, undefined, { fronts: ['terminids'], live: true })
    expect(rolledWithOrder.majorOrder).toBeNull()
  })

  it('refuses a front reroll when one front is pinned, allows it when the order spans fronts', () => {
    const spun = reduce(withOrder('automatons'), { type: 'SPIN_WHEEL', seed: 5 })
    expect(canRerollWheel(spun, 'front')).toMatchObject({
      allowed: false,
      reason: 'Only one front on this Major Order',
    })
    const wideSpun = reduce(withLiveOrder('terminids', 'automatons'), { type: 'SPIN_WHEEL', seed: 5 })
    expect(canRerollWheel(wideSpun, 'front').allowed).toBe(true)
  })

  it('gives a live order operation two rerolls, and stays pinned', () => {
    const completed = playOperation(withLiveOrder('terminids'), [11, 22])
    expect(completed.difficulty).toBe(4)
    expect(completed.missionInOperation).toBe(1)
    expect(completed.rerollTokens).toBe(MAJOR_ORDER_REROLL_TOKENS)
    expect(completed.majorOrder?.fronts).toEqual(['terminids'])
    expect(completed.frontId).toBeNull()
  })

  it('carries the order through the run: each operation redraws within it with two rerolls again', () => {
    const first = playOperation(withLiveOrder('terminids', 'automatons'), [11, 22])
    expect(first.majorOrder?.live).toBe(true)
    const spun = reduce(first, { type: 'SPIN_WHEEL', seed: 33 })
    expect(['terminids', 'automatons']).toContain(spun.frontId)
    expect(spun.strainId).toBeNull()
    expect(teamRiskOf(spun)).toBe(MAJOR_ORDER_RISK)
    const second = playOperation(first, [33, 44])
    expect(second.difficulty).toBe(5)
    expect(second.rerollTokens).toBe(MAJOR_ORDER_REROLL_TOKENS)
    expect(second.majorOrder?.fronts).toEqual(['terminids', 'automatons'])
  })

  it('charges two tokens to pin an S-tier item and one otherwise', () => {
    expect(bargainPinCost('s')).toBe(2)
    expect(bargainPinCost('S+')).toBe(2)
    for (const tier of ['a', 'b', 'c']) {
      expect(bargainPinCost(tier)).toBe(1)
    }
  })

  it('keeps a manual lock pinned too, without a token', () => {
    const completed = playOperation(withOrder('terminids'), [11, 22])
    expect(completed.majorOrder?.fronts).toEqual(['terminids'])
    expect(completed.rerollTokens).toBe(1)
  })

  it('keeps the baseline token count when the front rolls', () => {
    const completed = playOperation(rolled(), [11, 22])
    expect(completed.rerollTokens).toBe(1)
    expect(completed.majorOrder).toBeNull()
  })

  it('keeps the pin across a failure restart (the front is locked)', () => {
    let state = reduce(withOrder('terminids'), { type: 'SPIN_WHEEL', seed: 7 })
    state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: false })
    if (state.phase === 'strain') {
      state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
    }
    state = reduce(state, { type: 'DEAL_PACTS' })
    state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    state = reduce(state, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    expect(state.phase).toBe('spin')
    expect(state.majorOrder?.fronts).toEqual(['terminids'])
    expect(state.frontId).toBe('terminids')
  })
})

describe('SET_AWAY', () => {
  function pactsState(): DiveState {
    return { ...twoDiverState(), phase: 'pacts', wheel: { seed: 42, misfortuneId: 'noBackpacks' }, frontId: 'terminids', misfortuneAccepted: false }
  }

  it('keeps the seat, kit and purse of a diver who steps away', () => {
    const base = twoDiverState()
    const withPurse = { ...base, divers: base.divers.map(diver => diver.id === 'p2' ? { ...diver, credits: 7, rewardTokens: 2 } : diver) }
    const away = reduce(withPurse, { type: 'SET_AWAY', playerId: 'p2', away: true })
    const diver = away.divers.find(entry => entry.id === 'p2')!
    expect(diver).toMatchObject({ away: true, credits: 7, rewardTokens: 2 })
    expect(away.personalInventories.p2).toEqual(base.personalInventories.p2)
    expect(away.legacyCaches).toEqual({})
    expect(reduce(away, { type: 'SET_AWAY', playerId: 'p2', away: false }).divers[1]!.away).toBe(false)
  })

  it('stops the squad waiting on an away diver at pact lock-in', () => {
    const locked = reduce(pactsState(), { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
    expect(locked.phase).toBe('pacts')
    expect(reduce(locked, { type: 'SET_AWAY', playerId: 'p2', away: true }).phase).toBe('diving')
    const awayFirst = reduce(pactsState(), { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(reduce(awayFirst, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] }).phase).toBe('diving')
  })

  it('never advances a room where everyone stepped away', () => {
    let state = reduce(pactsState(), { type: 'SET_AWAY', playerId: 'p1', away: true })
    state = reduce(state, { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(state.phase).toBe('pacts')
  })

  it('skips away divers in the reward draft and squad size', () => {
    const base = { ...twoDiverState(), phase: 'rewards' as const }
    const picked = { ...base, divers: base.divers.map(diver => diver.id === 'p1' ? { ...diver, pickedOptionId: 'x' } : diver) }
    expect(allDiversPicked(picked)).toBe(false)
    const away = reduce(picked, { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(allDiversPicked(away)).toBe(true)
    expect(awaitingDiverIds(away)).toEqual([])
    expect(squadSize(away)).toBe(1)
  })

  it('hands the host role to a present diver', () => {
    const away = reduce(twoDiverState(), { type: 'SET_AWAY', playerId: 'p1', away: true })
    expect(away.hostId).toBe('p2')
    const both = reduce(away, { type: 'SET_AWAY', playerId: 'p2', away: true })
    expect(both.hostId).toBe('p2')
  })
})

describe('the debrief', () => {
  // Reports a clear with the given rules in force: the squad lands in the
  // debrief with no offer dealt yet.
  function reported(pactIds: string[], misfortuneId: string | null = null): DiveState {
    const base = divingState(1)
    const staged: DiveState = {
      ...base,
      wheel: { seed: 1, misfortuneId: misfortuneId ?? 'noBackpacks' },
      misfortuneAccepted: misfortuneId !== null,
      divers: base.divers.map(diver => ({ ...diver, pactIds, failedPactIds: [] })),
    }
    return reduce(staged, { type: 'REPORT_RESULT', outcome: 'success', stars: 2 })
  }
  const optionCount = (state: DiveState): number => diverOptions(state, requireDiver(state)).length

  it('holds the offer until the host deals it', () => {
    const state = reported(['cleanHands'])
    expect(debriefOpen(state)).toBe(true)
    expect(optionCount(state)).toBe(0)
    expect(reduce(state, { type: 'PICK_REWARD', playerId: 'p1', optionId: 'x' })).toBe(state)
    expect(reduce(state, { type: 'ADVANCE' })).toBe(state)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    expect(debriefOpen(dealt)).toBe(false)
    expect(optionCount(dealt)).toBeGreaterThan(0)
    expect(reduce(dealt, { type: 'DEAL_REWARDS' })).toBe(dealt)
  })

  it('lets banked tokens reroll the very draft they precede', () => {
    const state = withTokens(reported(['cleanHands']), 'p1', 2)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    const rerolled = reduce(dealt, { type: 'REROLL_REWARDS', playerId: 'p1', seed: 99 })
    expect(requireDiver(rerolled).rewardTokens).toBe(0)
  })

  it('costs the draft an option and voids the risk when a stats pact breaks', () => {
    const state = reported(['cleanHands'])
    const broke = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })
    expect(requireDiver(broke).failedPactIds).toEqual(['cleanHands'])
    expect(pactRiskOf(requireDiver(broke), broke.difficulty)).toBe(0)
    expect(optionCount(reduce(broke, { type: 'DEAL_REWARDS' })))
      .toBe(optionCount(reduce(state, { type: 'DEAL_REWARDS' })) - 1)
    expect(reduce(broke, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })).toBe(broke)
  })

  it('takes a debrief mark back, but never a field one', () => {
    const state = reported(['cleanHands', 'untouchable'], 'pacifist')
    const broke = reduce(reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' }), { type: 'FAIL_MISFORTUNE' })
    const undone = reduce(reduce(broke, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands', undo: true }), { type: 'FAIL_MISFORTUNE', undo: true })
    expect(requireDiver(undone).failedPactIds).toEqual([])
    expect(undone.misfortuneFailed).toBe(false)
    expect(reduce(undone, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands', undo: true })).toBe(undone)

    const field = reduce(reduce(state, { type: 'RESUME_MISSION' }), { type: 'FAIL_PACT', playerId: 'p1', pactId: 'untouchable' })
    expect(requireDiver(field).failedPactIds).toEqual(['untouchable'])
    expect(reduce(field, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'untouchable', undo: true })).toBe(field)
    const back = reduce(field, { type: 'REPORT_RESULT', outcome: 'success', stars: 2 })
    expect(reduce(back, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'untouchable', undo: true })).toBe(back)
  })

  it('edits the report until the deal, and pays what it finally says', () => {
    const open = reported([])
    let state = reduce(open, { type: 'SET_REPORT', stars: 9, timePct: 130, samples: { common: 4.8, rare: -2, super: Number.NaN } })
    expect(state.lastReport).toEqual({
      outcome: 'success',
      stars: maxStarsFor(state.difficulty),
      timePct: 100,
      samples: { common: 4, rare: 0, super: 0 },
    })
    expect(reduce(state, { type: 'SET_REPORT', stars: 0 }).lastReport?.stars).toBe(1)
    // A run of taps is one log entry, and a repeat is no change at all.
    const logged = state.actionLog.length
    state = reduce(state, { type: 'SET_REPORT', stars: 2, timePct: 100, samples: { common: 10, rare: 0, super: 0 } })
    expect(state.actionLog).toHaveLength(logged)
    expect(reduce(state, { type: 'SET_REPORT', stars: 2, timePct: 100, samples: { common: 10, rare: 0, super: 0 } })).toBe(state)
    expect(requireDiver(state).credits).toBe(0)
    const dealt = settleDebrief(state)
    expect(requireDiver(dealt).credits).toBe(10)
    expect(reduce(dealt, { type: 'SET_REPORT', stars: 1 })).toBe(dealt)
  })

  it('keeps the short-mission flag on the draft report and drops it when switched off', () => {
    const report = { type: 'SET_REPORT', stars: 2, timePct: 0, samples: { common: 10, rare: 0, super: 0 } } as const
    const short = reduce(reported([]), { ...report, shortMission: true })
    expect(short.lastReport?.shortMission).toBe(true)
    expect(reduce(short, { ...report, shortMission: true })).toBe(short)
    expect(reduce(short, { ...report, shortMission: false }).lastReport?.shortMission).toBeUndefined()
  })

  it('allows two short mission per operation', () => {
    const report = { type: 'SET_REPORT', stars: 2, samples: { common: 10, rare: 0, super: 0 }, shortMission: true } as const
    const dealt = reduce(reduce(reported([]), report), { type: 'DEAL_REWARDS' })
    expect(dealt.shortMissionsPaid).toBe(1)
    expect(requireDiver(dealt).credits).toBe(20)
    const second = reduce({ ...reported([]), shortMissionsPaid: 1 }, report)
    expect(reduce(second, { type: 'DEAL_REWARDS' }).shortMissionsPaid).toBe(2)
    const third = reduce({ ...reported([]), shortMissionsPaid: 2 }, report)
    expect(third.lastReport?.shortMission).toBeUndefined()

    const picked = reduce(dealt, { type: 'PICK_REWARD', playerId: 'p1', optionId: diverOptions(dealt, requireDiver(dealt))[0]!.optionId })
    expect(reduce(picked, { type: 'ADVANCE' }).shortMissionsPaid).toBe(1)
    const lastMission = { ...picked, missionInOperation: missionsPerOperation(picked.difficulty) }
    expect(reduce(lastMission, { type: 'ADVANCE' }).shortMissionsPaid).toBeUndefined()
  })

  it('goes back to the field with nothing paid and no fresh contest', () => {
    const state = reduce(reported([]), { type: 'SET_REPORT', stars: 3, timePct: 100, samples: { common: 10, rare: 0, super: 0 } })
    const spun = reduce(state, { type: 'SPIN_BONUS', seed: 7 })
    const back = reduce(spun, { type: 'RESUME_MISSION' })
    expect(back.phase).toBe('diving')
    expect(back.lastReport).toBeNull()
    expect(requireDiver(back)).toMatchObject({ credits: 0, rewardTokens: 0 })
    expect(back.completedCombos).toEqual(state.completedCombos)
    const again = reduce(back, { type: 'REPORT_RESULT', outcome: 'success', stars: 3 })
    expect(reduce(again, { type: 'SPIN_BONUS', seed: 8 })).toBe(again)
    expect(again.bonusSeed).toBe(7)
    const failed = reduce(back, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    expect(requireDiver(failed).rewardTokens).toBe(0)
    const dealt = settleDebrief(state)
    expect(reduce(dealt, { type: 'RESUME_MISSION' })).toBe(dealt)
  })

  it('sizes the draft before the deal, and waits on the host alone', () => {
    const state = reported(['cleanHands'])
    expect(draftSizeFor(state, requireDiver(state))).toBe(optionCount(settleDebrief(state)))
    const broke = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })
    expect(draftSizeFor(broke, requireDiver(broke))).toBe(draftSizeFor(state, requireDiver(state)) - 1)
    const squad = joinDiver({ ...state, phase: 'diving' }, 'p2', 'B')!
    const debrief = { ...squad, phase: 'rewards' as const }
    expect(awaitingDiverIds(debrief)).toEqual([])
    expect(actingDiverIds(debrief)).toEqual([debrief.hostId])
  })

  it('names the rule behind every lost slot, and spares the last option', () => {
    const state = reported(['cleanHands', 'untouchable'], 'pacifist')
    const broke = {
      ...state,
      misfortuneFailed: true,
      divers: state.divers.map(diver => ({ ...diver, failedPactIds: ['cleanHands', 'untouchable'] })),
    }
    // Two stars earn two options: one is spared, so one slot shows a rule.
    expect(draftSizeFor(broke, requireDiver(broke))).toBe(1)
    expect(optionsLostTo(broke, requireDiver(broke))).toEqual(['pacifist'])
    const full = reduce(broke, { type: 'SET_REPORT', stars: 3 })
    expect(optionsLostTo(full, requireDiver(full))).toEqual(['pacifist', 'cleanHands'])
    expect(optionsLostTo(state, requireDiver(state))).toEqual([])
  })

  it('calls the operation cleared only once its last haul is banked, below the summit', () => {
    let state = settleDebrief(reported([]))
    const last = { ...state, missionInOperation: 2 }
    expect(operationCleared(last)).toBe(false)
    const option = diverOptions(last, requireDiver(last))[0]!
    state = reduce(last, { type: 'PICK_REWARD', playerId: 'p1', optionId: option.optionId })
    expect(operationCleared(state)).toBe(true)
    expect(operationCleared({ ...state, missionInOperation: 1 })).toBe(false)
    expect(operationCleared({ ...state, difficulty: 10, missionInOperation: 3 })).toBe(false)
  })

  it('closes the check once the offer is dealt, and leaves loadout and field pacts out', () => {
    const state = reported(['cleanHands', 'untouchable', 'packLight'])
    expect(reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'untouchable' })).toBe(state)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    expect(reduce(dealt, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })).toBe(dealt)
  })

  it('voids the shared risk when a stats directive breaks, and the draft loses an option', () => {
    const state = reported([], 'pacifist')
    const broke = reduce(state, { type: 'FAIL_MISFORTUNE' })
    expect(broke.misfortuneFailed).toBe(true)
    expect(teamRiskOf(broke)).toBeLessThan(teamRiskOf(state))
    expect(optionCount(reduce(broke, { type: 'DEAL_REWARDS' })))
      .toBe(optionCount(reduce(state, { type: 'DEAL_REWARDS' })) - 1)
    const dealt = reduce(state, { type: 'DEAL_REWARDS' })
    expect(reduce(dealt, { type: 'FAIL_MISFORTUNE' })).toBe(dealt)
  })

  it('lists every stats-verified rule with whether it broke', () => {
    const state = reported(['cleanHands', 'packLight'], 'pacifist')
    expect(statsRules(state).map(rule => [rule.scope, rule.conditionId, rule.broke]))
      .toEqual([['directive', 'pacifist', false], ['pact', 'cleanHands', false]])
    const broke = reduce(state, { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })
    expect(statsRules(broke).find(rule => rule.conditionId === 'cleanHands')?.broke).toBe(true)
    expect(statsRules(reduce(state, { type: 'DEAL_REWARDS' }))).toEqual([])
  })

  it('clears the marks with the next mission', () => {
    const broke = reduce(reported(['cleanHands']), { type: 'FAIL_PACT', playerId: 'p1', pactId: 'cleanHands' })
    const dealt = reduce(broke, { type: 'DEAL_REWARDS' })
    const picked = reduce(dealt, {
      type: 'PICK_REWARD',
      playerId: 'p1',
      optionId: diverOptions(dealt, requireDiver(dealt))[0]!.optionId,
    })
    const next = reduce(picked, { type: 'ADVANCE' })
    expect(next.phase).toBe('spin')
    expect(requireDiver(next).failedPactIds).toEqual([])
  })
})

describe('D-01 Permit', () => {
  const ready = (tokens: number): DiveState => {
    const base: DiveState = { ...freshState(), difficulty: 4 }
    return { ...base, divers: base.divers.map(diver => ({ ...diver, rewardTokens: tokens, credits: 0 })) }
  }

  it('takes one shelf item free for a full set of Commendations', () => {
    const state = ready(REWARD_TOKEN_CAP)
    const itemId = bargainShelfFor(state, state.divers[0]!)[0]!.item!.id
    const claimed = reduce(state, { type: 'REDEEM_PERMIT', playerId: 'p1', itemId })
    const diver = claimed.divers[0]!
    expect(diver.rewardTokens).toBe(0)
    expect(claimed.personalInventories.p1).toContain(itemId)
    expect(diver.bargain!.boughtItemId).toBeNull()
    expect(bargainShelfFor(claimed, diver)[0]!.status).toBe('bought')
    expect(reduce(claimed, { type: 'REDEEM_PERMIT', playerId: 'p1', itemId })).toBe(claimed)
  })

  it('refuses a partial set', () => {
    const state = ready(REWARD_TOKEN_CAP - 1)
    const itemId = bargainShelfFor(state, state.divers[0]!)[0]!.item!.id
    expect(reduce(state, { type: 'REDEEM_PERMIT', playerId: 'p1', itemId })).toBe(state)
  })
})
