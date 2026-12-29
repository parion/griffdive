export type LivenessStatus = 'OPEN' | 'CONNECTING' | 'CLOSED'

export interface LivenessSocket {
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void
}

export interface SocketLivenessOptions {
  getStatus: () => LivenessStatus
  getSocket: () => LivenessSocket | undefined
  send: (data: string, useBuffer?: boolean) => boolean
  reconnect: () => void
  /** Held for the join gate or after an intentional close. */
  isBlocked?: () => boolean
  isVisible?: () => boolean
  timeoutMs?: number
}

export interface SocketLiveness {
  /** Run on visibility/pageshow/online while the page is visible. */
  resume: () => void
  /** Stop any probe without disposing; e.g. the tab went hidden. */
  cancel: () => void
  dispose: () => void
}

// A returning tab can keep a socket marked OPEN locally after the OS suspended
// it: the server already dropped or is waiting to reap it, and useWebSocket's
// 25 s heartbeat takes up to 35 s to notice. Resume events probe with 'ping'
// and replace the socket after this short grace so the returning diver's
// hello/reattach lands promptly instead of waiting out a heartbeat.
export const LIVENESS_PROBE_TIMEOUT_MS = 3_000

type Pending
  = | {
    kind: 'probe'
    socket: LivenessSocket
    listener: (event: MessageEvent) => void
    timer?: ReturnType<typeof setTimeout>
  }
  | {
    kind: 'connecting'
    socket: LivenessSocket | undefined
    timer?: ReturnType<typeof setTimeout>
  }

export function createSocketLiveness(options: SocketLivenessOptions): SocketLiveness {
  const timeoutMs = options.timeoutMs ?? LIVENESS_PROBE_TIMEOUT_MS
  const isBlocked = options.isBlocked ?? (() => false)
  const isVisible = options.isVisible ?? (() => true)

  let pending: Pending | undefined
  let disposed = false

  function canAct(): boolean {
    return !disposed && !isBlocked() && isVisible()
  }

  function clearPending(): void {
    const entry = pending
    pending = undefined
    if (!entry) {
      return
    }
    if (entry.timer !== undefined) {
      clearTimeout(entry.timer)
    }
    if (entry.kind === 'probe') {
      entry.socket.removeEventListener('message', entry.listener)
    }
  }

  function waitForConnect(socket: LivenessSocket | undefined): void {
    const entry: Pending = { kind: 'connecting', socket }
    entry.timer = setTimeout(() => {
      if (pending !== entry) {
        return
      }
      pending = undefined
      if (!canAct()) {
        return
      }
      const status = options.getStatus()
      if (status === 'CLOSED') {
        options.reconnect()
      }
      else if (status === 'CONNECTING' && options.getSocket() === socket) {
        options.reconnect()
      }
    }, timeoutMs)
    pending = entry
  }

  function probe(socket: LivenessSocket): void {
    const listener = (event: MessageEvent) => {
      if (event.data !== 'pong' || pending !== entry) {
        return
      }
      clearPending()
    }
    const entry: Pending = { kind: 'probe', socket, listener }
    entry.timer = setTimeout(() => {
      if (pending !== entry) {
        return
      }
      pending = undefined
      socket.removeEventListener('message', listener)
      if (!canAct()) {
        return
      }
      const status = options.getStatus()
      if (status === 'CLOSED' || (status === 'OPEN' && options.getSocket() === socket)) {
        options.reconnect()
      }
    }, timeoutMs)
    pending = entry
    socket.addEventListener('message', listener)
    let sent: boolean
    try {
      sent = options.send('ping', false)
    }
    catch {
      sent = false
    }
    if (!sent && pending === entry) {
      clearPending()
      if (canAct()) {
        options.reconnect()
      }
    }
  }

  function resume(): void {
    if (!canAct()) {
      return
    }
    const status = options.getStatus()
    if (pending) {
      const stillCurrent
        = (pending.kind === 'probe' && status === 'OPEN' && options.getSocket() === pending.socket)
          || (pending.kind === 'connecting' && status === 'CONNECTING' && options.getSocket() === pending.socket)
      if (stillCurrent) {
        return
      }
      clearPending()
    }
    if (status === 'CLOSED') {
      options.reconnect()
      return
    }
    if (status === 'CONNECTING') {
      waitForConnect(options.getSocket())
      return
    }
    const socket = options.getSocket()
    if (!socket) {
      options.reconnect()
      return
    }
    probe(socket)
  }

  function cancel(): void {
    clearPending()
  }

  function dispose(): void {
    disposed = true
    clearPending()
  }

  return { resume, cancel, dispose }
}
