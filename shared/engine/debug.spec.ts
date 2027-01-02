import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../data/catalog'
import { MAX_DIFFICULTY, maxStarsFor, missionsPerOperation } from './config'
import { DEFAULT_TUNING } from './debug'
import { startingItemIds } from './progression'
import { createDiveState, reduce } from './reducer'
import { createLobbyState, forkCrusade, joinDiver } from './room'
import { missionHaul } from './rewards'
import { allDiversPicked, debriefOpen, diverOptions, haulFor, honorsStatus, operationCleared, owesForfeit, pactOfferFor, teamRiskOf } from './selectors'
import { DEBUG_SCENES } from './types'
import type { DebugCommand, DebugScenario, DebugScene, DiveState } from './types'

function crusade(): DiveState {
  return createDiveState({ variant: 'medium', front: 'rolled' }, 'host', 'Host', undefined, 1)
}

function debug(state: DiveState, command: DebugCommand): DiveState {
  return reduce(state, { type: 'DEBUG', command })
}

function scene(state: DiveState, name: DebugScene, extra: Partial<DebugScenario> = {}): DiveState {
  return debug(state, { op: 'scenario', scenario: { scene: name, seed: 42, ...extra } })
}

const PHASE_OF: Record<DebugScene, DiveState['phase']> = {
  spin: 'spin',
  decision: 'decision',
  strain: 'strain',
  deal: 'deal',
  pacts: 'pacts',
  diving: 'diving',
  debrief: 'rewards',
  draft: 'rewards',
  banked: 'rewards',
  cleared: 'rewards',
  forfeit: 'forfeit',
  achieved: 'complete',
}

describe('debug scenarios', () => {
  // Every scene from every scene: the console is most useful when the crusade
  // is already somewhere awkward.
  it.each(DEBUG_SCENES)('reaches every scene from %s, with a full squad at any difficulty', (from) => {
    for (let difficulty = 3; difficulty <= MAX_DIFFICULTY; difficulty++) {
      const start = scene(debug(crusade(), { op: 'bots', count: 3 }), from, { difficulty })
      for (const to of DEBUG_SCENES) {
        for (const acceptRisk of [true, false]) {
          for (let seed = 1; seed <= 5; seed++) {
            const landed = scene(start, to, { seed, acceptRisk })
            expect(landed.phase, `${from} → ${to} at ${difficulty}, seed ${seed}`).toBe(PHASE_OF[to])
          }
        }
      }
    }
  })

  it('lands each rewards scene on its own beat', () => {
    expect(debriefOpen(scene(crusade(), 'debrief'))).toBe(true)
    const draft = scene(crusade(), 'draft')
    expect(debriefOpen(draft)).toBe(false)
    expect(allDiversPicked(draft)).toBe(false)
    expect(allDiversPicked(scene(crusade(), 'banked'))).toBe(true)
    expect(operationCleared(scene(crusade(), 'cleared'))).toBe(true)
    expect(scene(crusade(), 'achieved').achieved).toBe(true)
  })

  it('launches straight out of the lobby', () => {
    const lobby = joinDiver(createLobbyState(), 'host', 'Host')!
    const state = scene(lobby, 'pacts', { variant: 'suicide', mode: 'penance' })
    expect(state.phase).toBe('pacts')
    expect(state.difficulty).toBe(7)
    expect(state.settings).toMatchObject({ variant: 'suicide', mode: 'penance' })
  })

  it('fields the exact draw it was asked for', () => {
    const state = scene(crusade(), 'diving', {
      difficulty: 8,
      missionInOperation: 2,
      misfortuneId: 'noBoosters',
      strainId: 'voteSnatchers',
    })
    expect(state).toMatchObject({
      difficulty: 8,
      missionInOperation: 2,
      misfortuneAccepted: true,
      strainId: 'voteSnatchers',
      strainAccepted: true,
      frontId: 'illuminate',
    })
    expect(state.wheel?.misfortuneId).toBe('noBoosters')
    expect(state.missionIndex).toBe([3, 4, 5, 6, 7].reduce((sum, level) => sum + missionsPerOperation(level), 0) + 1)
  })

  it('keeps an explicit empty strain and a live Major Order', () => {
    expect(scene(crusade(), 'decision', { strainId: null }).strainId).toBeNull()
    const ordered = scene(crusade(), 'decision', { frontPlan: 'majorOrder', frontId: 'automatons' })
    expect(ordered.majorOrder).toMatchObject({ live: true, fronts: ['automatons'] })
    expect(ordered).toMatchObject({ frontId: 'automatons', strainId: null })
    expect(scene(ordered, 'decision', { frontPlan: 'rolled' }).majorOrder).toBeNull()
  })

  it('carries on with the directive skipped when the squad cannot field it', () => {
    const state = scene(crusade(), 'diving', { misfortuneId: 'oopsAllAirstrikes' })
    expect(state.phase).toBe('diving')
    expect(state.misfortuneAccepted).toBe(false)
  })

  it('is deterministic and logs one action', () => {
    const before = crusade()
    const first = scene(before, 'draft')
    expect(scene(before, 'draft')).toEqual(first)
    expect(first.actionLog).toHaveLength(before.actionLog.length + 1)
    expect(first.actionLog.at(-1)?.type).toBe('DEBUG')
  })

  it('leaves a playable crusade behind', () => {
    const next = reduce(scene(crusade(), 'cleared', { difficulty: 5 }), { type: 'ADVANCE' })
    expect(next).toMatchObject({ phase: 'spin', difficulty: 6, missionInOperation: 1 })
  })

  it('ignores a malformed scenario', () => {
    const state = crusade()
    expect(scene(state, 'nowhere' as DebugScene)).toBe(state)
    expect(scene(state, 'spin', { seed: Number.NaN })).toBe(state)
  })
})

