import { describe, expect, it, vi } from 'vitest'
import { ITEMS_BY_ID } from '~~/shared/data/catalog'
import { createDiveState, reduce } from '~~/shared/engine/reducer'
import { joinDiver } from '~~/shared/engine/room'
import { createSaveDoc } from '~~/shared/engine/saves'
import { heroPerfectTranscript } from '~~/shared/engine/hero'
import { forfeitOptionsFor, pactOfferFor, redemptionHeroOptions } from '~~/shared/engine/selectors'
import type { DiveState, EngineAction } from '~~/shared/engine/types'
import { AWAY_GRACE_MS, CRUSADE_TTL_MS, HOST_RECLAIM_WINDOW_MS, HOST_RECONNECT_GRACE_MS, InvalidSaveError, ROOM_TTL_MS, RoomLimitError, censusRooms, createPeerDirectory, createRoom, createRoomFromSave, drainPeers, enforceSaveCap, loadRoom, markAwayIfOffline, processAction, processClose, processHello, processSave, processSetSteam, processUnsave, reapSilentPeers, sweepRooms } from './room-sync'
import type { PeerLike, RoomKV, StoredRoom } from './room-sync'
import { PEER_SILENCE_MS } from './peer-presence'
import { roomMetrics } from './metrics'
import { createRateLimiter } from './rate-limit'
import type { ServerMessage } from '~~/shared/types/messages'

function fakeKV(): RoomKV & { dump(): Map<string, unknown> } {
  const map = new Map<string, unknown>()
  return {
    async getItem(code: string) {
      return map.get(code)
    },
    async setItem(code: string, value: unknown) {
      map.set(code, value)
    },
    async removeItem(code: string) {
      map.delete(code)
    },
    async getKeys() {
      return [...map.keys()]
    },
    dump: () => map,
  }
}

// A KV that returns deep copies, like a real (fs/Redis) driver — the plain
// fakeKV hands back the same object reference, which hides lost updates.
function cloningKV(): RoomKV {
  const map = new Map<string, unknown>()
  return {
    async getItem(code: string) {
      const value = map.get(code)
      return value === undefined ? undefined : structuredClone(value)
    },
    async setItem(code: string, value: unknown) {
      map.set(code, structuredClone(value))
    },
    async removeItem(code: string) {
      map.delete(code)
    },
    async getKeys() {
      return [...map.keys()]
    },
  }
}

interface FakePeer extends PeerLike {
  inbox: ServerMessage[]
}

function fakePeer(id: string): FakePeer {
  const inbox: ServerMessage[] = []
  return {
    id,
    context: {},
    inbox,
    send(text: string) {
      inbox.push(JSON.parse(text) as ServerMessage)
    },
  }
}

function sent(peer: FakePeer): ServerMessage[] {
  return peer.inbox
}

function welcomeOf(peer: FakePeer): Extract<ServerMessage, { type: 'welcome' }> {
  const message = sent(peer).find(entry => entry.type === 'welcome')
  if (!message || message.type !== 'welcome') {
    throw new Error('no welcome message received')
  }
  return message
}

async function lastSnapshot(peer: FakePeer) {
  const states = sent(peer).filter(message => message.type === 'state')
  const message = states[states.length - 1]
  if (!message || message.type !== 'state') {
    throw new Error('no state message received')
  }
  return message.snapshot
}

// Hand a seated diver gear beyond the starting kit — only earned gear parks.
async function grantEarned(kv: RoomKV, code: string, playerId: string, itemIds: string[]): Promise<void> {
  const room = await kv.getItem(code) as StoredRoom
  room.state.personalInventories[playerId] = [...(room.state.personalInventories[playerId] ?? []), ...itemIds]
  await kv.setItem(code, room)
}

