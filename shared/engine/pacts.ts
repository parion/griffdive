import { PACTS, pactById } from '../data/pacts'
import type { Pact } from '../data/pacts'
import { stratagems } from '../data/stratagems'
import type { Item } from '../data/types'
import { NON_LETHAL_DEFENSES, RESERVE_STRATAGEMS, STRATAGEM_SLOTS_REQUIRED, conditionRiskAt, pactOptionsFor } from './config'
import { deriveSeed, mulberry32, pickIndex } from './rng'

// A pact that would be redundant or impossible under the accepted misfortune
// never enters the offer pool (AGENTS.md: Personal layer — pacts).
export const BLOCKED_UNDER_MISFORTUNE: Readonly<Record<string, readonly string[]>> = {
  noBackpacks: ['packLight'],
  noPackWeapons: ['unslung'],
  noBoosters: ['emptyPockets'],
  noResupplies: ['thirsty'],
  noEagles: ['grounded'],
  noOrbitals: ['shipSilent'],
  fragileLiberty: ['featherweight', 'ironbound'],
  heavyBurden: ['featherweight', 'ironbound'],
  stimShortage: ['stimAbstinent'],
  primaryOnly: ['primaryConcern', 'unslung', 'loadoutLoyalist'],
  oopsAllAirstrikes: ['packLight', 'unslung', 'thirsty', 'primaryConcern', 'openField', 'radioSilence'],
  noStratagems: ['thirsty'],
  zeroDeaths: ['deadWeight', 'untouchable'],
  noReserves: ['deadWeight'],
  meleeOnly: ['antiTankAbstinent', 'primaryConcern', 'coldSteel'],
  pacifist: ['coldSteel'],
}

export function isPactSelectable(pactId: string, misfortuneId: string | null): boolean {
  if (!pactById(pactId)) {
    return false
  }
  if (!misfortuneId) {
    return true
  }
  return !(BLOCKED_UNDER_MISFORTUNE[misfortuneId] ?? []).includes(pactId)
}

// A pact strictly implied by another pick is not a second restriction: picking
// both would bank risk for a limitation already held. Only behavioral rules
// subsume: Barebones (which subsumed loadout pacts) was removed because HD2
// requires four equipped stratagems to ready up, and a loadout rule is still
// checked on the loadout screen even when the stratagem is never called.
export const PACT_SUBSUMES: Readonly<Record<string, readonly string[]>> = {
  radioSilence: ['thirsty'],
}

// Restrictions that tax the same strength are never offered or picked together:
// two stratagem-category bans would bank risk for a loadout that was already
// constrained, and stacking them can push a diver below HD2's four required
// stratagem slots. (AGENTS.md: Personal layer — pacts.)
export const PACT_EXCLUSIVE_GROUPS: readonly (readonly string[])[] = [
  ['grounded', 'shipSilent', 'openField'],
  // Primary Concern already bans every pack weapon.
  ['primaryConcern', 'unslung'],
  // One armor weight at a time: a diver cannot wear both.
  ['featherweight', 'ironbound'],
]

// The picked pact that rules out `pactId`, if any — a same-group peer.
export function pactConflictsWith(pactId: string, pickedIds: readonly string[]): string | null {
  const group = PACT_EXCLUSIVE_GROUPS.find(entries => entries.includes(pactId))
  if (!group) {
    return null
  }
  for (const picked of pickedIds) {
    if (picked !== pactId && group.includes(picked)) {
      return picked
    }
  }
  return null
}

// The picked pact that already covers `pactId`, if any — the reason a pick is
// redundant.
export function pactSubsumedBy(pactId: string, pickedIds: readonly string[]): string | null {
  for (const picked of pickedIds) {
    if (picked !== pactId && (PACT_SUBSUMES[picked] ?? []).includes(pactId)) {
      return picked
    }
  }
  return null
}

// Toggle a pact against the subsumption rules. Adding a pact that another pick
// already covers is refused; adding one that covers existing picks replaces
// them, so the selection never stacks redundant restrictions.
export function applyPactToggle(
  offerIds: readonly string[],
  pickedIds: readonly string[],
  pactId: string,
): string[] {
  const picked = new Set(pickedIds)
  if (picked.has(pactId)) {
    picked.delete(pactId)
    return [...picked]
  }
  if (!offerIds.includes(pactId) || pactSubsumedBy(pactId, pickedIds) || pactConflictsWith(pactId, pickedIds)) {
    return [...picked]
  }
  for (const subsumed of PACT_SUBSUMES[pactId] ?? []) {
    picked.delete(subsumed)
  }
  picked.add(pactId)
  return [...picked]
}

