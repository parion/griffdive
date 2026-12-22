// Original two-tone glyphs for the mission calls, which have no catalog art.
// Drawn on the catalog's own grid (a framed 96×96 tile, coloured body under a
// cream detail) so both kinds sit in the same queue.
export interface MissionCallArt {
  body: string
  detail?: string
  // Cream open strokes (signal arcs, shock waves).
  waves?: string
}

export const MISSION_CALL_ART: Readonly<Record<string, MissionCallArt>> = {
  reinforce: {
    body: 'M16 30h9v18h7L20.5 64 9 48h7zM71 30h9v18h7L75.5 64 64 48h7z',
    detail: 'M48 16a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM35 38h26v26h-5v18H50V66h-4v16h-6V64h-5z',
  },
  resupply: {
    body: 'M16 46h64v8H16zM20 58h22v8h12v-8h22v24H20z',
    detail: 'M24 24l5-9 5 9v18H24zM43 24l5-9 5 9v18H43zM62 24l5-9 5 9v18H62z',
  },
  sosBeacon: {
    body: 'M45 40h6l5 20h10v8H58l3 14H35l3-14H30v-8h10z',
    detail: 'M48 22a8 8 0 1 1 0 16 8 8 0 0 1 0-16z',
    waves: 'M33 17a18 18 0 0 0 0 26M63 17a18 18 0 0 1 0 26M23 11a30 30 0 0 0 0 38M73 11a30 30 0 0 1 0 38',
  },
  eagleRearm: {
    body: 'M48 12l7 16v12l29 20v9l-29-7v10l9 7v5H32v-5l9-7V62l-29 7v-9l29-20V28z',
    detail: 'M66 14h8v9h9v8h-9v9h-8v-9h-9v-8h9zM45 34h6v26h-6z',
  },
  hellbomb: {
    body: 'M48 12l38 68H10z',
    detail: 'M39 32h18v9h-5v5l7 6v12l-7 11h-8l-7-11V52l7-6v-5h-5z',
  },
  seafArtillery: {
    body: 'M20 52l38-28 7 10-26 19a14 14 0 1 1-19 0zM42 66h36v8H42zM14 78h68v5H14z',
    detail: 'M66 13l17-1-6 16-8 1-4-6zM29 60a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  },
  superEarthFlag: {
    body: 'M18 12h7v72h-7zM29 17c17-8 29 8 53 0v36c-24 8-36-8-53 0z',
    detail: 'M55 24a11 11 0 1 1 0 22 11 11 0 0 1 0-22z',
  },
  uploadData: {
    body: 'M12 50h16v18h40V50h16v32H12z',
    detail: 'M48 14l22 24H57v22H39V38H26z',
  },
  seismicProbe: {
    body: 'M36 12h24v8H36zM41 24h14v26l-7 14-7-14zM12 80h72v4H12z',
    waves: 'M36 58a16 16 0 0 0 24 0M28 64a27 27 0 0 0 40 0',
  },
  sssdDelivery: {
    body: 'M12 13h38l8 8v62H12zM20 73v6h5v-6zM30 73v6h5v-6zM40 73v6h5v-6z',
    detail: 'M20 21h22v13H20zM46 45h15V34l22 19-22 19V61H46z',
  },
}
