# Architecture

> Part of the Griffdive docs set. Index: [`AGENTS.md`](../AGENTS.md).

Nuxt 4 full-stack app in SPA mode (`ssr: false` — no server rendering; the app is
localStorage/WS-driven with no SEO surface): Vue 3 frontend, Nitro server (REST + WebSocket),
and a pure TypeScript game engine compiled against both sides via `shared/`. Nitro serves the
app shell (`app/spa-loading-template.html` shows until Vue mounts) plus deep-link fallback for
all routes; static hosts need a `/*` → shell fallback instead.

### Directory map

```
app/
  pages/           index (Bridge home — new crusade / host / join / continue), dive/[id] (solo +
                   room flow — thin orchestrator: session driver + action handlers; the
                   lit-stage shell and per-phase UI live in components/dive/), codex,
                   tiers (the Tier Maker: browser-local tier-list library + share links/JSON;
                   also the home page of the standalone tiers. host via app/router.options.ts),
                   kit (hidden, unlinked foundations route — see Destroyer Terminal design language)
  components/      one folder per domain; the folder path is the component-name prefix
                   (Nuxt's default naming — `kit/KitPanel.vue` registers `KitPanel`,
                   `app/AppDialog.vue` registers `AppDialog`), see AGENTS.md conventions.
                   dive/ (the lit-pass shell and per-phase panels: DiveFrame — header · one
                   scrolling stage · squad dock, DiveTopBar + DivePhaseTabs — identity and the
                   Call/Pacts/Dive/Loot beats, DiveMenu — Bridge, tutorial, pin, new session,
                   leave/end, DiveSidebar — the persistent tool rail (Kit, Armory and Warbonds
                   share one non-modal panel; Brasch's Bargains opens its own bottom sheet),
                   DivePhaseLobby — the
                   standalone Hellpod Bays setup page, DivePhaseWheel/Diving/Rewards/Forfeit —
                   one panel per engine phase, each owning its local form state and
                   emitting intents, DiveCompleteOverlay — the full-bleed end-of-run takeover
                   shared by the achieved and abandoned endings, DivePhone — the phone-shell
                   orchestrator),
                   phone/ (PhoneShell — the fixed frame, PhoneTopBar/PhoneWheel/PhonePacts/
                   PhoneDiving — per-phase layouts, PhoneActionBar — the pinned
                   bottom bar every phase fills through deferred Teleports),
                   bridge/ (the Bridge home's sections: BridgeDeploy — host / join / solo
                   console, BridgeWheel — the self-spinning showcase wheel, BridgeRecord — the
                   service record, BridgeBeat — a numbered "how it plays" beat,
                   BridgeDirectives/BridgePacts/BridgeOdds — the beat visuals, BridgeMajorOrder
                   — the live Major Order, teleported into app.vue's #header-mid or pinned to
                   the bottom on phones),
                   briefing/ (BriefingLayout — the shared first-run page; BriefingPreview — the
                   looping scene under each mission box; BriefingJoin
                   — the joiner's wrapper, also replayed as the squadmate's Field manual;
                   BriefingHost — the host's tutorial wrapper),
                   wheel/ (WheelOfAdversity — the seeded spinning SVG wheel),
                   condition/ (ConditionCard/ConditionSigil — directive and pact cards),
                   pact/ (PactScreen — the self-service pacts hand, PactLedger),
                   valor/ (ValorRoll — the shared d100 odds line, ValorFigure),
                   risk/ (RiskPips — risk dots, rolling while a wheel draw reels; RiskSetup —
                   the setup skull total via setupRiskOf),
                   front/ (FrontBrief, FrontPlanPicker — the Major Order / faction front),
                   crusade/ (CrusadeSetup — the shared crusade setup used by the Bridge dialog
                   and the lobby, CrusadeLadder — the 3→10 ladder, CrusadeStrip),
                   kit/ (KitPanel — the lean Kit, KitStarting — the issued starting kit,
                   KitSection/KitTile/KitSnapshot/KitReveal),
                   debrief/ (DebriefStage — the live, squad-wide debrief; DebriefPanel — the
                   titled box around each job; DebriefReport, DebriefSlider and DebriefField —
                   stars, the sample and time sliders, the typed number; DebriefHonors,
                   DebriefStats),
                   climb/ (ClimbCleared — the operation-end verdict),
                   honors/ (HonorsReel), reward/ (RewardDraft, RewardCard, RewardReveal,
                   RewardDiversChoicePicker), liberty-cross/ (LibertyCrossEmblem),
                   squad/ (SquadDock — seats, presence, Steam/invite;
                   SquadBankedTile — what a seat banked, SquadOffers — the squad's loot under
                   yours, SquadForfeitBoard), forfeit/ (ForfeitPicker),
                   field-promotion/ (FieldPromotionGate — the mid-crusade catch-up gate, FieldPromotionPicks),
                   brasch/ (BraschBargains — the counter, a sheet from the bottom of the screen,
                   BraschNote — the button to the counter once loot is banked,
                   BraschSign — the shop lettering both share,
                   BraschCard — one card and its price tag, BraschShelfSlot/BraschArmorPack — what
                   goes on it, BraschShutter — the grille over a closed counter,
                   BraschPackReveal — the sealed-pack fan), credit/ (CreditAmount),
                   feedback/ (FeedbackSheet — the no-account feedback form, see Feedback inbox),
                   steam/ (SteamLobbyBar/Box), codex/ (CodexBrowser, CodexDrawer), warbond/
                   (WarbondBrowser, WarbondDrawer), item/ (ItemCard,
                   ItemTierBadge), icon/ (Icon* glyphs),
                   app/ (themed Reka primitives and app chrome: AppDialog — the modal shell,
                   `size` or `fullscreen` (the Redemption cabinet),
                   AppDrawer — the
                   slide-over shell (right or bottom, optional `#head`/`#foot`) that keeps the dive mounted,
                   AppTooltip, AppToastStack, AppHoldButton — press-and-hold confirm (early releases shake and nudge; keyboard/AT confirm directly),
                   AppStarRating, AppBrandMark — the griffin mark rendered from
                   utils/brandMark.ts, AppBootScreen, AppChangelogModal — GitHub release log
                   shown from the release chip in the header (Beta), which also carries the channel description from utils/release.ts, shaped by shared/utils/changelog.ts),
  composables/     useDiveSession (unified local/room driver), useDiveView (session-derived
                   shell state: self/phase/canControl/name draft), useDiveEngine (local reducer +
                   persist),                    useGameSocket (WS, reconnect, stored playerId,
                   per-person session mirror), useSaves, useSessionSaves (personal session
                   mirrors: list/mirror/delete/export),
                   useDrawers (the one open sidebar panel; `codexOpen`/`warbondsOpen` are
                   flags over it, so the dive can open Warbonds without unmounting — the
                   global drawers in `app.vue` only render where no sidebar is mounted;
                   `bargainsOpen` is its own flag for the counter's sheet), useWarbondIntro (one-shot
                   dive-start Warbonds prompt memory), useDiveIntro (one-shot dive-start
                   "How a dive works" primer memory), useOwnedWarbonds (localStorage-backed
                   warbond declaration shared by the Warbonds drawer, the home setup and every
                   seated dive),
                   useRecentRooms (visited room codes; feeds the home "Continue" online list),
                   useMajorOrder (live war proxy → the setup's Major Order plan; null offline),
                   useFrontPlan (the launcher's front plan; defaults to a live order),
                   useChangelog (phase-carded changelog entries from the `/api/changelog`
                   proxy, 10-min cache; the browser never calls GitHub),
                   usePhoneShell (the 1020px and portrait-monitor breakpoints as JS, so the dive can swap the whole
                   desktop tree for the phone shell)
  stores/          session.ts (Pinia: selfId, snapshot, online)
  plugins/         purge-alpha-saves.client.ts (drops alpha save/session/room/seat keys on
                   boot — the beta clean slate, see Save model)
  utils/           seed.ts (client seed generation), kit.ts (Kit categories + owned-item list),
                   brandMark.ts (the logo's only geometry — AppBrandMark.vue and icon.svg both
                   derive from it), release.ts (the release channel —
                   Beta now, Alpha before: chip label, dialog description and highlights, and the
                   date-based channel tag on each deployment card; promote the next channel by
                   adding one entry at the top)
  assets/css/      main.css — global HD2 theme (two-font system, see Conventions)
server/
  routes/ws.ts     defineWebSocketHandler — single endpoint, ?room={code}
  utils/           room-sync.ts (hello/action/close core; KV + peers injected; TTL sweep +
                   room-cap backstop; seat fingerprints and kick bars), room-storage.ts
                   (useStorage('rooms') adapter),
                   feedback.ts (feedback validation, inbox read/write, retention),
                   feedback-storage.ts (useStorage('feedback') adapter),
                   peers.ts (process-wide peer directory shared by the WS route and metrics),
                   peer-presence.ts (shared silence threshold for the reaper and gauges),
                   rate-limit.ts (in-memory sliding-window limiter for joins/actions),
                   metrics.ts (Prometheus registry: presence gauges, session length + gameplay counters),
                   major-order.ts (live war API → MajorOrderSelection; pure normalizer +
                   best-effort fetch),
                   changelog.ts (GitHub production deployments + commits → changelog entries;
                   optional NUXT_GITHUB_TOKEN lifts the 60/hr unauthenticated limit),
                   staging-auth.ts (Basic-auth credential check)
  middleware/      kit-gate.ts (404s /kit outside staging and dev), staging-auth.ts
                   (password-gates every page and API call when STAGING_AUTH is set —
                   staging only, see Deployment)
  plugins/         metrics.ts (binds the gauges, serves /metrics on internal :9091),
                   room-sweeper.ts (reaps idle rooms every 15 min), tiers-site.ts (swaps the
                   shell's title and card text on the standalone tiers. host)
  api/             rooms/index.post.ts (create; an optional save body seeds a new session), rooms/[code].get.ts (snapshot),
                   war/major-order.get.ts (cached live MO proxy),
                   changelog.get.ts (10-min shared cache of the GitHub release log; serves
                   the last good log when GitHub fails, 503 only on a cold miss),
                   feedback/index.post.ts (the no-account feedback inbox)
deploy/fider/      separate Fly app + Postgres for the public board (see Deployment)
shared/
  engine/          config.ts, types.ts, reducer.ts, rng.ts, wheel.ts, pacts.ts,
                   rewards.ts, progression.ts, selectors.ts, saves.ts, room.ts,
                   warbonds.ts (normal warbond vs per-item acquisition declarations),
                   tierList.ts (custom tier lists: normalize, resolve, share codes, JSON)
  types/           save.ts (SaveDoc + SessionSave + SAVE_EPOCH + SAVE_SCHEMA_VERSION), messages.ts (WS contracts,
                   host-only action list)
  utils/           room-code.ts (room-code alphabet + validator), changelog.ts (pure GitHub
                   deployment/commit → release-card shaping behind /api/changelog, unit-tested)
  data/            items (equipment.ts, stratagems.ts), warbonds.ts, fronts.ts,
                   glossary.ts (the rules glossary + rule-markup parser), conditions.ts (the unified team + personal condition catalogue;
                   misfortunes.ts / pacts.ts are its scope views), strains.ts,
                   catalog.ts (aggregation + CATALOG_VERSION), tierLists.ts (featured tier lists), tierSlots.ts (append-only share-code slots),
                   ordering.ts (kit presentation order: stratagem role → tier → name),
                   images.ts (imageURL filename → /images/<dir> URL resolver,
                   difficultyImageUrl for the 1–10 difficulty emblems)
 scripts/
   import-catalog.mjs  upstream → shared/data converter (report-only mode: --report)
   upstream/           vendored MIT constants (snapshot commit recorded in _upstream-commit.json)
 public/images/        bundled item art keyed by folder: equipment/ (weapons, throwables,
                      boosters), armorpassives/, svgs/ (stratagems), warbonds/,
                      difficulty/ (1–10 difficulty emblems), faction/ (front emblems)
public/               PWA surface, all generated by `pnpm pwa:assets`: icon.svg (written from
                      app/utils/brandMark.ts by scripts/build-icon.mjs; never hand-edit) +
                      pwa-*.png / maskable-icon-512x512.png / apple-touch-icon-180x180.png /
                      favicon.ico (config in pwa-assets.config.ts). brandMark.spec.ts fails
                      if icon.svg drifts from the geometry
e2e/                  Playwright specs (solo flow, room sync, Codex slide-over,
                      PWA affordances)
playwright.config.ts  production-build webServer on :3173 (WebSocket included)
pwa-assets.config.ts  @vite-pwa/assets-generator presets for the brand icon set
vitest.config.ts     mirrors Nuxt aliases (~~, ~) so engine + server tests resolve
```

### Sync protocol (Phase 2)

Host-authoritative, room-per-dive. Nitro WebSocket via `nitro.experimental.websocket` in
`nuxt.config.ts`; single endpoint `/ws?room={code}`.
Room state lives in `useStorage('rooms')` — Nitro `fs-lite` writing to `./.data/rooms` (the
`griffdive_data` Fly volume in production), a fake in-memory KV in tests — as
`StoredRoom { code, state, createdAt?, updatedAt, saved?, steam?, ipSalt?, seatIps?, bans? }`, pruned on access after an idle TTL — 12h for an
unlaunched lobby (`ROOM_TTL_MS`), 30 days once the crusade has launched (`CRUSADE_TTL_MS`), never
while `saved` pins it (see Saved dives). `createdAt` (absent on records written before it existed)
feeds the aggregate session-length histogram when a room ages out: the observation is
`updatedAt - createdAt`, so the idle tail before pruning does not inflate it. Rooms carry no
schema version and survive deploys on the Fly volume. The beta clean slate wiped every stored room,
so `loadRoom` currently serves states as written; a later shape change must add an idempotent
read-time normalization there (see Save model). The same read sanitizes the moderation metadata (`bans`, `seatIps`, `ipSalt`), so a malformed record
never breaks a join.
Storage is read-modify-write, so `room-sync.ts` serializes every
mutation of a room behind an in-process per-room lock (`withRoomLock`): the process is
single-threaded but `await` interleaves handlers, and without the lock a joiner's `SET_WARBONDS`
and the host's `START_DIVE` clobber each other (the memory driver hid this by sharing one object).
Multi-machine needs a distributed lock alongside the storage swap. Live connections live
in an in-process peer directory (crossws pub/sub topics are global to the process — deliberately
unused); horizontal scale later means a Redis-backed directory or sticky sessions.

| Direction | Message | Payload |
| --- | --- | --- |
| C→S | `hello` | `{ name?, playerId?, knownIds?, warbondCodes?, specialItemIds? }` — stored playerId reattaches (reconnect); `warbondCodes` are the whole warbonds the browser declared and `specialItemIds` the individually owned acquisition items, so a joiner's SEAF pack rolls against them at seating; `knownIds` (seats held in other rooms) let a forked-out diver reclaim their cache (see Personal session saves) |
| C→S | `action` | `{ action: EngineAction }` (validated server-side) |
| C→S | `save-dive` | `{ name? }` — any seated diver pins the room past the idle TTL (see Saved dives) |
| C→S | `unsave-dive` | host-only: returns the room to the ordinary idle TTL |
| C→S | `set-steam` | `{ link }` — host-only: relays a `steam://joinlobby/…` link to the room; blank clears it (see Steam lobby codes) |
| C→S | `ping` | heartbeat — answered with `pong` |
| S→C | `welcome` | `{ selfId, hostId, roomCode, snapshot, online, saved, steam }` |
| S→C | `state` | `{ snapshot, applied (EngineAction \| null), online, saved, steam }` — after each applied change; also an `applied: null` presence refresh the moment a seated diver's last connection drops; `online` = diver ids with live connections |
| S→C | `error` | `{ code, message }` — `room-not-found`, `room-full`, `dive-locked`, `kicked`, `not-host`, `not-in-room`, `bad-action`, `bad-room`, `bad-message`, `rate-limited` |
| S→C | `restarting` | `{}` — the process is shutting down (a deploy); sent to every live peer just before the socket closes with `1012` (see Restarts) |

REST fallbacks: `POST /api/rooms` → `{ code, selfId }` (an optional `{ save, name }` body seeds the
room from a personal session save; `selfId` is the seeded owner seat, `null` for a fresh lobby);
`GET /api/rooms/:code` → `{ code, state, saved, online, updatedAt }` (404). `online` is the same
seated-id list a `welcome` carries, so a REST caller cannot mistake a kept room record for a live
squad; `updatedAt` is the room's last event, which the Bridge turns into its "Last played N days
ago" re-entry label. Neither carries a name, seat id or address beyond the room's own state.
Self-service actions (`SET_PACTS`, `SET_WARBONDS`, `PICK_REWARD`, `FORFEIT_ITEM`, `BUY_ITEM`,
`SET_NAME`) are coerced to the sender — a client can never act as another diver. `SET_WARBONDS`
normalizes both lists at the boundary (whole-warbond codes vs acquisition item ids); stored rooms
are folded from legacy whole-channel codes in `loadRoom`.
Before reducing `FORFEIT_ITEM`, the server checks the item against that diver's current
`forfeitOptionsFor` offer; an invalid pick returns `bad-action` with a specific message instead of
silently leaving the room unchanged.

**Presence and liveness.** Presence is process memory, never storage: the peer directory
(`server/utils/peers.ts`) holds one entry per live socket, and `online` in every `welcome`/`state` is
derived from it. A socket that vanishes without a close frame — a sleeping phone, a Wi-Fi handover, a
frozen background tab — would otherwise stay online forever, so the WS route stamps `lastSeenAt` on
every inbound frame (the client heartbeats every 25 s) and `server/plugins/peer-sweeper.ts` calls
`reapSilentPeers` once a minute: after five silent minutes the peer goes through the ordinary
`processClose` path (away marking, host migration, presence refresh) and its socket is closed. The
same sweep is the backstop for a socket that closes while its `hello` is still queued on the room
lock: `processClose` flags `peer.context.closed` first, and `processHello` refuses to seat a closed
socket — without that, the peer was added after the close and could never be removed, keeping a
diver "online" and their squad waiting on them forever. Reaped peers are counted in
`griffdive_presence_reaped_total`. The scrape-time presence gauges use the same silence threshold,
so a silent socket stops counting before the sweep removes it. A browser returning to the page or
network (`visibilitychange` to visible, `pageshow`, or `online`; `useGameSocket` +
`app/utils/socketLiveness.ts`) does not trust a locally `OPEN` socket: it sends an application
`ping` and, if no `pong` arrives within 3 s, replaces the socket immediately (calling `open()`,
which also resets the retry backoff). A socket still `CONNECTING` after the same 3 s grace is
replaced too, while a `CLOSED` one reopens at once. Hidden tabs keep the ordinary 25 s heartbeat
and do not reconnect aggressively; the join gate (`awaitingJoin`) and an intentional close
suppress probes.

**Restarts.** A deploy stops the only machine, so every squad drops at once (see
[deployment](./deployment.md)). The client retries with jittered backoff (1 s growing to a 10 s
ceiling, 22 tries ≈ 3 minutes) so it outlasts a deploy before showing "Can't reach the dive
server". On `SIGTERM`/`SIGINT`, `server/plugins/graceful-restart.ts` runs `drainPeers` before
Nitro's own shutdown destroys the upgraded sockets: it sets `peers.draining`, sends every live peer
`restarting` and closes it with `1012` (Service Restart). While draining, `processClose` only
drops the peer from the directory — no away timer, no host migration — so the room record stays
exactly as it was and the crown does not land on whoever closed last. A client that saw
`restarting` (or a `1012` close) shows a floating, live `AppBanner` instead of the "Connection lost" toast,
then "Back online" once the `welcome` arrives. Dev servers skip the plugin (a signal listener
would keep the process alive).

**Transport hardening:** the server whitelists `action.type` against the reducer union and guards
`reduce`, so an unknown or malformed action is rejected (`bad-action`) instead of persisting
`undefined` state; the reducer defaults unknown actions to a no-op and the WS handler catches
anything else, so one bad message never stops the process-wide server. Joins are rate-limited per
trusted client address (20/min → `rate-limited`, `ROOM_JOIN_LIMIT` overrides it for the e2e server),
actions per diver (120/10s, silently dropped), and room creation per address (10/min → 429;
`ROOM_CREATE_LIMIT` overrides it, which only the e2e server does) with a `MAX_ROOMS` cap (503). The
trusted address is Fly's proxy-set `Fly-Client-IP`, falling back to the socket (`peer.remoteAddress`
for a join) in dev/e2e; a client-supplied `X-Forwarded-For` is deliberately ignored, because keying
on it lets an attacker choose a fresh limiter bucket per request. `server/utils/client-ip.ts` is the
one source for the HTTP routes and the join upgrade; the sync core keys on the resulting
`peer.context.clientIp` and falls back to `peer.remoteAddress`. `server/plugins/room-sweeper.ts`
reaps idle rooms every 15 min so the `MAX_ROOMS` backstop rarely matters. The same address also
feeds the per-room seat fingerprints and optional kick network bars (see `KICK_DIVER`): only the
keyed hash is stored, and only for a seated or network-blocked removed seat — never logged, exported
or attached to a metric label.

**Abuse bounds (N42 — recommendation, no policy change yet).** Storage is bounded (`MAX_ROOMS`
2000, `MAX_SAVED_DIVES` 500), but availability is not: rotating addresses at 10 rooms/min can fill
the room cap and 503 legitimate squads for up to `ROOM_TTL_MS` (12h), and a seated attacker can pin
saves to churn the 500-slot saved set. The recommended order is:

- **Evict before refusing.** In `createRoom` (the `getKeys().length >= maxRooms` branch), reap
  expired rooms, then evict the oldest unsaved never-launched lobby (`state.settings === null`)
  whose room has no live peer in the directory; only then throw `RoomLimitError` (503). This keeps
  legitimate creation working under a flood without punishing shared NAT. Exempt rooms with live
  peers — an idle-only TTL would otherwise kill a squad sitting in the lobby — so the sweeper needs
  the peer directory (it already imports `peers` in `server/plugins/room-sweeper.ts`). This is
  admission policy and needs owner approval before code. A short lobby TTL (e.g. 1h) is the
  alternative, but only with the same live-peer exemption.
- **Per-address caps.** Ten concurrent unsaved rooms and five saved dives per trusted address,
  enforced in process memory at `createRoom`/`createRoomFromSave` and `processSave` with a
  `Map<address, Set<code>>`, pruned by the `sweepRooms`/`loadRoom` removal paths. In-memory matches
  the existing room lock and peer directory; a restart loses the index, but the global caps remain
  the backstop, and multi-machine needs the same Redis swap as storage. Keep the room cap generous:
  carrier-grade NAT can put many legitimate squads behind one address.
- **Save backstop.** A long `SAVED_TTL_MS` (e.g. 180 days) measured from `updatedAt` — the last
  event, so a returning squad refreshes it — so abandoned pins eventually free their slots. Saves
  remain exempt from the ordinary idle TTL.
- **Visibility.** Alert on any `griffdive_room_create_rejected_total{reason="cap"}`,
  `griffdive_saved_dives` near 500, `griffdive_rooms_by_phase{phase="lobby"}` climbing against
  `griffdive_active_rooms`, and a `4xx`/`5xx` spike in `griffdive_http_requests_total` (the error
  hook now counts responses the error handler writes).

Canonical engine actions (the reducer union; keep names stable):

`START_DIVE{settings,seed?,majorOrder?}` `SET_TIER_LIST{tierList}` `SPIN_WHEEL{seed}` `ACCEPT_MISFORTUNE{accepted}` `ACCEPT_STRAIN{accepted}`
`DEAL_PACTS{}` `REROLL_WHEEL{wheel,seed}` `SET_PACTS{playerId,pactIds}` `FAIL_PACT{playerId,pactId,undo?}` `FAIL_MISFORTUNE{undo?}` `SET_WARBONDS{playerId,warbondCodes,specialItemIds?}`
`BEGIN_REDEMPTION{playerId,seed}` `SUBMIT_REDEMPTION{playerId,seed,transcript}`
`REPORT_RESULT{outcome,stars,timePct?,samples?,shortMission?}` `SET_REPORT{stars,timePct?,samples?,shortMission?}` `RESUME_MISSION{}` `RESUME_CRUSADE{}` `FORFEIT_ITEM{playerId,itemId}` `PICK_REWARD{playerId,optionId,choiceItemId?}`
`BUY_ITEM{playerId,itemId}` `DEAL_REWARDS{}`
`REROLL_REWARDS{playerId,seed}` `BAN_REWARDS{playerId,optionIds}` `SPIN_BONUS{seed}`
`AWARD_BONUS{playerIds}` `CLAIM_CATCHUP_OPTION{playerId,optionId}` `CLAIM_CACHE{playerId,cacheOwnerId}`
`LEAVE_DIVE{playerId}` `SET_AWAY{playerId,away}` `ADVANCE{}` `END_DIVE{}` `KICK_DIVER{playerId,blockNetwork?}`
`SET_NAME{playerId,name}` `TRANSFER_HOST{playerId}` `DEBUG{command}` (test deployments only, see [Debug console](./debug-console.md))

Authority rules: host-only actions are `START_DIVE`, `SET_TIER_LIST` (lobby only; the reducer
refuses it after launch), `SPIN_WHEEL`, `ACCEPT_MISFORTUNE`,
`ACCEPT_STRAIN`, `DEAL_PACTS`, `REROLL_WHEEL`, `REPORT_RESULT`, `SET_REPORT`, `RESUME_MISSION`, `FAIL_MISFORTUNE`, `SPIN_BONUS`, `AWARD_BONUS`, `DEAL_REWARDS`, `ADVANCE`, `END_DIVE`,
`KICK_DIVER`, `TRANSFER_HOST`, `DEBUG` (answered as an unknown action where the console is off). `SET_PACTS`, `SET_WARBONDS`, `PICK_REWARD`, `FORFEIT_ITEM`, `BUY_ITEM`, `SET_NAME`,
`REROLL_REWARDS`, `BAN_REWARDS`, `CLAIM_CATCHUP_OPTION`, `CLAIM_CACHE`, `LEAVE_DIVE`, `SET_AWAY`,
`RESUME_CRUSADE` are self-service. Ending a crusade (`END_DIVE`, host-only) closes the session;
any seated diver can reopen it where it stopped (`RESUME_CRUSADE`, self-service) or continue it in a
new session; an achieved crusade stays complete until endless mode. Saved dives are outside the engine union: `save-dive` may be sent by any seated
diver, `unsave-dive` is host-only; the Steam lobby link is likewise outside the union and
host-only (`set-steam`, blank clears).
`FAIL_PACT` is sent by the target diver or the host (server refuses everyone else; the debrief lets the host mark any diver's stats pact);
`BEGIN_REDEMPTION` and `SUBMIT_REDEMPTION` follow the same target-or-host rule (a diver without a device runs Redemption on the host's screen). The reducer replays the submitted transcript, so the server verifies a run with no extra code, and the logged copy carries `transcript: null`;
`FAIL_MISFORTUNE` is host-only, since the directive binds the whole squad.
`TRANSFER_HOST` has one server-authorized exception: a present seated diver may send it for
themselves when the current host is `away` or has no live socket (`isOnline` against the peer
directory). On that claim the server ignores any target id and coerces it to the sender, runs the
check inside the room lock so a reconnecting host or a racing claimant settles deterministically,
refuses kicked/non-seated/away requesters and host-online claims (`not-in-room` / `not-host`), and
records `griffdive_host_transfers_total{reason="take_host"}`. A host whose socket is live but idle
counts as present, so this is not an AFK takeover. A
host's last socket closing starts a process-local `HOST_RECONNECT_GRACE_MS` (90s): the host seat
stays put through a refresh or brief network loss, and a `hello` with the same stored playerId
cancels the pending timer. At the end of that window, `SET_AWAY` marks the host away and the
earliest connected diver gets `TRANSFER_HOST`; if nobody is online, the room hibernates in storage
with a TTL and the first diver back takes host once the seat is away. Other divers still use the
ordinary `AWAY_GRACE_MS` (30s). An extra live tab prevents either timer from starting. These timers
are not stored: during a server restart,
`peers.draining` keeps the room record unchanged; the next `hello` re-arms the absent host with a
fresh `HOST_RECONNECT_GRACE_MS` (90s) and any other absent divers with `AWAY_GRACE_MS` (30s), so a
returning guest does not take the crown before the host's grace ends. A diver whose last connection
stays down past their grace is marked away (`SET_AWAY`, issued by the server; also re-checked on
every `hello` so divers dropped across a server restart are caught) — see Mid-crusade joining.
Reconnect = re-`hello` with stored playerId → server replays snapshot.

Automatic offline migrations record the demoted host in `StoredRoom.hostReclaims`
(`{ playerId, at }` entries alongside saved/steam/bans; sanitized on load, bounded to
`SQUAD_SIZE_MAX` seats and a 60-minute `HOST_RECLAIM_WINDOW_MS`). A `hello` carrying that stored
playerId while their seat is still seated restores host through `TRANSFER_HOST` — even if the
replacement is still online — and clears the claims. The claim survives a server restart. Explicit
`TRANSFER_HOST`, any other action that reassigns host (host leave/step-away), a kick/leave of a
claimed diver, or expiry clears it; unrelated joiners and fresh cache-reclaim ids never match. A
second automatic migration appends its former host instead of overwriting the first (`A → B → C`
leaves both A and B eligible); whichever returns first reclaims host and clears the list. A host
with another live socket never migrates in the first place (`processClose` checks remaining sockets).
`KICK_DIVER` (host, any phase, lobby included) removes a diver who left or is blocking the
squad: their pending pact lock or reward pick stops gating progress, their personal inventory
leaves with them, and the host can never be kicked. It always bars the removed seat id for the
rest of the dive, so the invite link cannot reseat that browser (including through `knownIds` as a
cache reclaim). The host confirms the kick and may opt into **Also block this diver's network**;
`blockNetwork` defaults to false/omitted. Only when true does the room record also keep the removed
seat's **keyed fingerprint of the client address** (`StoredRoom.bans`), refusing anonymous fresh
joins from that network with `kicked`. A normal kick stores no fingerprint in the ban, so a fresh
household/LAN joiner can take a seat. Known seats are exempt either way: a squadmate behind the
same address keeps reconnecting to their own seat. Fingerprints are HMACs under a per-room salt
(`StoredRoom.ipSalt`), never raw addresses, never sent to clients or metrics, and not comparable
across rooms; the raw address stays transient for rate limiting. The bar list is bounded at
`MAX_ROOM_BANS` (100). A different network (VPN, mobile data) is out of reach — this is host
moderation, not an account ban.

### First visit — host gate vs. join briefing

A browser with no stored seat in a room is held before its first `hello` (`awaitingJoin` in
`useGameSocket`) when it has no saved name **or** has never read the join briefing
(`griffdive:join-briefing:v1`, `useJoinBriefing`). While held, the dive page reads the room once
through `GET /api/rooms/:code` to tell the two first visits apart — the same test `joinDiver` uses
to crown a host:

- **Empty room** → the host's own fresh dive. The host connects straight away with no intermediate
  gate; the founding diver's first seat opens the host tutorial
  (`BriefingHost`, a full page).
- **Room with a squad** → a join by link. `BriefingJoin` renders as a full page from the pre-join
  snapshot (re-read every 10s so its roster stays live; `seatingBlocked` disables the join and says
  why). Confirming stores the name, marks the briefing and the one-shot Warbonds prompt seen, and
  opens the socket. Squadmates never get the host tutorial unasked — not even when hostship later
  migrates to them — and their Tutorial control opens the briefing as the **Field manual** dialog.

A browser that read the briefing and has a name joins the next invite with no gate at all.

### Matchmaking — none (deliberate)

Griffdive has **no open-dive lobby and no public matchmaking**. It is built for an already-engaged
squad (voice over Discord, friends), so rooms are joined only by invite link or room code — the
`/lobby` page, `openToLobby` flag, `TOGGLE_OPEN` action, `LobbyEntry`, `lobby` broadcast and
`GET /api/lobby` were all removed. The `lobby` **phase** is unrelated: it is simply a room that has
been created but has not yet launched its crusade (`createLobbyState`), and it remains.

### Saved dives

A **saved dive** is a server-side pin on the shared room record — `StoredRoom.saved`
(`DiveSaveInfo { name, savedAt, savedBy }` in `shared/types/messages.ts`). It is a hybrid of the
local-save and live-room models: the local recent-rooms index is the cache, the pinned room is the
durable copy. It is **not** per-diver state and never enters `DiveState`, the save schema or the
reducer.

- **Any seated diver saves, only the host removes** (`save-dive` / `unsave-dive` client messages,
  handled in `server/utils/room-sync.ts`, not the engine union). Saving pins the one authoritative
  room; unsaving returns it to the ordinary idle TTL.
- **TTL exemption.** `loadRoom` and `sweepRooms` skip the `ROOM_TTL_MS` prune while `saved` is set,
  so a squad can pause for as long as it likes. The pinned set is capped at `MAX_SAVED_DIVES`
  (500): saving past the cap unpins the oldest other save, which then ages out normally. The cap —
  not the save itself — bounds storage cost (a save is just the room's JSON, ~tens of KB).
- **Resume is the existing rejoin path.** Reopen `/dive/:code` (the code/link is the anchor, so a
  cleared `localStorage` loses only the convenience list, not the dive). Known `playerId`s
  reattach; a fresh or identity-less joiner seats as a mid-crusade joiner and chooses between a
  parked **legacy cache** and their **Field Promotion** at the Field Promotion gate (see Mid-crusade joining) — "pick up
  previous equipment or roll".
- **The home list is a cache, not an index of live rooms.** `griffdive:rooms:v2` keeps the 12 most
  recent rooms for 30 days (`MAX_RECENT_ROOMS`, `RECENT_ROOM_MAX_AGE_MS` in `useRecentRooms`). The
  card's live/idle label comes from the REST `online` list — a room record outlives its squad by up
  to 30 days. Achieved crusades and empty lobbies are dropped from the list (nothing to open), while
  ended sessions stay listed so the squad can reopen them; the personal session mirror can still
  host any crusade as a new session.
- **Durability is the storage driver's.** Saved dives live in the same `useStorage('rooms')`
  namespace, which Nitro's `fs-lite` driver writes to `./.data/rooms` (`nuxt.config.ts`) — the
  `griffdive_data` Fly volume in production — so saves and live rooms survive deploys. Tests use a
  fake in-memory KV. The same single-machine constraint as live rooms applies (see Deployment);
  Redis remains the swap for horizontal scale.

**Forgetting a dive** is browser-local: a live or idle room card, and the removed diver's screen,
drop both the recent-room entry and this browser's session save after a confirmation
(`useForgetDive`, `DiveForgetDialog`). The room, its pin, its bans and the stored seat id are left
alone, so rejoining by code still works where it did before. An unreachable card's Forget drops only
the recent-room entry.

### Personal session saves

A crusade can take hours, and the exact same friend group will rarely all be back online at once —
so saves must be per person, per session, not just per room. Every seated diver's browser keeps a
personal **session save**: a `SaveDoc` mirror of the room plus `roomCode` and `ownerId` (`SessionSave`
in `shared/types/save.ts`), written to `localStorage` (`griffdive:sessions:v2`) on each synced
snapshot by `useSessionSaves`/`useGameSocket` (debounced, capped at the 20 most recent; the last
*seated* snapshot is flushed the moment the seat disappears — a kick — and on unmount). It is
convenience state, never engine state — the room stays authoritative, and the mirror outlives the
server record. **Leaving never loses the crusade:** Leave marks the diver away (`SET_AWAY`) — their
seat, kit, purse and tokens stay in the room, the squad stops waiting on them, and RESUME on the
Bridge puts them back exactly where they were. A room is never reset (see Mid-crusade joining), so
RESUME is the way back to the same squad's room and **HOST** on a session save is the way to carry
the crusade on with someone else.

Any save — a session mirror or a local solo `SaveDoc` — can seed a **new session**: `POST /api/rooms`
accepts an optional `{ save, name }` body, runs `normalizeSaveDoc` (so alpha and unreadable saves are refused), then
the pure `forkCrusade(state, ownerId, name)` in `shared/engine/room.ts`. The rules:

- **The continuing diver keeps their seat as host**, exactly where the crusade stopped — same
  difficulty, mission, phase (an ended crusade resumes from its recorded `resumePhase`), front/strain,
  wheel, rerolls, Major Order, personal inventory, credits and reward tokens. The fork sanitizes the carried purse/tokens (credits clamped to
  `CREDIT_SANITIZE_CAP`, tokens to `REWARD_TOKEN_CAP`) like every other client-supplied field. The
  client pre-stores the returned `selfId` as the new room's seat before navigating, so the first
  `hello` reattaches that seat.
- **Every other diver leaves the squad and their earned gear parks as an ordinary legacy cache**
  (a diver who earned nothing parks nothing) — a new joiner claims a fallen diver's kit instead of
  their Field Promotion (or joins at the start difficulty with the variant's kit). Caches remain
  `{ name, itemIds }` earned gear only: leaving divers' purses and reward tokens are **not** part of
  a cache and drop with their seat, so a returning diver who reclaims a cache starts empty. The
  continuing diver does not inherit them either. **Follow-up:** making fallen divers' purses/tokens
  claimable with their kits would extend `LegacyCache` and define claim semantics for another joiner;
  left out here deliberately. **Only the latest
  session's departures park:** caches the save inherited from an earlier session are dropped, so
  forks never pile up stale kits.
- **Returning divers are recognized by the seats their browser remembers.** Caches keep the
  departed diver's id from the source room. A browser with no seat stored for the new room sends
  every `griffdive:seat:*` id it holds as `hello.knownIds` (≤20); the server reuses the first one
  that matches a cache key, so `joinDiver` reclaims that diver's own kit. A cleared browser, or one
  whose kit was already claimed, simply joins fresh. No accounts or lineage tracking are involved.
- **A fork is a copy, never a move**: the original room, its pin and its invite link are untouched.
  New joiners seat through the existing mid-crusade path (see Mid-crusade joining).
- **Refusals and sanitizing**: an achieved crusade is refused; an ended crusade continues from its
  recorded `resumePhase` (or a safe derived phase for older saves) — ending a session never closes
  the crusade; an unstarted lobby continues as a fresh lobby; a malformed snapshot (no wheel where a
  decision needs one, no front past the spin, bad settings) is refused; the client-supplied seed is
  sanitized (divers defaulted, difficulty and array bounds clamped) before storage.
- **No forfeit deadlock**: a forked host stranded at `forfeit` with nothing to choose — nothing
  earned beyond the starting kit, the missing kits parked as caches the offer never draws from —
  resolves the failure (one item stripped from a cache when one exists) and restarts the operation.
  A host who had already chosen has that item removed instead.

Entry points: the Bridge Service record (**HOST** on any save, **NEW SESSION** on a live card that has
a mirror) and the dive header's **New session** control for any seated diver (room mode, never in
lobby or on an achieved crusade), with a confirm dialog. Ending a crusade is ending the session: the
dive's complete overlay offers **Continue crusade** to reopen the ended state where it stopped
(`RESUME_CRUSADE`, any seated diver), and ended rooms remain on the Bridge record instead of being
dropped. The server-side pin (Saved dives) still exists and remains
the resume-the-same-room anchor; session saves are what make the crusade portable between squads.

### Feedback inbox

`POST /api/feedback` is the only free-text path into the server. It exists because the rest of the
app is account-free: a diver can say a mission read wrong without creating an identity, and the
operator still gets enough context to reproduce it.

- **Shape**: `{ category, message, contact?, context? }` plus a hidden `website` honeypot. `category`
  is one of `bug | idea | balance | other` (unknown values fold to `other`); `message` is 3–2000
  characters; `contact` is an optional 200-character reply-to. `context` is allowlisted server-side
  — engine build, one of `/`, `/dive`, `/codex`, `/kit`, `/privacy`, an integer difficulty and a
  `DIVE_PHASES` value. Raw paths, query strings and anything else are dropped, so a room code cannot
  arrive through the context by accident.
- **Privacy**: the note never includes an IP, diver name or room code; the IP is used only by the
  in-memory limiter and never stored, logged or labelled. Metrics count the category and refusal
  reason only (`griffdive_feedback_total`, `griffdive_feedback_rejected_total`) — never text.
- **Storage**: one JSON array in `useStorage('feedback')` (`fs-lite` at `./.data/feedback/inbox`, the
  same Fly volume as rooms), capped at the 500 newest notes and pruned past 180 days
  (`FEEDBACK_INBOX_CAP`, `FEEDBACK_RETENTION_MS`). Writes are serialized in-process
  (`saveFeedback`), because the inbox is read-modify-write on one key — the room lock in
  `room-sync.ts` solves the same interleaving problem per room.
- **Receipt**: the response is a 10-character reference (`FeedbackReceipt.id`) shown to the diver.
  With no accounts it is the only handle that can locate a note for deletion, so the sheet keeps it
  on screen until reopened.
- **Honeypot**: a filled `website` returns a plausible reference and stores nothing, so a script has
  no signal to tune against.
- **Public board**: the self-hosted Fider instance is a *separate* service (`deploy/fider/`), linked
  only through `NUXT_PUBLIC_FEEDBACK_BOARD_URL`. Notes are never relayed to it — promotion to a
  public thread is a manual operator action.

### Steam lobby codes

Helldivers squads in Discord organise around in-game **Steam lobbies**: the host opens a lobby and
shares a `steam://joinlobby/553850/<lobbyId>[/<steamId>]` deep link so everyone jumps straight in.
Griffdive relays that link — the host pastes it, every seated diver clicks it — as
**host-owned room metadata**, exactly like a saved dive: `StoredRoom.steam`
(`SteamLobbyInfo { link, setAt, setBy }` in `shared/types/messages.ts`). It never enters
`DiveState`, the save schema or the reducer, so a cosmetic URL never touches the pure engine.

- **Only the host sets it** (`set-steam` client message, handled in `server/utils/room-sync.ts`,
  outside the engine union); a blank link clears it. Any seated diver can click it.
- **Validation is shared and pure:** `normalizeSteamLobbyLink` in `shared/utils/steam-lobby.ts`
  scans the pasted text for the Helldivers 2 pattern (app id `553850`) and returns the normalized
  link or `null`, so surrounding chat paste never fails and another game's link never lands. The
  server re-validates; a non-link is refused (`bad-action`) before it reaches storage.
- **Presentation:** the host edits the link in `SteamLobbyBar` (desktop dive dock, and the Hellpod
  Bays on any screen), or in the `SteamLobbyBox` dialog on a phone dive. Squadmates get
  **Join Game** on the squad dock and in the Hellpod Bays header. The Steam mark
  comes from Simple Icons (CC0).
- **Undecorated by the engine:** no TTL weight, no reroll economy, no game-rule bearing. It rides
  `welcome`/`state` snapshots like `saved`.
