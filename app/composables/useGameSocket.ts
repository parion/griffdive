import { useIntervalFn, useWebSocket } from '@vueuse/core'
import { createSocketLiveness } from '~/utils/socketLiveness'
import { VARIANTS } from '~~/shared/engine/progression'
import type { DiveState, EngineAction } from '~~/shared/engine/types'
import { hasSeenJoinBriefing } from './useJoinBriefing'
import { useOwnedWarbonds } from './useOwnedWarbonds'
import { useRecentRooms } from './useRecentRooms'
import { useSessionSaves } from './useSessionSaves'
import { useSessionStore } from '~/stores/session'
import type { ClientMessage, ServerMessage } from '~~/shared/types/messages'

function playerKey(roomCode: string): string {
  return `griffdive:seat:${roomCode}`
}

// The seat this browser holds in a room, if any. A new session seeded from a
// save pre-stores the owner's seat here so the first hello reattaches it.
export function storedSeat(roomCode: string): string | null {
  if (!import.meta.client) {
    return null
  }
  return localStorage.getItem(playerKey(roomCode))
}

export function storeSeat(roomCode: string, playerId: string): void {
  if (import.meta.client) {
    localStorage.setItem(playerKey(roomCode), playerId)
  }
}

// Every seat this browser has held. A new session keys its fallen divers'
// caches by the ids they held in the source room, so offering these on a first
// hello lets a returning diver reclaim their own kit.
function rememberedSeats(): string[] {
  if (!import.meta.client) {
    return []
  }
  const ids = new Set<string>()
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    const id = key?.startsWith(playerKey('')) ? localStorage.getItem(key) : null
    if (id) {
      ids.add(id)
    }
  }
  return [...ids].slice(0, 20)
}

export function storedDiverName(): string {
  if (!import.meta.client) {
    return 'Diver'
  }
  return localStorage.getItem('griffdive:name')?.trim() || 'Diver'
}

export function rememberDiverName(name: string): void {
  if (import.meta.client) {
    localStorage.setItem('griffdive:name', name.trim().slice(0, 32))
  }
}

// A saved name worth keeping — the bare 'Diver' placeholder doesn't count as
// having introduced yourself.
function hasDiverName(): boolean {
  if (!import.meta.client) {
    return false
  }
  const name = localStorage.getItem('griffdive:name')?.trim()
  return !!name && name !== 'Diver'
}

// A deploy takes the only server down for tens of seconds, so the retry budget
// has to outlast one: back off to a 10s ceiling and keep trying for about three
// minutes before showing the dead-end screen. Jitter spreads a whole squad's
// reconnects so a fresh server isn't hit by every client in the same instant.
const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 10_000
const RECONNECT_RETRIES = 22
const SERVICE_RESTART = 1012

function reconnectDelay(attempt: number): number {
  const backoff = Math.min(RECONNECT_BASE_MS * 1.5 ** (attempt - 1), RECONNECT_MAX_MS)
  return Math.round(backoff * (0.75 + Math.random() * 0.5))
}

