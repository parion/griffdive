import { describe, expect, it } from 'vitest'
import { roomCodeFrom } from './room-code'

describe('roomCodeFrom', () => {
  it('reads a bare code or an invite link', () => {
    expect(roomCodeFrom(' abc234\n')).toBe('ABC234')
    expect(roomCodeFrom('https://griffdive.com/dive/ABC234')).toBe('ABC234')
  })

  it('refuses anything else, solo dive links included', () => {
    expect(roomCodeFrom('see you at eight')).toBeNull()
    expect(roomCodeFrom('https://griffdive.com/dive/0f8fad5b-d9cb-469f-a165-70867728950e')).toBeNull()
  })
})
