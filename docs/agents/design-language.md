# Design north star

> Part of the Griffdive docs set. Index: [`AGENTS.md`](../AGENTS.md).

Griffdive fuses three systems. Each contributes a specific, researched lesson:

| Inspiration | What we take |
| --- | --- |
| **Penitent Crusade** (helldivers2challenges.com) | The campaign ladder: start at difficulty 3 with surplus gear, climb one difficulty per completed operation, reach difficulty 10. Stars → reward option count. Failure = repeat difficulty + forfeit an item. |
| **Wheel of Misfortune** (community challenge) | The ritual: spin a challenge wheel + an enemy-front wheel before every mission. Overrule/reroll results already completed on that front. Extraction required for a win. |
| **Hades Pact of Punishment** | Chosen-risk economy: hand-picked ranked conditions ("heat") gate rarer bounties. Conditions must tax *different* player strengths so no pick is strictly dominant. |

Design principles — every gameplay decision must honor these:

1. **Risk is chosen, never forced.** A zero/low-risk dive is always available (Penitent Crusade
   baseline). Wheel randomness draws the whole catalogue every mission; difficulty scales each
   condition's risk, and rerolls exist.
2. **Risk is legible.** Before committing, the UI shows the tier odds the current risk buys as one
   d100 line: zone widths, percentage-point movement, and the face each option rolled. Skulls are
   costs. There is no numeric Valor total to decode.
3. **Reward scales with stakes.** Each reward option rolls its own tier on that line; altitude and
   chosen risk move the whole line, and Brasch's Bargains stocks higher tiers at altitude.
4. **Guarantee rarity class, never specific items** (Balatro skip tags). Players buy a *chance* at
   better gear, not a shopping list — with one deliberate exception: **Brasch's Bargains**, whose
   shelf sells one named item per mission for credits (operation base tier up to one above), and
   whose **Armor Pack** sells a blind pull of unowned passives (three cards, one B+ guaranteed, one
   S roll) as repeatable side stock at a rising price.
5. **Misfortunes reshape decisions, not stats** (Deep Rock Galactic's mutator design). A misfortune
   should change loadout strategy, route, or behavior — not just make numbers bigger.
6. **Team risk is shared; personal risk is personal** (Slay the Spire 2 co-op model). The whole squad
   carries the misfortune; each diver carries their own pacts and drafts their own rewards.
7. **Failure is a setback, not a wipe.** Repeat the difficulty, every diver forfeits one earned item
   from a dealt offer (tier-capped by the Valor they took on), keep climbing.

### Copy and voice

The terminal look is the theme; the words are plain. A player should understand every line the
first time they read it, mid-session, on a phone. Playtest feedback flagged invented ceremony
("sworn", "front locked", "live-synced", "Form 5-E") as confusing and fake-sounding, so:

- **Say what happens, in the player's words.** Helldivers 2 vocabulary (stratagem, extract,
  reinforce, Major Order, front, op) is welcome; invented bureaucracy is not. Prefer "Front" to
  "Front locked", "Up to 4 players" to "live-synced". Pacts keep their one ritual verb: they are
  **sworn** ("Swear your pacts", "Swear 1 pact", the SWORN stamp).
