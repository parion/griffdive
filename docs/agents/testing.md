# Testing strategy

> Part of the Griffdive docs set. Index: [`AGENTS.md`](../AGENTS.md).

- **Engine unit tests** (Vitest, colocated `*.spec.ts`): reducer transitions, reward math at every
  score boundary (0, 2, 4, 6, 9), pact validity vs each misfortune, failed pacts and directives,
  reroll rules, forfeit paths,
  mid-crusade catch-up (promotion sizing/rolls, the frozen offer, cache claims and gating,
  departure parking, seating window). Catch-up spans sessions, so `room.spec.ts` also runs the
  whole join → claim → fork → join → claim lifecycle and checks **invariants after every step**
  (kits are sets; caches are non-empty earned gear) — single-step tests with toy caches once
  hid caches that stacked the starting kit.
- **Golden tests:** seeded runs (`mulberry32`) recorded as JSON snapshots — spin results, reward
  option sets, full crusade replays. Goldens live in `shared/engine/__goldens__/`; regenerate with
  `GRIFFDIVE_UPDATE_GOLDENS=1 pnpm test`. From beta on, a reducer change that breaks goldens must
  bump the engine version + write a save migration (see Save model), or revert; before the beta
  clean slate they were regenerated, and the alpha migration chain was dropped with its tests.
- **Server tests** (Vitest, fake KV + fake peers in `server/utils/room-sync.spec.ts`): room
  join/spin/pick flows, host authority + coercion, host migration, reattachment, room-full,
  TTL pruning, metrics gauges/counters and session length (`metrics.spec.ts`). The feedback inbox
  (`feedback.spec.ts`) is tested at its seams: message/category normalization, control-character
  and length caps, the context allowlist (unknown paths and phases are dropped), honeypot
  detection, reference formatting, retention/cap pruning and serialized concurrent writes. The
  staging password check (`staging-auth.spec.ts`) covers right, wrong, missing and unset credentials.
  (`@nuxt/test-utils` +
  Playwright browser flows land in Phase 3+.)
- **Access gate tests:** `shared/kit-access.spec.ts` pins the `/kit` sheet's dev/staging allowance
  and its production 404 (Fly `FLY_APP_NAME` suffix and host matching).
- **Debug console:** `shared/engine/debug.spec.ts` jumps from every scene to every scene at every
  difficulty with a full squad, so a new phase or rule that breaks a scenario fails there.
  `shared/debug-access.spec.ts` pins the gate (off in production even with the flag set),
  `room-sync.spec.ts` the host-only check, and `e2e/debug-console.spec.ts` drives the panel. The e2e
  server sets `NUXT_PUBLIC_DEBUG_UI=1`; other specs may use `window.griffdiveDebug` to reach a state.
- **Client util tests** (Vitest, `app/utils/*.spec.ts`): the brand mark ↔ `icon.svg` invariant
  (`brandMark.spec.ts`), the changelog's release boundaries, deployment phases (waiting vs
  deploying vs live) and conventional-commit grouping (`changelog.spec.ts`), and the socket
  liveness controller (`socketLiveness.spec.ts`: stale `OPEN` resume reconnects after the short
  pong grace, a healthy `pong` does not churn, stuck `CONNECTING` replacement, hidden/join-gated/
  disposed suppression).
