import { describe, expect, it } from 'vitest'
import { debugAllowedOnHost, debugAllowedOnServer } from './debug-access'

describe('debug console access', () => {
  it('opens on a dev server without a flag', () => {
    expect(debugAllowedOnServer(true, false, undefined)).toBe(true)
    expect(debugAllowedOnHost(true, false, undefined)).toBe(true)
  })

  it('opens on staging, review apps and local builds that opt in', () => {
    expect(debugAllowedOnServer(false, 1, 'griffdive-staging')).toBe(true)
    expect(debugAllowedOnServer(false, 1, 'pr-42-parion-griffdive')).toBe(true)
    expect(debugAllowedOnServer(false, 1, undefined)).toBe(true)
    expect(debugAllowedOnHost(false, 1, 'griffdive-staging.fly.dev')).toBe(true)
    expect(debugAllowedOnHost(false, 1, 'localhost')).toBe(true)
  })

  it('stays shut without the flag', () => {
    expect(debugAllowedOnServer(false, false, 'griffdive-staging')).toBe(false)
    expect(debugAllowedOnServer(false, '', undefined)).toBe(false)
    expect(debugAllowedOnHost(false, 0, 'localhost')).toBe(false)
  })

  it('stays shut in production even with the flag', () => {
    expect(debugAllowedOnServer(false, 1, 'griffdive')).toBe(false)
    expect(debugAllowedOnServer(false, 1, 'some-new-production-app')).toBe(false)
    expect(debugAllowedOnHost(false, 1, 'griffdive.com')).toBe(false)
    expect(debugAllowedOnHost(false, 1, 'tiers.griffdive.com')).toBe(false)
    expect(debugAllowedOnHost(false, 1, 'griffdive.fly.dev')).toBe(false)
  })
})
