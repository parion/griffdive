import type { FrontId } from '../data/fronts'
import type { HeroTranscript } from './hero'
import type { TierList } from './tierList'

export type BargainSlotKind = 'primary' | 'secondary' | 'throwable' | 'armorPassive' | 'stratagem'

export type RewardTier = 'C' | 'B' | 'A' | 'S' | 'S+'

export type CrusadeVariant = 'medium' | 'hard' | 'suicide'

// The optional mode layered on the hard/suicide starts, mutually exclusive:
// 'seaf' ships the SEAF Support Package (a random pack rolled per diver + a flat
// per-mission Valor bump), 'penance' is Super Penance (bare surplus kit + a larger flat Valor
// stake). Undefined on the medium start, which offers neither.
export type CrusadeMode = 'seaf' | 'penance'

// How every operation's front is chosen, locked at setup for the whole run:
// 'majorOrder' follows the live war order and 'locked' pins the one front the
// host picked (both ride state.majorOrder, live or not), while 'rolled' draws
// a fresh front with each operation's first spin. Absent on runs started
// before the setup-time choice: those roll without the rolled-front risk.
export type FrontPlan = 'majorOrder' | 'locked' | 'rolled'

export interface CrusadeSettings {
  variant: CrusadeVariant
  mode?: CrusadeMode
  front?: FrontPlan
}

// Every phase a dive can sit in, in mission order. The array is the runtime
// truth (the observability layer enumerates it); the type derives from it, so
// the two can never drift.
export const DIVE_PHASES = [
  'lobby',
  'spin',
  'decision',
  'strain',
  // The wheel decision is in but the host has not dealt the pact hand yet:
  // the wheel screen holds with a "Deal the pacts" CTA (host-only). Keeps the
  // hand from being dealt (or the offer shown) before the squad is ready.
  'deal',
  'pacts',
  'diving',
  'rewards',
  'forfeit',
  'complete',
] as const

export type DivePhase = (typeof DIVE_PHASES)[number]

export interface DiverState {
  id: string
  name: string
  isHost: boolean
  pactsLocked: boolean
  pactIds: string[]
  // Pacts broken in the field and marked failed: their risk is voided and
  // each costs a reward option. Reset with the pacts every mission.
  failedPactIds: string[]
  pickedOptionId: string | null
  // The item this diver chose to lose from their forfeit offer after a failed
  // mission. Held until every diver owing one has chosen, then all are removed
  // together so the offers never reshuffle mid-choice. Absent (older saves)
  // reads as null. Reset with the pacts every mission.
  forfeitedItemId?: string | null
  warbondCodes: string[]
  // Individually owned items from the acquisition channels (Super Citizen
  // Edition / Superstore) — those channels are bought item by item rather than
  // as whole warbonds. Absent (older saves) reads as empty after migration.
  specialItemIds?: string[]
  // The SEAF Support Package this diver was dealt at launch or on seating —
  // random items, already merged into their inventory. Recorded so the pack
  // reads as support gear (not a won reward) when a cache is parked. Empty when
  // the run has no package; absent on a state older than the rolled package.
  supportKit?: string[]
  // Field Promotion bookkeeping for mid-crusade joiners: what they were
  // granted at seating and what is still unclaimed (0 when joined at the
  // start or fully claimed). Catch-up restores altitude, never rarity.
  catchUpGranted: number
  catchUpOwed: number
  // Commendations from bonus honors: banked across the crusade, spent on draft
  // rerolls, bans, shop pins and (as a full set) a D-01 Permit, and
  // carried into a forked session by the continuing diver.
  rewardTokens: number
  // Credits exchanged for the samples recovered in the field, banked into a
  // personal purse and spent in Brasch's Bargains. Stepping away keeps it, and
  // a forked session carries the forking diver's purse (clamped on fork). A
  // benched diver's rejoin starts empty.
  credits: number
  // This mission's Brasch's Bargains deal: what the shelf skips, the one item
  // bought from it and the kinds bought this operation. Dealt at every mission
  // start and on seating; null before the crusade starts.
  bargain: BargainDeal | null
  // Offered items this diver has banned from their personal reward and
  // catch-up pools for the rest of the crusade — never re-offered.
  bannedItemIds: string[]
  // Client seed of the current mission's reward reroll, if the diver spent a
  // token on one. Reset with the pacts every mission.
  rewardRerollSeed: number | null
  // The diver spent this draft on bans instead of a reward: the draft counts
  // as complete without a pick. Reset with the pacts every mission.
  rewardBanned: boolean
  // What the current draft was dealt against: the diver's holdings and bans
  // when the draft was dealt. The offer derives from this snapshot, not live
  // holdings, so a pick, a purchase or a ban never reshuffles an offer the
  // squad has already seen. Absent (older saves) falls back to live holdings.
  // Reset with the pacts every mission.
  draftExcludedIds?: string[] | null
  // The diver stepped away (Leave, or their connection stayed down past the
  // server's grace window). Their seat, kit and purse stay put, but the squad
  // never waits on them: pact lock-in, reward picks and squad size count only
  // divers who are present. Cleared the moment they reconnect.
  away: boolean
  // Redemption: a diver down under a no-reinforce rule earns their reinforce
  // back by clearing an arcade run (see shared/engine/hero.ts). Absent = none
  // earned and no run open. Reset with the pacts every mission.
  redemption?: RedemptionState
  // A stand-in seated by the debug console (debug.ts): no browser sits behind
  // it, so it never counts as offline and never takes host. Absent on people.
  bot?: true
}

