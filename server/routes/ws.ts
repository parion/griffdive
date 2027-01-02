import { processAction, processClose, processHello, processSave, processSetSteam, processUnsave } from '../utils/room-sync'
import type { PeerLike, RoomLimits } from '../utils/room-sync'
import { roomKV } from '../utils/room-storage'
import { peers as directory } from '../utils/peers'
import { createRateLimiter } from '../utils/rate-limit'
import { debugAllowedOnServer } from '~~/shared/debug-access'
import { clientIpFromHeaders } from '../utils/client-ip'

// Process-wide throttles: joins are the room-code brute-force surface, actions
// the storage-write flood surface. Generous enough that real play never sees
// them (a diver cannot click 120 times in 10 seconds). The e2e server raises
// the join cap (ROOM_JOIN_LIMIT): the whole parallel suite shares one address.
const limits: RoomLimits = {
  hello: createRateLimiter(Number.parseInt(process.env.ROOM_JOIN_LIMIT ?? '', 10) || 20, 60_000),
  action: createRateLimiter(120, 10_000),
}

const debugAllowed = debugAllowedOnServer(
  import.meta.dev,
  useRuntimeConfig().public.debugUi,
  process.env.FLY_APP_NAME,
)

function asPeerLike(peer: unknown): PeerLike {
  return peer as PeerLike
}

export default defineWebSocketHandler({
  upgrade(request) {
    const url = new URL(request.url, 'http://localhost')
    ;(request.context as Record<string, unknown>).roomCode = url.searchParams.get('room') ?? ''
    // Behind Fly's proxy the socket address is the proxy's, so every diver
    // would share one join budget. Fly-Client-IP is set by the proxy itself;
    // without it the limiter falls back to peer.remoteAddress.
    const clientIp = clientIpFromHeaders(request.headers)
    if (clientIp) {
      ;(request.context as Record<string, unknown>).clientIp = clientIp
    }
  },

  open(peer) {
    // Start the silence clock at connect, before the first frame: a hello can
    // wait on the room lock, and the sweeper measures from here.
    const like = asPeerLike(peer)
    like.context.lastSeenAt = Date.now()
  },

  async message(peer, message) {
    // Every inbound frame — heartbeat included — is proof the connection is
    // alive. The sweeper reaps peers that stay silent past PEER_SILENCE_MS.
    const like = asPeerLike(peer)
    like.context.lastSeenAt = Date.now()
    if (message.text() === 'ping') {
      peer.send('pong')
      return
    }
    let payload: { type?: string, name?: unknown, playerId?: unknown, knownIds?: unknown, warbondCodes?: unknown, specialItemIds?: unknown, action?: unknown, link?: unknown }
    try {
      payload = JSON.parse(message.text())
    }
    catch {
      like.send(JSON.stringify({ type: 'error', code: 'bad-message', message: 'Malformed message' }))
      return
    }
    const kv = roomKV()
    try {
      if (payload.type === 'hello') {
        await processHello(kv, directory, like, payload, limits)
      }
      else if (payload.type === 'action') {
        await processAction(kv, directory, like, payload, limits, debugAllowed)
      }
      else if (payload.type === 'save-dive') {
        await processSave(kv, directory, like, payload, limits)
      }
      else if (payload.type === 'unsave-dive') {
        await processUnsave(kv, directory, like, limits)
      }
      else if (payload.type === 'set-steam') {
        await processSetSteam(kv, directory, like, payload, limits)
      }
      else {
        like.send(JSON.stringify({ type: 'error', code: 'bad-message', message: 'Unknown message type' }))
      }
    }
    catch (error) {
      // One bad message must never take down the process-wide room server:
      // answer with an error and keep serving everyone else.
      console.error(`[ws] message handler failed: ${error instanceof Error ? error.message : error}`)
      like.send(JSON.stringify({ type: 'error', code: 'bad-message', message: 'Message could not be processed' }))
    }
  },

  async close(peer) {
    try {
      await processClose(roomKV(), directory, asPeerLike(peer))
    }
    catch (error) {
      console.error(`[ws] close handler failed: ${error instanceof Error ? error.message : error}`)
    }
  },
})