describe('room-sync', () => {
  it('seats the first hello as host and broadcasts joins', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Griffin' })

    const welcome = sent(host).find(message => message.type === 'welcome')
    expect(welcome?.type === 'welcome' && welcome.selfId).toBeTruthy()
    expect(welcome?.type === 'welcome' && welcome.snapshot.hostId).toBe(welcome?.selfId)
    expect(welcome?.type === 'welcome' && welcome.snapshot.phase).toBe('lobby')

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'Duo' })

    const hostStates = sent(host).filter(message => message.type === 'state')
    expect(hostStates.length).toBe(1)
    const snapshot = await lastSnapshot(host)
    expect(snapshot.divers).toHaveLength(2)
  })

  it('enforces host authority and coerces self-service actions', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = sent(host).find(m => m.type === 'welcome')
    if (hostId?.type !== 'welcome') {
      throw new Error('no welcome')
    }

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerWelcome = sent(joiner).find(m => m.type === 'welcome')
    if (joinerWelcome?.type !== 'welcome') {
      throw new Error('no welcome')
    }
    const joinerId = joinerWelcome.selfId

    sent(host).length = 0
    sent(joiner).length = 0

    // Host launches the crusade first — the room starts in lobby phase.
    await processAction(kv, peers, host, {
      action: { type: 'START_DIVE', settings: { variant: 'medium' } },
    })
    sent(host).length = 0

    // Non-host cannot spin.
    await processAction(kv, peers, joiner, { action: { type: 'SPIN_WHEEL', seed: 1 } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-host')).toBe(true)
    expect(sent(host)).toHaveLength(0)

    // Host spins; everyone gets a state — the draw opens the decision window.
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed: 42 } })
    const snapshot = await lastSnapshot(joiner)
    expect(snapshot.wheel?.seed).toBe(42)

    // The decision precedes pacts: the host locks the misfortune in, then
    // answers the strain call that opens on the operation's first mission.
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_MISFORTUNE', accepted: true } })
    expect((await lastSnapshot(joiner)).phase).toBe('strain')
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_STRAIN', accepted: false } })
    expect((await lastSnapshot(joiner)).phase).toBe('deal')
    await processAction(kv, peers, host, { action: { type: 'DEAL_PACTS' } })
    const decided = await lastSnapshot(joiner)
    expect(decided.phase).toBe('pacts')

    // Self-service spoofing is coerced to the sender. The pact comes from the
    // joiner's own rolled offer.
    const offer = pactOfferFor(decided, joinerId)
    const pactId = offer[0]?.id
    if (!pactId) {
      throw new Error('no pact offered')
    }
    await processAction(kv, peers, joiner, {
      action: { type: 'SET_PACTS', playerId: hostId.selfId, pactIds: [pactId] },
    })
    const after = await lastSnapshot(joiner)
    const coerced = after.divers.find(diver => diver.id === joinerId)
    expect(coerced?.pactIds).toEqual([pactId])
    const hostDiver = after.divers.find(diver => diver.id === hostId.selfId)
    expect(hostDiver?.pactIds).toEqual([])

    // Warbonds are self-service too: the spoofed playerId is coerced to the
    // sender, unknown codes are filtered and special channels stay per-item.
    await processAction(kv, peers, joiner, {
      action: {
        type: 'SET_WARBONDS',
        playerId: hostId.selfId,
        warbondCodes: ['warbond3', 'ghostBond', 'warbond3', 'warbond1'],
        specialItemIds: ['doublefreedom', 'doublefreedom', 'ghostItem', 'sg8punisher'],
      },
    })
    const afterWarbonds = await lastSnapshot(joiner)
    const joinerDiver = afterWarbonds.divers.find(diver => diver.id === joinerId)
    expect(joinerDiver?.warbondCodes).toEqual(['warbond3'])
    expect(joinerDiver?.specialItemIds).toEqual(['doublefreedom'])
    const hostAfterWarbonds = afterWarbonds.divers.find(diver => diver.id === hostId.selfId)
    expect(hostAfterWarbonds?.warbondCodes.length).toBeGreaterThan(1)
    expect(hostAfterWarbonds?.specialItemIds).toEqual([])

    // Reducer no-ops stay silent.
    const before = await lastSnapshot(joiner)
    // BUY_ITEM and BUY_ARMOR_PACK are self-service, not host-only: a non-host
    // may send them. The reducer no-ops outside the shop window, but the
    // transport must not refuse them as host actions.
    const mark = sent(joiner).length
    await processAction(kv, peers, joiner, {
      action: { type: 'BUY_ITEM', playerId: hostId.selfId, itemId: 'anything' },
    })
    await processAction(kv, peers, joiner, {
      action: { type: 'BUY_ARMOR_PACK', playerId: hostId.selfId },
    })
    await processAction(kv, peers, joiner, {
      action: { type: 'PIN_ITEM', playerId: hostId.selfId, itemId: 'anything' },
    })
    expect(sent(joiner).slice(mark).filter(m => m.type === 'error')).toEqual([])
    await processAction(kv, peers, joiner, { action: { type: 'ADVANCE' } })
    const afterNoop = await lastSnapshot(joiner)
    expect(afterNoop).toBe(before)
  })

  it('shows the host\'s tier list to the squad and lets only the host set it', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    sent(joiner).length = 0

    const item = [...ITEMS_BY_ID.values()].find(entry => entry.tier === 'c')!
    const tierList = { name: 'Squad list', tiers: { [item.id]: 's' as const } }
    await processAction(kv, peers, joiner, { action: { type: 'SET_TIER_LIST', tierList } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-host')).toBe(true)

    await processAction(kv, peers, host, { action: { type: 'SET_TIER_LIST', tierList } })
    expect((await lastSnapshot(joiner)).tierList).toEqual(tierList)

    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    sent(joiner).length = 0
    await processAction(kv, peers, host, { action: { type: 'SET_TIER_LIST', tierList: null } })
    expect(sent(joiner)).toHaveLength(0)
    expect((await loadRoom(kv, code))?.state.tierList).toEqual(tierList)
  })

  it('lets the diver and the host mark pacts failed, nobody else', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerId = welcomeOf(joiner).selfId

    // Launch, spin, accept, and get both divers into the diving phase.
    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    // Offers roll per random diver id and some hands can't be sworn whole, so
    // find a spin that deals this joiner one that can.
    const started = await lastSnapshot(joiner)
    const dealsWholeHand = (seed: number): boolean => {
      const actions: EngineAction[] = [
        { type: 'SPIN_WHEEL', seed },
        { type: 'ACCEPT_MISFORTUNE', accepted: true },
        { type: 'ACCEPT_STRAIN', accepted: false },
        { type: 'DEAL_PACTS' },
      ]
      const dealt = actions.reduce(reduce, started)
      const pactIds = pactOfferFor(dealt, joinerId).map(pact => pact.id)
      return pactIds.length >= 2 && reduce(dealt, { type: 'SET_PACTS', playerId: joinerId, pactIds }) !== dealt
    }
    let seed = 42
    while (!dealsWholeHand(seed)) {
      seed++
    }
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_MISFORTUNE', accepted: true } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_STRAIN', accepted: false } })
    await processAction(kv, peers, host, { action: { type: 'DEAL_PACTS' } })
    const decided = await lastSnapshot(joiner)
    const offer = pactOfferFor(decided, joinerId).map(pact => pact.id)
    if (offer.length < 2) {
      throw new Error('expected at least two offered pacts')
    }
    await processAction(kv, peers, joiner, { action: { type: 'SET_PACTS', playerId: joinerId, pactIds: offer } })
    await processAction(kv, peers, host, { action: { type: 'SET_PACTS', playerId: hostId, pactIds: [] } })
    expect((await lastSnapshot(joiner)).phase).toBe('diving')
    sent(joiner).length = 0

    // A third party cannot mark someone else's pact failed.
    await processAction(kv, peers, joiner, { action: { type: 'FAIL_PACT', playerId: hostId, pactId: offer[0]! } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'bad-action')).toBe(true)
    sent(joiner).length = 0

    // The diver marks their own pact failed.
    await processAction(kv, peers, joiner, { action: { type: 'FAIL_PACT', playerId: joinerId, pactId: offer[0]! } })
    let snapshot = await lastSnapshot(joiner)
    expect(snapshot.divers.find(diver => diver.id === joinerId)?.failedPactIds).toEqual([offer[0]])

    // The host referees the squad: marking another diver's pact fails it.
    await processAction(kv, peers, host, { action: { type: 'FAIL_PACT', playerId: joinerId, pactId: offer[1]! } })
    snapshot = await lastSnapshot(joiner)
    expect(snapshot.divers.find(diver => diver.id === joinerId)?.failedPactIds).toEqual(offer)
  })

  it('lets the diver and the host run Redemption, verifies it, and logs no transcript', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerId = welcomeOf(joiner).selfId

    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed: 42 } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_MISFORTUNE', accepted: true } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_STRAIN', accepted: false } })
    await processAction(kv, peers, host, { action: { type: 'DEAL_PACTS' } })
    await processAction(kv, peers, joiner, { action: { type: 'SET_PACTS', playerId: joinerId, pactIds: [] } })
    await processAction(kv, peers, host, { action: { type: 'SET_PACTS', playerId: hostId, pactIds: [] } })

    // Force Martyrdom onto the squad, whatever the wheel drew.
    const stored = kv.dump().get(code) as StoredRoom
    stored.state = { ...stored.state, wheel: { ...stored.state.wheel!, misfortuneId: 'noReserves' }, misfortuneAccepted: true }
    sent(joiner).length = 0

    await processAction(kv, peers, joiner, { action: { type: 'BEGIN_REDEMPTION', playerId: hostId, seed: 9 } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'bad-action')).toBe(true)

    // The host may open a run on a squadmate's behalf.
    await processAction(kv, peers, host, { action: { type: 'BEGIN_REDEMPTION', playerId: joinerId, seed: 9 } })
    const opened = (await loadRoom(kv, code))!.state.divers.find(diver => diver.id === joinerId)!
    const target = opened.redemption!.run!.target
    expect(target).toBe(stored.state.difficulty)

    const forged = heroPerfectTranscript(10, redemptionHeroOptions(stored.state.difficulty, target), 120)
    await processAction(kv, peers, joiner, { action: { type: 'SUBMIT_REDEMPTION', playerId: joinerId, seed: 9, transcript: forged } })
    expect((await loadRoom(kv, code))!.state.divers.find(diver => diver.id === joinerId)!.redemption?.earned).toBe(0)

    const transcript = heroPerfectTranscript(9, redemptionHeroOptions(stored.state.difficulty, target), 120)
    await processAction(kv, peers, joiner, { action: { type: 'SUBMIT_REDEMPTION', playerId: joinerId, seed: 9, transcript } })
    const room = (await loadRoom(kv, code))!
    expect(room.state.divers.find(diver => diver.id === joinerId)!.redemption).toEqual({ earned: 1, run: null })
    expect(room.state.actionLog.at(-1)).toMatchObject({ type: 'SUBMIT_REDEMPTION', transcript: null })
  })

  it('lets the host kick a diver and silences the kicked diver', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerWelcome = sent(joiner).find(m => m.type === 'welcome')
    if (joinerWelcome?.type !== 'welcome') {
      throw new Error('no welcome')
    }
    const joinerId = joinerWelcome.selfId

    sent(host).length = 0
    sent(joiner).length = 0

    // Kicking is host-only.
    await processAction(kv, peers, joiner, { action: { type: 'KICK_DIVER', playerId: 'x' } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-host')).toBe(true)

    // Host kicks the joiner; the removal syncs to every peer.
    await processAction(kv, peers, host, { action: { type: 'KICK_DIVER', playerId: joinerId } })
    const snapshot = await lastSnapshot(host)
    expect(snapshot.divers).toHaveLength(1)
    expect((await lastSnapshot(joiner)).divers).toHaveLength(1)

    // The kicked diver's connection is live but unseated: no more actions.
    await processAction(kv, peers, joiner, { action: { type: 'SET_NAME', playerId: joinerId, name: 'Ghost' } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-in-room')).toBe(true)
  })

  it('bars a kicked diver from reseating in the same dive', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    host.context.clientIp = '203.0.113.10'
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    joiner.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerId = welcomeOf(joiner).selfId

    await processAction(kv, peers, host, {
      action: { type: 'KICK_DIVER', playerId: joinerId, blockNetwork: true },
    })

    // Site data cleared and a new network: the removed seat id is still barred.
    const stored = fakePeer('ws-c')
    stored.context.roomCode = code
    stored.context.clientIp = '198.51.100.9'
    await processHello(kv, peers, stored, { playerId: joinerId, name: 'B' })
    const refusal = sent(stored).find(message => message.type === 'error')
    expect(refusal?.type === 'error' && refusal.code).toBe('kicked')
    expect(sent(stored).some(message => message.type === 'welcome')).toBe(false)

    // The remembered seat is barred even when offered only as a cache reclaim.
    const remembered = fakePeer('ws-d')
    remembered.context.roomCode = code
    remembered.context.clientIp = '198.51.100.9'
    await processHello(kv, peers, remembered, { name: 'B', knownIds: [joinerId] })
    expect(sent(remembered).some(message => message.type === 'error' && message.code === 'kicked')).toBe(true)

    // A cleaned browser on the same network cannot take a fresh seat either.
    const fresh = fakePeer('ws-e')
    fresh.context.roomCode = code
    fresh.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, fresh, { name: 'Stranger' })
    expect(sent(fresh).some(message => message.type === 'error' && message.code === 'kicked')).toBe(true)

    // A squadmate behind the same network keeps their own seat on reconnect.
    const hostAgain = fakePeer('ws-a2')
    hostAgain.context.roomCode = code
    hostAgain.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, hostAgain, { playerId: hostId, name: 'Host' })
    expect(welcomeOf(hostAgain).selfId).toBe(hostId)

    // An unrelated network can still join.
    const friend = fakePeer('ws-f')
    friend.context.roomCode = code
    friend.context.clientIp = '198.51.100.10'
    await processHello(kv, peers, friend, { name: 'Friend' })
    expect(welcomeOf(friend).selfId).toBeTruthy()

    // The room holds a per-room fingerprint, never the address itself.
    const room = await kv.getItem(code) as StoredRoom
    expect(JSON.stringify(room)).not.toContain('203.0.113.20')
    expect(room.bans?.[0]?.playerId).toBe(joinerId)
    expect(room.bans?.[0]?.ip).toBeTruthy()
    expect(room.seatIps?.[joinerId]).toBeUndefined()
    expect(room.state.divers).toHaveLength(2)
  })

  it('lets a fresh peer on the same network join after a kick without a network block', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    host.context.clientIp = '203.0.113.10'
    await processHello(kv, peers, host, { name: 'Host' })

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    joiner.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerId = welcomeOf(joiner).selfId

    await processAction(kv, peers, host, {
      action: { type: 'KICK_DIVER', playerId: joinerId, blockNetwork: false },
    })

    const room = await kv.getItem(code) as StoredRoom
    expect(room.bans?.find(ban => ban.playerId === joinerId)?.ip).toBeNull()
    expect(room.seatIps?.[joinerId]).toBeUndefined()

    const sameNetwork = fakePeer('ws-c')
    sameNetwork.context.roomCode = code
    sameNetwork.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, sameNetwork, { name: 'Household friend' })
    expect(welcomeOf(sameNetwork).selfId).toBeTruthy()

    const kickedId = fakePeer('ws-d')
    kickedId.context.roomCode = code
    kickedId.context.clientIp = '198.51.100.9'
    await processHello(kv, peers, kickedId, { playerId: joinerId, name: 'B' })
    expect(sent(kickedId).some(message => message.type === 'error' && message.code === 'kicked')).toBe(true)
    expect(sent(kickedId).some(message => message.type === 'welcome')).toBe(false)
  })

  it('does not bar a diver who leaves on their own', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    host.context.clientIp = '203.0.113.10'
    await processHello(kv, peers, host, { name: 'Host' })

    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    guest.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, guest, { name: 'Guest' })
    const guestId = welcomeOf(guest).selfId

    await processAction(kv, peers, guest, { action: { type: 'LEAVE_DIVE', playerId: guestId } })
    expect((await kv.getItem(code) as StoredRoom).bans).toEqual([])

    const back = fakePeer('ws-c')
    back.context.roomCode = code
    back.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, back, { playerId: guestId, name: 'Guest' })
    expect(sent(back).some(message => message.type === 'error' && message.code === 'kicked')).toBe(false)
    expect(welcomeOf(back).selfId).toBeTruthy()
  })

  it('bars the network of a kick that lands on a pre-fingerprint room', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    host.context.clientIp = '203.0.113.10'
    await processHello(kv, peers, host, { name: 'Host' })

    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    guest.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, guest, { name: 'Guest' })
    const guestId = welcomeOf(guest).selfId

    // A room written before this feature has no fingerprint map.
    const legacy = await kv.getItem(code) as StoredRoom
    delete legacy.ipSalt
    delete legacy.seatIps
    await kv.setItem(code, legacy)

    await processAction(kv, peers, host, {
      action: { type: 'KICK_DIVER', playerId: guestId, blockNetwork: true },
    })
    const room = await kv.getItem(code) as StoredRoom
    expect(room.bans?.[0]?.playerId).toBe(guestId)
    expect(room.bans?.[0]?.ip).toBeTruthy()

    const fresh = fakePeer('ws-c')
    fresh.context.roomCode = code
    fresh.context.clientIp = '203.0.113.20'
    await processHello(kv, peers, fresh, { name: 'Stranger' })
    expect(sent(fresh).some(message => message.type === 'error' && message.code === 'kicked')).toBe(true)
  })

  it('scopes address fingerprints to the room', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const first = await createRoom(kv)
    const second = await createRoom(kv)
    const arrivals: FakePeer[] = []

    for (const code of [first, second]) {
      const peer = fakePeer(`ws-${code}`)
      peer.context.roomCode = code
      peer.context.clientIp = '203.0.113.20'
      await processHello(kv, peers, peer, { name: 'Same network' })
      arrivals.push(peer)
    }

    const firstRoom = await kv.getItem(first) as StoredRoom
    const secondRoom = await kv.getItem(second) as StoredRoom
    const firstId = welcomeOf(arrivals[0]!).selfId
    const secondId = welcomeOf(arrivals[1]!).selfId
    expect(firstRoom.seatIps?.[firstId]).toBeTruthy()
    expect(secondRoom.seatIps?.[secondId]).toBeTruthy()
    expect(firstRoom.seatIps?.[firstId]).not.toBe(secondRoom.seatIps?.[secondId])
  })

  it('coerces LEAVE_DIVE to the sender and parks their cache', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerWelcome = sent(joiner).find(m => m.type === 'welcome')
    if (joinerWelcome?.type !== 'welcome') {
      throw new Error('no welcome')
    }
    const joinerId = joinerWelcome.selfId

    await processAction(kv, peers, host, {
      action: { type: 'START_DIVE', settings: { variant: 'medium' } },
    })
    await grantEarned(kv, code, joinerId, ['uavrecon'])
    sent(host).length = 0

    // A spoofed playerId still leaves the sender, never the named diver.
    await processAction(kv, peers, joiner, {
      action: { type: 'LEAVE_DIVE', playerId: 'not-me' },
    })
    const snapshot = await lastSnapshot(host)
    expect(snapshot.divers.map(diver => diver.id)).not.toContain(joinerId)
    expect(snapshot.legacyCaches[joinerId]).toEqual({ name: 'B', itemIds: ['uavrecon'] })
    expect(snapshot.personalInventories[joinerId]).toBeUndefined()

    // The departed diver's live connection is unseated: no more actions.
    await processAction(kv, peers, joiner, { action: { type: 'SET_NAME', playerId: joinerId, name: 'Ghost' } })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-in-room')).toBe(true)
  })

  it('reclaims a parked legacy cache when the same id rejoins', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    const joinerWelcome = sent(joiner).find(m => m.type === 'welcome')
    if (joinerWelcome?.type !== 'welcome') {
      throw new Error('no welcome')
    }
    const joinerId = joinerWelcome.selfId

    await processAction(kv, peers, host, {
      action: { type: 'START_DIVE', settings: { variant: 'medium' } },
    })
    await grantEarned(kv, code, joinerId, ['uavrecon'])
    const banked = (await kv.getItem(code) as StoredRoom).state.personalInventories[joinerId]!

    await processAction(kv, peers, joiner, { action: { type: 'LEAVE_DIVE', playerId: joinerId } })
    expect((await lastSnapshot(host)).legacyCaches[joinerId]?.itemIds).toEqual(['uavrecon'])

    // The same stored id comes back (same browser): reclaim, don't replace.
    const rejoin = fakePeer('ws-c')
    rejoin.context.roomCode = code
    await processHello(kv, peers, rejoin, { playerId: joinerId, name: 'B' })

    const welcome = welcomeOf(rejoin)
    expect(welcome.selfId).toBe(joinerId)
    expect(welcome.snapshot.legacyCaches[joinerId]).toBeUndefined()
    expect(welcome.snapshot.personalInventories[joinerId]).toEqual(banked)
    expect(welcome.snapshot.divers.map(diver => diver.id)).toContain(joinerId)
  })

  it('refuses seating while the squad resolves the mission', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })

    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed: 42 } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_MISFORTUNE', accepted: true } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_STRAIN', accepted: false } })
    await processAction(kv, peers, host, { action: { type: 'DEAL_PACTS' } })
    await processAction(kv, peers, host, { action: { type: 'SET_PACTS', playerId: 'x', pactIds: [] } })
    await processAction(kv, peers, host, { action: { type: 'REPORT_RESULT', outcome: 'success', stars: 3 } })
    const rewards = await lastSnapshot(host)
    expect(rewards.phase).toBe('rewards')

    const latecomer = fakePeer('ws-late')
    latecomer.context.roomCode = code
    await processHello(kv, peers, latecomer, { name: 'Late' })
    expect(sent(latecomer).some(m => m.type === 'error' && m.code === 'dive-locked')).toBe(true)
  })

  it('fills up at four divers and reports room-full', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const letters = ['a', 'b', 'c', 'd', 'e']
    for (const letter of letters) {
      const peer = fakePeer(`ws-${letter}`)
      peer.context.roomCode = code
      await processHello(kv, peers, peer, { name: letter })
    }
    const fifth = fakePeer('ws-e')
    fifth.context.roomCode = code
    await processHello(kv, peers, fifth, { name: 'Five' })
    expect(sent(fifth).some(m => m.type === 'error' && m.code === 'room-full')).toBe(true)
  })

  it('keeps the host seat through reconnect grace, then migrates if they stay offline', async () => {
    vi.useFakeTimers()
    try {
      const kv = fakeKV()
      const peers = createPeerDirectory()
      const code = await createRoom(kv)

      const host = fakePeer('ws-a')
      host.context.roomCode = code
      await processHello(kv, peers, host, { name: 'Host' })
      const hostId = welcomeOf(host).selfId

      const joiner = fakePeer('ws-b')
      joiner.context.roomCode = code
      await processHello(kv, peers, joiner, { name: 'Earliest joiner' })
      const joinerId = welcomeOf(joiner).selfId
      sent(joiner).length = 0

      // Closing the host socket immediately refreshes presence, but does not
      // transfer the crown while the host can still reconnect.
      await processClose(kv, peers, host)
      expect(peers.hostReconnectTimers.size).toBe(1)
      expect((await lastSnapshot(joiner)).hostId).toBe(hostId)
      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS - 1)
      expect(peers.hostReconnectTimers.size).toBe(1)
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)

      await vi.advanceTimersByTimeAsync(1)
      const migrated = await loadRoom(kv, code)
      expect(migrated?.state.hostId).toBe(joinerId)
      expect(migrated?.state.divers.find(diver => diver.id === hostId)).toBeTruthy()
      expect(migrated?.state.divers.find(diver => diver.id === hostId)?.away).toBe(true)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('keeps a reconnecting host in the seat after the original grace timer would expire', async () => {
    vi.useFakeTimers()
    try {
      const kv = fakeKV()
      const peers = createPeerDirectory()
      const code = await createRoom(kv)

      const host = fakePeer('ws-a')
      host.context.roomCode = code
      await processHello(kv, peers, host, { name: 'Host' })
      const hostId = welcomeOf(host).selfId

      const joiner = fakePeer('ws-b')
      joiner.context.roomCode = code
      await processHello(kv, peers, joiner, { name: 'Earliest joiner' })

      await processClose(kv, peers, host)
      const reborn = fakePeer('ws-a2')
      reborn.context.roomCode = code
      await processHello(kv, peers, reborn, { name: 'Host', playerId: hostId })
      expect(welcomeOf(reborn).selfId).toBe(hostId)
      expect(welcomeOf(reborn).snapshot.hostId).toBe(hostId)

      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS + 1)
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('does not transfer the host seat when a non-host disconnects', async () => {
    vi.useFakeTimers()
    try {
      const kv = fakeKV()
      const peers = createPeerDirectory()
      const code = await createRoom(kv)

      const host = fakePeer('ws-a')
      host.context.roomCode = code
      await processHello(kv, peers, host, { name: 'Host' })
      const hostId = welcomeOf(host).selfId

      const joiner = fakePeer('ws-b')
      joiner.context.roomCode = code
      await processHello(kv, peers, joiner, { name: 'Joiner' })
      await processClose(kv, peers, joiner)
      await vi.advanceTimersByTimeAsync(AWAY_GRACE_MS + 1)

      const room = await loadRoom(kv, code)
      expect(room?.state.hostId).toBe(hostId)
      expect(room?.state.divers.find(diver => diver.id === welcomeOf(joiner).selfId)?.away).toBe(true)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('does not seat a peer that closed while its hello waited for the room lock', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const ghost = fakePeer('ws-ghost')
    ghost.context.roomCode = code

    // The socket drops before the queued hello reaches the room.
    const hello = processHello(kv, peers, ghost, { name: 'Ghost' })
    const closing = processClose(kv, peers, ghost)
    await Promise.all([hello, closing])

    // Nothing was seated, nothing was told it had a seat, and the directory
    // forgot the room with its only peer.
    expect(peers.all()).toHaveLength(0)
    expect(peers.rooms()).toEqual([])
    expect(sent(ghost)).toHaveLength(0)
    expect((await loadRoom(kv, code))?.state.divers).toHaveLength(0)
  })

  it('reaps peers that stopped talking so their squad stops waiting', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId
    host.context.lastSeenAt = Date.now() - PEER_SILENCE_MS - 1

    expect(await reapSilentPeers(kv, peers)).toBe(1)
    expect(peers.all()).toHaveLength(0)

    // The seat stayed, but it is no longer "online": away marking now lands
    // instead of short-circuiting on a peer that could never answer.
    await markAwayIfOffline(kv, peers, code, hostId)
    expect((await loadRoom(kv, code))?.state.divers.find(diver => diver.id === hostId)?.away).toBe(true)
  })

  it('keeps quiet peers that are still inside the silence window', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    host.context.lastSeenAt = Date.now() - 1000

    expect(await reapSilentPeers(kv, peers)).toBe(0)
    expect(peers.list(code)).toHaveLength(1)
  })

  it('refreshes presence as soon as a diver disconnects', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'Joiner' })
    const joinerId = welcomeOf(joiner).selfId
    sent(host).length = 0

    // The joiner's connection drops and no action follows: the host must
    // still see them go offline.
    await processClose(kv, peers, joiner)

    const states = sent(host).filter(m => m.type === 'state')
    expect(states).toHaveLength(1)
    const refresh = states[0]
    if (refresh?.type !== 'state') {
      throw new Error('no state message received')
    }
    expect(refresh.applied).toBeNull()
    expect(refresh.online).toEqual([hostId])
    expect(refresh.online).not.toContain(joinerId)
  })

  it('keeps the host seated while another of their sockets is live', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'Joiner' })
    sent(joiner).length = 0

    // A second tab of the host reattaches with the stored playerId.
    const secondTab = fakePeer('ws-a2')
    secondTab.context.roomCode = code
    await processHello(kv, peers, secondTab, { name: 'Host', playerId: hostId })

    // One host socket closes: seat, host role and presence all stay put.
    await processClose(kv, peers, host)
    expect(sent(joiner)).toHaveLength(0)
    expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
  })

  it('prunes rooms after the TTL', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const raw = await kv.getItem(code) as StoredRoom
    raw.updatedAt = Date.now() - ROOM_TTL_MS - 1

    const late = fakePeer('ws-late')
    late.context.roomCode = code
    await processHello(kv, peers, late, { name: 'Late' })
    expect(sent(late).some(m => m.type === 'error' && m.code === 'room-not-found')).toBe(true)
  })

  it('rejects unknown and malformed actions without corrupting the room', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    sent(host).length = 0

    // Unknown action type: whitelisted out before the engine is reached.
    await processAction(kv, peers, host, { action: { type: 'WAT' } })
    expect(sent(host).some(m => m.type === 'error' && m.code === 'bad-action')).toBe(true)
    expect(sent(host).some(m => m.type === 'state')).toBe(false)

    // Known type, malformed shape: the reducer throws, is caught, and nothing
    // is persisted or broadcast.
    sent(host).length = 0
    await processAction(kv, peers, host, { action: { type: 'START_DIVE' } })
    expect(sent(host).some(m => m.type === 'error' && m.code === 'bad-action')).toBe(true)
    expect(sent(host).some(m => m.type === 'state')).toBe(false)

    const stored = await loadRoom(kv, code)
    expect(stored?.state.phase).toBe('lobby')
    expect(stored?.state.settings).toBeNull()
    expect(stored?.state.divers).toHaveLength(1)
  })

  it('returns a clear error for a forfeit item outside the dealt offer', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-forfeit')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    await processAction(kv, peers, host, {
      action: { type: 'START_DIVE', settings: { variant: 'medium' }, seed: 1 },
    })
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed: 42 } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_MISFORTUNE', accepted: false } })
    await processAction(kv, peers, host, { action: { type: 'ACCEPT_STRAIN', accepted: false } })
    await processAction(kv, peers, host, { action: { type: 'DEAL_PACTS' } })
    await processAction(kv, peers, host, {
      action: { type: 'SET_PACTS', playerId: hostId, pactIds: [] },
    })

    const diving = await lastSnapshot(host)
    const earned = [...ITEMS_BY_ID.values()].find(item =>
      !diving.personalInventories[hostId]?.includes(item.id))
    if (!earned) {
      throw new Error('no unowned catalog item')
    }
    await grantEarned(kv, code, hostId, [earned.id])
    await processAction(kv, peers, host, {
      action: { type: 'REPORT_RESULT', outcome: 'failure', stars: 0 },
    })

    const failed = await lastSnapshot(host)
    const diver = failed.divers.find(candidate => candidate.id === hostId)
    if (!diver || forfeitOptionsFor(failed, diver).length === 0) {
      throw new Error('expected the diver to have a forfeit offer')
    }

    sent(host).length = 0
    await processAction(kv, peers, host, {
      action: { type: 'FORFEIT_ITEM', playerId: hostId, itemId: 'not-in-the-offer' },
    })
    expect(sent(host)).toContainEqual(expect.objectContaining({
      type: 'error',
      code: 'bad-action',
      message: 'That item is not in your current forfeit offer',
    }))
    expect(sent(host).some(message => message.type === 'state')).toBe(false)
    expect((await loadRoom(kv, code))?.state.divers.find(candidate => candidate.id === hostId)?.forfeitedItemId)
      .toBeFalsy()
  })

  it('rate-limits join attempts per address', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const limits = { hello: createRateLimiter(1, 60_000) }

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    host.remoteAddress = '203.0.113.7'
    await processHello(kv, peers, host, { name: 'Host' }, limits)
    expect(sent(host).some(m => m.type === 'welcome')).toBe(true)

    const flood = fakePeer('ws-b')
    flood.context.roomCode = code
    flood.remoteAddress = '203.0.113.7'
    await processHello(kv, peers, flood, { name: 'Flood' }, limits)
    expect(sent(flood).some(m => m.type === 'error' && m.code === 'rate-limited')).toBe(true)
    expect((await loadRoom(kv, code))?.state.divers).toHaveLength(1)
  })

  it('budgets joins per client, not per proxy', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const limits = { hello: createRateLimiter(1, 60_000) }
    for (const [id, clientIp] of [['ws-a', '198.51.100.1'], ['ws-b', '198.51.100.2']] as const) {
      const peer = fakePeer(id)
      peer.context.roomCode = code
      peer.context.clientIp = clientIp
      peer.remoteAddress = '10.0.0.1'
      await processHello(kv, peers, peer, { name: id }, limits)
      expect(sent(peer).some(m => m.type === 'welcome')).toBe(true)
    }
  })

  it('refuses room creation past capacity', async () => {
    const kv = fakeKV()
    await createRoom(kv, 1)
    await expect(createRoom(kv, 1)).rejects.toBeInstanceOf(RoomLimitError)
  })

  it('sweeps expired rooms and keeps live ones', async () => {
    const kv = fakeKV()
    const stale = await createRoom(kv)
    const live = await createRoom(kv)
    const raw = await kv.getItem(stale) as StoredRoom
    raw.updatedAt = Date.now() - ROOM_TTL_MS - 1

    expect(await sweepRooms(kv)).toBe(1)
    expect(await kv.getItem(stale)).toBeUndefined()
    expect(await kv.getItem(live)).toBeDefined()
  })

  it('lets any diver save the dive and only the host remove it', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    sent(host).length = 0

    // The non-host pins the shared dive; both peers see the save.
    await processSave(kv, peers, joiner, { name: 'Operation Nightfall' })
    const pinned = sent(host).find(message => message.type === 'state')
    if (pinned?.type !== 'state') {
      throw new Error('no state message received')
    }
    expect(pinned.saved?.name).toBe('Operation Nightfall')
    expect((await loadRoom(kv, code))?.saved?.name).toBe('Operation Nightfall')

    // Removing the pin is host moderation.
    sent(joiner).length = 0
    await processUnsave(kv, peers, joiner)
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-host')).toBe(true)
    expect((await loadRoom(kv, code))?.saved).toBeTruthy()

    await processUnsave(kv, peers, host)
    expect((await loadRoom(kv, code))?.saved ?? null).toBeNull()
  })

  it('lets only the host set and clear the Steam lobby link', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'B' })
    sent(host).length = 0

    // Only the host may set the link; a non-host is refused outright.
    await processSetSteam(kv, peers, joiner, { link: 'steam://joinlobby/553850/42/7' })
    expect(sent(joiner).some(m => m.type === 'error' && m.code === 'not-host')).toBe(true)
    expect((await loadRoom(kv, code))?.steam ?? null).toBeNull()

    // Garbage is rejected before it can reach storage.
    sent(host).length = 0
    await processSetSteam(kv, peers, host, { link: 'https://example.com' })
    expect(sent(host).some(m => m.type === 'error' && m.code === 'bad-action')).toBe(true)
    expect((await loadRoom(kv, code))?.steam ?? null).toBeNull()

    // A valid link is normalized, stored and broadcast to every peer.
    sent(host).length = 0
    await processSetSteam(kv, peers, host, {
      link: '  steam://joinlobby/553850/109775244505390675/76561199111703149  ',
    })
    const state = sent(joiner).find(m => m.type === 'state')
    if (state?.type !== 'state') {
      throw new Error('no state message received')
    }
    expect(state.steam?.link).toBe('steam://joinlobby/553850/109775244505390675/76561199111703149')
    expect((await loadRoom(kv, code))?.steam?.link).toBe(state.steam?.link)

    // A blank link clears it again.
    await processSetSteam(kv, peers, host, { link: '' })
    expect((await loadRoom(kv, code))?.steam ?? null).toBeNull()
  })

  it('keeps a saved dive past the TTL and lets it expire once unpinned', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })

    await processSave(kv, peers, host, { name: 'Keep me' })
    const pinned = await kv.getItem(code) as StoredRoom
    pinned.updatedAt = Date.now() - ROOM_TTL_MS - 1
    await kv.setItem(code, pinned)

    expect(await sweepRooms(kv)).toBe(0)
    expect((await loadRoom(kv, code))?.saved?.name).toBe('Keep me')

    await processUnsave(kv, peers, host)
    const stale = await kv.getItem(code) as StoredRoom
    stale.updatedAt = Date.now() - ROOM_TTL_MS - 1
    await kv.setItem(code, stale)

    expect(await sweepRooms(kv)).toBe(1)
    expect(await kv.getItem(code)).toBeUndefined()
  })

  it('serializes concurrent writes to one room so neither is lost', async () => {
    const kv = cloningKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId

    // Two read-modify-writes race on the same room (the client sends SET_WARBONDS
    // on seat and START_DIVE on launch). Without the per-room lock the second
    // write clobbers the first; with it both land.
    await Promise.all([
      processAction(kv, peers, host, {
        action: { type: 'START_DIVE', settings: { variant: 'medium' } },
      }),
      processAction(kv, peers, host, {
        action: { type: 'SET_WARBONDS', playerId: hostId, warbondCodes: ['warbond3'] },
      }),
    ])

    const room = await loadRoom(kv, code)
    expect(room?.state.settings).toEqual({ variant: 'medium' })
    expect(room?.state.divers.find(diver => diver.id === hostId)?.warbondCodes).toEqual(['warbond3'])
  })

  it('caps the pinned set by unpinning the oldest save', async () => {
    const kv = fakeKV()
    const oldest = await createRoom(kv)
    const middle = await createRoom(kv)
    const newest = await createRoom(kv)
    const pin = async (code: string, savedAt: number): Promise<void> => {
      const raw = await kv.getItem(code) as StoredRoom
      raw.saved = { name: code, savedAt, savedBy: 'x' }
      await kv.setItem(code, raw)
    }
    await pin(oldest, 1)
    await pin(middle, 2)
    await pin(newest, 3)

    await enforceSaveCap(kv, newest, 2)

    expect((await kv.getItem(oldest) as StoredRoom).saved).toBeNull()
    expect((await kv.getItem(middle) as StoredRoom).saved?.name).toBe(middle)
    expect((await kv.getItem(newest) as StoredRoom).saved?.name).toBe(newest)
  })
})