- **One name per thing on screen.** Player-facing terms: **Directive** (the wheel's squad rule),
  **Pacts** (sworn), **Strain**, **Front**, **Loot odds** (the
  odds bar; `Valor`/`ValorRoll` stay code and rules-doc terms only), **Armory** (the full item
  catalog; `codex` stays the component, route and metrics name), **Kit**, **Warbonds**, **Brasch's
  Bargains**. Risk is shown as skulls and called risk.
- **Earn every label.** Skip eyebrows and kickers that restate the heading or only add flavour; never
  show the same fact twice (a tier-grouped list doesn't badge each card with its tier).
- **Controls do what they say.** A "hold to" control requires a hold (see `AppHoldButton`).

### Less is more — the game-styled direction

Owner's direction (2026-12-22) for new and reworked screens. The Redemption cabinet is the first;
screens not reworked yet keep the Lit pass below. Where the two disagree, this wins.

- **Assume a Helldiver.** Don't explain what the game already taught (stratagem inputs, what a wrong
  arrow does). Keep the one line that states the goal ("Clear round 3 to earn your reinforce").
- **Straight into the action.** A button does the thing. No briefing or confirmation screen between
  the tap and the play.
- **One surface.** No dialog > panel > bordered box. Separate with space, size and colour; a box has
  to earn its border.
- **Show only what changes the next move.** During play that is the state being acted on, nothing
  about bookkeeping. An end state is a verdict and one button.
- **Sizes belong to the layout, never the content.** A slot is the same size whatever fills it, and
  missing art gets real art in the same frame, not a text stand-in.
- **Feedback you feel.** Big type, hard cuts, colour and shake over captions, always with a
  reduced-motion equivalent.
- **Few, whole strings.** Text is going to an i18n module: write complete sentences with
  interpolated values, never fragments joined around markup.

### Destroyer Terminal design language — the Lit pass

The whole UI speaks one terminal language. The redesign source is the **Griffdive Lit Pass** board
set; extracted references are git-ignored and presentation-only. Nothing here touches the engine.

- **Tokens** live in `app/assets/css/main.css`: surfaces `--ground/--rail/--panel/--raised`
  (`#0B0C09`/`#0E100B`/`#13150F`/`#1A1D15`), lines `--line-1…5`, inks
  `--text/--khaki/--muted/--dim/--on-gold`, signals `--gold/--red/--orange/--teal/--purple`,
  tiers `--tier-*`, plus the `--font-body` (Chakra Petch) / `--font-display` (Archivo 125%)
  pair, the ease/duration tokens, a 4px spacing scale (`--sp-1…8`) and **fluid** layout/type
  tokens (`--pad-page/--pad-panel/--gap-panel/--gap-grid`, `--fs-cap/sm/body/h1/display`) built on
  `clamp()`. Prefer the tokens and container queries (`@container`) over viewport `@media`.
- **Utilities**: type `.disp/.lbl/.cap/.sub/.vl/.odl`; shape `.cut/.cut-sm/.chev/.ticks/.hazard/
  .hatch/.scan/.grid-bg/.hex/.tag-shape`; panels `.panel/.sec/.sec-h/.dash`; controls `.btn/
  .ghost/.icon-btn/.chip/.nb`; data atoms `.tb/.tier-badge/.pips/.chit/.chits/.lamp/.stp/.chan`.
- **Rule keywords**: a condition's rule (`ConditionRule`) underlines its glossary words with a
  dotted rule; the definition never occupies layout. Hover (mouse), focus or tap opens a portaled
  panel (`ConditionKeyword`, a Reka `Popover` anchored to the word — gold left edge, term over
  definition) and the gesture is swallowed so a word inside a selectable card never selects it.
  Outside tap or Esc closes it. Never add an always-visible definition list: newcomers pull the
  help, veterans never see it (the Hades boon-screen lesson). A rule's parenthetical detail is an
  **aside** (`RulePart.aside`): smaller, `--dim` and italic, so the headline reads first. Rules
  use brackets for extra detail, never an em dash.
- **Loot stage**: everything after the field happens in one frame (`DiveStage`: title, content, foot)
  that never changes size, so the button stays in one place from **Debrief** to **Bank one** to
  **Banked** to the next mission: centred, at the bottom. The frame takes its height from the stage it
  sits in (`100cqh`; `DiveFrame`'s stage is a size container), never from the viewport, because the
  Steam bar and banners eat into it; the foot is sticky, so content that still runs long scrolls
  under the button and never pushes it away. Sizes belong to the layout, never to the diver count or
  the length of a name: count slots, cards and the CTA have fixed boxes and copy fits inside them. No
  sentence explains a control, nothing is stated twice, and an end state is a verdict and one button.
  Never name a local class `.row` or `.rule` (`main.css` owns both), and never style a bare `.phone`
  in a scoped block whose child also takes a `phone` class: the rule lands on the child's root.
- **Banners**: every standing message — an error, a removal, a blocked join, a locked shop, a
  server restart — is one `AppBanner` (`app/components/app/AppBanner.vue`), never a hand-rolled
  strip. One shape: a square tone glyph (`i` teal **info**, `!` orange **warn**, `×` red **error**,
  padlock khaki dashed **locked**), a 3px tone edge, a faint tone wash, then the copy (an optional
  bold `title` in the tone colour leads it) and optional `#actions` (`.btn.tiny.ghost`). It lays
  out by its own container, not the viewport: under 420px the actions drop beneath the copy.
  `floating` pins it to the top of the viewport (safe-area aware, over any layout) for app-level
  state such as the restart notice; `live` breathes the glyph for an ongoing process. Toasts
  (`AppToastStack`) are the transient twin — same edge language, gone on their own; use a banner
  when the message stands until the state changes. `/kit` (05b) shows every tone, the narrow
  layout, the floating banner and the toasts.
- **Motion**: ambient loops are CSS classes (`.pulse/.rise/.stamp/.slam/.glow/.blinkc/.glitch/…`);
  one-shot reveals use `motion-v` presets in `app/utils/motion.ts` (`riseIn/slamIn`, `SPRING_SNAP`,
  `SPRING_POP`). Animation is presentation, never rules; every effect honors
  `prefers-reduced-motion`. **Forward actions sweep:** actionable controls that move the squad on
  carry `.cta-sweep` only while live (disabled controls never sweep). The wheel, the odds strip and
  the loot pins keep their state in the engine; motion only reveals it.
- **The boot frame**: `app/spa-loading-template.html` is the pre-app splash for the SSR-off shell.
  It is self-contained on purpose — inline CSS, the vendored Archivo face and the brand-mark paths —
  so the first paint needs no app CSS or JS. `AppBootScreen.vue` is its in-app twin for every
  screen-level wait (the dive page's missing-state and awaiting-state fallbacks, including the
  host's first "You hold the wheel." frame), so the app has one loading language rather than plain
  text panels. A live wheel dial (rotating tick ring, gold arc, radar sweep) frames the griffin
  above the wordmark and the `CLIMB 3 → 10 · FREEDOM IS EARNED` rule; the chrome reads
  `SES GRIFFDIVE · DESTROYER TERMINAL`, and the boot rail signs off `Protocol 1017`. A CRT static
  layer is an inline SVG-noise tile (no image request) that sits over the whole frame. Both twins
  mirror the terminal palette, honor reduced motion, and expose one status line to assistive tech.
- **Share cards**: link previews carry the Bridge hero as a still — hazard rails, the kicker, the
  `FREEDOM / IS / EARNED.` stack with its tier rules, a 3 → 10 tier ladder, and the griffin in a
  wheel dial over the wordmark. `scripts/og-image.mjs` (`pnpm og:image`) renders it from
  `BRAND_MARK` to `public/og-image.png` (1200×630, the `og:image`/`twitter:image` in
  `nuxt.config.ts`, absolute on `https://griffdive.com`) and `branding/github-social-preview.png`
  (1280×640, uploaded by hand in the repo settings). The SPA is SSR-off, so every route shares the
  one card; re-run the script when the mark, the creed or the palette changes.

#### Desktop shell — one lit stage

`app/components/dive/DiveFrame.vue` is the no-rail dive shell: a four-row grid of **header ·
stage · desktop actions · squad dock**, exactly one viewport tall on desktop. The stage is the only
scroll area and holds one lit object per beat; the old climb strip, left squad rail, right Kit/Valor
rail and bottom PhaseRail are gone. Each beat centres itself on the stage (`margin-block: auto` on
the stage inner, so a beat taller than the stage still scrolls from the top). A new beat always opens
scrolled to its top.

The desktop shell keeps each beat's primary action in the beat's own flow; only the phone shell pins
its action in `PhoneActionBar`.
Beat swaps never flash the previous screen: local UI stays mounted until the engine's phase change
unmounts it, rather than closing itself first.

**Diver names display in caps everywhere** — seats, ledgers, drafts, hosts named in copy, toasts.
State keeps the name as typed; templates pass it through `upperName()` (`app/utils/upperName.ts`),
and accessible names keep the typed case.

**Display names never split mid-word.** Card names in the display font bind `fitWord(name)`
(`app/utils/fitWord.ts`, measured Archivo advances) and cap their size at
`min(<size>, 100cqi / var(--fit-len))` inside an inline-size container, with
`overflow-wrap: normal`. A long word shrinks to fit its card; it never orphans its last letter.
Scoped classes must not reuse global utility names (`.chip`, `.sub`, `.cap`…) — scoped rules
merge with them.

- **`DiveTopBar`** carries the identity block (the in-game difficulty emblem shown as-is — never
  boxed in a hex or tinted — then the gold number, difficulty name,
  op number and mission pips, front emblem), the four **`PhaseTabs`** beats (Call · Pacts · Dive ·
  Loot, current beat filled gold, finished beats checked), the connection lamp and the session
  menu. Kit, Armory, Warbonds and Brasch's Bargains no longer live up here: they are the
  **`DiveSidebar`** rail's tools (Bargains opens the counter from its tab; see *Kit,
  Armory, Warbonds* below). Back to the Bridge lives
  in `DiveMenu`, because the global bridge header stands down on `/dive`.
- **`SquadDock`** anchors the bottom: status lamps and names for every diver (`.seat` cards —
  not the global `.chip` tag utility), open seats, Steam lobby and invite copy. In the debrief
  the host's seat reads "Host · debriefing" and nobody reads as drafting; once loot is dealt each seat
  gains a `SquadBankedTile`: the diver's initial until they bank, then the item with its tier edge. For the host the Steam control toggles a
  **Steam lobby bar** docked just above the squad bar: pin or change the `steam://joinlobby/…`
  link, copy it, jump into the lobby, or remove it — removal closes the bar. A squadmate gets a
  direct **Join Game** link to the pinned lobby instead, and no Steam control at all while the
  host hasn't pinned one. Steam lives on those two dock controls, never on an individual seat.
  The host on a phone (which has no squad bar) gets the dialog instead. The Hellpod Bays header
  carries a Steam control left of the room code. The host's reads **Steam link** and toggles that
  same bar, hung under the header (on a phone too). A squadmate's is the dock's blue **Join Game**
  link, opening the pinned lobby, and is absent until a link is pinned. On a phone both show the Steam mark alone. The bar and
  the dialog use the terminal's own surfaces, lines and `.btn`s — only the mark says Steam. `DiveMenu` holds
  tutorial/field manual, Bridge, pin/unpin, new session, leave and end. On a phone the same dock
  lives in the **Squad** dialog, and host actions render inline there (a portalled dropdown would
  land under the modal overlay). Every kick entry point opens an `AppDialog` naming the diver;
  blocking their network is an unchecked opt-in with a warning that friends on the same Wi-Fi/LAN
  may be refused. On phones, close the Squad dialog before opening this confirmation.
- **Take host** appears for a present non-host only while the current host is `away` or offline:
  a gold-accented strip at the top of `SquadDock` (and the phone Squad dialog) names the host and
  why ("HOST is offline."), with the same entry in `DiveMenu`, the lobby's standby card, the
  diving waiting gate and the loot/debrief foot. It disappears when the host is present; the old
  host keeps their seat, `Make host` stays a host-only control, and the existing host-transfer
  toast announces the crown moving.
- **`PhaseTabs`** replaced the old "whose move?" cue. The current beat is the lead; host-only
  controls are visibly absent for squadmates rather than disabled chrome. A non-host sees "Stand by"
  and the host's name on the call, but still swears their own pacts and banks their own loot.

#### Bridge — the home page (`pages/index.vue` + `components/bridge/`)

The Bridge is the game's front door: a scrolling landing page that sells the mode and gets a squad
into a dive. `index.vue` owns the data (saves, live rooms, hosting); each section is a `Bridge*`
component. Top to bottom:

- **`BridgeField`** — the page's backdrop, fixed behind every section (`.bridge` is
  `isolation: isolate` so the field and the hero haze paint above the body's ground). A tactical
  grid fainter than the dive's `.grid-bg` — 44px cells, a major line and node dot every fourth —
  drifts one major cell toward the bottom right every 12 seconds on a loop (fast enough that the
  hairlines glide; a crawl of a few px/s reads as shimmer). A mouse lights the grid around the
  cursor: a gold-lit copy of the grid shows through a soft radial window that trails the pointer
  and brightens with speed, over a warm haze. A reticle locks onto the nearest node (a 60ms glide
  between nodes) with a sector readout (`K·07`) and two hairlines along its row and column, then
  fades after a moment of stillness. Hovering a primary action (enabled `.cta-sweep` or
  `.btn.primary`) arms it: the node's row lights left to right and its column top to bottom across
  the whole field, a bright head on each leading edge, and the reticle's brackets fly out from the
  pointer to frame the button. The frame is teleported to `body` at the header's z-index so it
  shows around buttons inside opaque panels and the header. The lock holds while armed. A click drops a beacon: two rings ripple out from the point. On touch, a
  tap lights the grid and pings it briefly; scrolling never does. Performance contract: the drift
  is a WAAPI transform loop on the compositor (three synced copies: base grid, lit tile, reticle
  layer), the lit tile only shifts within one grid period so it never repaints, and the rAF loop
  runs only while the light is still settling — an idle Bridge costs no main-thread frames.
  Reduced motion: no drift, no trailing, no rings, no beam sweep or bracket flight (an armed
  reticle appears lit at once); the light and reticle still follow the pointer. The field is `aria-hidden` and ignores pointers.

- **Hero** (one viewport tall on desktop): the kicker, the crusade's creed as the headline —
  **"Freedom is earned."**, typeset as a three-line stack with `FREEDOM` and gold `EARNED.` in the
  display face and a small tracked `IS` centred between rules that run the width of the headline
  (the connector is never a display word) — a one-paragraph pitch, chevron anchor links to the
  four beats, and the
  **`BridgeDeploy`** drop console: the gold **Host a squad dive** CTA over two matching halves,
  **Join a squad** (six-cell room code + Join, over a matching line with **Paste**, which reads a
  code or invite link off the clipboard) and **Play solo** (one full-width **Solo drop**
  button, with a one-line **Solo setup** under it showing what it will launch with — difficulty,
  mode, front — whose **Change** opens the Solo setup dialog; no name field: a fresh browser files
  its callsign on the host tutorial that opens the dive, and a returning one reuses its saved
  name). Under the console, outside its box, three quiet icon buttons: **View armory**, **Set
  warbonds** (the Warbonds slide-over only) and **Import save** (stacked icon-over-label in three
  columns on phones). Beside the copy sits the hero's showcase slot, decided on mount (it stays
  empty until then, so a returning squad never sees the wheel flash):
  - **`BridgeRecord`** whenever there is anything to resume (or live rooms are still being
    checked): the service record as a gold-topped panel whose card list scrolls in place
    (`--rec-max`, about a viewport tall). Each card is a row — difficulty emblem; tags (live room
    code, saved, achieved, squad avatars), the crusade's name in caps (a solo save is named after
    its diver as they are now), difficulty, op and mission, the squad's names, how long ago it was
    last played ("Last played 3 days ago"), and a 3→10 ladder; then the actions: one **Continue**
    primary full width — resume the live room, open the slot, or spin the save into a new session —
    over the secondary and the export/delete icons. Live rooms carry a teal edge. A narrow record
    moves the actions under the card.
  - Otherwise **`BridgeWheel`**: the dive's real `WheelOfAdversity`, spinning itself to a fresh
    seed every few seconds while in view (paused off-screen or in a hidden tab; one still draw
    under reduced motion), with a caption card naming the landed directive, its rule and its
    skulls. The caption holds the previous draw until the wheel lands. The wheel is `inert` and
    `aria-hidden`; the caption carries the meaning.