export interface RedemptionState {
  // Redemptions earned this mission; each raises the next run's target.
  earned: number
  // The open run: its committed seed, the round it must clear, and how many
  // runs this diver has opened since their last redemption. null = none open.
  run: { seed: number, target: number, tries: number } | null
}

// The Armor Packs a diver opened this crusade, in purchase order. The seed is
// the derivation that dealt each one (for audit and a replayed reveal); the item
// ids are what it dealt. Stored, not re-derived: a pack is a purchase, and its
// pull must never reshuffle under the diver.
export interface ArmorPackDeal {
  seed: number
  itemIds: string[]
}

// What a diver's Brasch's Bargains shelf was dealt against. Frozen for the
// mission so a draft pick or a ban never reshuffles the shelf.
export interface BargainDeal {
  // Holdings and bans at the deal: never stocked.
  excludedIds: string[]
  // The one item bought this mission. Once set, nothing else is offered.
  boughtItemId: string | null
  // Slot kinds bought this operation: not rolled again until the next one.
  boughtKinds: BargainSlotKind[]
  // The Armor Packs opened this crusade, in purchase order. Kept through a new
  // operation and a failure restart, so the price keeps climbing across rounds;
  // each pack's price is derived from how many precede it (see armorPackPrice).
  packs: ArmorPackDeal[]
  // Shelf items held by a reward token, slot id → item id. Kept through every
  // restock until the item joins the diver's kit or they unpin it. Absent when
  // nothing was ever pinned.
  pins?: Record<string, string>
  // Shelf items claimed free with a D-01 Permit this mission. Absent otherwise.
  permitItemIds?: string[]
}

export interface WheelResult {
  seed: number
  misfortuneId: string
}

// A Major Order is the live war's run-long commitment, chosen at crusade setup.
// It pins every operation's front draw to the MO's active front(s) — the squad
// plays where Super Earth needs them — and grants a second team reroll each
// operation. The metadata fields are display-only (Phase B fills them
// from the war API; a manual front lock leaves them unset). The engine reads
// `fronts` alone.
export interface MajorOrderPlanet {
  index: number
  name: string
  front: FrontId
  // Liberation progress, 0–100, for the order-overview bar.
  liberation: number
  // Whether the planet is on the front line right now (a warp link from a
  // Super Earth-held world). Unset when the war feed could not resolve it; the
  // picker then treats the planet as active.
  available?: boolean
}

export interface MajorOrderSelection {
  // The active fronts: only targets still needing liberation and currently
  // reachable. A gated planet (behind another capture) does not pin its faction
  // until it opens. Faction-only kill tasks contribute their front directly.
  fronts: FrontId[]
  // True only for a selection that came from the live war API. The reroll-token
  // carrot pays for playing the actual order, so a manual front pick (live
  // unset) pins the front but banks nothing.
  live?: boolean
  title?: string
  planets?: MajorOrderPlanet[]
  expiresAt?: string
}

export type MissionOutcome = 'success' | 'failure'

// Samples recovered on a mission, by rarity. The squad's haul is exchanged for
// credits banked into every diver's purse.
export interface SampleCounts {
  common: number
  rare: number
  super: number
}

export interface MissionReport {
  outcome: MissionOutcome
  stars: number
  timePct?: number
  samples?: SampleCounts
  // Blitz, Eradicate and the like: see SHORT_MISSION_COMMON_MULTIPLIER.
  shortMission?: boolean
}