// Room-mode driver: state is server-authoritative. The client only sends
// actions and applies snapshots (AGENTS.md: client state is never trusted).
export function useGameSocket(roomCode: string) {
  const store = useSessionStore()
  const { rememberRoom } = useRecentRooms()

  // A first visit to this room (no stored seat) is held before the hello seats
  // anyone: a diver with no name yet, or one who never read the joiner's
  // briefing, confirms through the page's gate first. Stored seats reconnect
  // straight away.
  const hasSeat = import.meta.client
    && !!localStorage.getItem(playerKey(roomCode))
  const awaitingJoin = ref(!hasSeat && (!hasDiverName() || !hasSeenJoinBriefing()))
  // Set once autoReconnect gives up. Transient CLOSED->CONNECTING churn during
  // retries must not look like a dead end, so only the exhausted case flips this.
  const connectionFailed = ref(false)
  let intentionallyClosed = false
  let lastSocket: WebSocket | undefined

  const url = computed(() => {
    if (!import.meta.client) {
      return ''
    }
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${location.host}/ws?room=${encodeURIComponent(roomCode)}`
  })

  const { status, send, open, close, ws } = useWebSocket(url, {
    immediate: false,
    autoReconnect: {
      retries: RECONNECT_RETRIES,
      delay: reconnectDelay,
      onFailed() {
        connectionFailed.value = true
        store.status = 'disconnected'
      },
    },
    heartbeat: {
      scheduler: cb => useIntervalFn(cb, 25_000, { immediate: false }),
      message: 'ping',
      responseMessage: 'pong',
      pongTimeout: 10_000,
    },
    onConnected(socket) {
      lastSocket = socket
      connectionFailed.value = false
      hello()
    },
    onDisconnected(_socket, event) {
      if (event.code === SERVICE_RESTART) {
        store.restarting = true
      }
    },
    onMessage(_socket, event) {
      let message: ServerMessage
      try {
        message = JSON.parse(event.data as string) as ServerMessage
      }
      catch {
        return
      }
      store.applyMessage(message)
    },
  })

  watch(status, (value) => {
    if (value === 'CONNECTING') {
      store.status = 'connecting'
    }
    else if (value === 'CLOSED') {
      store.status = 'disconnected'
    }
  })

  // Every seated diver keeps a personal copy of the session (AGENTS.md,
  // Personal session saves), so any of them can seed a new room from it. The
  // write is debounced: a mission's phases emit a handful of snapshots each.
  const sessionSaves = useSessionSaves()
  let mirrorTimer: ReturnType<typeof setTimeout> | undefined

  // The last snapshot this browser held a seat in. Leaving (or a kick) drops
  // the seat, so the pending write must flush that one, not the seatless next.
  let pendingMirror: DiveState | null = null

  function mirrorSnapshot(): void {
    clearTimeout(mirrorTimer)
    const snapshot = pendingMirror
    const id = store.selfId
    pendingMirror = null
    if (!snapshot || !id) {
      return
    }
    const variant = VARIANTS.find(entry => entry.id === snapshot.settings?.variant)?.name
    const leader = snapshot.divers.find(diver => diver.id === snapshot.hostId) ?? snapshot.divers[0]
    sessionSaves.mirrorSession({
      roomCode,
      ownerId: id,
      state: snapshot,
      slotName: store.saved?.name ?? `${leader?.name ?? 'Crusade'} · ${variant ?? 'Crusade'}`,
      savedAt: new Date().toISOString(),
    })
  }

  watch(() => store.snapshot, (snapshot) => {
    const id = store.selfId
    if (snapshot && id && snapshot.divers.some(diver => diver.id === id)) {
      pendingMirror = snapshot
      clearTimeout(mirrorTimer)
      mirrorTimer = setTimeout(mirrorSnapshot, 750)
    }
    else {
      mirrorSnapshot()
    }
  })

  function hello(): void {
    const stored = import.meta.client ? localStorage.getItem(playerKey(roomCode)) : null
    const knownIds = stored ? [] : rememberedSeats()
    const warbonds = useOwnedWarbonds()
    const message: ClientMessage = {
      type: 'hello',
      name: storedDiverName(),
      warbondCodes: [...warbonds.ownedWarbonds.value],
      specialItemIds: [...warbonds.specialItemIds.value],
      ...(stored ? { playerId: stored } : {}),
      ...(knownIds.length > 0 ? { knownIds } : {}),
    }
    send(JSON.stringify(message))
  }

  function dispatch(action: EngineAction): void {
    const message: ClientMessage = { type: 'action', action }
    send(JSON.stringify(message))
  }

  function saveDive(name?: string): void {
    const message: ClientMessage = name ? { type: 'save-dive', name } : { type: 'save-dive' }
    send(JSON.stringify(message))
  }

  function unsaveDive(): void {
    const message: ClientMessage = { type: 'unsave-dive' }
    send(JSON.stringify(message))
  }

  function setSteam(link: string): void {
    const message: ClientMessage = { type: 'set-steam', link }
    send(JSON.stringify(message))
  }

  function reconnectNow(): void {
    if (intentionallyClosed) {
      return
    }
    connectionFailed.value = false
    liveness.cancel()
    const previous = ws.value ?? lastSocket
    if (previous) {
      // useWebSocket.open() closes an active socket before opening the next,
      // but the old close event still arrives asynchronously. Detach it so a
      // late close cannot pause the fresh socket's heartbeat or report a
      // spurious disconnect after the replacement is already connected.
      previous.onclose = null
    }
    open()
    lastSocket = ws.value ?? lastSocket
  }

  const liveness = createSocketLiveness({
    getStatus: () => status.value,
    getSocket: () => ws.value,
    send: (data, useBuffer) => send(data, useBuffer),
    reconnect: reconnectNow,
    isBlocked: () => awaitingJoin.value || intentionallyClosed,
    isVisible: () => document.visibilityState === 'visible',
  })

  // Idempotent: under the out-in page transition the page's setup can connect
  // (host probe) before onMounted runs, and a second open() would drop the
  // first socket after its hello seated us, seating this browser twice.
  function connect(): void {
    if (status.value !== 'CLOSED') {
      return
    }
    intentionallyClosed = false
    awaitingJoin.value = false
    connectionFailed.value = false
    liveness.cancel()
    store.openSession(roomCode)
    open()
    lastSocket = ws.value ?? lastSocket
  }

  watch(() => store.selfId, (id) => {
    if (id && import.meta.client) {
      localStorage.setItem(playerKey(roomCode), id)
      rememberRoom(roomCode)
    }
  })

  // A backgrounded tab can resume with a socket the server has already dropped
  // or reaped; locally it still looks OPEN, or a CONNECTING attempt is stuck.
  // Returning to the page or network revalidates it right away instead of
  // waiting out the heartbeat and reconnect backoff. Hidden tabs keep the
  // ordinary heartbeat and do not reconnect aggressively.
  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      liveness.resume()
    }
    else {
      liveness.cancel()
    }
  }

  function onResume(): void {
    if (document.visibilityState === 'visible') {
      liveness.resume()
    }
    else {
      liveness.cancel()
    }
  }

  function closeSocket(): void {
    intentionallyClosed = true
    liveness.cancel()
    close()
  }

  onMounted(() => {
    if (import.meta.client) {
      document.addEventListener('visibilitychange', onVisibilityChange)
      window.addEventListener('pageshow', onResume)
      window.addEventListener('online', onResume)
    }
    if (!awaitingJoin.value) {
      connect()
    }
  })
  onBeforeUnmount(() => {
    // Flush the pending mirror before the socket closes so the last snapshot
    // (a just-banked reward, a just-reported mission) survives the navigation.
    mirrorSnapshot()
    liveness.dispose()
    if (import.meta.client) {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onResume)
      window.removeEventListener('online', onResume)
    }
    closeSocket()
  })

  return { store, dispatch, saveDive, unsaveDive, setSteam, connect, close: closeSocket, awaitingJoin, connectionFailed }
}