// Pacts carry no flat risk: each condition's value scales with the operation's
// difficulty, so the total needs the difficulty it is being measured at.
export function pactRiskTotal(pactIds: readonly string[], difficulty: number): number {
  return pactIds.reduce((sum, id) => sum + conditionRiskAt(id, difficulty), 0)
}

const RESERVE_STRATAGEM_SET = new Set<string>(RESERVE_STRATAGEMS)

export function isReserveStratagem(item: Item): boolean {
  return RESERVE_STRATAGEM_SET.has(item.id)
}

// Pack weapons (Autocannon, Spear, Apex…) carry both tags: they are banned by
// their own rule, so the plain backpack ban covers the guns-free packs only.
function isPackWeaponStratagem(item: Item): boolean {
  return item.tags.includes('Backpacks') && item.tags.includes('Weapons')
}

function isBackpackStratagem(item: Item): boolean {
  return item.tags.includes('Backpacks') && !isPackWeaponStratagem(item)
}

function isBooster(item: Item): boolean {
  return item.category === 'booster'
}

// The game's "red" stratagems: Eagle and Orbital strikes. A misfortune that
// restricts the loadout to them (Oops, All Airstrikes) still leaves enough
// choices to ready up.
export function isAirstrikeStratagem(item: Item): boolean {
  return item.category === 'Eagle' || item.category === 'Orbital'
}

function isSupportWeaponStratagem(item: Item): boolean {
  return item.category === 'Supply' && item.tags.includes('Weapons')
}

const NON_LETHAL_DEFENSE_SET = new Set<string>(NON_LETHAL_DEFENSES)

// Sentries, mines and emplacements built to hurt the enemy. The reserve's EMS
// Mortar Sentry is exempt through the pact path; shield relays are exempt here.
function isOffensiveDefense(item: Item): boolean {
  return item.category === 'Defense' && !NON_LETHAL_DEFENSE_SET.has(item.id)
}

// Pacts that remove a stratagem from the loadout. Reserve utility is exempt:
// the reworded category pacts ban offensive firepower only.
export const PACT_BANS_STRATAGEM: Readonly<Record<string, (item: Item) => boolean>> = {
  packLight: isBackpackStratagem,
  unslung: isPackWeaponStratagem,
  emptyPockets: isBooster,
  primaryConcern: isSupportWeaponStratagem,
  antiTankAbstinent: item => item.antitank === true,
  grounded: item => item.category === 'Eagle',
  shipSilent: item => item.category === 'Orbital',
  openField: isOffensiveDefense,
}

// Misfortunes bind the whole squad, so their bans are absolute — reserve
// utility is not exempt. Only rules that restrict what can be *equipped* count
// here; purely behavioral misfortunes (Deserted: four slots still equip,
// they just cannot be called) do not remove loadout choices.
export const MISFORTUNE_BANS_STRATAGEM: Readonly<Record<string, (item: Item) => boolean>> = {
  noBackpacks: isBackpackStratagem,
  noPackWeapons: isPackWeaponStratagem,
  noBoosters: isBooster,
  noSentries: item => item.tags.includes('Sentry'),
  noEagles: item => item.category === 'Eagle',
  noOrbitals: item => item.category === 'Orbital',
  primaryOnly: isSupportWeaponStratagem,
}

// The names a pact would strip from a kit. Reserve utility is exempt for pacts,
// so the pact screen never lists EMS or Smoke Strikes as banned.
export function pactBannedNames(pactId: string, ownedIds: readonly string[]): string[] {
  return ownedIds
    .map(id => stratagems.find(item => item.id === id))
    .filter((item): item is Item => item !== undefined && stratagemBanReason(null, [pactId], item) !== null)
    .map(item => item.displayName)
}

export interface StratagemBanSource {
  source: 'misfortune' | 'pact'
  id: string
}

