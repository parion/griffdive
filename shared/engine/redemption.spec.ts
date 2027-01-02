import { describe, expect, it } from 'vitest'
import { stratagems } from '../data/stratagems'
import { CLASSIC_HERO_IDS, HERO_POOL, REINFORCE_ID } from '../data/stratagemCodes'
import { MAX_DIFFICULTY, MIN_DIFFICULTY, REDEMPTION_TARGET_MAX } from './config'
import { heroPerfectTranscript, heroRoundCodes } from './hero'
import { createDiveState, reduce } from './reducer'
import { diverValor, optionsLostFor, redemptionHeroOptions, redemptionOf, redemptionTargetFor, reinforceBlockedFor, reinforceBlockersFor } from './selectors'
import type { DiveState, DiverState } from './types'

function diving(): DiveState {
  let state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
  state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
  state = reduce(state, { type: 'ACCEPT_MISFORTUNE', accepted: true })
  if (state.phase === 'strain') {
    state = reduce(state, { type: 'ACCEPT_STRAIN', accepted: false })
  }
  if (state.phase === 'deal') {
    state = reduce(state, { type: 'DEAL_PACTS' })
  }
  state = reduce(state, { type: 'SET_PACTS', playerId: 'p1', pactIds: [] })
  expect(state.phase).toBe('diving')
  return state
}

// Martyrdom drawn and accepted: the whole squad is held down.
function underMartyrdom(): DiveState {
  const state = diving()
  return { ...state, wheel: { ...state.wheel!, misfortuneId: 'noReserves' }, misfortuneAccepted: true, misfortuneFailed: false }
}

// Dead Weight sworn by the host, under a directive that doesn't block anyone.
function underDeadWeight(): DiveState {
  const state = diving()
  return {
    ...state,
    wheel: { ...state.wheel!, misfortuneId: 'noBoosters' },
    divers: state.divers.map(diver => ({ ...diver, pactIds: ['deadWeight'] })),
  }
}

function host(state: DiveState): DiverState {
  return state.divers[0]!
}

function clearRun(state: DiveState, seed: number): DiveState {
  const begun = reduce(state, { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed })
  const target = redemptionOf(host(begun)).run!.target
  const transcript = heroPerfectTranscript(seed, redemptionHeroOptions(begun.difficulty, target), 120)
  return reduce(begun, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed, transcript })
}

describe('reinforceBlockedFor', () => {
  it('holds a diver down under Martyrdom or their own Dead Weight', () => {
    expect(reinforceBlockersFor(underMartyrdom(), host(underMartyrdom()))).toEqual(['noReserves'])
    expect(reinforceBlockersFor(underDeadWeight(), host(underDeadWeight()))).toEqual(['deadWeight'])
  })

  it('lets nobody redeem against a rule already marked broken', () => {
    const martyrdom = { ...underMartyrdom(), misfortuneFailed: true }
    expect(reinforceBlockedFor(martyrdom, host(martyrdom))).toBe(false)
    const deadWeight = underDeadWeight()
    const failed = { ...deadWeight, divers: deadWeight.divers.map(diver => ({ ...diver, failedPactIds: ['deadWeight'] })) }
    expect(reinforceBlockedFor(failed, host(failed))).toBe(false)
  })

  it('binds only while diving', () => {
    const state = { ...underMartyrdom(), phase: 'rewards' as const }
    expect(reinforceBlockedFor(state, host(state))).toBe(false)
  })

  it('targets the difficulty, one higher per redemption the squad earned, capped', () => {
    const state = underMartyrdom()
    const earned = (...counts: number[]): DiveState => ({
      ...state,
      divers: counts.map((count, i) => ({ ...host(state), id: `d${i}`, redemption: { earned: count, run: null } })),
    })
    expect(redemptionTargetFor(state)).toBe(state.difficulty)
    expect(redemptionTargetFor(earned(2, 0))).toBe(state.difficulty + 2)
    expect(redemptionTargetFor(earned(1, 1, 0))).toBe(state.difficulty + 2)
    expect(redemptionTargetFor(earned(99))).toBe(REDEMPTION_TARGET_MAX)
    const targets = [3, 6, 7, 10].map(difficulty => redemptionTargetFor({ ...state, difficulty }))
    expect(targets).toEqual([3, 6, 7, 10])
  })
})

describe('redemptionHeroOptions', () => {
  const vehicles = new Set(stratagems.filter(item => item.tags.includes('Vehicles')).map(item => item.id))
  const dealtAt = (difficulty: number) => {
    const dealt = new Set<string>()
    for (let seed = 0; seed < 300; seed++) {
      for (let round = 1; round <= REDEMPTION_TARGET_MAX; round++) {
        heroRoundCodes(seed, round, redemptionHeroOptions(difficulty, REDEMPTION_TARGET_MAX)).forEach(id => dealt.add(id))
      }
    }
    return dealt
  }

  it('deals only the ship cabinet\'s stratagems up to difficulty 5', () => {
    expect(vehicles.size).toBeGreaterThan(0)
    for (let difficulty = MIN_DIFFICULTY; difficulty <= 5; difficulty++) {
      expect([...dealtAt(difficulty)].sort()).toEqual([...CLASSIC_HERO_IDS].sort())
    }
  })

  it('opens every stratagem but the vehicles at 6, and the vehicles at 7', () => {
    const all = HERO_POOL.map(entry => entry.id)
    expect([...dealtAt(6)].sort()).toEqual(all.filter(id => !vehicles.has(id)))
    for (let difficulty = 7; difficulty <= MAX_DIFFICULTY; difficulty++) {
      expect([...dealtAt(difficulty)].sort()).toEqual(all)
    }
  })

  it('still seals the target round with a lone Reinforce', () => {
    for (let seed = 0; seed < 300; seed++) {
      const codes = heroRoundCodes(seed, 3, redemptionHeroOptions(3, 3))
      expect(codes.at(-1)).toBe(REINFORCE_ID)
      codes.forEach((id, i) => expect(id).not.toBe(codes[i - 1]))
    }
  })
})