describe('createRoomFromSave (personal session saves)', () => {
  it('seeds a new room around the saver and parks the other kits as caches', async () => {
    const kv = fakeKV()
    let state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
    state = joinDiver(state, 'p2', 'Two')!
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = { ...state, personalInventories: { ...state.personalInventories, p1: [...state.personalInventories.p1!, 'uavrecon'] } }
    const save = {
      ...createSaveDoc(state, 'Session', new Date().toISOString()),
      roomCode: 'ABC123',
      ownerId: 'p2',
    }

    const { code, selfId } = await createRoomFromSave(kv, save, 'Two Again')
    expect(selfId).toBe('p2')
    const room = await loadRoom(kv, code)
    expect(room?.state.hostId).toBe('p2')
    expect(room?.state.divers).toHaveLength(1)
    expect(room?.state.divers[0]!.name).toBe('Two Again')
    expect(room?.state.personalInventories.p1).toBeUndefined()
    expect(room?.state.legacyCaches.p1).toEqual({ name: 'Griffin', itemIds: ['uavrecon'] })
    expect(room?.state.wheel?.seed).toBe(42)
  })

  it('rolls a joiner\'s SEAF pack against the warbonds they declared in the hello', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const state = createDiveState({ variant: 'suicide', mode: 'seaf' }, 'p1', 'Griffin')
    const { code } = await createRoomFromSave(kv, { ...createSaveDoc(state, 'Session', new Date().toISOString()), ownerId: 'p1' }, 'Griffin')

    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, {
      name: 'Two',
      warbondCodes: ['warbond3', 'ghostBond', 7, 'warbond1'],
      specialItemIds: ['doublefreedom', 'doublefreedom', 7, 'ghostItem', 'sg8punisher'],
    })
    const seated = welcomeOf(joiner).snapshot.divers.find(diver => diver.id === welcomeOf(joiner).selfId)!
    expect(seated.warbondCodes).toEqual(['warbond3'])
    expect(seated.specialItemIds).toEqual(['doublefreedom'])
    expect(seated.supportKit).toHaveLength(11)
    for (const id of seated.supportKit!) {
      const item = ITEMS_BY_ID.get(id)!
      expect(item.warbondCode === 'none' || item.warbondCode === 'warbond3' || id === 'doublefreedom').toBe(true)
    }
  })

  it('recognizes a forked-out diver by a seat their browser remembers', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    let state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
    state = joinDiver(state, 'p2', 'Two')!
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = { ...state, personalInventories: { ...state.personalInventories, p2: [...state.personalInventories.p2!, 'uavrecon'] } }
    const { code } = await createRoomFromSave(kv, { ...createSaveDoc(state, 'Session', new Date().toISOString()), ownerId: 'p1' }, 'Griffin')

    const owner = fakePeer('ws-a')
    owner.context.roomCode = code
    await processHello(kv, peers, owner, { playerId: 'p1', name: 'Griffin' })

    // No seat stored for the new room, but the source room's id is remembered.
    const returning = fakePeer('ws-b')
    returning.context.roomCode = code
    await processHello(kv, peers, returning, { name: 'Two', knownIds: ['someone-else', 'p2'] })
    const welcome = welcomeOf(returning)
    expect(welcome.selfId).toBe('p2')
    expect(welcome.snapshot.legacyCaches.p2).toBeUndefined()
    expect(welcome.snapshot.personalInventories.p2).toContain('uavrecon')
    expect(welcome.snapshot.divers.find(diver => diver.id === 'p2')?.catchUpOwed).toBe(0)

    // A stranger's remembered seats match nothing: a fresh joiner, new id.
    const stranger = fakePeer('ws-c')
    stranger.context.roomCode = code
    await processHello(kv, peers, stranger, { name: 'New', knownIds: ['p2', 42, 'x'.repeat(200)] })
    expect(welcomeOf(stranger).selfId).not.toBe('p2')
  })

  it('carries the saver\'s purse and reward tokens into the new session, off the other divers\' caches', async () => {
    const kv = fakeKV()
    let state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
    state = joinDiver(state, 'p2', 'Two')!
    state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
    state = {
      ...state,
      divers: state.divers.map(diver => diver.id === 'p1'
        ? { ...diver, credits: 9, rewardTokens: 2 }
        : { ...diver, credits: 50, rewardTokens: 3 }),
      personalInventories: { ...state.personalInventories, p2: [...state.personalInventories.p2!, 'uavrecon'] },
    }
    const { code } = await createRoomFromSave(kv, createSaveDoc(state, 'Session', new Date().toISOString()), 'Griffin')
    const room = await loadRoom(kv, code)
    expect(room?.state.divers[0]).toMatchObject({ id: 'p1', credits: 9, rewardTokens: 2 })
    expect(room?.state.personalInventories.p1).toEqual(state.personalInventories.p1)
    expect(room?.state.legacyCaches.p2).toEqual({ name: 'Two', itemIds: ['uavrecon'] })
  })

  it('continues an ended crusade around the saver and refuses an achieved one', async () => {
    const kv = fakeKV()
    const live = reduce(createDiveState({ variant: 'medium' }, 'p1', 'Griffin'), { type: 'SPIN_WHEEL', seed: 42 })
    const ended = reduce(live, { type: 'END_DIVE' })
    const endedSave = createSaveDoc({
      ...ended,
      divers: ended.divers.map(diver => ({ ...diver, credits: 9, rewardTokens: 2 })),
    }, 'Session', new Date().toISOString())
    const { code } = await createRoomFromSave(kv, endedSave, 'Griffin')
    const room = await loadRoom(kv, code)
    expect(room?.state.phase).toBe(live.phase)
    expect(room?.state.wheel).toEqual(live.wheel)
    expect(room?.state.divers[0]).toMatchObject({ id: 'p1', credits: 9, rewardTokens: 2 })
    expect(room?.state.resumePhase).toBeUndefined()

    const achieved = createSaveDoc({ ...ended, achieved: true }, 'Done', new Date().toISOString())
    await expect(createRoomFromSave(kv, achieved, '')).rejects.toBeInstanceOf(InvalidSaveError)
  })

  it('refuses malformed saves', async () => {
    const kv = fakeKV()
    await expect(createRoomFromSave(kv, { slotName: 'nope' }, '')).rejects.toBeInstanceOf(InvalidSaveError)
  })

  it('lets any seated diver resume an ended room where it stopped', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    await processHello(kv, peers, guest, { name: 'Guest' })

    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    await processAction(kv, peers, host, { action: { type: 'SPIN_WHEEL', seed: 42 } })
    const livePhase = (await loadRoom(kv, code))!.state.phase
    await processAction(kv, peers, host, { action: { type: 'END_DIVE' } })
    expect((await loadRoom(kv, code))?.state.phase).toBe('complete')

    // Ending is host-only, continuing is not: the guest reopens the run.
    await processAction(kv, peers, guest, { action: { type: 'RESUME_CRUSADE' } })
    const room = await loadRoom(kv, code)
    expect(room?.state.phase).toBe(livePhase)
    expect(room?.state.resumePhase).toBeUndefined()
  })
})