// A fallen diver's kit: who carried it (so the squad knows whose gear it is)
// and the earned items it holds — never the starting kit, and never credits or
// reward tokens.
export interface LegacyCache {
  name: string
  itemIds: string[]
}

// The debug console's overrides on the live rules (debug.ts). null and the
// zero values mean the normal rule applies.
export interface DebugTuning {
  // Added to the squad's team risk on every mission; may be negative.
  extraValor: number
  // How many pacts each diver is offered.
  pactOffer: number | null
  // These exact pacts are offered to every diver, ahead of the roll.
  pactIds: string[]
  // Draft options earned, whatever the stars; broken rules still cost one each.
  draftOptions: number | null
  // Every draft option lands in this tier.
  lootTier: RewardTier | null
  haulMultiplier: number
  // Squad Honors come due every mission instead of on the squad-size cadence.
  honorsEveryMission: boolean
}

// Where the debug console can drop a crusade, in mission order.
export const DEBUG_SCENES = [
  'spin',
  'decision',
  'strain',
  'deal',
  'pacts',
  'diving',
  'debrief',
  'draft',
  'banked',
  'cleared',
  'forfeit',
  'achieved',
] as const

export type DebugScene = (typeof DEBUG_SCENES)[number]

// One reproducible setup: the same scenario on the same state always lands on
// the same dive. An omitted draw (directive, front, strain) rolls from the
// seed; every other omitted field keeps the crusade's own.
export interface DebugScenario {
  scene: DebugScene
  seed: number
  variant?: CrusadeVariant
  // null runs without a mode.
  mode?: CrusadeMode | null
  frontPlan?: FrontPlan
  difficulty?: number
  missionInOperation?: number
  misfortuneId?: string
  frontId?: FrontId
  // null fields standard forces.
  strainId?: string | null
  // False skips the directive and strain and swears no pacts.
  acceptRisk?: boolean
}

export type DebugCommand
  = | { op: 'scenario', scenario: DebugScenario }
    | { op: 'tune', tuning: Partial<DebugTuning> }
    | { op: 'resetTuning' }
    | { op: 'bots', count: number }
    | { op: 'playBots' }
    | { op: 'purse', playerId: string, credits?: number, rewardTokens?: number, promotions?: number }
    | { op: 'rerolls', count: number }
    | { op: 'kit', playerId: string, change: 'add' | 'remove', itemId: string }
    | { op: 'kit', playerId: string, change: 'everything' | 'surplus' }

export interface DiveState {
  phase: DivePhase
  // The phase an END_DIVE stopped in. Ended sessions stay continuable: any
  // seated diver can resume the room (RESUME_CRUSADE) or fork it into a new
  // session, which restores this phase. Absent on achieved runs and older
  // complete saves (a safe phase is derived when absent).
  resumePhase?: DivePhase
  difficulty: number
  missionIndex: number
  missionInOperation: number
  achieved: boolean
  settings: CrusadeSettings | null
  divers: DiverState[]
  hostId: string | null
  wheel: WheelResult | null
  // The front is drawn once per operation and persists across its missions —
  // each mission draws only a fresh misfortune.
  frontId: FrontId | null
  misfortuneAccepted: boolean
  // The accepted team directive broken in the field and marked failed by the
  // host while diving: its shared risk is voided for the whole squad and every
  // diver forfeits one reward option. Reset with the pacts every mission.
  misfortuneFailed: boolean
  // The strain is a subfaction rolled with the front and persisting with it.
  // It is optional: the squad accepts or declines it on the operation's first
  // mission (phase 'strain'), and an accepted strain adds its team risk to
  // every mission of the operation.
  strainId: string | null
  strainAccepted: boolean
  // Whether the strain call has been answered this operation. Separate from
  // `strainAccepted` so the call can be answered before the misfortune without
  // the phase having to carry it.
  strainDecided: boolean
  // The run's front pin, chosen at setup (settings.front): a live Major Order
  // or a manually locked front. It pins every operation's front draw, and a
  // live order grants a second team reroll each operation. null = the
  // front rolls every operation.
  majorOrder: MajorOrderSelection | null
  // The host's custom tier list, chosen in the lobby where the whole squad can
  // read it and frozen at launch. Absent or null = the community default tiers
  // (rooms and saves from before custom lists carry no field).
  tierList?: TierList | null
  rerollTokens: number
  completedCombos: string[]
  // Directives drawn this operation, including draws later rerolled or declined.
  // Reset at an operation start/restart; older rooms and saves read as empty.
  misfortuneHistory: string[]
  personalInventories: Record<string, string[]>
  // Earned gear parked by departed divers (kicked, left, or left behind by a
  // new session), keyed by their playerId: a late joiner may claim one instead
  // of rolling their Field Promotion.
  legacyCaches: Record<string, LegacyCache>
  // Team risk snapshotted for the reward offer (DEAL_REWARDS) or the forfeit
  // offer (a failed REPORT_RESULT) and its odds preview. Null before that and in
  // older saves (live fallback).
  offerTeamRisk: number | null
  offerSeed: number | null
  lastReport: MissionReport | null
  // Short missions paid out this operation, capped at
  // SHORT_MISSIONS_PER_OPERATION. Absent reads as none.
  shortMissionsPaid?: number
  // Bonus honors for the current mission's debrief: the host's contest seed
  // (spins are seeds) and the divers the host named. Honors can be shared — a
  // tie names every tied diver — so the winners are a list, renameable until
  // DEAL_REWARDS pays the tokens. Both reset every mission.
  bonusSeed: number | null
  bonusWinnerIds: string[]
  // Seeds every diver's Brasch's Bargains shelf for the current mission. Set
  // at the crusade start and re-derived at every mission start, a failure
  // restart included.
  bargainSeed: number | null
  actionLog: EngineAction[]
  seedHistory: number[]
  // Set once the debug console has touched this crusade, and never cleared: the
  // run is a test from then on. Absent on every real run.
  debug?: DebugTuning
}