describe('Redemption actions', () => {
  it('opens a run on the committed seed and counts retries', () => {
    const state = underMartyrdom()
    const first = reduce(state, { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed: 11 })
    expect(redemptionOf(host(first)).run).toEqual({ seed: 11, target: state.difficulty, tries: 1 })
    expect(first.seedHistory.at(-1)).toBe(11)
    const again = reduce(first, { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed: 12 })
    expect(redemptionOf(host(again)).run).toEqual({ seed: 12, target: state.difficulty, tries: 2 })
  })

  it('refuses a run when no rule holds the diver down', () => {
    const state = diving()
    const free = { ...state, wheel: { ...state.wheel!, misfortuneId: 'noBoosters' } }
    expect(reduce(free, { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed: 1 })).toBe(free)
    const martyrdom = underMartyrdom()
    expect(reduce(martyrdom, { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed: 1.5 })).toBe(martyrdom)
  })

  it('earns a redemption on a cleared run and raises the next target', () => {
    const state = underDeadWeight()
    const redeemed = clearRun(state, 2026)
    expect(redemptionOf(host(redeemed))).toEqual({ earned: 1, run: null })
    expect(redemptionTargetFor(redeemed)).toBe(state.difficulty + 1)
    expect(redeemed.actionLog.at(-1)).toMatchObject({ type: 'SUBMIT_REDEMPTION', transcript: null })
  })

  it('redeems every squadmate with a run open on one clear, and counts it once', () => {
    const solo = underMartyrdom()
    const squad: DiveState = { ...solo, divers: ['p1', 'p2', 'p3'].map(id => ({ ...host(solo), id })) }
    const down = reduce(squad, { type: 'BEGIN_REDEMPTION', playerId: 'p2', seed: 9 })
    const redeemed = clearRun(down, 2026)
    expect(redeemed.divers.map(redemptionOf)).toEqual([
      { earned: 1, run: null },
      { earned: 0, run: null },
      { earned: 0, run: null },
    ])
    expect(redemptionTargetFor(redeemed)).toBe(squad.difficulty + 1)
    const late = heroPerfectTranscript(9, redemptionHeroOptions(squad.difficulty, squad.difficulty), 120)
    expect(reduce(redeemed, { type: 'SUBMIT_REDEMPTION', playerId: 'p2', seed: 9, transcript: late })).toBe(redeemed)
  })

  it('leaves Valor, options and the rule itself untouched', () => {
    const state = underDeadWeight()
    const redeemed = clearRun(state, 7)
    expect(diverValor(redeemed, host(redeemed))).toBe(diverValor(state, host(state)))
    expect(optionsLostFor(redeemed, host(redeemed))).toBe(optionsLostFor(state, host(state)))
    expect(host(redeemed).pactIds).toEqual(['deadWeight'])
    expect(host(redeemed).failedPactIds).toEqual([])
  })

  it('refuses a submission that does not clear the committed run', () => {
    const begun = reduce(underMartyrdom(), { type: 'BEGIN_REDEMPTION', playerId: 'p1', seed: 5 })
    const target = redemptionOf(host(begun)).run!.target
    const slow = heroPerfectTranscript(5, redemptionHeroOptions(begun.difficulty, target), 3_000)
    expect(reduce(begun, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed: 5, transcript: slow })).toBe(begun)
    const short = heroPerfectTranscript(5, redemptionHeroOptions(begun.difficulty, target - 1), 120)
    expect(reduce(begun, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed: 5, transcript: short })).toBe(begun)
    const good = heroPerfectTranscript(5, redemptionHeroOptions(begun.difficulty, target), 120)
    expect(reduce(begun, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed: 6, transcript: good })).toBe(begun)
    expect(reduce(begun, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed: 5, transcript: null })).toBe(begun)
    const unopened = underMartyrdom()
    expect(reduce(unopened, { type: 'SUBMIT_REDEMPTION', playerId: 'p1', seed: 5, transcript: good })).toBe(unopened)
  })

  it('resets with the mission', () => {
    const redeemed = clearRun(underMartyrdom(), 3)
    const reported = reduce(redeemed, { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 })
    let next = reported
    for (let i = 0; i < 5 && next.phase !== 'spin'; i++) {
      for (const diver of next.divers) {
        const itemId = next.personalInventories[diver.id]?.[0]
        if (next.phase === 'forfeit' && itemId) {
          next = reduce(next, { type: 'FORFEIT_ITEM', playerId: diver.id, itemId })
        }
      }
      next = reduce(next, { type: 'ADVANCE' })
    }
    expect(host(next).redemption).toBeUndefined()
  })
})
