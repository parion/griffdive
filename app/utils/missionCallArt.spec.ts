import { describe, expect, it } from 'vitest'
import { MISSION_STRATAGEMS } from '~~/shared/data/stratagemCodes'
import { MISSION_CALL_ART } from './missionCallArt'

describe('mission call art', () => {
  it('draws every mission stratagem, and nothing else', () => {
    expect(Object.keys(MISSION_CALL_ART).sort()).toEqual(MISSION_STRATAGEMS.map(call => call.id).sort())
  })
})