describe('stepping away (the room never resets)', () => {
  async function launchedRoom() {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    await processHello(kv, peers, guest, { name: 'Guest' })
    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    return { kv, peers, code, host, guest, hostId: welcomeOf(host).selfId, guestId: welcomeOf(guest).selfId }
  }

  it('keeps every seat when the whole squad leaves, and the first one back hosts', async () => {
    const { kv, peers, code, host, guest, hostId, guestId } = await launchedRoom()
    await processAction(kv, peers, guest, { action: { type: 'SET_AWAY', playerId: 'spoofed', away: true } })
    await processClose(kv, peers, guest)
    await processAction(kv, peers, host, { action: { type: 'SET_AWAY', playerId: hostId, away: true } })
    await processClose(kv, peers, host)

    const left = await loadRoom(kv, code)
    expect(left?.state.phase).toBe('spin')
    expect(left?.state.divers.map(diver => [diver.id, diver.away])).toEqual([[hostId, true], [guestId, true]])

    const back = fakePeer('ws-b2')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Guest', playerId: guestId })
    const welcome = welcomeOf(back)
    expect(welcome.selfId).toBe(guestId)
    expect(welcome.snapshot.hostId).toBe(guestId)
    expect(welcome.snapshot.divers.find(diver => diver.id === guestId)?.away).toBe(false)
    expect(welcome.snapshot.divers.find(diver => diver.id === hostId)?.away).toBe(true)
  })

  it('marks a dropped diver away only while they stay offline', async () => {
    const { kv, peers, code, guest, guestId, hostId } = await launchedRoom()
    await markAwayIfOffline(kv, peers, code, guestId)
    expect((await loadRoom(kv, code))?.state.divers.find(diver => diver.id === guestId)?.away).toBe(false)

    await processClose(kv, peers, guest)
    await markAwayIfOffline(kv, peers, code, guestId)
    const room = await loadRoom(kv, code)
    expect(room?.state.divers.find(diver => diver.id === guestId)?.away).toBe(true)
    expect(room?.state.hostId).toBe(hostId)
  })

  it('warns every diver of a restart and leaves the room record untouched', async () => {
    const { kv, peers, code, host, guest, hostId } = await launchedRoom()
    const closes: Array<[string, number | undefined]> = []
    for (const peer of [host, guest]) {
      peer.close = (closeCode?: number) => closes.push([peer.id, closeCode])
    }
    const before = await loadRoom(kv, code)

    expect(drainPeers(peers)).toBe(2)
    expect(sent(host).at(-1)).toEqual({ type: 'restarting' })
    expect(sent(guest).at(-1)).toEqual({ type: 'restarting' })
    expect(closes).toEqual([['ws-a', 1012], ['ws-b', 1012]])

    // The host's socket closes first; the crown must not slide to the guest.
    await processClose(kv, peers, host)
    await processClose(kv, peers, guest)
    const after = await loadRoom(kv, code)
    expect(after?.state).toEqual(before?.state)
    expect(after?.state.hostId).toBe(hostId)
    expect(peers.all()).toHaveLength(0)
  })

  it('holds the crown for a host still on their way back from a restart', async () => {
    const { kv, peers, code, guestId, hostId } = await launchedRoom()
    drainPeers(peers)
    const restarted = createPeerDirectory()

    const guestBack = fakePeer('ws-b2')
    guestBack.context.roomCode = code
    await processHello(kv, restarted, guestBack, { name: 'Guest', playerId: guestId })
    expect(welcomeOf(guestBack).snapshot.hostId).toBe(hostId)

    const hostBack = fakePeer('ws-a2')
    hostBack.context.roomCode = code
    await processHello(kv, restarted, hostBack, { name: 'Host', playerId: hostId })
    expect(welcomeOf(hostBack).snapshot.hostId).toBe(hostId)
  })

  it('hands the crown on once a host who never came back is marked away', async () => {
    const { kv, peers, code, guestId, hostId } = await launchedRoom()
    drainPeers(peers)
    const restarted = createPeerDirectory()

    const guestBack = fakePeer('ws-b2')
    guestBack.context.roomCode = code
    await processHello(kv, restarted, guestBack, { name: 'Guest', playerId: guestId })
    await markAwayIfOffline(kv, restarted, code, hostId)

    const room = await loadRoom(kv, code)
    expect(room?.state.hostId).toBe(guestId)
    expect(room?.state.divers.find(diver => diver.id === hostId)?.away).toBe(true)
    expect((await lastSnapshot(guestBack)).hostId).toBe(guestId)
  })

  it('gives an absent host the full host reconnect grace after a restart', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, guestId, hostId } = await launchedRoom()
      drainPeers(peers)
      const restarted = createPeerDirectory()

      const guestBack = fakePeer('ws-b2')
      guestBack.context.roomCode = code
      await processHello(kv, restarted, guestBack, { name: 'Guest', playerId: guestId })

      // The returning guest starts the absent host's longer window, not the
      // ordinary 30s away timer.
      expect(restarted.hostReconnectTimers.size).toBe(1)
      expect(restarted.awayTimers.size).toBe(0)

      await vi.advanceTimersByTimeAsync(AWAY_GRACE_MS)
      const stillHost = await loadRoom(kv, code)
      expect(stillHost?.state.hostId).toBe(hostId)
      expect(stillHost?.state.divers.find(diver => diver.id === hostId)?.away).toBe(false)
      expect(welcomeOf(guestBack).snapshot.hostId).toBe(hostId)

      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS - AWAY_GRACE_MS)
      const migrated = await loadRoom(kv, code)
      expect(migrated?.state.hostId).toBe(guestId)
      expect(migrated?.state.divers.find(diver => diver.id === hostId)?.away).toBe(true)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('keeps the shorter away grace for a non-host dropped across a restart', async () => {
    vi.useFakeTimers()
    try {
      const kv = fakeKV()
      const peers = createPeerDirectory()
      const code = await createRoom(kv)
      const host = fakePeer('ws-a')
      host.context.roomCode = code
      await processHello(kv, peers, host, { name: 'Host' })
      const hostId = welcomeOf(host).selfId
      const returner = fakePeer('ws-b')
      returner.context.roomCode = code
      await processHello(kv, peers, returner, { name: 'Returner' })
      const returnerId = welcomeOf(returner).selfId
      const absent = fakePeer('ws-c')
      absent.context.roomCode = code
      await processHello(kv, peers, absent, { name: 'Absent' })
      const absentId = welcomeOf(absent).selfId

      drainPeers(peers)
      const restarted = createPeerDirectory()
      const returnerBack = fakePeer('ws-b2')
      returnerBack.context.roomCode = code
      await processHello(kv, restarted, returnerBack, { name: 'Returner', playerId: returnerId })

      expect(restarted.hostReconnectTimers.size).toBe(1)
      expect(restarted.awayTimers.size).toBe(1)

      await vi.advanceTimersByTimeAsync(AWAY_GRACE_MS)
      const atAway = await loadRoom(kv, code)
      expect(atAway?.state.divers.find(diver => diver.id === absentId)?.away).toBe(true)
      expect(atAway?.state.divers.find(diver => diver.id === hostId)?.away).toBe(false)
      expect(atAway?.state.hostId).toBe(hostId)
      expect(restarted.hostReconnectTimers.size).toBe(1)
      expect(restarted.awayTimers.size).toBe(0)

      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS - AWAY_GRACE_MS)
      const migrated = await loadRoom(kv, code)
      expect(migrated?.state.hostId).toBe(returnerId)
      expect(migrated?.state.divers.find(diver => diver.id === hostId)?.away).toBe(true)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('keeps a launched crusade far past the lobby TTL', async () => {
    const { kv, peers, code } = await launchedRoom()
    const raw = await kv.getItem(code) as StoredRoom
    raw.updatedAt = Date.now() - ROOM_TTL_MS - 1
    expect(await loadRoom(kv, code)).not.toBeNull()
    raw.updatedAt = Date.now() - CRUSADE_TTL_MS - 1
    expect(await loadRoom(kv, code)).toBeNull()
    expect(peers.list(code)).toHaveLength(2)
  })
})

describe('host reclaim after automatic offline migration', () => {
  async function seatedRoom(names: string[] = ['Host', 'Joiner']) {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const peersById: Record<string, FakePeer> = {}
    const ids: string[] = []
    for (const [index, name] of names.entries()) {
      const peer = fakePeer(`ws-${name.toLowerCase()}-${index}`)
      peer.context.roomCode = code
      await processHello(kv, peers, peer, { name })
      const id = welcomeOf(peer).selfId
      ids.push(id)
      peersById[id] = peer
    }
    return { kv, peers, code, peersById, ids, host: peersById[ids[0]!]!, hostId: ids[0]!, replacement: peersById[ids[1]!]!, replacementId: ids[1]! }
  }

  async function demoteHost(kv: RoomKV, peers: ReturnType<typeof createPeerDirectory>, code: string, host: FakePeer, hostId: string): Promise<void> {
    await processClose(kv, peers, host)
    await markAwayIfOffline(kv, peers, code, hostId)
  }

  it('restores host to an auto-demoted host on reconnect while the replacement is online', async () => {
    const { kv, peers, code, host, hostId, replacement, replacementId } = await seatedRoom()
    await demoteHost(kv, peers, code, host, hostId)
    expect((await loadRoom(kv, code))?.state.hostId).toBe(replacementId)
    expect((await loadRoom(kv, code))?.hostReclaims?.map(claim => claim.playerId)).toEqual([hostId])
    sent(replacement).length = 0

    const back = fakePeer('ws-host-again')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Host', playerId: hostId })

    const welcome = welcomeOf(back)
    expect(welcome.selfId).toBe(hostId)
    expect(welcome.snapshot.hostId).toBe(hostId)
    expect(welcome.snapshot.divers.find(diver => diver.id === hostId)?.away).toBe(false)
    expect((await lastSnapshot(replacement)).hostId).toBe(hostId)
    const room = await loadRoom(kv, code)
    expect(room?.state.hostId).toBe(hostId)
    expect(room?.hostReclaims).toBeUndefined()
  })

  it('keeps the reclaim claim across a server restart', async () => {
    const { kv, peers, code, host, hostId, replacementId } = await seatedRoom()
    await demoteHost(kv, peers, code, host, hostId)
    drainPeers(peers)
    const restarted = createPeerDirectory()

    const replacementBack = fakePeer('ws-b-restart')
    replacementBack.context.roomCode = code
    await processHello(kv, restarted, replacementBack, { name: 'Joiner', playerId: replacementId })
    expect((await loadRoom(kv, code))?.state.hostId).toBe(replacementId)

    const hostBack = fakePeer('ws-a-restart')
    hostBack.context.roomCode = code
    await processHello(kv, restarted, hostBack, { name: 'Host', playerId: hostId })
    expect(welcomeOf(hostBack).snapshot.hostId).toBe(hostId)
  })

  it('does not let an unrelated joiner reclaim host and preserves the former host claim', async () => {
    const { kv, peers, code, host, hostId, replacementId } = await seatedRoom()
    await demoteHost(kv, peers, code, host, hostId)

    const stranger = fakePeer('ws-stranger')
    stranger.context.roomCode = code
    await processHello(kv, peers, stranger, { name: 'Stranger' })
    expect(welcomeOf(stranger).snapshot.hostId).toBe(replacementId)
    expect((await loadRoom(kv, code))?.hostReclaims?.map(claim => claim.playerId)).toEqual([hostId])

    const back = fakePeer('ws-host-back')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
    expect(welcomeOf(back).snapshot.hostId).toBe(hostId)
  })

  it('clears the claim on an explicit host transfer', async () => {
    const { kv, peers, code, host, hostId, replacement, ids } = await seatedRoom(['Host', 'Replacement', 'Third'])
    const thirdId = ids[2]!
    await demoteHost(kv, peers, code, host, hostId)
    await processAction(kv, peers, replacement, { action: { type: 'TRANSFER_HOST', playerId: thirdId } })
    expect((await loadRoom(kv, code))?.state.hostId).toBe(thirdId)
    expect((await loadRoom(kv, code))?.hostReclaims).toBeUndefined()

    const back = fakePeer('ws-host-back')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
    expect(welcomeOf(back).snapshot.hostId).toBe(thirdId)
  })

  it('clears the claim when the former host is kicked and refuses their reconnect', async () => {
    const { kv, peers, code, host, hostId, replacement, replacementId } = await seatedRoom()
    await demoteHost(kv, peers, code, host, hostId)
    await processAction(kv, peers, replacement, { action: { type: 'KICK_DIVER', playerId: hostId } })
    expect((await loadRoom(kv, code))?.hostReclaims).toBeUndefined()

    const back = fakePeer('ws-host-kicked')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
    expect(sent(back).some(message => message.type === 'error' && message.code === 'kicked')).toBe(true)
    expect((await loadRoom(kv, code))?.state.hostId).toBe(replacementId)
  })

  it('clears the claim when the current host leaves or reassigns the crown', async () => {
    const { kv, peers, code, host, hostId, replacement, replacementId, ids } = await seatedRoom(['Host', 'Replacement', 'Third'])
    const thirdId = ids[2]!
    await demoteHost(kv, peers, code, host, hostId)
    expect((await loadRoom(kv, code))?.hostReclaims?.map(claim => claim.playerId)).toEqual([hostId])

    // The replacement steps away through the self-service leave path, handing
    // host to the third diver; the old automatic claim must not survive.
    await processAction(kv, peers, replacement, { action: { type: 'SET_AWAY', playerId: replacementId, away: true } })
    const room = await loadRoom(kv, code)
    expect(room?.state.hostId).toBe(thirdId)
    expect(room?.hostReclaims).toBeUndefined()

    const back = fakePeer('ws-host-back')
    back.context.roomCode = code
    await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
    expect(welcomeOf(back).snapshot.hostId).toBe(thirdId)
  })

  it('expires the reclaim claim after the bounded window', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, hostId, replacementId } = await seatedRoom()
      await demoteHost(kv, peers, code, host, hostId)
      await vi.advanceTimersByTimeAsync(HOST_RECLAIM_WINDOW_MS + 1)

      const back = fakePeer('ws-host-late')
      back.context.roomCode = code
      await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
      expect(welcomeOf(back).snapshot.hostId).toBe(replacementId)
      expect((await loadRoom(kv, code))?.hostReclaims).toBeUndefined()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('keeps both demoted hosts eligible after multiple automatic migrations', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, hostId, replacement, replacementId, ids } = await seatedRoom(['Host', 'Replacement', 'Third'])
      const thirdId = ids[2]!
      await processClose(kv, peers, host)
      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS + 1)
      await processClose(kv, peers, replacement)
      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS + 1)

      expect((await loadRoom(kv, code))?.state.hostId).toBe(thirdId)
      expect((await loadRoom(kv, code))?.hostReclaims?.map(claim => claim.playerId)).toEqual([hostId, replacementId])

      const back = fakePeer('ws-host-back')
      back.context.roomCode = code
      await processHello(kv, peers, back, { name: 'Host', playerId: hostId })
      expect(welcomeOf(back).snapshot.hostId).toBe(hostId)
      expect((await loadRoom(kv, code))?.hostReclaims).toBeUndefined()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('records a claim when a returning diver takes host from an absent away host', async () => {
    vi.useFakeTimers()
    try {
      const kv = fakeKV()
      const peers = createPeerDirectory()
      const code = await createRoom(kv)
      const host = fakePeer('ws-a')
      host.context.roomCode = code
      await processHello(kv, peers, host, { name: 'Host' })
      const hostId = welcomeOf(host).selfId
      const guest = fakePeer('ws-b')
      guest.context.roomCode = code
      await processHello(kv, peers, guest, { name: 'Guest' })
      const guestId = welcomeOf(guest).selfId

      await processClose(kv, peers, host)
      await processClose(kv, peers, guest)
      await vi.advanceTimersByTimeAsync(HOST_RECONNECT_GRACE_MS + 1)

      const guestBack = fakePeer('ws-b-back')
      guestBack.context.roomCode = code
      await processHello(kv, peers, guestBack, { name: 'Guest', playerId: guestId })
      expect(welcomeOf(guestBack).snapshot.hostId).toBe(guestId)
      expect((await loadRoom(kv, code))?.hostReclaims?.map(claim => claim.playerId)).toEqual([hostId])

      const hostBack = fakePeer('ws-a-back')
      hostBack.context.roomCode = code
      await processHello(kv, peers, hostBack, { name: 'Host', playerId: hostId })
      expect(welcomeOf(hostBack).snapshot.hostId).toBe(hostId)
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('taking host when the host is away or offline', () => {
  async function seatedRoom() {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    await processHello(kv, peers, guest, { name: 'Guest' })
    const third = fakePeer('ws-c')
    third.context.roomCode = code
    await processHello(kv, peers, third, { name: 'Third' })
    return {
      kv,
      peers,
      code,
      host,
      guest,
      third,
      hostId: welcomeOf(host).selfId,
      guestId: welcomeOf(guest).selfId,
      thirdId: welcomeOf(third).selfId,
    }
  }

  it('lets a present seated diver take host while the host has no live socket', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, guest, hostId, guestId } = await seatedRoom()
      await processClose(kv, peers, host)
      sent(guest).length = 0

      // The automatic reconnect grace has not elapsed, but the squad can
      // explicitly take the helm.
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
      await processAction(kv, peers, guest, {
        action: { type: 'TRANSFER_HOST', playerId: guestId },
      })
      const state = await lastSnapshot(guest)
      expect(state.hostId).toBe(guestId)
      expect(state.divers.find(diver => diver.id === guestId)?.isHost).toBe(true)
      expect(state.divers.find(diver => diver.id === hostId)?.isHost).toBe(false)
      expect(sent(guest).at(-1)).toMatchObject({
        type: 'state',
        applied: { type: 'TRANSFER_HOST', playerId: guestId },
      })
      expect((await loadRoom(kv, code))?.state.hostId).toBe(guestId)

      // The new host can immediately make the host-only calls.
      await processAction(kv, peers, guest, {
        action: { type: 'START_DIVE', settings: { variant: 'medium' } },
      })
      expect((await loadRoom(kv, code))?.state.phase).toBe('spin')
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('lets a present diver take host when the current host is marked away', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId
    // The host steps away while still connected; the guest then joins, so
    // processHello's offline migration does not move the crown on its own.
    await processAction(kv, peers, host, {
      action: { type: 'SET_AWAY', playerId: hostId, away: true },
    })
    const joiner = fakePeer('ws-b')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'Guest' })
    const joinerId = welcomeOf(joiner).selfId
    expect(welcomeOf(joiner).snapshot.hostId).toBe(hostId)
    expect(welcomeOf(joiner).snapshot.divers.find(diver => diver.id === hostId)?.away).toBe(true)

    await processAction(kv, peers, joiner, {
      action: { type: 'TRANSFER_HOST', playerId: joinerId },
    })
    expect((await loadRoom(kv, code))?.state.hostId).toBe(joinerId)
  })

  it('refuses a takeover while the current host is online and present', async () => {
    const { kv, peers, code, host, guest, hostId, guestId } = await seatedRoom()
    sent(host).length = 0
    sent(guest).length = 0
    await processAction(kv, peers, guest, {
      action: { type: 'TRANSFER_HOST', playerId: guestId },
    })
    expect(sent(guest)).toContainEqual(expect.objectContaining({
      type: 'error',
      code: 'not-host',
    }))
    expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
    expect(sent(host)).toHaveLength(0)

    // The host's own Make host control still works.
    await processAction(kv, peers, host, {
      action: { type: 'TRANSFER_HOST', playerId: guestId },
    })
    expect((await lastSnapshot(host)).hostId).toBe(guestId)
  })

  it('coerces a non-host claim to the sender instead of honoring a spoofed target', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, guest, guestId, thirdId } = await seatedRoom()
      await processClose(kv, peers, host)
      await processAction(kv, peers, guest, {
        action: { type: 'TRANSFER_HOST', playerId: thirdId },
      })
      const state = (await loadRoom(kv, code))?.state
      expect(state?.hostId).toBe(guestId)
      expect(state?.hostId).not.toBe(thirdId)
      expect(state?.divers.find(diver => diver.id === thirdId)?.isHost).toBe(false)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('denies kicked, away, and non-seated requesters', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, guest, guestId, hostId } = await seatedRoom()

      // A kicked diver cannot take host even once the host drops.
      await processAction(kv, peers, host, {
        action: { type: 'KICK_DIVER', playerId: guestId },
      })
      await processClose(kv, peers, host)
      await processAction(kv, peers, guest, {
        action: { type: 'TRANSFER_HOST', playerId: guestId },
      })
      expect(sent(guest)).toContainEqual(expect.objectContaining({
        type: 'error',
        code: 'not-in-room',
      }))
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
    }
    finally {
      vi.useRealTimers()
    }

    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, guest, guestId, hostId } = await seatedRoom()
      // A diver who stepped away is seated but not present.
      await processAction(kv, peers, guest, {
        action: { type: 'SET_AWAY', playerId: guestId, away: true },
      })
      await processClose(kv, peers, host)
      sent(guest).length = 0
      await processAction(kv, peers, guest, {
        action: { type: 'TRANSFER_HOST', playerId: guestId },
      })
      expect(sent(guest)).toContainEqual(expect.objectContaining({
        type: 'error',
        code: 'not-host',
      }))
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('requires every host socket to be gone and lets the first racer win under the room lock', async () => {
    vi.useFakeTimers()
    try {
      const { kv, peers, code, host, guest, third, hostId, guestId, thirdId } = await seatedRoom()
      const secondTab = fakePeer('ws-a2')
      secondTab.context.roomCode = code
      await processHello(kv, peers, secondTab, { name: 'Host', playerId: hostId })

      await processClose(kv, peers, host)
      await processAction(kv, peers, guest, {
        action: { type: 'TRANSFER_HOST', playerId: guestId },
      })
      expect(sent(guest)).toContainEqual(expect.objectContaining({
        type: 'error',
        code: 'not-host',
      }))
      expect((await loadRoom(kv, code))?.state.hostId).toBe(hostId)

      await processClose(kv, peers, secondTab)
      await Promise.all([
        processAction(kv, peers, guest, {
          action: { type: 'TRANSFER_HOST', playerId: guestId },
        }),
        processAction(kv, peers, third, {
          action: { type: 'TRANSFER_HOST', playerId: thirdId },
        }),
      ])
      const state = (await loadRoom(kv, code))?.state
      expect([guestId, thirdId]).toContain(state?.hostId)
      const loser = state?.hostId === guestId ? third : guest
      expect(sent(loser)).toContainEqual(expect.objectContaining({
        type: 'error',
        code: 'not-host',
      }))
      expect(state?.divers.filter(diver => diver.isHost)).toHaveLength(1)
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('stored room metadata', () => {
  it('normalizes legacy whole-channel acquisition declarations on read', async () => {
    const kv = fakeKV()
    const state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
    const legacy = {
      ...state,
      divers: state.divers.map((diver) => {
        const { specialItemIds: _special, ...rest } = diver
        return { ...rest, warbondCodes: ['warbond3', 'warbond0', 'warbond1'] }
      }),
    }
    const code = await createRoom(kv, undefined, legacy)
    const loaded = await loadRoom(kv, code)
    const diver = loaded?.state.divers[0]
    expect(diver?.warbondCodes).toEqual(['warbond3'])
    const expected = [...ITEMS_BY_ID.values()]
      .filter(item => item.warbondCode === 'warbond0' || item.warbondCode === 'warbond1')
      .map(item => item.id)
    expect(diver?.specialItemIds).toEqual(expected)
  })

  it('filters malformed acquisition item declarations on read', async () => {
    const kv = fakeKV()
    const state = createDiveState({ variant: 'medium' }, 'p1', 'Griffin')
    const raw = {
      ...state,
      divers: state.divers.map(diver => ({
        ...diver,
        specialItemIds: ['doublefreedom', 'ghostItem', 'sg8punisher', 'warbond1', 7],
      })),
    }
    const code = await createRoom(kv, undefined, raw as unknown as DiveState)
    const loaded = await loadRoom(kv, code)
    expect(loaded?.state.divers[0]?.specialItemIds).toEqual(['doublefreedom'])
  })

  it('sanitizes malformed moderation metadata instead of failing the join', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const raw = await kv.getItem(code) as StoredRoom
    raw.bans = [null, { playerId: 7 }, { playerId: 'x', ip: 'hash', at: 1 }] as unknown as StoredRoom['bans']
    raw.seatIps = { p1: 7, p2: 'hash' } as unknown as StoredRoom['seatIps']
    raw.ipSalt = 42 as unknown as string
    await kv.setItem(code, raw)

    const room = await loadRoom(kv, code)
    expect(room?.bans).toEqual([{ playerId: 'x', ip: 'hash', at: 1 }])
    expect(room?.seatIps).toEqual({ p2: 'hash' })
    expect(room?.ipSalt).toBeUndefined()

    const joiner = fakePeer('ws-a')
    joiner.context.roomCode = code
    await processHello(kv, peers, joiner, { name: 'Griffin' })
    expect(welcomeOf(joiner).selfId).toBeTruthy()
  })

  it('sanitizes and expires host reclaim markers on load', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Host' })
    const hostId = welcomeOf(host).selfId
    const guest = fakePeer('ws-b')
    guest.context.roomCode = code
    await processHello(kv, peers, guest, { name: 'Guest' })
    const guestId = welcomeOf(guest).selfId

    const at = Date.now()
    const raw = await kv.getItem(code) as StoredRoom
    raw.hostReclaims = [
      null,
      { playerId: 7, at },
      { playerId: 'gone', at },
      { playerId: guestId, at: at - HOST_RECLAIM_WINDOW_MS - 1 },
      { playerId: hostId, at },
    ] as unknown as StoredRoom['hostReclaims']
    await kv.setItem(code, raw)

    const room = await loadRoom(kv, code)
    expect(room?.hostReclaims).toEqual([{ playerId: hostId, at }])
  })
})

// The observability wiring: the sync core must feed the metrics module at each
// boundary. Values are read as deltas so the shared registry's earlier counts
// (other tests, other rooms) never make an assertion brittle.
function seriesValue(text: string, series: string): number {
  const escaped = series.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = text.match(new RegExp(`^${escaped} ([\\d.e+-]+)$`, 'm'))
  return match ? Number(match[1]) : 0
}

describe('room-sync observability', () => {
  it('records the arrival funnel for each hello outcome', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)

    let before = await roomMetrics.registry.metrics()
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Griffin' })
    const hostId = welcomeOf(host).selfId

    let after = await roomMetrics.registry.metrics()
    expect(seriesValue(after, 'griffdive_ws_hello_total{result="new"}') - seriesValue(before, 'griffdive_ws_hello_total{result="new"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_divers_joined_total{kind="new"}') - seriesValue(before, 'griffdive_divers_joined_total{kind="new"}')).toBe(1)

    // A known seat reconnecting (refresh, second tab) is a rejoin with a gap,
    // never a second diver.
    before = after
    const again = fakePeer('ws-b')
    again.context.roomCode = code
    await processHello(kv, peers, again, { name: 'Griffin', playerId: hostId })
    after = await roomMetrics.registry.metrics()
    expect(seriesValue(after, 'griffdive_ws_hello_total{result="rejoin"}') - seriesValue(before, 'griffdive_ws_hello_total{result="rejoin"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_rejoins_total{gap="<1h"}') - seriesValue(before, 'griffdive_rejoins_total{gap="<1h"}')).toBe(1)

    // Dead invite links and malformed codes land in their own buckets.
    before = after
    const lost = fakePeer('ws-c')
    lost.context.roomCode = 'ZZZZZZ'
    await processHello(kv, peers, lost, { name: 'Lost' })
    const malformed = fakePeer('ws-d')
    malformed.context.roomCode = 'nope'
    await processHello(kv, peers, malformed, { name: 'Bad' })
    after = await roomMetrics.registry.metrics()
    expect(seriesValue(after, 'griffdive_ws_hello_total{result="room_not_found"}') - seriesValue(before, 'griffdive_ws_hello_total{result="room_not_found"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_ws_hello_total{result="bad_code"}') - seriesValue(before, 'griffdive_ws_hello_total{result="bad_code"}')).toBe(1)
  })

  it('records the action seam and the phase dwell through processAction', async () => {
    const kv = fakeKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    host.context.roomCode = code
    await processHello(kv, peers, host, { name: 'Griffin' })

    const before = await roomMetrics.registry.metrics()
    await processAction(kv, peers, host, { action: { type: 'START_DIVE', settings: { variant: 'medium' } } })
    const after = await roomMetrics.registry.metrics()

    expect(seriesValue(after, 'griffdive_dives_started_total') - seriesValue(before, 'griffdive_dives_started_total')).toBe(1)
    expect(seriesValue(after, 'griffdive_missions_started_total{difficulty="3"}') - seriesValue(before, 'griffdive_missions_started_total{difficulty="3"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_squad_size_count') - seriesValue(before, 'griffdive_squad_size_count')).toBe(1)
    // The one write path observed the lobby → spin transition.
    expect(seriesValue(after, 'griffdive_phase_dwell_seconds_count{phase="lobby"}') - seriesValue(before, 'griffdive_phase_dwell_seconds_count{phase="lobby"}')).toBe(1)
  })

  it('records crusade depth and the end result through processAction', async () => {
    const base = createDiveState({ variant: 'medium' }, 'p1', 'Host')

    const abandonedKv = fakeKV()
    const abandonedCode = await createRoom(abandonedKv, undefined, {
      ...base,
      phase: 'spin',
      missionIndex: 7,
    })
    const abandonedPeers = createPeerDirectory()
    const abandonedHost = fakePeer('ws-a')
    abandonedHost.context.roomCode = abandonedCode
    await processHello(abandonedKv, abandonedPeers, abandonedHost, { name: 'Host', playerId: 'p1' })

    const achievedKv = fakeKV()
    const finalMission: DiveState = {
      ...base,
      phase: 'rewards',
      offerSeed: 1,
      difficulty: 10,
      missionIndex: 21,
      missionInOperation: 3,
      divers: base.divers.map(diver => ({ ...diver, pickedOptionId: 'test-item' })),
    }
    const achievedCode = await createRoom(achievedKv, undefined, finalMission)
    const achievedPeers = createPeerDirectory()
    const achievedHost = fakePeer('ws-b')
    achievedHost.context.roomCode = achievedCode
    await processHello(achievedKv, achievedPeers, achievedHost, { name: 'Host', playerId: 'p1' })

    const before = await roomMetrics.registry.metrics()
    await processAction(abandonedKv, abandonedPeers, abandonedHost, { action: { type: 'END_DIVE' } })
    await processAction(achievedKv, achievedPeers, achievedHost, { action: { type: 'ADVANCE' } })
    const after = await roomMetrics.registry.metrics()

    expect(seriesValue(after, 'griffdive_crusade_depth_count{result="abandoned"}') - seriesValue(before, 'griffdive_crusade_depth_count{result="abandoned"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_crusade_depth_sum{result="abandoned"}') - seriesValue(before, 'griffdive_crusade_depth_sum{result="abandoned"}')).toBe(7)
    expect(seriesValue(after, 'griffdive_crusade_depth_count{result="achieved"}') - seriesValue(before, 'griffdive_crusade_depth_count{result="achieved"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_crusade_depth_sum{result="achieved"}') - seriesValue(before, 'griffdive_crusade_depth_sum{result="achieved"}')).toBe(22)
  })

  it('records an expired launched crusade once, never a lobby or completed room', async () => {
    const kv = fakeKV()
    const base = createDiveState({ variant: 'medium' }, 'p1', 'Host')
    const unfinishedCode = await createRoom(kv, undefined, { ...base, phase: 'diving', missionIndex: 9 })
    const completeCode = await createRoom(kv, undefined, { ...base, phase: 'complete', missionIndex: 14 })
    const lobbyCode = await createRoom(kv, undefined, { ...base, phase: 'lobby', missionIndex: 0 })
    const expiries = [
      [unfinishedCode, CRUSADE_TTL_MS],
      [completeCode, CRUSADE_TTL_MS],
      [lobbyCode, ROOM_TTL_MS],
    ] as const
    for (const [code, ttl] of expiries) {
      const raw = await kv.getItem(code) as StoredRoom
      raw.updatedAt = Date.now() - ttl - 1
      await kv.setItem(code, raw)
    }

    const before = await roomMetrics.registry.metrics()
    expect(await sweepRooms(kv)).toBe(3)
    const after = await roomMetrics.registry.metrics()

    expect(seriesValue(after, 'griffdive_crusade_depth_count{result="expired"}') - seriesValue(before, 'griffdive_crusade_depth_count{result="expired"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_crusade_depth_sum{result="expired"}') - seriesValue(before, 'griffdive_crusade_depth_sum{result="expired"}')).toBe(9)
  })

  it('records the active session length when a room ages out', async () => {
    const kv = fakeKV()
    const code = await createRoom(kv)
    const raw = await kv.getItem(code) as StoredRoom
    const expiredAt = Date.now() - ROOM_TTL_MS - 1
    raw.createdAt = expiredAt - 5400 * 1000
    raw.updatedAt = expiredAt
    await kv.setItem(code, raw)

    const before = await roomMetrics.registry.metrics()
    expect(await sweepRooms(kv)).toBe(1)
    const after = await roomMetrics.registry.metrics()

    expect(seriesValue(after, 'griffdive_session_duration_seconds_count{kind="lobby"}') - seriesValue(before, 'griffdive_session_duration_seconds_count{kind="lobby"}')).toBe(1)
    expect(seriesValue(after, 'griffdive_session_duration_seconds_sum{kind="lobby"}') - seriesValue(before, 'griffdive_session_duration_seconds_sum{kind="lobby"}')).toBe(5400)
  })

  it('censuses stored rooms without their state payloads', async () => {
    const kv = fakeKV()
    const code = await createRoom(kv)
    const raw = await kv.getItem(code) as StoredRoom
    raw.saved = { name: 'Pinned', savedAt: Date.now(), savedBy: 'p1' }
    await kv.setItem(code, raw)

    const entries = await censusRooms(kv)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      code,
      phase: 'lobby',
      difficulty: 3,
      saved: true,
      achieved: false,
      missionIndex: 0,
    })
  })
})