describe('debug tuning', () => {
  it('moves Valor, even in an open draft', () => {
    const draft = scene(crusade(), 'draft')
    const before = teamRiskOf(draft)
    expect(teamRiskOf(debug(draft, { op: 'tune', tuning: { extraValor: 5 } }))).toBe(before + 5)
    expect(teamRiskOf(debug(draft, { op: 'tune', tuning: { extraValor: -20 } }))).toBe(0)
  })

  it('forces the loot tier and the number of options', () => {
    const tuned = debug(crusade(), { op: 'tune', tuning: { lootTier: 'S', draftOptions: 4 } })
    const state = scene(tuned, 'draft')
    const options = diverOptions(state, state.divers[0]!)
    expect(options).toHaveLength(4)
    expect(options.every(option => option.tier === 'S')).toBe(true)
    const cross = scene(debug(state, { op: 'tune', tuning: { lootTier: 'S+' } }), 'banked')
    expect(allDiversPicked(cross)).toBe(true)
  })

  it('forces the pact hand', () => {
    const sized = scene(debug(crusade(), { op: 'tune', tuning: { pactOffer: 1 } }), 'pacts')
    expect(pactOfferFor(sized, 'host')).toHaveLength(1)
    const named = scene(debug(crusade(), { op: 'tune', tuning: { pactIds: ['coldSteel'] } }), 'pacts', { misfortuneId: 'noBoosters' })
    expect(pactOfferFor(named, 'host').map(pact => pact.id)).toEqual(['coldSteel'])
  })

  it('scales the haul and the honors cadence', () => {
    const state = scene(debug(crusade(), { op: 'tune', tuning: { haulMultiplier: 3, honorsEveryMission: true } }), 'debrief', { difficulty: 4, missionInOperation: 2 })
    expect(haulFor(state, state.lastReport)).toBe(missionHaul(state.lastReport) * 3)
    expect(state.lastReport?.stars).toBe(maxStarsFor(4))
    expect(honorsStatus(state)).toEqual({ kind: 'due' })
  })

  it('clamps what it is sent and resets to the live rules', () => {
    const wild = debug(crusade(), { op: 'tune', tuning: { extraValor: 9999, pactOffer: 50, draftOptions: 0, haulMultiplier: Number.NaN, pactIds: ['nope'] } })
    expect(wild.debug).toMatchObject({ extraValor: 20, pactOffer: 3, draftOptions: 1, haulMultiplier: 1, pactIds: [] })
    expect(debug(wild, { op: 'resetTuning' }).debug).toEqual(DEFAULT_TUNING)
  })
})

describe('debug squad', () => {
  it('seats bots, plays their turns and sends them home without leftovers', () => {
    let state = scene(debug(crusade(), { op: 'bots', count: 9 }), 'pacts')
    expect(state.divers.filter(diver => diver.bot)).toHaveLength(3)
    state = debug(state, { op: 'playBots' })
    expect(state.phase).toBe('pacts')
    expect(state.divers.filter(diver => diver.pactsLocked)).toHaveLength(3)
    state = reduce(state, { type: 'SET_PACTS', playerId: 'host', pactIds: [] })
    expect(state.phase).toBe('diving')
    state = debug(scene(state, 'banked'), { op: 'bots', count: 0 })
    expect(state.divers.map(diver => diver.id)).toEqual(['host'])
    expect(state.legacyCaches).toEqual({})
  })

  it('plays the bots through a forfeit', () => {
    const state = debug(scene(debug(crusade(), { op: 'bots', count: 2 }), 'forfeit'), { op: 'playBots' })
    expect(state.divers.filter(diver => owesForfeit(state, diver)).map(diver => diver.id)).toEqual(['host'])
  })

  it('never hands a bot the crown or the room', () => {
    const state = debug(crusade(), { op: 'bots', count: 1 })
    expect(reduce(state, { type: 'TRANSFER_HOST', playerId: 'bot-1' })).toBe(state)
    expect(reduce(state, { type: 'LEAVE_DIVE', playerId: 'host' })).toBe(state)
    expect(reduce(state, { type: 'SET_AWAY', playerId: 'host', away: true }).hostId).toBe('host')
  })

  it('sets purses and kits', () => {
    let state = debug(crusade(), { op: 'purse', playerId: 'host', credits: 500, rewardTokens: 99, promotions: 2 })
    expect(state.divers[0]).toMatchObject({ credits: 500, rewardTokens: 3, catchUpGranted: 2, catchUpOwed: 2 })
    state = debug(state, { op: 'kit', playerId: 'host', change: 'add', itemId: 'orbitallaser' })
    expect(state.personalInventories.host).toContain('orbitallaser')
    state = debug(state, { op: 'kit', playerId: 'host', change: 'everything' })
    expect(new Set(state.personalInventories.host).size).toBe(ALL_ITEMS.length)
    state = debug(state, { op: 'kit', playerId: 'host', change: 'surplus' })
    expect(state.personalInventories.host).toEqual(startingItemIds('medium'))
  })
})

it('a fork leaves the overrides behind', () => {
  const state = debug(crusade(), { op: 'tune', tuning: { extraValor: 10 } })
  const forked = forkCrusade(state)!
  expect(forked.settings).not.toBeNull()
  expect(forked.debug).toBeUndefined()
})