- A **facts strip** (difficulty climb, directive and pact counts, squad size), all read from
  engine data.
- Four **`BridgeBeat`** sections (numbered headline + copy beside a lit visual; the beat fades in
  and tells its visual it is `lit` once it scrolls into view):
  1. **Call** — `BridgeDirectives`: every wheel directive as sigil + skulls tiles on two
     counter-running belts (paused on hover, static under reduced motion; a screen-reader
     list carries the same content).
  2. **Pacts** — `BridgePacts`: three real `ConditionCard`s fan in, then two take the SWORN
     stamp; a tally shows the sworn skulls. Phones swipe the hand.
  3. **Climb · Loot** — `BridgeOdds`, the one interactive teaching aid: a 3→10 rung radio
     (difficulty emblems, base tier), a **Skulls taken** range, the shared `ValorRoll` line from
     `tierZones`, and four example draws at fixed d100 faces wrapped in `RewardReveal` — the
     same dice land rarer tiers as the rung and skulls rise; S+ shows Liberty's Cross. On
     arrival the dial walks itself up once; any touch hands it over.
- **`BridgeMajorOrder`** — the live order lives in the ship header, not the page: the Bridge
  teleports it (client-only) into `#header-mid` in `app.vue`, centred between the brand and the
  ship nav. It is a 44px band — red edge, the order's faction emblems, a "Major Order · 4D 13H"
  kicker over the front names, and **Start campaign** — that sheds detail by its own container
  width, never the viewport: below 440px the names collapse to the lead front plus a count
  ("Terminids +2"), below 520px the CTA reads "Start", from 640px the lead planet's liberation
  shows as a labelled bar (otherwise a thin red line along the band's foot), and from 1000px the
  risk/reroll carrots join. At 860px and below it leaves the header and pins to the bottom edge
  as a fixed bar (safe-area aware); the page pads its foot to clear it. With no order the header
  shows a quiet one-line state on desktop and nothing on phones. The worst case — a three-front
  order beside a full service record — fits without overflow from 360px to 1920px.
- A closing **"Your squad is waiting."** call whose **Suit up** link returns focus to the drop
  console, then the fan-project footer.

#### Setup — Hellpod Bays (`DivePhaseLobby`)

The room's setup is the one screen that stands outside the dive shells: no `DiveTopBar`,
`SquadDock`, `PhoneTopBar` or phone action bar, since there is no crusade to report on yet. It is a
single responsive page (container queries on `.hangar`) for phone and desktop alike:

- A slim **hangar bar**: back to the Bridge, the title, the room code (tap copies the invite) and
  the session menu.
- **Four bays in one row at every width**, each a lit well with an SVG hellpod standing over
  hazard-striped doors. A seated pod shows the diver's initial in its window (gold for you, teal
  well lamp for the squad); an open bay is a dashed ghost pod. A diver who has stepped away keeps
  their bay but is marked **Away** in orange and dimmed, matching the squad dock, so a parked seat
  never reads as a present one. Every bay is a big click target:
  an open bay copies the invite, your own pod opens Warbonds, and the host's tap on a squadmate
  opens **Make host / Kick diver**. On launch the pods drop through the doors (`podDrop`).
