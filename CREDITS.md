# Credits

Griffdive stands on the work of the Helldivers community. Thank you.

## Equipment data + default tiers

- Source: [Selenestica/hd2-random-strat](https://github.com/Selenestica/hd2-random-strat) by
  Selenestica — MIT license.
- Vendored snapshot: `scripts/upstream/`, upstream commit
  `f84e870200dc0e174bddd6da89f8ecac9eac58bf`.
- Converted to the Griffdive schema by `scripts/import-catalog.mjs` into `shared/data/`.
  Regenerate with: `node scripts/import-catalog.mjs`.

## Live war data (Major Orders)

- Major Order, planet ownership and warp links: [api.helldivers2.dev](https://api.helldivers2.dev)
  (`/api/v1/assignments`, `/api/v1/planets`) — a community-run, unofficial, unauthenticated API.
- Planet → faction and liberation percentage:
  [helldiverstrainingmanual.com](https://helldiverstrainingmanual.com) (`/api/v1/war/campaign`).
- Both feed `server/utils/major-order.ts`, fetched server-side and cached; when they fail or an
  order doesn't decode, setup falls back to the manual front picker. Griffdive is not affiliated
  with either project.

## Interface icons

- [Lucide](https://lucide.dev/) — ISC License, via `@iconify-json/lucide` and `@nuxt/icon`; only the
  glyphs the app uses are bundled into the client.

## Stratagem icons

- [Nvigneux/Helldivers-2-Stratagems-icons-svg](https://github.com/nvigneux/Helldivers-2-Stratagems-icons-svg).
- Bundled in `public/images/svgs/` (imported via the Penitent Crusade asset bundle); resolved to
  URLs by `shared/data/images.ts`. The stratagem art has since been replaced with an updated set of
  `.webp` renders (the directory name is historical); the sample icons remain SVG.
- The DI-2 Shield Piercer and BOM-30 Stone Burner icons, which upstream lacks, are `.webp` renders of
  the [helldivers.wiki.gg](https://helldivers.wiki.gg) SVGs.

## Stratagem input codes + the arcade

- Codes: the stratagem tables on [helldivers.wiki.gg](https://helldivers.wiki.gg/wiki/Stratagems),
  cross-checked against [drizzer14/stratagem-hero](https://github.com/drizzer14/stratagem-hero)
  (MIT). Hand-maintained in `shared/data/stratagemCodes.ts`.
- Which stratagems the ship's own cabinet deals:
  [N4G](https://n4g.com/articles/helldivers-2-how-to-unlock-the-strategem-hero-minigame).
- The Redemption / Drill arcade is modelled on Stratagem Hero, the arcade cabinet aboard the Super
  Destroyer in Helldivers 2 (Arrowhead Game Studios); drizzer14's web version showed how well it
  plays in a browser. Griffdive's arcade is its own code.
- The mission-call icons (Reinforce, Resupply, Eagle Rearm and the rest) are original Griffdive art,
  in `app/utils/missionCallArt.ts`.

## Equipment images

- [helldivers.wiki.gg](https://helldivers.wiki.gg/wiki/Helldivers_2).
- Bundled in `public/images/{equipment,armorpassives,warbonds,difficulty,faction}/` (imported
  via the Penitent Crusade asset bundle); resolved to URLs by `shared/data/images.ts`.
- These are Arrowhead/Sony game renders reproduced for non-commercial fan use; see Intellectual
  property below.

## Faction strains

- Subfaction names, flavor and emblems: [helldivers.wiki.gg/Factions](https://helldivers.wiki.gg/wiki/Factions)
  (CC BY-NC-SA 4.0) — paraphrased into `shared/data/strains.ts`; the emblems are bundled in
  `public/images/strains/` (many traced by Dogo314) and resolved by `shared/data/images.ts`.
  Griffdive is non-commercial, so the license's non-commercial term is satisfied.

## Platform marks

- Steam and Ko-fi logo marks (`simple-icons:steam`, `simple-icons:kofi`):
  [Simple Icons](https://simpleicons.org/) — CC0 1.0. Steam is a trademark of Valve Corporation; the
  mark labels the host's Steam lobby link only. Ko-fi is a trademark of Ko-fi Labs; the mark labels
  the tip link only.

## Fonts

- Body/UI typeface: [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) by Cadson Demak —
  SIL Open Font License 1.1. Free stand-in for Helldivers 2's FS Sinclair (Monotype). Its 400 and
  600 latin subsets are also embedded in `deploy/fider/custom.css` for the feedback board.
- Display typeface: [Archivo](https://fonts.google.com/specimen/Archivo) by Omnibus-Type —
  SIL Open Font License 1.1 (bundled with the font file in `public/fonts/`). Free stand-in for
  Helldivers 2's Swiss 721, used with `font-stretch: 125%` (Archivo's width axis reaches 125%,
  approximating Swiss 721 Extended).

## Game systems inspiration

- [Penitent Crusade](https://helldivers2challenges.com/penitentcrusade/) campaign ladder
  (hd2-random-strat, MIT).
- The community Wheel of Misfortune challenge video (see AGENTS.md design north star).
- Hades' Pact of Punishment risk economy, Deep Rock Galactic mutator design, Dead Cells
  cursed-biome legibility, Balatro rarity-class guarantees, Slay the Spire 2 co-op risk model.

## Intellectual property

Griffdive is a fan project. Helldivers and Helldivers 2 are trademarks of Sony Interactive
Entertainment / Arrowhead Game Studios. Griffdive is not affiliated with or endorsed by them.
Non-commercial, no ads, no monetization.