// Why an item cannot be equipped: the accepted misfortune or one of the
// diver's pacts. Misfortunes bind absolutely (reserve is not exempt); pacts
// leave reserve utility legal, because HD2 still needs four equipped
// stratagems to ready up. Purely behavioural rules (Deserted, Melee Only)
// do not remove equip choices and return null.
export function stratagemBanReason(
  misfortuneId: string | null,
  pactIds: readonly string[],
  item: Item,
): StratagemBanSource | null {
  if (misfortuneId) {
    if (misfortuneId === 'oopsAllAirstrikes' && item.type === 'stratagem' && !isAirstrikeStratagem(item)) {
      return { source: 'misfortune', id: misfortuneId }
    }
    if (MISFORTUNE_BANS_STRATAGEM[misfortuneId]?.(item)) {
      return { source: 'misfortune', id: misfortuneId }
    }
  }
  if (!isReserveStratagem(item)) {
    for (const id of pactIds) {
      if (PACT_BANS_STRATAGEM[id]?.(item)) {
        return { source: 'pact', id }
      }
    }
  }
  return null
}

// How many stratagems a diver can still field once the accepted misfortune and
// their picked pacts are applied. Reserve utility is always owned, so a
// reward-poor diver is never stranded by a forfeit.
export function legalStratagemCount(
  misfortuneId: string | null,
  pactIds: readonly string[],
  ownedIds: readonly string[],
): number {
  const owned = new Set(ownedIds)
  let count = 0
  for (const item of stratagems) {
    if (!owned.has(item.id) && !isReserveStratagem(item)) {
      continue
    }
    if (stratagemBanReason(misfortuneId, pactIds, item)) {
      continue
    }
    count++
  }
  return count
}

// HD2 requires four equipped stratagems. Squad-binding directives stay strict:
// a misfortune that strands a diver below the floor is refused at the wheel.
export function hasLegalLoadout(
  misfortuneId: string | null,
  pactIds: readonly string[],
  ownedIds: readonly string[],
): boolean {
  return legalStratagemCount(misfortuneId, pactIds, ownedIds) >= STRATAGEM_SLOTS_REQUIRED
}

// How many stratagems short of HD2's four-slot floor the accepted directive
// plus a personal pact hand leaves the app's tracked kit. Personal pacts are
// advisory: the pact screen warns on any projected shortfall instead of
// refusing the pick (AGENTS.md: Mandatory four stratagems).
export function loadoutShortfall(
  misfortuneId: string | null,
  pactIds: readonly string[],
  ownedIds: readonly string[],
): number {
  return Math.max(0, STRATAGEM_SLOTS_REQUIRED - legalStratagemCount(misfortuneId, pactIds, ownedIds))
}

// The offer is a deterministic derivation of the wheel seed ("spins are
// seeds"): once the wheel decision is in, every client rolls the same 2–3
// pacts for a diver. Stream salt 3 — the wheel uses 1 (misfortune) and 2
// (front) on the same seed.
// Pacts whose rule leans on a squadmate. Dead Weight returns you only with
// another diver's reinforce, so a solo diver would simply stay dead.
export const SQUAD_ONLY_PACTS: readonly string[] = ['deadWeight']

export function rollPactOffer(
  seed: number,
  misfortuneId: string | null,
  difficulty: number,
  squadSize: number,
  size = pactOptionsFor(difficulty),
): Pact[] {
  const pool = PACTS.filter(pact =>
    isPactSelectable(pact.id, misfortuneId)
    && (squadSize > 1 || !SQUAD_ONLY_PACTS.includes(pact.id)))
  const rng = mulberry32(deriveSeed(seed, 3))
  const remaining = [...pool]
  const count = Math.min(size, remaining.length)
  const offered: Pact[] = []
  for (let i = 0; i < count && remaining.length > 0; i++) {
    // Never offer two pacts that rule each other out, however the draw lands.
    const offeredIds = offered.map(pact => pact.id)
    const candidates = remaining
      .map((pact, index) => ({ pact, index }))
      .filter(({ pact }) => pactConflictsWith(pact.id, offeredIds) === null)
    if (candidates.length === 0) {
      break
    }
    const chosen = candidates[pickIndex(rng, candidates.length)]!
    offered.push(chosen.pact)
    remaining.splice(chosen.index, 1)
  }
  return offered
}