- The host gets **`CrusadeSetup`** (shared with the Bridge's setup dialog): on wide containers the
  top row pairs *Where to fight* with *Starting difficulty* — `FrontPlanPicker` features the live
  **Major Order** as the pre-selected card (its fronts as equal tiles on narrow widths, perks and
  countdown), with *Roll each op* stacked above *Lock a faction* beside it; the difficulty cards
  become horizontal number rows so the pair fills one row — then the **Starting kit** spans the
  full width beneath, packing its sections across two or three columns instead of leaving the left
  column empty. Selecting *Lock a faction* unfolds the factions right beside the card (above it on
  desktop, below on phones, via `motion-v`; instant under reduced motion). The kit keeps the Kit
  drawer's grammar — `KitSection` headers over `KitTile`s, with primaries, secondaries and
  throwables in their own sections — and, in SEAF mode, blue "?" tiles ending each section, one per
  item the pack rolls there. On launch each diver gets **`KitReveal`**, an `AppDialog` over the
  wheel page (`useKitReveal` arms it) where the "?" tiles flip to the rolled items one by one
  (`.tile.fresh` landing flash, scrolled into view). It stays up until the diver presses "To the
  wheel" (Skip while dealing), clicks out or hits Escape; it waits behind the host tutorial, the
  Warbonds drawer and the Field Promotion gate so one modal shows at a time. Reduced motion shows
  the finished kit at once. Squadmates see a **Stand by** card with a Declare warbonds CTA instead
  of disabled controls (the host's picks are local until launch), plus the squad's **tier list** tag.
  The tier list is the one setup choice that syncs before launch, because it changes what everyone
  can roll. Diver names are all caps.
- **Tier list** is the last setup block (`TierListPicker`, a Reka `RadioGroup` of cards: the
  default tiers, featured lists and the browser's own, each with its per-tier counts). Under it sit
  the picked list's tag and a **Tier Maker ↗** link. The link opens in a new tab so the host keeps
  their seat. The library listens for `storage` events, so a list saved or picked there reaches the
  lobby, which syncs it to the squad. While the host can still change the list, the lobby
  announces itself on a `BroadcastChannel` (`useLobbyBeacon`), so a Tier Maker tab knows a lobby
  is open (`useOpenLobby`) and can send the diver back to it.
  `TierListTag` is the one chip for a run's list ("Tiers · *name*", gold). Pressing it opens
  `TierListView`, an `AppDialog` with Reka `Tabs`: **Whole list** (every item, tier by tier) and
  **Vs default** (where the list parts ways with the default tiers, from → to).
  The same tag marks save cards on the Bridge record, and the Armory's count line names the squad's
  list.
- **Risk never shows as a Valor number.** Each plan and mode carries its per-mission risk as
  `RiskPips` skulls (`frontPlanRisk` / `modeValorAt` from the engine). `RiskSetup` totals them
  (`setupRiskOf`, out of 5) and states the game's core trade beside the total — **"More skulls,
  higher-tier rewards"** with a C→S tier ladder that brightens as it climbs — rather than an odds
  table: setup teaches the rule the whole run plays by.
- One pinned **launch bar**: the compact `RiskSetup` (one row on desktop, two on phones) beside the
  hold-to-launch CTA (`AppHoldButton`: a pointer or touch press must be held — letting go early shakes the button hard and shows "KEEP HOLDING" — while keyboard and assistive-tech activation confirm directly; stacked and full width on phones); the Bridge dialog shows the same total
  inline. There is no pre-launch checklist.

#### Call — `DivePhaseWheel`

One lit call: `WheelOfAdversity` (a real seeded SVG wheel inside a gold tick bezel; the hub button
and the primary **Spin the wheel** CTA both spin it) fills the left column at stage height
(`--wheel-size`). The landed wedge lights gold and juts past the rim; labels on the wheel's left
half flip to read upright; the hub shows the drawn rule's skulls and "Risk N" — never "+N". There
is no risk legend. The right column keeps one order before and after the draw: the **Squad
Directive** (or its pre-spin placeholder), a **front card** carrying the faction emblem, front name
and its Major Order planet(s), the **strain** as its own section inside that same card, the
`ValorRoll` strip, then the primary CTA. Both calls use the same take/skip grammar; a stranded rule
disables "Take it" with the reason, and either call can be flipped with a large two-way
**Taken / Skipped** toggle until the first pact locks (the strain only on the operation's first
mission). The pre-spin strip is the current team odds ("Base odds"); after the draw it previews the
movement accepting the directive would buy. Gains are labelled `B +18`; a tier that shrinks reads
its settled odds instead of a red negative, and the bar marks gains with one clean gold chunk at
the tier's leading edge rather than painting every boundary a different color. The host's CTA is
**Spin the wheel** before the draw and **Deal the pacts** (disabled until both calls are decided)
after it. The front plan (Major Order / locked faction / rolled) is chosen at setup with
`FrontPlanPicker`, never here; a pinned run shows its front card under the directive before the
first spin as well as after it. Rerolls sit under the deal CTA as quiet secondary controls. The
reveal is not skippable: Deal and every available reroll stay disabled until `useSpinReveal` lands,
with the wait reason available on the disabled control. The phone shows the full wheel for the
reveal, then folds it into a compact directive-and-risk result with a **View wheel** toggle; opening
it never changes the draw. Phone rerolls name the wheel and show the token count. Spending a token
requires an `AppDialog` confirmation; free rerolls do not. Directive risk is the value at the current
difficulty; one short note on the call and pact screens explains that higher difficulties raise risk
and offer more pacts.

#### Pacts — `PactScreen`

A centred, self-service hand of `ConditionCard`s dealt in with a stagger. Each card carries only
its lit risk skulls, the vow in quotes, any benched-kit note, the accountability line and the
inked SWORN stamp. There are no per-card odds words: hovering or picking previews the one odds
strip under the hand. The CTA is
"Swear N pacts" (or "Dive with no pacts"), and a locked diver sees the sworn stamp while the rest of
the squad finishes. On phones, compact cards separate the two actions: the main button toggles the
pact with `aria-pressed` and a visible swear/unswear hint; a sibling **Details / Less** button
expands the rules, announces `Read <pact> rules` / `Hide <pact> rules`, and exposes
`aria-expanded`. Details never selects the pact, the buttons are never nested, and only one card's
rules are open at a time. Expanded rules scroll with the stage while the `PhoneActionBar` stays
pinned. The SWORN stamp sits in the risk header rather than over the risk label.
The hand is local: a squad sync leaves your picks alone — only a fresh draw or directive clears
them. A pact that would project the tracked kit below four stratagems under the accepted directive stays
selectable and carries an orange shortfall warning ("Leaves N of 4 stratagems — check your
loadout") instead of a hard blocked state; a selected hand that is short keeps the warning on its
cards. The **Kit** tab of the `DiveSidebar` shows the Kit everywhere, greying the items the pending
pick would ban and raising the same standing warning in an `AppBanner` while the selection is
previewed or sworn. When the squad skipped its draw, show **Directive skipped** and **No squad
directive this mission** once; never stamp that state Active.

#### Dive — `DivePhaseDiving`

The field screen is one column: the teal-lit directive card (ACTIVE / BROKEN, or SKIPPED when the
squad declined the draw) and accepted strain,
then a **Pacts sworn** ledger — one row per pact (diver, lit skulls, name, one-tap "Mark broken",
confirm on the second tap). Each row is an accordion (`PactLedger`, shared with the phone) that
opens on the vow and its accountability line, lit by a gold edge; your own pacts start open,
everyone else's start shut. Hosts call **Extracted** (one
tap, undone by the debrief's Back) or hold **Mission failed**, in a bar that sticks to the foot of
the stage however long the ledger runs; squadmates get a
waiting gate. Beside the column the `DiveSidebar` opens its **Kit** panel for every diver on
spacious desktop (`fieldKit`, at least 1200px wide and 800px high), non-modal so the field screen
stays live; the Hide control or the KIT tab folds it away. At landscape-tablet and small-laptop
sizes the Kit starts closed and remains available from the rail. It closes again when the beat ends
unless the diver picked a panel of their own meanwhile. On a phone the
panel never opens by itself.

#### Redemption and Drill — the stratagem arcade

A diver held down by *Martyrdom* or *Dead Weight* gets a red filled **I'm down** button
(`RedemptionButton`) left of the binding rule's **Mark broken**: on the directive card for
*Martyrdom*, else on their own *Dead Weight* ledger row. Desktop and phone alike. It opens
`RedemptionDialog` straight on the cabinet, full screen and black at every size, waiting on the first
arrow: "Round 1", "Clear round N to earn your reinforce", "Press any arrow". Closing before that
first arrow keeps the dealt run. It ends on a verdict and one button: **Redeemed** / Call your
reinforce (which closes it), or "Round 2 / 7" in red / Again (a run the reducer would not verify reads
"Run not verified"). No score, codes left or bonuses here. The squad's roster lamp pulses gold and
reads "Redeeming · R7" while a run is open. When one is earned the diver's seat lights up gold for
12 s (`useRedeemedLamps`; the phone's Squad button too), as do squadmates whose own runs it closed
(their cabinet ends on **Redeemed**). Those get an "X cleared it: you're redeemed" toast, and the
rest of the squad "Reinforce authorized: call X in".

The cabinet is `app/components/stratagem-hero/` (shared with `/drill`): `StratagemHeroCabinet` is the
black stage, holding the board and the pad, or a `StratagemHeroVerdict` when the run is over.
`StratagemHeroBoard` shows round / target, the current stratagem at twice the size of the next four,
its name on a gold strip, the arrow row and the timer bar (gold, red under 30%). Its sizes derive
from the board's own width, so no stratagem moves the layout; the arrow size fits the longest code
(nine). A wrong arrow turns the stage dark red, reddens and shakes the row (the row's colour alone
under reduced motion); the red is held while misses keep coming and stays under the WCAG 2.3.1
red-flash threshold. A round clear takes the whole stage for the intermission. Mission stratagems
have no catalog art, so `app/utils/missionCallArt.ts` draws original glyphs in the catalog art's
framed style; a spec keeps it in step with `MISSION_STRATAGEMS`.

Sound is off until the player turns it on (it would play over the game and voice chat): the speaker
in the cabinet's top left corner toggles it, and the device remembers. `useArcadeSound` synthesizes
every cue (arrow, code, wrong arrow, round clear, target cleared, time out) from the run's changes;
nothing is ever conveyed by sound alone.

`StratagemHeroPad` is the touch d-pad: a cross of at least 64px cells firing on `pointerdown`
(`touch-action: none`), beside the board on a phone held sideways, hidden on fine-pointer devices
where the keyboard types. Input is arrows or WASD, and a controller's d-pad through the Gamepad API
(`useStratagemHero` polls it on the same animation frame as the timer). The board exposes
`data-code`, `data-round` and `data-status`, and reads the current code to screen readers through a
polite live region; Drill's untimed mode is the WCAG-friendly practice path (the Redemption gate
itself is essential timing). `/drill` sits in the top nav beside the Tier Maker and adds a running
score, a pool filter (All / Supply / Eagle / Orbital / Defense / Mission), an untimed switch and the
device's personal best for that pool. On phones the nav stacks each icon over its label so four
links fit beside the brand.

#### Debrief — `DebriefStage`

One live page for the whole squad. The host's controls are real; a squadmate sees the same page
without them and a foot that reads "Waiting for" the host.

Its three jobs each sit in a `DebriefPanel`: a hairline box with a short title and **one plain line**
saying what to do there, worded for whoever is reading (the host is told to match the stats screen, a
squadmate that the host fills it in). The boxes never disappear; one with nothing to do says so.

- **Mission report** (`DebriefReport`): bare stars with the credits they come to beside them, live, then
  a **Short mission** switch (Reka `Switch`, the whole row; its note says what it does to the haul, and it locks once this
  operation's two short missions have paid), then
  four fixed tubes, one `DebriefSlider` (Reka `Slider`) each for the samples and the time left. Drag or
  tap along the tube, use the arrow keys, or type the count next to its icon (`DebriefField`). A sample
  tube is full at what the difficulty spawns (`sampleAvailability`), so a small drag is a small change;
  only typing goes higher, up to the Sample Scanner ceiling (`sampleReportCeiling`). Past full the tube
  stays full beside the real number, focus or a tap at the top never lowers it, and the down key steps
  from the real number. A squadmate sees the same tubes without the handle. A sample the difficulty
  never spawns reads **None**, its tube dimmed. **Samples** is written once under the three sample
  tubes and **Time remaining** under the clock (on a short mission the clock tube reads a full 100%
  with no handle, labelled **Clock waived**); stacked on a phone, each label closes its own group.
- **Squad Honors** (`DebriefHonors`): the `HonorsReel` opens parked on its own title, "Squad Honors",
  then spins itself onto the stat for every diver at once. It must read as a spin: never park the band
  on a real stat before the draw, keep the passing rows at full contrast, and let the last few tick
  by one at a time (`HONORS_REEL_MS`). When the stat was drawn before the page opened (a reload, Back)
  the title still holds for `HONORS_TITLE_MS` first. Reduced motion holds the title, then cuts to the
  stat. The squad's names sit under it as toggles, dim until the reel lands. A lone diver is lit
  already. When nothing is due the slot holds one line instead: the stars it needs or when honors
  return.
- **Rule check** (`DebriefStats`): one line per rule with its owner and a **Broke** toggle. Nothing is
  written for a rule that held; the panel's line says rules count as kept unless marked. A squad with
  no such rule keeps the box with "No rules to check on the stats screen this time."
- **The foot**: Back, and one button that says what it does, **Roll 4 items**. While something is
  missing the same box names it ("Name the honors winner"), dashed and quiet, never a dimmed primary.

On phones the panels stack in that order and the tubes lie on their side, each a full-width row. Every
target is at least 44px and a vertical swipe over a slider still scrolls the page (`touch-action:
pan-y`). At 360×640 the report and the reel show together, so the spin is always seen; the names'
lower edge and the rule check take a short scroll inside the stage there, and with four or more rules at 1280×720. Below
740px the title is kept for screen readers only and the reel shows a single row.

#### Mission failed — `DivePhaseForfeit`

Deliberately bare, in the loot draft's grammar. A red kicker, the title and one line of copy sit over
`ForfeitPicker`: the diver's offer as tier-edged art cards (letterboxed
4:3 well, tier letter, `fitWord` name, category line; a 104px thumb row on phones), staggered in.
Unselected cards say **At stake** and carry a quiet red wash; selecting one marks it **Marked
for removal**. The final **Remove <item>** action is the explicit confirmation on desktop and in the
pinned phone bar (no hold-to-confirm, no dialog). The removed card keeps its red well edge with a
**Confiscated** stamp while the rest fade, like a banked reward. The stepper treats this as
**Forfeit**, the failure branch of Loot, not Dive. Squadmates'
forfeits sit below in `SquadForfeitBoard`: name, status, and each diver's dealt items as icon tiles with the removed one struck red and the rest faded. A short note says who is still choosing. SEAF Support Package
items count as at-stake gear, so a SEAF diver always has a pack item to surrender. The `.sur-tile`
class is the e2e hook.

#### Loot — `RewardDraft`

"Bank one": the odds line with one pin per option, then one `RewardCard` per option. Cards are the
same size at one option or five, solo or in a squad (rows on phones), and centre when there are few. A card is art, name
and rolled tier, nothing else. The art is letterboxed with `object-fit: contain`, never cropped.
Armor passives never appear here (see *Kit, Armory, Warbonds, and the Bargains counter*).

Picking a card selects it and the foot's CTA banks it; a **Reroll** sits beside it only while the
diver holds an honors token. After banking, the title reads **Banked** and the pick stands alone, one
upright card of the same modest size on every screen: the odds line and your own passed-over items leave.
The foot waits on whoever is left, by name when it is one diver. Once everyone
has banked the host's button becomes the next mission. **There is no page between missions.** A pick
is local and survives the squad's syncs; only a new offer (a reroll) clears it.

**The squad's loot sits under yours** (`SquadOffers`): each squadmate's name, whether they are choosing
or banked, and their offer as small tier-edged tiles; what they took is outlined in gold and the rest
fade. It is to read, never to press, always laid out in thirds (one row per diver on phones), and it
waits for your own reveal to land. A solo dive has no such section. Where a short screen can't hold
everything the stage scrolls and your own cards come first.

**Once you have banked, the way to Brasch's Bargains sits under the pick** (`BraschNote`). It is one
button wearing the shop header's identity, not an app row: the two-tone lettering (`BraschSign`, shared
with the header), the hatched cut-corner purse with your credits, and the brass rail along the foot.
Never add an "Open" tag or a separate shop key; the lit sign says both. While buying is closed it is
the same sign unlit over shutter slats, with the reason from `bargainsClosedReason` beneath it and the
purse greyed, and it still opens the counter, shut behind its grille.

**Liberty's Cross takes a normal card slot.** The card opens the armory picker; the named item then
fills the same card with its own art and name, and opening it again changes the pick. It is recovered
from the banked state after a reload.

**The reveal is the fanfare.** Each card is wrapped in `RewardReveal` and deals in **left to right**
(`revealTimeline` in `app/utils/rewardReveal.ts`), with drama scaled by tier: C deals in, B rises with
a faint flash, A drops with a flash, sheen and shockwave ring, S flickers a charge in its slot then
slams in with a double ring and a jolt. **Liberty's Cross unfurls last**, behind a beam, in the slot
it already holds, so nothing moves to make room. Every option's Valor pin is timed (`pinDelay`) to
strike the line as its card lands; S/S+ pins flare. Pacing lives in `REVEAL_BEATS`. A draft already
resolved on mount shows settled, and nothing gates input: cards are pickable from the first frame.

#### Operation end — `ClimbCleared`

The one page that follows a draft, and only at the end of an operation, once **every** diver has
banked. It is a verdict: "Operation cleared", the next difficulty's emblem over rays, the 3–10
ladder, and the host's button (**Start operation**, or **Finish the crusade** at the top). What was
earned is in the Kit. The `BraschNote` stays for the last call, before the shelf restocks. Rays, halo and embers
are stilled by reduced motion.

#### Run complete — `DiveCompleteOverlay`

The end of a days-long run, built as the Bridge's answer. Both endings share one page (it scrolls
like the Bridge, over the same living **`BridgeField`**); `DivePhaseComplete` is retired. Nothing is
slanted or marqueed, and "Griffdive achieved" appears once, as the kicker.

- **Hero** — the Bridge hero's frame. The creed comes back in the same three-line stack:
  **"Freedom / was / earned."** for an achieved run, **"Service / is / recorded."** for an ended one
  (khaki, not gold). A one-line lede names the squad and the climb ("… climbed from Medium to Super
  Helldive in 24 missions"). The Ministry notice sits under it as an edged note: **File closed**
  on an ended run; an achieved run carries no notice. Actions: on an ended run **Continue crusade**
  (primary — reopens the session where it stopped) with Back to bridge beside it; on an achieved run
  Back to bridge (primary). Delete save on local saves, the locked Endless teaser (achieved only), and
  the unlit `BraschNote` that opens the shut counter.
- **Summit** — where the Bridge shows its wheel: the in-game emblem of the last difficulty slams in
  over two counter-rotating ray fields and a breathing halo, with embers rising on an achieved run.
  Under the number and name, the climb is a 3→10 **staircase**: steps fill in turn, each underlined
  in its base tier; on loop a light runs up the climbed steps; a flag waves on the summit step. An
  ended run lights the steps it reached (the last one pulsing) and leaves the rest dashed.
- **Record** — the Bridge's facts strip, filled in: missions flown, operations cleared,
  difficulty climbed, gear earned, honors held. Every number reads from state that survives a
  full run (never from the action log, which is capped at `ACTION_LOG_CAP`).
- **The squad** — one dossier per diver: their best earned gear (rarest first, four tiles and a
  `+N`), gear earned, honors chits and purse.
- **Post the record** — **`DiveRecapCard`** previews the 1200×630 share card at a card's size,
  not the page's, and downloads it as a PNG client-side; nothing is uploaded and no route exists
  for it. The canvas mirrors the hero (hazard rail, creed stack with tier rules in the expanded
  display face, summit emblem over rays, staircase, stats, squad), paints only after
  `document.fonts.ready` and the emblem decode, and exposes the same numbers through its label.
- A closing line and a second Back to bridge end the page, like the Bridge's closing call.

Reduced motion stills every loop (rays, halo, embers, glint, flag); the page lands settled.

#### ValorRoll — the one odds primitive

`app/components/valor/ValorRoll.vue` draws the Valor odds line (labelled **Loot odds** on screen): tier zones whose widths are
cumulative reach chances, a ruler, zone labels with odds (or percentage-point gains), and pins at
each rolled face. The call, pacts, dive (locked) and loot (pins) screens all use it, so the same
visual grammar explains every roll. Zones under 0.5% read `<1%`; 0% zones are silent. When a
preview improves the line, each growing tier is labelled `+N` and lights one clean gold chunk at
its leading edge; a shrinking tier keeps its settled odds label and no red block, since the bar
already shows the narrower zone. The signed movement stays in the zone tooltip. It is presentation
only and reads `tierZones` from the engine.
At narrow widths, close loot-pin labels use separate vertical lanes while their needles remain on
the exact d100 faces; the odds line itself never moves.

#### Kit, Armory, Warbonds, and the Bargains counter

**`DiveSidebar`** is the one home for the dive's slide-overs: **Kit, Armory (`codex` in code) and
Warbonds**, on every dive shell (the lobby and the briefings stand outside it and keep the global
Armory/Warbonds drawers). On desktop it is `DiveFrame`'s `aside`: a permanent 52px rail of vertical
tabs at the right edge (glyph, vertical label, and for Bargains the credit balance with its gold
lamp; the tab works in every phase and drops its gold for the other tabs' khaki while buying is
closed), and a non-modal panel that opens to the rail's left at
`clamp(340px, 32vw, 34rem)`. One panel at a time; the active tab is gold-edged, a second click, the
panel's Hide control or Esc folds it, and the rail never moves. State is `useDrawers().sidePanel`
(`codexOpen` / `warbondsOpen` are flags over it, so the tutorial, lobby and Field Promotion gate
still just call `openWarbonds()`). **Brasch's Bargains is not a panel:** its rail tab carries the
same credit balance and lamp but opens the counter's own sheet (`useDrawers().bargainsOpen`)
in every dive phase. On a portrait monitor (`under`) the rail and panel dock
beneath the stage (see *Portrait monitors*). On a phone (`sheet`) the rail is a four-up row
pinned just above the action bar (`PhoneShell`'s `dock` slot) and the three panels rise over the
stage from it (up to 64dvh, Hide or a tap anywhere off the dock folds it down; panels slide in and
out symmetrically, tucked behind the rail and the action bar, never over them); the phone top bar
and action bar no longer carry Kit, Armory or credit tiles. The counter rises over all of it
(below). Components hosted here stay rule-free: they only render engine selectors.

The Kit (`KitPanel`) keeps the lean diver list (a segmented strip with a gold lamp on the
selected diver), jump chips (each with its group's accent square) over the earned-only switch, and
live ban washes. Each `KIT_SECTIONS` group declares its `art`: **gear** groups (weapons,
throwables) set the transparent renders in a lit 16:10 well, brightened and drop-shadowed over an
accent spotlight; **icon** groups (armor passives, boosters, stratagems) show the square in-game
icon full size over a blurred copy of itself, so each frame glows in its own colour. Stratagem
groups take their in-game frame colours (Eagle/Orbital red, Supply blue, Defense green). Tiles
carry a tier stripe and lift on hover; banned icons drop their glow.

**Brasch's Bargains** is a counter that rises from the bottom of the screen, edge to edge, on every
size (`AppDrawer` with `side="bottom"` and its own `#head`/`#foot`). Its doors are the rail tab, the
`BraschNote` under a banked pick, and the same sign on the run-complete record. It speaks the loot
stage's grammar: the lit sign and the purse on top, a shelf of cards, and **one button** in a fixed
place at the bottom (`DiveFoot`). The brass rail from the `BraschNote` is the sheet's leading edge. No
kicker, no footer notes, no sentence that explains a control. A swipe down, a tap above the sheet, Escape
or the close button puts it away, and a phase change closes it with its pack reveal.

**Pick, then buy.** A card is `RewardCard`'s twin (art, name, big tier letter, tier light) plus the one
thing loot never has: a hatched brass **price tag** along its foot. Tapping a card selects it (tier outline)
and the button reads **Buy** with the price; tapping again lets go. Spending always drops the pick, so a second
press can't buy twice. The Armor Pack is the last card: a fan of as many sealed backs as it deals, `×3`
where the tier goes, its price with "then 38" beside it, **Open** on the button, and a **Last pull**
replay once one has been opened. Cards share one height and centre when there are few; on a phone they are full-width
rows, like the phone's loot.

**Only what can be bought is a control.** Every other card (`BraschCard`'s `look`) is a picture, with no
button, hover or pointer, and the price tag is the only place that says why:

| Look | When | Reads as |
| --- | --- | --- |
| `live` | the engine allows it | tier light, brass tag, lifts on hover |
| `blocked` | on sale, but not to this diver | grey art, dimmed name, the price in red (or the engine's reason, if it isn't credits) |
| `bought` | this mission's buy | gold outline, **Bought**, like a banked pick |
| `off` | locked, held back, all owned, or the shop is shut | flat and grey, no tier light, no brass; the tag says **Next mission** or **Next operation** |

**Closed is a shut shop, not a note about one.** The sign goes unlit, the brass turns to steel, the
purse greys, and `BraschShutter`, a roller grille with a padlock on its bottom bar, drops over the whole
shelf. The stock and its prices still show through the rods, all of them `off`; pressing the grille only
rattles it. The reason from `bargainsClosedReason` stands once, where the button would be. Never go
back to a banner over live-looking cards. A phase with no deal shows empty bays behind the same grille. The
rods are hung from the bottom so they pass between a card's name and its price: move the card's foot rows or the
bay's padding and `--rod` has to move with them.

**Pins use the same two steps.** A card's top-left corner carries a pin while the engine would take one
(`canPinItem`/`canUnpinItem`), on dark and unaffordable cards too, since those are the ones worth
saving for. With no token to spend there is no pin, as there is no Reroll. Tapping it outlines the card
and puts the terms on the one button, **Pin · 1 of 2 tokens** or **Unpin · no refund**; pressing that
is the confirmation, never a dialog over the sheet. A pinned card wears a brass tab folded over the
corner, steel once the shop is shut.

Buying opens `BraschPackReveal` over the counter: on desktop a contained stage (the counter stays
visible and inert underneath), on a phone the full screen. A sealed foil floats on a dark stage,
tap/Enter tears it, a three-card deck appears, and each card flies out and flips into a hand fan.
The draw is low-text — the pack label, the tier and name on each card, and one **Back to the shelf**
control — with tier-scaled pacing from `revealTimeline`; an S pull gets a gold burst and a holo
wash. Reduced motion lands the settled fan at once. The rail's lamp and credit count are the only
shop chrome outside the counter. The Armory still lists passives, with a note that they come only
from the pack.

#### Join briefing and host tutorial

Illustrative, not verbose. `BriefingLayout` is the shared page; `BriefingJoin` ("You've been
drafted.") and `BriefingHost` ("You hold the wheel.") are thin wrappers that supply a
one-line lede ("{host} is leading a squad of Griffdivers up the difficulty ladder. Your name,
diver, is all we need."; the host's opens "You lead…") and the five step lines. The host sees it as a full page on first seating and as a
`Host tutorial` dialog (`review`) from the session menu; a squadmate replays it as the **Field
manual**.

- **The card** holds the only required input, the name field (label kept for assistive tech only; focused on load, prefilled from a
  saved name). `BriefingHost` mirrors the callsign locally as it is typed and sends a debounced
  `SET_NAME`, so a reload before launch keeps the name and the way in open, and a joiner sees who is
  leading while the host is still setting up. Filing it (Enter, leaving the field, or a saved name after a beat) plays the
  **class strike**: A–D struck one by one, E lands in red, a GRIFFDIVER stamp and one line —
  "Helldivers are Class A. You're Class E: surplus gear, no arsenal." — then the **starting gear**
  unfolds beneath, grouped by kind (`kitGroups`: Stratagems, Primary, Secondary, Throwables, Armor
  passives, Boosters, each edged in its category accent). The squad seats and difficulty follow.
  The strike is presentation only: the way in never waits on it, and reduced motion lands it at
  once.
- **The page** borrows the Bridge's grammar: the full page sits over the same drifting
  `BridgeField` grid, up to 1440px wide. The **hero** puts the headline (no kicker),
  the lede and a chevron run of the five steps (neutral numbers; who acts shows only as a faint
  tint gradient on each chevron; each opens its box below and scrolls to it; hidden
  under 520px where it would only wrap) on the left, the card on the right; phones read top-down.
  Both columns hang from the top (no forced viewport height) and the left column sticks while the
  card grows through the class strike and kit, so the headline never floats in a centred void.
- **How to Griffdive** is its own full-width section under the hero: a display heading, then five big boxes in one row (Reka `Tabs`): Spin, Swear, Dive, Report, Loot,
  each a numbered glyph (`IconWheel`, `IconPact`, `IconHellpod`, `IconStar`, `IconLoot`) with its
  bottom edge tinted by who acts (gold = you, teal = host, khaki = everyone); no who-acts text. The open box turns gold and points down into one lit **stage**: the step's
  outlined number, title and one line beside its **`BriefingPreview`** — a looping scene of the
  beat drawn from real data (the wheel landing on a directive, two pacts taking the SWORN stamp,
  the hellpod drop, three stars and the report bars, three tiered loot cards with one BANKED),
  plus a **Next** button. Scenes are drawn at 150px and scaled whole by the parent's `--pv-zoom`
  (CSS `zoom`, up to 2× on wide stages); pact names bind `fitWord` so a long name never splits.
  Steps share one grid cell and stay mounted (`force-mount`, inactive ones hidden), so the stage
  holds the tallest step's height and the Next button sits pinned to the bottom of the copy column:
  nothing shifts when a description runs long. Only the live and the outgoing step draw a scene
  (the rest keep a same-sized slot), so each loop starts fresh. A switch slides the old step out
  and the new one in, in reading direction. Scenes are CSS loops whose resting
  styles are the final frame, so reduced motion shows the beat played out and swaps steps
  instantly.
- **The way in** — the primary **Start the dive** / **Join the dive** beside **Set warbonds** — rises
  in under **Your name** inside the card on wide containers (≥900px). Below that, and in the
  review dialog, it is the page's last block and sticks to the bottom edge, so it stays in reach
  from the card through every step; on phones the warbonds button shrinks to its glyph. One
  `createReusableTemplate` body feeds both spots and container queries pick which shows. The primary is disabled until there is a name; once filed, Enter in
  the field submits.

There is no More fold, odds dial or deck-plan diagram.

#### Field Promotion gate — `FieldPromotionGate`

A joiner owed a promotion chooses between a fallen diver's whole kit and their own promotion picks. The
choice is two panels divided by `or` on desktop and stacked on phones, with one plain line stating what
each side gives; with no kits available, the kit panel disappears for one quick line and the promotion
picks stand alone. Each cache card pins its header — salute, diver name, item count, top tier and the
**Claim kit** action — to the top of the row. Beneath it, the kit is one single-row preview: the best item
of each category (primary, secondary, throwables, and the four stratagem categories) with a gold `+X`
overlay counting the other items in that category, followed at the far right by the diver's best armor
passive in a gold-edged square and best booster in an orange-edged frame cut to the booster icon's own
hexagon silhouette. When one is missing, a faded silhouette of that shape stays in its slot so the absence
reads at a glance. Hover, focus and `title`/labels name the full items; the preview scrolls inside its own
strip if a phone runs out of room, never wrapping into a tall stack. Long diver names truncate without
moving the claim action. The kits list owns one scroll on
desktop (the dialog itself on phones), keeps its scroll position across updates, and claiming a promotion
pick re-deals in place without dropping the dialog scroll or focus position. Rows only stagger in as
presentation; reduced motion lands them at once.

#### Tier Maker — `pages/tiers.vue`

A drag-and-drop tier board in the tiermaker mould, built for a phone first.

**The board (`TierListBoard`)**
- **Rows:** one per tier. The label is a solid block of the tier colour, cut like a panel, with the
  letter in the display face plus a one-word gloss (Top shelf / Strong / Solid / Surplus) and a
  count. The label's inner block is sticky, so a tall row keeps its letter in view.
- **Tiles (`TierListTile`):** square art over a category-tinted well with a tier-coloured foot,
  and the item's name in a two-line strip beneath when names are on. An item moved since the last
  save carries a gold corner notch; one the list hasn't rated yet wears a gold outline and a **New**
  flag.
- **Order within a row:** `TIER_MAKER_SECTIONS` (`utils/kit.ts`): weapons, then stratagems by role,
  with armor passives and boosters last; then name. Lists store tiers, not positions, so a drop
  sets the tier and never reorders.
- **Layout:** each row is a grid of `repeat(auto-fill, minmax(--tile, 1fr))`, so tiles stretch to
  fill the line. The minimum tile size and label width scale with the board's container
  (`clamp(…cqi…)`) and with the diver's size choice (`.size-s/m/l`), so the board fits any width or
  orientation without sideways scroll.

**Moving items**
- **Drag (`useTierDrag`):** pointer events only, with no drag library. A mouse lifts after 5px; touch
  must **long-press** (220ms) first, so swiping the board still scrolls. Once an item is lifted, a
  non-passive `touchmove` guard stops native scrolling, and the page auto-scrolls near the
  viewport edges.
- **While dragging:** a tilted ghost follows the pointer, wearing the hovered row's tier colour and
  a tier badge. The row under it lights up. The tile it came from greys out. Escape cancels.
- **Several at once:** Ctrl/⌘-click (Ctrl-click on a Mac arrives as `contextmenu`, also handled)
  or Ctrl/⌘+Space/Enter adds an item to the selection. Dragging any selected item carries the whole
  selection: every selected tile greys out, and the ghost grows a second card behind it and a gold
  ×N count. `S/A/B/C`, `Shift+↑/↓` and `D` on a selected item act on all of them, and so do the
  inspector's tier buttons. A plain click selects one item again; Escape clears.
- **Keyboard:** the board is one tab stop with roving focus. Arrows walk the wrapped grid (up and
  down by geometry). `S/A/B/C` or `1–4` move the focused item, `Shift+↑/↓` steps it a tier, and `D`
  undoes it back to its tier at the last save.
- **Click or tap:** selects the item for **`TierListInspector`**: its art, name, category, saved vs
  current tier (or "not rated yet") and four big S/A/B/C buttons (a Reka `RadioGroup`). With
  several selected it shows a stack of up to three tiles, "N items selected", their names and
  tier mix, and the buttons move them all (none checked unless they share a tier).
- **Announcements:** every move is announced in a polite live region.

**Flair** (presentation only; reduced motion collapses it)
- Every drop **slams** in (scale 1.32 → 0.94 → 1 with a brightness flash), rings out in its tier
  colour, and flashes its row label.
- An **S-tier** drop adds a skewed gold **sheen** that sweeps the art, two winking star glints and a
  gold inner glow. On touch it also vibrates (`navigator.vibrate`).
- The S label catches a slow glint every few seconds.

**Shell**
- **Entry:** the ship nav opens with a **Tier Maker** link (a list glyph) before Ko-fi and Star
  repo (on phones **Tiers** and **Star**, to fit). Inside the maker the header rebrands: the
  wordmark reads **Tier Maker**, the release chip goes, only the logo links back to Griffdive, and the
  nav link becomes a gold **Back to Griffdive** (**Griffdive** on phones) under `IconGriffdive`, the
  mark without its dial; on phones that link is the maker's only nav item; the standalone site reads
  **Play Griffdive** there instead.
- **Header:** the list name is an inline display-face input, with per-tier counts, an "N new" chip
  when items are unrated, and an **Overview** link that opens `TierListView`.
- **Filter strip:** sticky under the ship header. The first line is category chips (Reka
  `RadioGroup`, in `TIER_MAKER_SECTIONS` order; they scroll sideways on phones). The second line is
  the search box, which dims non-matches rather than hiding them so the board never jumps, and two
  36px display controls: an **Aa** names toggle (Reka `Toggle`) and a three-step tile-size group
  (Reka `RadioGroup` of growing squares). Both are kept in `localStorage`
  (`griffdive:tier-maker-view`).
- **Under 1100px:** a blurred action bar is pinned to the bottom edge with **List ▾ / Share /**
  and the next-step button (**Save**, **Back to lobby**, **Host crusade** or **Play it ↗**). List opens `TierListDesk` in a dialog. Selecting a tile turns the bar into the inspector,
  which goes single-row on wide bars and landscape phones.
- **From 1100px:** the desk and the inspector dock in a sticky column beside the board.
- **Desk (`TierListDesk`):** "On the board" (start a new list from the default tiers or a featured
  list, or open one of yours), then one primary button that is the list's **next step**. It saves
  while the list is new or changed. Once saved and unchanged it becomes:
  - **Back to lobby** when a lobby is open in another tab: it picks the list
    (the lobby syncs it) and closes this tab, which the setup link opened, so the diver lands back
    in the lobby; a browser that refuses to close it navigates to the lobby instead;
  - **Host a crusade with this list** otherwise: it picks the list and opens a fresh online lobby;
  - **Play it in Griffdive ↗** on the standalone site (below).

  Share holds **Copy link**, **Import**, **Save as file** and **Copy JSON**; Undo changes and
  Delete close it out.
- **Import:** opening `/tiers#<code>` imports the shared list into an unsaved draft and shows an
  info banner. The Import dialog takes a pasted link, code or JSON, or opens a `.json` file.
- **Confirmations:** discarding unsaved edits and deleting a list each confirm in an `AppDialog`.

**Standalone site (`tiers.griffdive.com`)**
- The same build serves it. `shared/tiers-site.ts` (`isTiersHost`, `mainSiteOrigin`) recognizes a
  `tiers.` hostname (`tiers.localhost` works locally). `app/router.options.ts` mounts the Tier
  Maker at `/`, and `middleware/tiers-site.global.ts` sends every page but the maker and
  `/privacy` to the main site.
- **Shell:** the rebranded maker header (above), with a gold **Play Griffdive** link that
  joins the ship nav. The kicker reads "Helldivers 2 Tier List
  Maker", with a short pitch under the header that links to the game.
- **Head:** `server/plugins/tiers-site.ts` rewrites the SPA shell's title, description and card
  text on a `tiers.` host, so link previews describe the maker, not the game.
- **Storage is per origin**, so a list crosses to the game by link, not shared storage: **Play it
  in Griffdive ↗** opens `<main>/tiers?play=1#<code>`. There the import is saved to the library
  and picked at once, so the next step is **Host a crusade with this list**. Share links use the
  current path (`/#…` on the standalone site).

#### Phone shell

`usePhoneShell` swaps the desktop tree for `DivePhone` (`PhoneShell` + `Phone*`). It is a fixed
column: `PhoneTopBar` (identity, Squad, menu — no beat tabs, to give the stage the room), a
scrolling stage, the sidebar's tool rail, and a pinned `footer.phone-bar`. The bar never changes shape — its CTA label stays on one line and
ellipsizes a long item name: optional detail above, an optional secondary
on the left and one primary action filling the rest, supplied through `PhoneActionBar`'s deferred
teleports. Report and forfeit actions use the same bar, and so does `ClimbCleared`. The squad sheet is a dialog with inline
moderation; the wheel call is a flat top-down stage (directive, front-and-strain card, odds, wheel),
not a bottom sheet. Short phones keep the call's take/skip buttons reachable by scrolling, and tap
targets stay at least 24px. No page-level horizontal overflow is allowed; long live text needs
`min-width: 0`.

Portrait tablets share the phone shell, growing its column to `min(100vw, 720px)`. Landscape tablets
use the desktop shell until the structural breakpoint; portrait monitors use it at any width (below).

#### Portrait monitors

A monitor stood on end (`isPortrait` in `usePhoneShell`: at least 800×1200 and no wider than 4:5)
gets the desktop terminal, not the phone shell, even when display scaling leaves it under 1020px
wide. Upright tablets are shorter than that and stay on the phone shell. Three rules:

- **Tools go under the stage, never beside it.** `DiveSidebar`'s `under` placement turns the rail
  into a four-up row above the squad dock, and the panel opens over it at 42vh. The stage gives up
  height and keeps its full width. The Kit packs three columns there, Warbonds as many as fit, and
  the field opens the Kit for the squad as it does on a large desktop.
- **Beats answer to the stage, not the screen.** `DiveFrame`'s stage is a size container, so a beat
  that wants the tall arrangement asks `@container stage (max-aspect-ratio: 1/1) and
  (min-height: 1100px)`: the call stacks the wheel over the decision, the debrief stacks its report
  over the checks, and pacts, loot cards and the field grow. Open a panel and the stage is wide and
  short again, so the side-by-side layout returns by itself.
- **A tall stage scales the beat whole.** `DiveFrame` sets `--beat-zoom` (1, 1.12 or 1.3) on the
  stage's inner. The stage sits outside that zoom, so a beat that sizes itself in the stage's `cqh`
  divides by `var(--beat-zoom, 1)`.

Outside the dive shell, setup starts at the top and scales up from 1200px wide, and the first-run
briefing lays out all five steps in order instead of tabs (the review dialog keeps the tabs).
`e2e/portrait-layout.spec.ts` guards all of it.

#### Accessibility

Dialogs trap focus, restore it on close and are `aria-modal`; the global skip link targets
`#main-content` on every page. Icon-only controls carry `aria-label`; phase beats expose
`aria-current="step"`; the odds line labels every zone and pin for assistive tech; decorative wheel
layers are `aria-hidden` and `pointer-events: none` so a rotating square can't steal a tap.
`e2e/a11y.spec.ts` guards the foundation.

#### Foundations kit

`app/pages/kit.vue` (`/kit`, `robots: noindex`) is the live design sheet. Token swatches read the
CSS custom properties at runtime; catalog facts, warbond counts and kit examples come from the data;
and the specimens embed the shipping components (`BridgeOdds`, `WheelOfAdversity`, `ConditionCard`,
`ValorRoll`, `DivePhaseTabs`, `AppHoldButton`, `AppStarRating`, `AppDialog`, `AppTooltip`, Liberty's
Cross, reward reveal, crusade strip). It is a dev/review surface, never a product page: the Bridge
footer links it only on a dev server or the Fly staging app, and `server/middleware/kit-gate.ts`
plus `app/middleware/kit-gate.ts` keep production on a 404. Staging is recognised by
`FLY_APP_NAME` ending in `-staging` (`shared/kit-access.ts`), so the same image is safe in
production.
