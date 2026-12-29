# Data catalog

> Part of the Griffdive docs set. Index: [`AGENTS.md`](../AGENTS.md).

- **Schema:** items are `{ id, displayName, type: 'equipment'|'stratagem', category, tags[],
  warbondCode, antitank?, tier }` with `tier ∈ 'c'|'b'|'a'|'s'` (the default tiers; a host can
  replace them per crusade with a custom tier list, see `game-rules.md`, *Custom tier lists*.
  Lists never touch the catalog: `tieredCatalog` maps items to re-tiered copies). Every item also
  has a permanent slot in `shared/data/tierSlots.ts`, the address tier-list share codes use:
  `scripts/import-catalog.mjs` appends new ids on each refresh and never reorders the file, and
  `tierList.spec.ts` fails if a catalog item has no slot. Optional fields: `index?` (upstream ordering), `imageURL?`
  (bare filename; resolved to `public/images/<dir>/` by `shared/data/images.ts`), and armor-passive
  extra `passive?`. The catalog has no armor pieces or armor stats — only passives matter. Categories: `primary secondary throwable booster armorPassive` (equipment) and
  stratagem categories (`Supply Eagle Orbital Defense` etc.). Warbonds are `{ code, displayName,
  internalName?, imageURL? }` — they carry no overall tier; only individual items are ranked.
  **Armor passives are a Brasch-exclusive reward channel:** the catalog still carries them (the
  Armory lists them, and the starting kit and SEAF Support Package issue them), but
  `rewardPoolFor` excludes `armorPassive`, so drafts and Field Promotions never draw one (Liberty's
  Cross claims from the full `catalogPoolFor`). Both pools take the difficulty and drop `Vehicles`-tagged
  items below `VEHICLE_UNLOCK_DIFFICULTY`. They are earned through Brasch's Armor Pack (see game-rules.md).
  **Acquisition channels** (`SPECIAL_WARBOND_CODES`: Super Citizen Edition `warbond0`, Superstore
  `warbond1`) are not whole warbonds: their items join a diver's personal pools only when the item
  id is individually declared in `specialItemIds`, never merely because the channel code is set.
- **Seed source:** constants from [Selenestica/hd2-random-strat](https://github.com/Selenestica/hd2-random-strat)
  (MIT) — vendored at `scripts/upstream/` (snapshot commit recorded there), converted to our
  schema by `node scripts/import-catalog.mjs` (re-run after every upstream refresh), attributed in
  `shared/data/` headers and CREDITS. The vendored snapshot spans every released warbond through
  **Helldrivers** (`warbond29`) and **Dune** (`warbond30`, the wiki's Desert Legionnaires). The
  wiki (helldivers.wiki.gg) is the check on upstream: released items it lacks go in the importer's
  `WIKI_ITEMS` (today the Hazmat and Reinforced Concussive Padding passives). Left out on purpose:
  stratagems only lent for an event or a running campaign (Orbital Confetti, Eagle Fly By, the two
  Buzzard strikes), ground-only weapons (SG-88, CQC-72) and the Liberator Legacy (only accounts
  from before 2026-10-27 have it). The three FRV Support boosters grant an
  FRV, so the importer tags them `Vehicles` to hold them back with vehicles; nothing reads that
  tag until the vehicle difficulty gate (PR #135) lands. A catalog refresh that grows a reward or catch-up pool is
  expected to move the seeded golden replay — regenerate goldens (`GRIFFDIVE_UPDATE_GOLDENS=1 pnpm
  test`) instead of treating it as an engine regression.
  The importer regenerates raw JSON, so the committed `shared/data/*.ts` are the output of
  `node scripts/import-catalog.mjs` **followed by `eslint --fix`** (quote/format normalisation).
  Local corrections to a game-truth field (a wrong `antitank` flag, tag or name) go in the importer's
  `ITEM_OVERRIDES`, keyed by item id, so a refresh re-applies them instead of reverting the
  generated data — never hand-edit `shared/data/equipment.ts`. Upstream sometimes corrects an item's
  `internalName`; because catalog ids are upstream names, such a rename is save-breaking and must
  ship with a `SAVE_SCHEMA_VERSION` bump plus an id-remap migration in `shared/engine/saves.ts`
  (and the same remap on stored rooms in `loadRoom`).
  Stratagem SVGs from [Nvigneux/Helldivers-2-Stratagems-icons-svg](https://github.com/nvigneux/Helldivers-2-Stratagems-icons-svg);
  equipment images from [helldivers.wiki.gg](https://helldivers.wiki.gg/wiki/Helldivers_2). Stratagem art ships as `.webp`
  in `public/images/svgs/` (directory name historical); the importer rewrites upstream's `.svg`
  `imageURL`s to `.webp`. Asset
  licensing: respect upstream terms; hot-link or bundle only what the licenses allow.
- **Stratagem codes:** the generated catalog carries no input codes, so they live hand-maintained in
  `shared/data/stratagemCodes.ts`: `STRATAGEM_CODES` keyed by catalog id (U/D/L/R strings), plus
  `MISSION_STRATAGEMS` (Reinforce, Resupply, SOS Beacon, Eagle Rearm, Hellbomb, SEAF Artillery and
  the objective calls) that are code-only and never loot. `HERO_POOL` is their union sorted by id;
  that fixed order is what makes an arcade seed derive the same rounds everywhere, so adding or
  changing a code moves the `hero-rounds` golden. Source: the
  [helldivers.wiki.gg stratagem tables](https://helldivers.wiki.gg/wiki/Stratagems), cross-checked
  against [drizzer14/stratagem-hero](https://github.com/drizzer14/stratagem-hero) (MIT).
  `CLASSIC_HERO_IDS` is the ship cabinet's own launch-day pool, from
  [N4G's in-game list](https://n4g.com/articles/helldivers-2-how-to-unlock-the-strategem-hero-minigame);
  a new warbond never joins it.
  `stratagemCodes.spec.ts` fails the build when a catalog stratagem lacks a code — **a warbond
  refresh must add its codes in the same commit**.
- **Versioning:** `CATALOG_VERSION` bumped whenever items/warbonds change (Helldivers 2 patches add
  warbonds); it restarted at 1 with the beta clean slate. Saves record catalog + engine versions as
  diagnostics; the save-schema version drives migrations (see Save model). From beta the schema is
  frozen — shape changes migrate rather than dropping docs.