describe('debug console', () => {
  const command: EngineAction = { type: 'DEBUG', command: { op: 'bots', count: 2 } }

  async function seated() {
    const kv = cloningKV()
    const peers = createPeerDirectory()
    const code = await createRoom(kv)
    const host = fakePeer('ws-a')
    const joiner = fakePeer('ws-b')
    for (const peer of [host, joiner]) {
      peer.context.roomCode = code
      await processHello(kv, peers, peer, { name: peer.id })
    }
    return { kv, peers, code, host, joiner }
  }

  it('is an unknown action unless the deployment allows it', async () => {
    const { kv, peers, code, host } = await seated()
    await processAction(kv, peers, host, { action: command })
    expect(sent(host).at(-1)).toMatchObject({ type: 'error', code: 'bad-action' })
    expect((await loadRoom(kv, code))?.state.debug).toBeUndefined()
  })

  it('takes commands from the host alone', async () => {
    const { kv, peers, code, joiner } = await seated()
    await processAction(kv, peers, joiner, { action: command }, undefined, true)
    expect(sent(joiner).at(-1)).toMatchObject({ type: 'error', code: 'not-host' })
    expect((await loadRoom(kv, code))?.state.debug).toBeUndefined()
  })

  it('keeps bots online and out of the balance metrics', async () => {
    const { kv, peers, host, joiner } = await seated()
    const recorded = vi.spyOn(roomMetrics, 'recordAction')
    await processAction(kv, peers, host, { action: command }, undefined, true)
    const message = sent(joiner).at(-1)
    expect(message).toMatchObject({ type: 'state', online: expect.arrayContaining(['bot-1', 'bot-2']) })
    expect(recorded).not.toHaveBeenCalled()
    recorded.mockRestore()
  })

  it('survives a malformed command', async () => {
    const { kv, peers, code, host } = await seated()
    await processAction(kv, peers, host, { action: { type: 'DEBUG' } }, undefined, true)
    expect(sent(host).at(-1)).toMatchObject({ type: 'error', code: 'bad-action' })
    expect((await loadRoom(kv, code))?.state.divers).toHaveLength(2)
  })
})