export type EngineAction
  = | { type: 'START_DIVE', settings: CrusadeSettings, seed?: number, majorOrder?: MajorOrderSelection | null }
    | { type: 'SET_TIER_LIST', tierList: TierList | null }
    | { type: 'SPIN_WHEEL', seed: number }
    | { type: 'ACCEPT_MISFORTUNE', accepted: boolean }
    | { type: 'ACCEPT_STRAIN', accepted: boolean }
    | { type: 'DEAL_PACTS' }
    | { type: 'REROLL_WHEEL', wheel: 'misfortune' | 'front' | 'strain', seed: number }
    | { type: 'SET_PACTS', playerId: string, pactIds: string[] }
    | { type: 'FAIL_PACT', playerId: string, pactId: string, undo?: boolean }
    | { type: 'FAIL_MISFORTUNE', undo?: boolean }
    | { type: 'BEGIN_REDEMPTION', playerId: string, seed: number }
    | { type: 'SUBMIT_REDEMPTION', playerId: string, seed: number, transcript: HeroTranscript | null }
    | { type: 'SET_WARBONDS', playerId: string, warbondCodes: string[], specialItemIds?: string[] }
    | { type: 'REPORT_RESULT', outcome: MissionOutcome, stars: number, timePct?: number, samples?: SampleCounts, shortMission?: boolean }
    | { type: 'SET_REPORT', stars: number, timePct?: number, samples?: SampleCounts, shortMission?: boolean }
    | { type: 'RESUME_MISSION' }
    | { type: 'RESUME_CRUSADE' }
    | { type: 'FORFEIT_ITEM', playerId: string, itemId: string }
    | { type: 'PICK_REWARD', playerId: string, optionId: string, choiceItemId?: string }
    | { type: 'BUY_ITEM', playerId: string, itemId: string }
    | { type: 'BUY_ARMOR_PACK', playerId: string }
    | { type: 'REDEEM_PERMIT', playerId: string, itemId: string }
    | { type: 'PIN_ITEM', playerId: string, itemId: string }
    | { type: 'UNPIN_ITEM', playerId: string, itemId: string }
    | { type: 'CLAIM_CATCHUP_OPTION', playerId: string, optionId: string }
    | { type: 'CLAIM_CACHE', playerId: string, cacheOwnerId: string }
    | { type: 'DEAL_REWARDS' }
    | { type: 'REROLL_REWARDS', playerId: string, seed: number }
    | { type: 'BAN_REWARDS', playerId: string, optionIds: string[] }
    | { type: 'SPIN_BONUS', seed: number }
    | { type: 'AWARD_BONUS', playerIds: string[] }
    | { type: 'LEAVE_DIVE', playerId: string }
    | { type: 'SET_AWAY', playerId: string, away: boolean }
    | { type: 'ADVANCE' }
    | { type: 'END_DIVE' }
    | { type: 'KICK_DIVER', playerId: string, blockNetwork?: boolean }
    | { type: 'SET_NAME', playerId: string, name: string }
    | { type: 'TRANSFER_HOST', playerId: string }
    | { type: 'DEBUG', command: DebugCommand }