- **E2E (Playwright, `e2e/*.spec.ts` via `@playwright/test`):** `playwright.config.ts` boots the
  production build (`pnpm build` + Nitro server, port 3173, WebSocket included). Specs: solo dive
  flow (spin → pacts → report → rewards → advance), two-browser room sync (late joiner, host
  authority, pact lock-in; a squad that all leaves finds its room waiting and RESUME reseats
  everyone; the squad never waits on a diver who left), Armory (Codex component) in the dive sidebar (opens beside the dive without dropping the session), sidebar panels (desktop rail, phone bottom dock),
  accessibility foundation (`a11y.spec.ts`: skip link, dialog focus trap/Escape/focus restore,
  star-rating keyboard navigation), phone host moderation
  (`phone.spec.ts`: a squadmate's hangar bay opens host actions; after launch the 390px Squad button
  opens the squad dialog with inline host actions), phone reward draft
   (`phone-rewards.spec.ts`: a non-host phone diver banks their own pick), phone layout
  (`phone-layout.spec.ts`: no sideways overflow at 360px with a multi-front live Major Order, the
  hangar's four bays in one row with the live order as the default plan and the launch in reach, the
  live spin CTA, every debrief target at least 44px), the phone action bar
  (`phone-action-bar.spec.ts`: a tap on Launch crusade only nudges and a held press launches; the bar is pinned to the bottom edge with a live primary action on every
  dive screen from the wheel to loot (the standalone hangar pins its own launch CTA), plus confirm-failure and the surrender bar), tablet layout (`tablet-layout.spec.ts`: at
  1024×768 every phase fits the centre stage without the page scrolling vertically, and the drawn
   directive's Take it is in view; at
  768×1024 the phone shell widens to the tablet), portrait monitors (`portrait-layout.spec.ts`: at
  1440×2560, 1080×1920 and a scaled 864×1450 the wheel stacks over the call, the tools and Kit dock
  under a full-width stage, no beat scrolls, the debrief tubes still take an aimed press and the
  forward button holds its place), the join briefing (`join-briefing.spec.ts`: a
  named host skips every gate and gets the tutorial, a squadmate reads the briefing — name focused on
  load, five mission boxes with the first open and a box switching its panel and preview, Join
  disabled until named, Enter filing the name into Class E and unfolding the grouped starting gear,
  a second Enter joining, a saved name filing itself — lands with no tutorial or Warbonds panel, and replays it as the
  Field manual; the spec uses one room because creation is rate-limited per IP),
  custom tier lists (`tier-lists.spec.ts`: the ship nav opens the Tier Maker, which moves an item by mouse drag, keyboard (D undoes) and the inspector, then saves and reloads the list; armor passives and boosters close out every row; the names and tile-size toggles apply and persist; a 390px touch phone taps an item into the bottom-bar inspector with no sideways overflow; a JSON file imports a list and flags the items it leaves out as New; Ctrl-click gathers two items that one drag, the group inspector and D move together; a Tier Maker opened from a lobby offers Back to lobby, closes its tab and the lobby picks the list; the standalone `tiers.localhost` host serves the maker at `/` and Play it in Griffdive lands the list saved on the main site; a share
  link imports a list, Host a crusade with this list opens a lobby already on it, the squadmate reads the whole list and its Vs default tab before launch and
  sees it follow the host's switches, and the launched Armory reads the squad's list), the SEAF launch
  reveal (`kit-reveal.spec.ts`: the setup kit's "?" boxes, a solo and an online launch dealing the
  pack in a modal over the wheel that stays until dismissed, a late joiner's own deal, no replay on reload), personal session saves
  (`session-saves.spec.ts`: a seated diver forks the live room into a new session, a solo save hosts
  an online session from the home record), the Field Promotion gate (`field-promotion.spec.ts`: a
  forked session seeded through `POST /api/rooms` — a forked-out diver reclaims their own kit, a
  new joiner claims a fallen diver's kit, the next takes promotion picks; a many-item cache pins
  Claim kit to the top of its row with a single-row best-per-category preview, `+X` overlays,
  armor square and booster-silhouette frame (plus faded silhouettes when missing) on desktop and phone;
  claiming a promotion pick keeps the dialog scroll position while re-dealing the offer), the Bridge home
  (`bridge.spec.ts`: the odds console's four fixed dice land all C at difficulty 3 with no skulls
  and climb to A/S/S/S+ — Liberty's Cross — at difficulty 10 with every skull; the closing
  Suit up link returns focus to the drop console; a saved run replaces the hero's wheel with the
  service record; a three-front Major Order docks in the header at 1024px and pins to the bottom
  at 360px without overflow). Solo drop asks for no name, so specs file one on the host tutorial
  with the `fileCallsign` helper (`e2e/helpers.ts`);
  Extracted opens the debrief, which `settleDebrief` clears (honors winner named, host rolls the loot)
  before a spec reads the draft, `bankFirst` banks a diver's first card, and `swearFirst` swears the
  first pact by its name (never click a pact card's centre: a glossary word can sit there, and it opens
  its definition instead) (`e2e/climb.spec.ts` covers
  Held by default, a Broke that costs the draft an option and can be taken back, and Back;
  `e2e/loot-stage.spec.ts` covers the forward button staying in view for a squad of four at 1280×720
  and on a phone, the squad's loot sitting under your own, and, with motion on, the honors reel visibly spinning for host and squadmate;
  `e2e/warbonds.spec.ts` covers whole normal warbond toggles, special-row expansion to per-item
  toggles for Superstore / Super Citizen, and persistence across a fresh dive);
  the Armor Pack, solo-dive, sidebar and achievement specs cover the shut counter across every
  dive phase (`expectShopShut`: the grille, the reason where the button goes, nothing to press; the loot → bank → Brasch's
  Bargains → next mission path, and the closed run's sign), plus pick-then-buy, pinning, the sheet's bounds, Armor Pack escalation/reveal bounds
  and the compact recap.
  The stratagem arcade is played for real: `e2e/arcade.ts` reads `data-code` off the board and
  types each arrow at a human pace (the replay refuses a machine-fast median gap).
  `drill.spec.ts` clears a round, keeps a personal best across a reload, restarts a code on a wrong
  arrow, checks sound stays silent until switched on, and drives the touch d-pad on a phone; `redemption.spec.ts` pins Martyrdom onto a solo save
  (the wheel is random), closes and reopens the cabinet, clears round 3 and sees the next target climb
  to 4; a second test lets the timer run out and goes again. The engine side —
  round derivation, split-invariant timing, expiry at the edge, replay refusals and the
  `hero-rounds` golden — lives in `shared/engine/hero.spec.ts` and `redemption.spec.ts`, and the
  target-or-host rule in `room-sync.spec.ts`.
  Room creation is
  rate-limited per address (10/min in production) and the whole suite shares one address, as are WebSocket joins (20/min), so the e2e server runs with `ROOM_CREATE_LIMIT=200` and
  `ROOM_JOIN_LIMIT=400` (`playwright.config.ts`) — a capped join looks like a page stuck on
  "Loading dive…", since the client doesn't surface `rate-limited` — still prefer reusing a
  room inside a spec over creating another. The e2e server also sets `GRIFFDIVE_DISABLE_MO_API=1`:
  a live order would become the default front plan and drop the strain call, so specs that need an
  order mock `/api/war/major-order` per page, PWA affordances
  (manifest content type + icons served, SW reachable, shell head links), the `/kit` production
  gate (`kit-access.spec.ts`: the design sheet answers 404 outside staging), and the feedback sheet
  (`feedback.spec.ts`: the Bridge footer files a note with no account and returns a 10-character
  reference, the board link is a click-through, Escape restores focus and keeps the draft).
  Chromium only;
  `pnpm exec playwright install chromium` after a fresh clone.
