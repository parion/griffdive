import { ALL_ITEMS, ALL_WARBOND_CODES, SPECIAL_WARBOND_CODES } from '../data/catalog'
import type { Item } from '../data/types'

const SPECIAL_CODES = new Set(SPECIAL_WARBOND_CODES)
const SPECIAL_ITEMS = ALL_ITEMS.filter(item => SPECIAL_CODES.has(item.warbondCode))
const SPECIAL_ITEM_IDS = new Set(SPECIAL_ITEMS.map(item => item.id))

export function isSpecialWarbondCode(code: string): boolean {
  return SPECIAL_CODES.has(code)
}

export function normalizeWarbondCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  for (const value of raw) {
    if (typeof value === 'string' && ALL_WARBOND_CODES.includes(value) && !SPECIAL_CODES.has(value)) {
      seen.add(value)
    }
  }
  return [...seen]
}

export function normalizeSpecialItemIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const seen = new Set<string>()
  for (const value of raw) {
    if (typeof value === 'string' && SPECIAL_ITEM_IDS.has(value)) {
      seen.add(value)
    }
  }
  return [...seen]
}

export function specialItemsForWarbondCode(code: string): Item[] {
  return SPECIAL_ITEMS.filter(item => item.warbondCode === code)
}

// Older saves and rooms stored acquisition channels as whole warbond codes.
// Those codes meant every item of the channel was owned, so fold them into the
// explicit item list while stripping them from the normal warbond codes.
export function migrateDiverWarbonds(
  warbondCodesRaw: unknown,
  specialItemIdsRaw?: unknown,
): { warbondCodes: string[], specialItemIds: string[] } {
  const rawCodes = Array.isArray(warbondCodesRaw)
    ? warbondCodesRaw.filter((value): value is string => typeof value === 'string')
    : []
  const warbondCodes = normalizeWarbondCodes(rawCodes)
  if (specialItemIdsRaw !== undefined && specialItemIdsRaw !== null) {
    return { warbondCodes, specialItemIds: normalizeSpecialItemIds(specialItemIdsRaw) }
  }
  const legacySpecial = rawCodes.filter(code => SPECIAL_CODES.has(code))
  const expanded = SPECIAL_ITEMS
    .filter(item => legacySpecial.includes(item.warbondCode))
    .map(item => item.id)
  return { warbondCodes, specialItemIds: expanded }
}
