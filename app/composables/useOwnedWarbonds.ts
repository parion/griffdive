import { ALL_ITEMS, DEFAULT_OWNED_WARBOND_CODES, SPECIAL_WARBOND_CODES } from '~~/shared/data/catalog'
import { migrateDiverWarbonds, normalizeSpecialItemIds, normalizeWarbondCodes } from '~~/shared/engine/warbonds'

const STORAGE_KEY = 'griffdive:warbonds:v2'

// Module scope keeps one owned list per tab; SPA mode means no SSR bleed.
const owned = ref<string[]>([...DEFAULT_OWNED_WARBOND_CODES])
const specialItems = ref<string[]>([])
let loaded = false

function load(): void {
  if (loaded || !import.meta.client) {
    return
  }
  loaded = true
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return
    }
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      // v2 array: legacy whole-channel special codes fold into owned items.
      const migrated = migrateDiverWarbonds(parsed, undefined)
      owned.value = migrated.warbondCodes
      specialItems.value = migrated.specialItemIds
    }
    else if (parsed && typeof parsed === 'object') {
      const stored = parsed as { warbondCodes?: unknown, specialItemIds?: unknown }
      const migrated = migrateDiverWarbonds(stored.warbondCodes, stored.specialItemIds)
      owned.value = migrated.warbondCodes
      specialItems.value = migrated.specialItemIds
    }
  }
  catch {
    // A corrupt entry falls back to the default catalog.
  }
}

function persist(): void {
  if (!import.meta.client) {
    return
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    warbondCodes: owned.value,
    specialItemIds: specialItems.value,
  }))
}

function specialItemsOf(code: string): string[] {
  if (!SPECIAL_WARBOND_CODES.includes(code)) {
    return []
  }
  return ALL_ITEMS.filter(item => item.warbondCode === code).map(item => item.id)
}

// The warbonds and acquisition-channel items this browser owns — the default
// for new crusades, mirrored into every dive the diver seats in.
export function useOwnedWarbonds() {
  load()

  function setOwned(codes: string[], specialItemIds: string[] = specialItems.value): void {
    owned.value = normalizeWarbondCodes(codes)
    specialItems.value = normalizeSpecialItemIds(specialItemIds)
    persist()
  }

  function toggle(code: string): void {
    if (SPECIAL_WARBOND_CODES.includes(code)) {
      const items = specialItemsOf(code)
      const allOwned = items.every(id => specialItems.value.includes(id))
      setOwned(
        owned.value,
        allOwned
          ? specialItems.value.filter(id => !items.includes(id))
          : [...specialItems.value, ...items],
      )
      return
    }
    setOwned(owned.value.includes(code)
      ? owned.value.filter(entry => entry !== code)
      : [...owned.value, code])
  }

  function toggleSpecialItem(itemId: string): void {
    if (!normalizeSpecialItemIds([itemId]).length) {
      return
    }
    setOwned(
      owned.value,
      specialItems.value.includes(itemId)
        ? specialItems.value.filter(id => id !== itemId)
        : [...specialItems.value, itemId],
    )
  }

  function isOwned(code: string): boolean {
    return owned.value.includes(code)
  }

  function isSpecialItemOwned(itemId: string): boolean {
    return specialItems.value.includes(itemId)
  }

  return {
    ownedWarbonds: owned,
    specialItemIds: specialItems,
    setOwned,
    toggle,
    toggleSpecialItem,
    isOwned,
    isSpecialItemOwned,
  }
}
