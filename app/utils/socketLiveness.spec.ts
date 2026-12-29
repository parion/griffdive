import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSocketLiveness, LIVENESS_PROBE_TIMEOUT_MS } from './socketLiveness'
import type { LivenessSocket, LivenessStatus } from './socketLiveness'

class FakeSocket implements LivenessSocket {
  listeners = new Set<(event: MessageEvent) => void>()

  addEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners.add(listener)
  }

  removeEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners.delete(listener)
  }

  receive(data: unknown): void {
    const event = { data } as MessageEvent
    for (const listener of [...this.listeners]) {
      listener(event)
    }
  }
}

function setup(initialStatus: LivenessStatus = 'OPEN') {
  let status = initialStatus
  let socket: FakeSocket | undefined = initialStatus === 'CLOSED' ? undefined : new FakeSocket()
  let blocked = false
  let visible = true
  let reconnects = 0
  const sent: Array<{ data: string, useBuffer?: boolean }> = []

  const liveness = createSocketLiveness({
    getStatus: () => status,
    getSocket: () => socket,
    send: (data, useBuffer) => {
      sent.push({ data, useBuffer })
      return status === 'OPEN' && !!socket
    },
    reconnect: () => {
      reconnects += 1
      status = 'CONNECTING'
      socket = new FakeSocket()
    },
    isBlocked: () => blocked,
    isVisible: () => visible,
  })

  return {
    liveness,
    sent,
    reconnectCount: () => reconnects,
    socket: () => socket,
    setStatus: (next: LivenessStatus) => { status = next },
    setBlocked: (next: boolean) => { blocked = next },
    setVisible: (next: boolean) => { visible = next },
  }
}

describe('socket liveness probe', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reconnects promptly when a locally OPEN socket stops answering pong', () => {
    const state = setup('OPEN')
    const stale = state.socket()

    state.liveness.resume()

    expect(state.sent).toEqual([{ data: 'ping', useBuffer: false }])
    expect(state.reconnectCount()).toBe(0)

    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS - 1)
    expect(state.reconnectCount()).toBe(0)

    vi.advanceTimersByTime(1)
    expect(state.reconnectCount()).toBe(1)
    expect(stale?.listeners.size).toBe(0)
  })

  it('does not churn a healthy OPEN socket and coalesces a burst of resume events', () => {
    const state = setup('OPEN')

    state.liveness.resume()
    state.liveness.resume()
    state.liveness.resume()

    expect(state.sent).toHaveLength(1)
    state.socket()?.receive('pong')

    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 3)
    expect(state.reconnectCount()).toBe(0)

    state.liveness.resume()
    state.socket()?.receive('pong')
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 2)
    expect(state.reconnectCount()).toBe(0)
    expect(state.sent).toHaveLength(2)
  })

  it('treats a non-pong frame as silence and reconnects after the grace', () => {
    const state = setup('OPEN')

    state.liveness.resume()
    state.socket()?.receive(JSON.stringify({ type: 'state' }))
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS)

    expect(state.reconnectCount()).toBe(1)
  })

  it('replaces a CONNECTING socket that is still stuck after the grace', () => {
    const state = setup('CONNECTING')

    state.liveness.resume()
    expect(state.reconnectCount()).toBe(0)
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS)

    expect(state.reconnectCount()).toBe(1)
  })

  it('leaves a CONNECTING socket alone when it opens before the grace expires', () => {
    const state = setup('CONNECTING')

    state.liveness.resume()
    state.setStatus('OPEN')
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 2)

    expect(state.reconnectCount()).toBe(0)
  })

  it('reopens a CLOSED socket immediately on resume', () => {
    const state = setup('CLOSED')

    state.liveness.resume()

    expect(state.sent).toHaveLength(0)
    expect(state.reconnectCount()).toBe(1)
  })

  it('does not act while hidden, blocked by the join gate, or after dispose', () => {
    const hidden = setup('OPEN')
    hidden.setVisible(false)
    hidden.liveness.resume()
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 2)
    expect(hidden.sent).toHaveLength(0)
    expect(hidden.reconnectCount()).toBe(0)

    const blocked = setup('CLOSED')
    blocked.setBlocked(true)
    blocked.liveness.resume()
    expect(blocked.reconnectCount()).toBe(0)

    const disposed = setup('OPEN')
    disposed.liveness.resume()
    disposed.liveness.dispose()
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 2)
    expect(disposed.reconnectCount()).toBe(0)
  })

  it('cancels an in-flight probe when the tab hides', () => {
    const state = setup('OPEN')
    const stale = state.socket()

    state.liveness.resume()
    state.setVisible(false)
    state.liveness.cancel()
    vi.advanceTimersByTime(LIVENESS_PROBE_TIMEOUT_MS * 2)

    expect(state.reconnectCount()).toBe(0)
    expect(stale?.listeners.size).toBe(0)
  })
})
