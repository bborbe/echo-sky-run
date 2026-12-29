// Style C, "painted sky, crisp clockwork" — the art direction in the game description § 9. Every
// colour the play layer and the painted background use is named here once; the sprite masks map
// their letters onto these names, so a palette change is one edit and the palette test can prove
// no sprite reaches for a colour outside it.

import { artKitFor, type ArtKitName } from '../../levels/art-kit.ts'

/** The play layer: tiles, sprites, pickups. Pixel art, drawn nearest-neighbour. */
export const INK = {
  /** The 1 px sprite outline (spec § 9). */
  outline: '#2A1E14',

  // Pip
  fur: '#E0582A',
  furShade: '#A63A1C',
  furLight: '#F28A52',
  cream: '#FFF3E2',
  lens: '#6FE6FF',
  white: '#FFFFFF',

  // clockwork
  brass: '#D4A52A',
  brassDark: '#8E6A12',
  brassLight: '#FFE07A',
  copper: '#B5562E',
  copperDark: '#7A3218',
  steel: '#3F4A5C',
  steelLight: '#6B7A90',
  /** Intermediate tones: keep a sprite inside the SC4 24–61 grey band without leaving its family. */
  copperLight: '#CC8A55',
  /** The piston's warning lamp: amber, apart from the brass body so the cue reads as a signal. */
  amber: '#FFB021',
  /**
   * The game's hazard pair — the orange and dark stripes of the press floor under a lift and of the
   * saw's warning in Tempest Works — on the piston's danger dial and crush teeth, so every danger
   * reads the same way.
   */
  hazard: '#F5862B',
  hazardDark: '#20313B',
  steelMid: '#7A8AA0',
  steelPale: '#AEB8C4',
  steelDeep: '#33404F',
  cloudShade: '#A8B4C4',

  // Steam-Turtle skin
  leaf: '#7DBA6A',
  leafDark: '#3F7A44',

  // ground
  grassLip: '#2F5E33',
  grass: '#4F9A4E',
  grassLit: '#8FCB76',
  earth: '#5E4436',
  earthDark: '#46322A',
  earthLight: '#7A5A48',
  earthPale: '#A88A70',
  pebble: '#94705A',

  // the Echo: cyan glass with a bright rim, held by a dark edge so it reads over every layer
  echo: '#9FE8FF',
  echoRim: '#E9FBFF',
  echoEdge: '#15394F',
  /** The ghost's inner lines: Pip's outline and goggle band in a deeper cyan, so the ghost reads as him. */
  echoDeep: '#4FA9CC',

  // the Mushroom
  capRed: '#C8402A',

  // the Glow-Bat (world 3): an ink-violet body lit by a cyan and rose glow, so it reads on the dark
  // Prism Hollow backgrounds as well as on the daylit ones
  violet: '#5B3F9E',
  violetDark: '#33215E',
  violetLight: '#8E6FD8',
  glowCyan: '#7FF4FF',
  glowRose: '#FF7EC8',

  // the Mirror-Slime (world 3): a rose mirror-glass blob on the same violet, with a white reflection,
  // light enough to read on the dark Prism Hollow backgrounds
  rose: '#D0589A',
  roseDark: '#8A2E62',
  roseLight: '#FFB2DA',

  // the refusal cue: a warm red that reads as "no" against the pale sky, deliberately apart from the
  // Echo's cyan so a refused placement never reads as a placed one.
  refuse: '#FF5A4D',

  // the Ferrier (world 2's boss): a captain's navy and the varnished boards of his face
  navy: '#2C4F86',
  navyDark: '#1B3157',
  navyLight: '#5C88C2',
  timber: '#D08E58',
  timberDark: '#96603A',
  timberLight: '#EFC38C',

  /** The panel behind the pixel font. Opaque, so text sits on one known colour; only the level selection draws it at 80 %. */
  panel: '#1C1826',

  // The Thirteenth Hour (the hidden bonus world): snow white, ice blue, slate, pine green, amber windows.
  snow: '#F4F9FF',
  snowShade: '#C6D8EE',
  iceBlue: '#7F9CC4',
  slateBlue: '#33456A',
  slateDeep: '#1A2644',
  pine: '#1F4A3E',
  pineDark: '#143028',
  pineLight: '#2F6A56',
  amberWin: '#FFC65C',
  amberWinLit: '#FFE9A8',
  lampGlass: '#FFC65C',
  lampGlassLit: '#FFE9A8',
  lampGlassDark: '#4E668C',

  // The Dream-Eater: dark plum with pale lamp eyes that open when it smells an Echo.
  plum: '#5A3A62',
  plumDark: '#3A2342',
  plumLight: '#8A5E92',
  plumEye: '#FFE9A8',
} as const

/**
 * The painted background: smooth gradients and blurred shapes, not on the pixel grid. Lifted toward
 * the sky (atmospheric haze), so every play-layer solid sits darker than whatever is behind it.
 */
export const SKY = {
  top: '#86A9E0',
  mid: '#CFCBE8',
  horizon: '#F7DDBA',
  sunGlow: '#FFE8C2',
  cloud: '#FFFFFF',
  farIsland: '#C9BDE2',
  farIslandShade: '#B4A7D6',
  hill: '#C7DCC2',
  hillShade: '#B2CCAC',
  ruin: '#DCC9A6',
  bush: '#A9C8A2',
  bushShade: '#94B98D',
  haze: '#F4EEF2',
} as const

export type InkName = keyof typeof INK

/** Every hex the play layer may use. */
export const INK_HEX: ReadonlySet<string> = new Set(Object.values(INK))

/** A complete play-layer colour table: one hex per ink name. */
export type Palette = Record<InkName, string>

/** A complete painted-background colour table. */
export type SkyPalette = Record<keyof typeof SKY, string>

/**
 * A level's own colours: a partial override of the base play layer and the painted sky. The base is
 * style C, "painted sky, crisp clockwork"; a theme changes hue and value, never the art — the mask
 * catalogue, the tile shapes and every sprite stay byte-identical, so one tileset serves all levels.
 *
 * The Echo's cyan and the UI's `panel`/`refuse` are deliberately not overridden: they are the game's
 * own signals, not a level's identity, and the Echo must read the same in every place.
 */
export interface LevelTheme {
  readonly ink: Partial<Palette>
  readonly sky: Partial<SkyPalette>
}

/**
 * Per-level themes. A level drawn with an art kit (all of World 1) is absent: it takes the kit's colours. The
 * old 1-3 and the old 1-4 keep their own under their debug rooms' ids. Each themed level keeps the Echo's cyan and the UI colours.
 */
export const THEMES: Readonly<Record<string, LevelTheme>> = {
  'test-old-1-3': {
    ink: {
      // cobalt ground over slate earth, ivory highlights
      grassLip: '#1F4A5C',
      grass: '#3F8A9A',
      grassLit: '#8FCFD8',
      earth: '#2A3A5C',
      earthDark: '#1F2A44',
      earthLight: '#3F527A',
      earthPale: '#7A88A8',
      pebble: '#5E6E8A',
      brass: '#C8B878',
      brassDark: '#8A7A4A',
      brassLight: '#F0E4B0',
      copper: '#B08060',
      copperDark: '#7A5238',
      copperLight: '#D0A888',
      steel: '#3A4A6A',
      steelLight: '#6078A0',
      steelMid: '#7A8AA8',
      steelPale: '#B8C4D8',
      steelDeep: '#2A3650',
      leaf: '#5E9AA8',
      leafDark: '#2F6A7A',
      cloudShade: '#B0C0D0',
    },
    sky: {
      top: '#8FB0E0',
      mid: '#B8D8EC',
      horizon: '#F4EFD8',
      sunGlow: '#FFF8E0',
      farIsland: '#C0D0F0',
      farIslandShade: '#A8BCE0',
      hill: '#B0D8E0',
      hillShade: '#98C4D0',
      ruin: '#DCD8C0',
      bush: '#A8D0D0',
      bushShade: '#90B8BC',
      haze: '#F0F4F0',
    },
  },
  'test-old-1-4': {
    ink: {
      // charcoal ground over copper earth, furnace-amber machinery
      grassLip: '#3A3A3E',
      grass: '#4A4A50',
      grassLit: '#7A7A82',
      earth: '#5A2A18',
      earthDark: '#3A1A0E',
      earthLight: '#7A3A22',
      earthPale: '#A8603A',
      pebble: '#7A4A30',
      brass: '#C87A2A',
      brassDark: '#8A4A18',
      brassLight: '#F0A84A',
      copper: '#C86A2A',
      copperDark: '#8A3A14',
      copperLight: '#E89050',
      steel: '#3A3A42',
      steelLight: '#6A6A78',
      steelMid: '#5A5A64',
      steelPale: '#9A9AA8',
      steelDeep: '#2A2A30',
      leaf: '#6A7A4A',
      leafDark: '#4A5A2A',
      cloudShade: '#A89A8A',
    },
    sky: {
      top: '#D0A080',
      mid: '#E8B878',
      horizon: '#F8D090',
      sunGlow: '#FFE0A0',
      farIsland: '#D8B090',
      farIslandShade: '#C89A78',
      hill: '#D8B888',
      hillShade: '#C8A070',
      ruin: '#E0C090',
      bush: '#C8B070',
      bushShade: '#B8A060',
      haze: '#F8E0B0',
    },
  },
}

/**
 * World 3's shared look, Prism Hollow: a near-black indigo cavern, lit from below by its water. The
 * machinery is lifted a step instead of lowered, and the sprite outline goes from brown to ink violet.
 */
export const PRISM_THEME: LevelTheme = {
  ink: {
    outline: '#150E2B',
    brass: '#EDB53F',
    brassDark: '#A97A24',
    copper: '#D8703F',
    copperDark: '#94482C',
    steel: '#5F6E9C',
    steelLight: '#98A9D6',
    steelMid: '#8F9DCB',
    steelPale: '#C6D0EE',
    steelDeep: '#434E7C',
    grassLip: '#D9CCFF',
    grass: '#4A4478',
    grassLit: '#A493E0',
    earth: '#2A264C',
    earthDark: '#1A1734',
    earthLight: '#3D3868',
    earthPale: '#6A62A0',
    pebble: '#544C86',
  },
  sky: {
    top: '#0F0B2A',
    mid: '#1B1F54',
    horizon: '#1C5573',
    sunGlow: '#1F6480',
    cloud: '#2A3470',
    farIsland: '#1F2A60',
    farIslandShade: '#182150',
    hill: '#1B3A66',
    hillShade: '#163056',
    ruin: '#2B3F78',
    bush: '#1A2C58',
    bushShade: '#15244A',
    haze: '#123B58',
  },
}

/** Prism Hollow's scenery paint. Rock is dark by rule; what grows in it gives the light. */
export const PRISM_PAINT = {
  rockFar: '#1D2458',
  rockMid: '#171A45',
  rockNear: '#100F30',
  rockRim: '#31508A',
  roseLit: '#FFB3CF',
  rose: '#D9628F',
  roseDeep: '#7A2F63',
  cyanLit: '#8DF0E6',
  cyan: '#2FB4C4',
  cyanDeep: '#1B5F86',
  violetLit: '#BFA9F8',
  violet: '#6E57BE',
  violetDeep: '#3B2D7A',
  agate: '#8A7AC8',
  agateDark: '#463C86',
  heart: '#CFFBF2',
  waterLit: '#C8FBF4',
  water: '#4FC3D2',
  waterDeep: '#23718F',
  chain: '#6F78A8',
  chainLit: '#A8B3DA',
  chainShade: '#444B78',
  capLit: '#FFA3C2',
  cap: '#E0608E',
  capShade: '#94396E',
  gill: '#FFD9A8',
  stem: '#B7A8DC',
  stemShade: '#7768A8',
  // The shallow well's warm light: amber, apart from the rose of the deep well and the mint of a seed.
  amber: '#F5A742',
  amberLit: '#FFDF9E',
  amberDeep: '#7E4A1E',
  // A crystal on the running line, drawn as rock: the cavern's own basalt tones, never a gem and never a spike.
  stoneLit: '#3B3765',
  stone: '#2D2A4F',
  stoneDeep: '#1F1D3B',
} as const

/** Fractured basalt. `lip` is the one bright line in the kit's terrain: it marks what Pip can stand on. */
export const PRISM_TERRAIN = {
  lip: '#E4DAFF',
  crust: '#8F82CE',
  crustDark: '#5A5096',
  basalt: '#28244A',
  basaltLit: '#3A3564',
  basaltDark: '#1D1A3A',
  basaltDeep: '#15122D',
  crack: '#0C0920',
  vein: '#1F6E8C',
  veinLit: '#38A9BC',
  slab: '#5B509A',
  slabLit: '#A89AE2',
} as const

/**
 * World 1's shared look, Windmill Meadows: cornflower sky, butter-yellow morning light, fresh green
 * over terracotta. Used by every level whose meta declares the kit, in place of its own theme.
 */
export const MEADOW_THEME: LevelTheme = {
  ink: {
    grassLip: '#25562F',
    grass: '#4FA23C',
    grassLit: '#A9DC54',
    earth: '#A9573A',
    earthDark: '#713524',
    earthLight: '#C6744C',
    earthPale: '#E2A878',
    pebble: '#D08E62',
    brass: '#DDA62C',
    copper: '#BC5A30',
  },
  sky: {
    top: '#5F92EA',
    mid: '#A3C8F4',
    horizon: '#FFE7A6',
    sunGlow: '#FFF0B8',
    cloud: '#FFFDF4',
    farIsland: '#A9BFE8',
    farIslandShade: '#94ADDC',
    hill: '#B4DB8A',
    hillShade: '#96C67A',
    ruin: '#F3E8CF',
    bush: '#8CC45E',
    bushShade: '#74AE54',
    haze: '#FFF3CF',
  },
}

/**
 * The Meadows' scenery paint: the landmarks on the painted canvas and the decoration in the play
 * layer. Every colour here is light enough that the Echo's dark edge holds against it — the kit's
 * test sweeps the table — which is also what keeps scenery behind the outlined things that matter.
 */
export const MEADOW_PAINT = {
  cloudShade: '#C9D8F4',
  cloudWarm: '#FFF0CC',
  rangeFar: '#A8C1EC',
  rangeNear: '#9CC8C8',
  field: '#F4D668',
  fieldShade: '#DDBB55',
  meadowLit: '#C6E68C',
  meadow: '#A3D272',
  meadowShade: '#7FB968',
  hedge: '#76AC62',
  hedgeLit: '#9CCB6E',
  tree: '#6FAA58',
  treeLit: '#A2D060',
  path: '#F6E3B4',
  chalk: '#FFF9EA',
  chalkShade: '#D5DBE8',
  chalkDeep: '#B4C0DA',
  plaster: '#FFF6E0',
  plasterShade: '#DCC6AC',
  brick: '#DE9270',
  brickShade: '#C57E62',
  sail: '#EA6652',
  sailLit: '#FA8A70',
  sailShade: '#D9685A',
  timber: '#C0926A',
  timberLit: '#DDB88C',
  window: '#8CA6D2',
  slate: '#86A2D8',

  // A cool red, set apart from Pip's orange fur: he stands among these.
  poppy: '#EC4A50',
  poppyLit: '#FF8A86',
  poppyHeart: '#C06A78',
  stem: '#7DB64C',
  butter: '#FFDB5C',
  butterShade: '#EDB93E',
  fence: '#F4E4C2',
  fenceShade: '#CDB18A',
  ruinLit: '#FBF3DF',
  ruin: '#EADFCB',
  ruinShade: '#CFC6C0',
  petalBlue: '#8FB4F6',
  petalWhite: '#FFFAEC',

  // The village: its cellars, and the water on the mill's wheel.
  cellar: '#D9C6AA',
  cellarLit: '#E9DABF',
  cellarShade: '#C4AE93',
  cellarDeep: '#B09A84',
  // Paler and greener than the Echo, so his cyan stays his own.
  water: '#A6D3EC',
  waterLit: '#E6F6FB',
  waterShade: '#8CBFE0',
  // The wall behind a hanging gear: one quiet tone, so the Echo on it is the brightest thing there.
  limewash: '#F3E2C0',

  // The town's washed walls, and the light in a glasshouse.
  rose: '#F8DDCD',
  roseShade: '#DFBBA8',
  mint: '#E3EDD2',
  mintShade: '#C0CFA9',
  wash: '#DEE8F3',
  washShade: '#B9C9E0',
  pane: '#DDF0EC',
} as const

/** The kit's own terrain colours, beyond the ground inks every palette already carries. */
export const MEADOW_TERRAIN = {
  earthSeam: '#91492F',
  earthDeep: '#54271D',
  stone: '#CDAA7E',
  stoneLit: '#EFD6A8',
  stoneShade: '#A6825E',
  mortar: '#6E4B36',
  // The town: roof tiles in red and slate, glass, and the cloth of an awning.
  roofLit: '#DE7B5E',
  roofTile: '#C2573F',
  roofShade: '#91392B',
  slateLit: '#9AB4E2',
  slateTile: '#6D8BC3',
  slateShade: '#4A6296',
  glassPane: '#C4E4E6',
  glassGlint: '#F1FBF8',
  glassFrame: '#5B8985',
  clothRed: '#D94A40',
  clothBlue: '#4C7CC8',
  clothCream: '#FFF0D0',
  // The great mill's red brick.
  mill: '#BC5B47',
  millLit: '#CC705A',
  millShade: '#A94E3C',
  millJoint: '#9A4435',
} as const

/**
 * World 2's shared look, Brasswater Harbour: turquoise water and sky, warm brass light, weathered
 * timber on navy iron. The ground family here only serves art outside the kit's own terrain, so
 * nothing in a harbour level can fall back to grass.
 */
export const HARBOUR_THEME: LevelTheme = {
  ink: {
    grassLip: '#13233F',
    grass: '#A88A6A',
    grassLit: '#E0CBA6',
    earth: '#27446F',
    earthDark: '#182E52',
    earthLight: '#41689A',
    earthPale: '#C9AC84',
    pebble: '#7E6550',
    brass: '#E2A63A',
    copper: '#BE6234',
  },
  sky: {
    top: '#45AFC4',
    mid: '#A4E0DC',
    horizon: '#FFE2A8',
    sunGlow: '#FFE6A8',
    cloud: '#FFFDF4',
    farIsland: '#A9CFE0',
    farIslandShade: '#92BDD4',
    hill: '#8FC4CC',
    hillShade: '#7DB4C2',
    ruin: '#F1DDB8',
    bush: '#74C2C0',
    bushShade: '#62B2B6',
    haze: '#4FB2B8',
  },
}

/** The harbour's sky late in the afternoon: the sun is lower and warmer, and it is not evening yet. */
export const HARBOUR_AFTERNOON_SKY: Partial<SkyPalette> = {
  top: '#5AA9C4',
  mid: '#C4DDD0',
  horizon: '#FFCF8C',
  sunGlow: '#FFCE82',
}

/** The harbour's scenery paint, under the same rule as `MEADOW_PAINT`: light enough for the Echo's edge. */
export const HARBOUR_PAINT = {
  cloudShade: '#A8D8E0',
  cloudWarm: '#FFE9C4',
  coastFar: '#A6D3DC',
  coastNear: '#8CC2D0',

  // open water, horizon to dockside
  waterPale: '#A9E6DC',
  water: '#6FD0CC',
  waterDeep: '#48B6BE',
  waterNear: '#3BA3B2',
  waterLit: '#C6F3E6',
  glint: '#FFF3C4',

  // the landmarks
  navy: '#6D8DBE',
  navyLit: '#93B0D6',
  navyHaze: '#86A4CC',
  navyPale: '#A9C4DE',
  canvas: '#FFF4DC',
  canvasShade: '#E2D2BC',
  gilt: '#F2BE55',
  giltLit: '#FFE79C',
  giltShade: '#CF9A48',
  wood: '#C79E74',
  woodLit: '#E4C298',
  woodShade: '#AD8662',
  roof: '#58B4B4',
  roofLit: '#86D2CA',
  rock: '#A8AEBE',
  rockShade: '#8C97AE',
  pane: '#FFE08C',

  // dockside
  pile: '#A78B70',
  pileLit: '#CDB08A',
  pileShade: '#93806F',
  hemp: '#EBCB92',
  hempShade: '#C49F68',
  iron: '#8095BC',
  ironLit: '#B4C6E2',
  flagTeal: '#3DBFB4',
  flagNavy: '#6483BC',
  flagGilt: '#FFC94E',
  flagWhite: '#FFFBEF',
  flagCoral: '#F28A78',
  foam: '#E8FBF2',
} as const

/** The harbour's golden evening: its sky, and what every tone of the painted scenery turns to, dark to light. */
export const HARBOUR_DUSK_SKY: SkyPalette = {
  ...SKY,
  ...HARBOUR_THEME.sky,
  top: '#C98BA6',
  mid: '#FFBE82',
  horizon: '#FFE08A',
  sunGlow: '#FFE9A0',
}
export const HARBOUR_DUSK: readonly (readonly [number, string])[] = [
  [0.25, '#7A4670'],
  [0.48, '#B9626C'],
  [0.6, '#E58A5C'],
  [0.72, '#F9B262'],
  [0.86, '#FFDB8C'],
  [1, '#FFF6D4'],
]
/** The light of that evening on what stands in the level. */
export const DUSK_LIGHT = '#FF8A3D'
/** The near water in it. */
export const DUSK_WATER = '#C9745F'

/** The dock itself: weathered boards on a riveted navy girder, sheet piling below, painted cargo. */
export const HARBOUR_TERRAIN = {
  board: '#B2967A',
  boardLit: '#E3D0B0',
  boardShade: '#8A705A',
  seam: '#45352F',
  girder: '#294A78',
  girderLit: '#4F7AAE',
  girderDark: '#182C4E',
  rivet: '#E9B24A',
  rivetLit: '#FFE698',
  sheet: '#8B7260',
  sheetLit: '#A58B74',
  sheetDark: '#6A5548',
  weed: '#3E7F74',
  crate: '#C08F58',
  crateLit: '#E5BC80',
  crateDark: '#87603A',
  teal: '#2E8F94',
  tealLit: '#62C2BC',
  tealDark: '#1D6470',
  stone: '#9A938E',
  stoneLit: '#DDD3C2',
  stoneShade: '#77717A',
} as const

/**
 * World 4's shared look, Tempest Works: the night shift. Halls of dark slate tile with petrol green blocks and a
 * cream frieze, warm lamps, and the storm moonlit in tall windows; outside, the same night over wet roofs.
 */
export const TEMPEST_THEME: LevelTheme = {
  ink: {
    outline: '#0A1822',
    grassLip: '#F2FFFA',
    grass: '#5C8F92',
    grassLit: '#A9DAD3',
    earth: '#3E8482',
    earthDark: '#1D4851',
    earthLight: '#60A7A1',
    earthPale: '#CFE6DB',
    pebble: '#74B5AE',
    brass: '#F0B843',
    brassDark: '#A67A28',
    copper: '#D96F3A',
    copperDark: '#94482A',
    steel: '#5B7488',
    steelLight: '#93AFC0',
    steelMid: '#8AA5B5',
    steelPale: '#C4D8E0',
    steelDeep: '#3D5365',
    leaf: '#8FD07A',
    leafDark: '#4C9457',
  },
  sky: {
    top: '#17374F',
    mid: '#2C6B80',
    horizon: '#3B7884',
    sunGlow: '#42828C',
    cloud: '#3F7F8B',
    farIsland: '#2A5C70',
    farIslandShade: '#224E62',
    hill: '#24566A',
    hillShade: '#1E495C',
    ruin: '#3C7486',
    bush: '#1F4A5C',
    bushShade: '#1A3F50',
    haze: '#1F5063',
  },
}

/** Tempest Works' scenery paint. The wall is dark and even; only lamps and the windows shine. */
export const TEMPEST_PAINT = {
  wall: '#223B50',
  wallLit: '#2C4B62',
  wallDark: '#1B3042',
  wallSeam: '#1A2D3E',
  frame: '#3B5F74',
  frameLit: '#557E90',
  frameDark: '#14273A',
  pipe: '#456E7E',
  pipeLit: '#7CA6AC',
  pipeDark: '#2B4959',
  dial: '#D9EFE5',
  dialMark: '#27404F',
  lamp: '#FF9C3E',
  lampLit: '#FFE0A3',
  lampDeep: '#A4531F',
  drip: '#A8DCE0',

  // the spillway's water, and who lives in it
  pool: '#2B6A8F',
  poolDeep: '#21557A',
  foam: '#BFE4DB',
  eel: '#B4DC78',
  eelDark: '#6B9A50',
  eelBelly: '#EDF5C6',

  // the storm in the windows
  cloudDark: '#27586D',
  cloudMid: '#3B7688',
  cloudPale: '#69A9AD',
  cloudLit: '#B5E2D8',
  ray: '#D2F4E8',
  stackLit: '#4A8394',
  stack: '#24536A',
  stackShade: '#1B4156',
  stackDeep: '#163649',
  farLit: '#4B8B97',
  far: '#2F687B',
  farShade: '#275B6E',
  band: '#C87B45',
  damLit: '#4F8D98',
  dam: '#2C6073',
  damShade: '#214E61',
  waterLit: '#DDF7EE',
  water: '#9CC9C0',
  waterDeep: '#47808A',
  bolt: '#F4FFFB',
} as const

/** Tempest Works' solids: glazed tiles. `lip` is their one bright line: it marks what Pip can stand on. */
export const TEMPEST_TERRAIN = {
  lip: '#F3FFFB',
  wet: '#AADAD2',
  grate: '#5D8F92',
  hole: '#0F2530',
  body: '#3F8583',
  bodyLit: '#4B9490',
  bodyDark: '#2F6C6F',
  bodyDeep: '#21505A',
  seam: '#1B434D',
  panel: '#CFE6DA',
  panelLit: '#E9F6EC',
  panelDark: '#93BDB4',
  hazard: '#F5862B',
  hazardDark: '#20313B',
  glass: '#FFCF7A',
  glassLit: '#FFF0C0',
  glassFrame: '#173843',
  bore: '#0C1D27',
  trim: '#74B5AD',
  trimLit: '#A8DDD3',
  trimDark: '#245257',
} as const

/**
 * World 5, Crown of Hours: the last minutes before sunset. There is no blue in the sky, so the Echo is the one cool
 * thing in the picture, and it stays a middle tone behind the play height, so he is also the brightest.
 */
export const CROWN_THEME: LevelTheme = {
  ink: {
    outline: '#1A1330',
    grassLip: '#FFF7E2',
    grass: '#38346C',
    grassLit: '#F6E6C6',
    earth: '#2B2858',
    earthDark: '#1A183B',
    earthLight: '#4A4580',
    earthPale: '#E2C9A4',
    pebble: '#D79B35',
    brass: '#D79B35',
    brassDark: '#93602A',
    brassLight: '#FFD873',
    steel: '#443D7C',
    steelLight: '#6A62A4',
    steelMid: '#5A5488',
    steelPale: '#C9BFD6',
    steelDeep: '#2E2A5C',
    leaf: '#4A4580',
    leafDark: '#2B2858',
  },
  sky: {
    top: '#AC87A6',
    mid: '#DDAEA0',
    horizon: '#F6D6A8',
    sunGlow: '#F7D08E',
    cloud: '#F6D9B4',
    farIsland: '#B98CA0',
    farIslandShade: '#A97E98',
    hill: '#D3A49C',
    hillShade: '#C69696',
    ruin: '#DDB08C',
    bush: '#CC9C98',
    bushShade: '#BE8E94',
    haze: '#EBC4A6',
  },
}

/** Crown of Hours' scenery paint: warm all through, and nothing in it as bright as the Echo's glass but the sun's own light. */
export const CROWN_PAINT = {
  sun: '#FFE3A2',
  sunCore: '#FFF4D2',
  ray: '#FFE7B8',
  dial: '#EFC690',
  dialLit: '#FCE0A8',
  dialShade: '#C68F5E',
  dialMark: '#A9703F',
  hand: '#B47A44',
  barLit: '#F3CDA2',
  barShade: '#BE8C98',
  cloudRim: '#FFEFD0',
  cloudLit: '#F3CFB0',
  cloud: '#DDB09E',
  cloudShade: '#CE9E9A',
  cloudDeep: '#BE8E98',
  isleLit: '#CDA08E',
  isle: '#B78A98',
  isleShade: '#A07590',
  meadow: '#B4B07E',
  shore: '#C8AE9A',
  crystal: '#B692B4',
  crystalLit: '#D0AEC8',
  works: '#A48E98',
  worksLit: '#C2ACA8',
  wall: '#F6DDBC',
  sail: '#C46468',
  lamp: '#FFF2CC',

  // under the clouds: the evening sinks into dusk, so a pit is deep at first sight
  deepLit: '#B58295',
  deep: '#8F6385',
  deeper: '#6A4A74',
  deepest: '#4A3560',

  // the palace, seen through the haze
  stone: '#D2A09E',
  stoneLit: '#F3CDAE',
  stoneShade: '#B4849A',
  stoneDeep: '#99708E',
  pane: '#FFE9B4',
  roof: '#D79A5A',
  roofLit: '#F6CC84',
  roofShade: '#A8704C',
  velvet: '#A82E48',
  velvetLit: '#C64E5C',
  face: '#FFF1D2',
  numeral: '#6E4866',

  /** The dusk that fills a pit. */
  pit: '#2E2148',

  /** The piece of night an Echo brings with him. */
  night: '#2A2C6A',
} as const

/** Inside the palace: rose stone in evening light, ivory frames, velvet and gold. None of it is as dark as a solid's edge. */
export const CROWN_DECOR = {
  wall: '#D2AB9E',
  wallLit: '#E6C4A8',
  wallSeam: '#C49A94',
  panel: '#B78C8E',
  panelLit: '#CFA598',
  panelSeam: '#A2788A',
  post: '#CBA196',
  postLit: '#F0D4B2',
  postShade: '#AB8088',
  frame: '#F3DCBA',
  frameShade: '#B98F92',
  mullion: '#85607A',
  gilt: '#DDA850',
  giltLit: '#FBDB92',
  giltShade: '#AA7844',
  velvet: '#9C2540',
  velvetLit: '#BE4456',
  velvetShade: '#741A34',
  ivory: '#FBEBCB',
  ink: '#6E4866',
  sand: '#E9BE6E',
} as const

/** Crown of Hours' solids: dark lacquer under an ivory ledge. `lip` is the one bright line: it marks what Pip can stand on. */
export const CROWN_TERRAIN = {
  lip: '#FFF7E2',
  lipShade: '#E2C9A4',
  gold: '#D79B35',
  goldLit: '#FFD873',
  goldDark: '#93602A',
  goldDeep: '#5E3B2A',
  shine: '#4A4580',
  body: '#38346C',
  bodyDark: '#2B2858',
  bodyDeep: '#221F49',
  bodyNight: '#1A183B',
} as const

/**
 * The Thirteenth Hour: the blue hour before sunrise. The sky is deep navy with stars and no moon; the
 * ground is snow white over ice-blue and slate. It is a dark kit: the Echo's pale glass carries him,
 * not his dark edge (see `echo-visibility.test.ts`).
 */
export const THIRTEENTH_THEME: LevelTheme = {
  ink: {
    outline: '#0A1024',
    grassLip: '#F4F9FF',
    grass: '#33456A',
    grassLit: '#EAF2FF',
    earth: '#243356',
    earthDark: '#1A2644',
    earthLight: '#4E668C',
    earthPale: '#C6D8EE',
    pebble: '#7F9CC4',
    brass: '#6A7A9C',
    brassDark: '#3E4C68',
    brassLight: '#A8C0E0',
    steel: '#2A3752',
    steelLight: '#7F9CC4',
    steelMid: '#56688A',
    steelPale: '#C6D8EE',
    steelDeep: '#1A2644',
    leaf: '#1F4A3E',
    leafDark: '#143028',
  },
  sky: {
    top: '#070D24',
    mid: '#13224C',
    horizon: '#2C3F70',
    sunGlow: '#2C3F70',
    cloud: '#22345F',
    farIsland: '#1A2A52',
    farIslandShade: '#16244A',
    hill: '#1E2F58',
    hillShade: '#18284E',
    ruin: '#263A66',
    bush: '#1C2C54',
    bushShade: '#18264A',
    haze: '#33466F',
  },
}

/**
 * The Crown of Hours (World 5) palette: the gold the Royal Beetle and the Royal Chaser wear there. The
 * Thirteenth Hour's look keeps its World 5 enemies (and the goal flag) in these golds: its own palette
 * turns brass to slate, which would grey them out.
 */
export const CROWN_INK: Palette = { ...INK, ...CROWN_THEME.ink }

/** True for The Thirteenth Hour's palette (snow ground, slate brass): the look that must not recolour World 5's gold. */
export function isThirteenthPalette(palette: Palette): boolean {
  return palette.grassLip === THIRTEENTH_THEME.ink.grassLip && palette.brass === THIRTEENTH_THEME.ink.brass
}

/** The Thirteenth Hour's scenery paint: stars, a thin pale-gold horizon, snow hills and the sleeping town. */
export const THIRTEENTH_PAINT = {
  starDim: '#8FA8D8',
  star: '#DCE8FF',
  starWarm: '#FFF0C8',
  horizonLine: '#E9D8A6',
  horizonGlow: '#3A4F80',
  hillFar: '#1A2A52',
  hillFarLit: '#243A68',
  hillMid: '#20325C',
  hillMidLit: '#B9CCE6',
  hillMidShade: '#16244A',
  town: '#16244A',
  townLit: '#22345F',
  roofSnow: '#C6D8EE',
  roofSnowShade: '#8FA8C8',
  window: '#FFC65C',
  windowLit: '#FFE9A8',
  pine: '#12203E',
  pineLit: '#1E3358',
  nearSnow: '#2A3C66',
  nearSnowLit: '#3A4F80',
  light: '#8FB0D8',
} as const

/** The Thirteenth Hour's solids: snow white over ice blue and slate. `lip` is the snow line Pip stands on. */
export const THIRTEENTH_TERRAIN = {
  lip: '#F4F9FF',
  lipShade: '#C6D8EE',
  snowDeep: '#9FB8D8',
  ice: '#7F9CC4',
  iceDark: '#4E668C',
  shine: '#8FB0D8',
  body: '#33456A',
  bodyDark: '#243356',
  bodyDeep: '#1A2644',
  bodyNight: '#121C36',
} as const

/** The Thirteenth Hour's decoration: snow roofs, timber walls, amber windows, pine shutters, stone, brass, dark lamp posts. */
export const THIRTEENTH_DECOR = {
  wall: '#5A4450',
  wallLit: '#7A5E62',
  wallShade: '#3E3040',
  beam: '#3A2C36',
  roofSnow: '#B9CCE6',
  roofSnowShade: '#8FA8C8',
  roofSnowDeep: '#6E86A8',
  roofSlate: '#3A4C6E',
  roofSlateLit: '#556A90',
  windowAmber: '#FFC65C',
  windowAmberLit: '#FFE9A8',
  windowAmberDark: '#C8893A',
  windowDark: '#2A3752',
  shutterPine: '#1F4A3E',
  shutterPineLit: '#2F6A56',
  shutterPineDark: '#143028',
  door: '#2A4A44',
  stone: '#4A5878',
  stoneLit: '#6A7A9C',
  stoneShade: '#323E5C',
  stoneDeep: '#202A44',
  clockFace: '#FFE9B0',
  clockInk: '#1A2238',
  bell: '#D4A52A',
  bellLit: '#FFE07A',
  bellDark: '#8E6A12',
  post: '#1A2744',
  postLit: '#4E668C',
  postShade: '#0E1730',
  snowCap: '#B9CCE6',
  glow: '#FFD98A',
} as const

const KIT_THEMES: Readonly<Record<ArtKitName, LevelTheme>> = {
  'windmill-meadows': MEADOW_THEME,
  'brasswater-harbour': HARBOUR_THEME,
  'prism-hollow': PRISM_THEME,
  'tempest-works': TEMPEST_THEME,
  'crown-of-hours': CROWN_THEME,
  'thirteenth-hour': THIRTEENTH_THEME,
}

/** The theme a level draws with: its art kit's when it declares one, else its own, else none. */
function themeFor(levelId: string): LevelTheme | undefined {
  const kit = artKitFor(levelId)
  return kit !== undefined ? KIT_THEMES[kit.name] : THEMES[levelId]
}

/**
 * Resolved tables, one per level. A caller may hold the result (the renderer compares it by
 * identity to decide whether a level changed), so the same id must return the same object.
 */
const PALETTES = new Map<string, Palette>()
const SKIES = new Map<string, SkyPalette>()

/**
 * The play-layer palette a level draws with. 1-1 and any unknown id get the base, so 1-1's rendered
 * look is exactly what it was before themes existed.
 */
export function paletteFor(levelId: string): Palette {
  const theme = themeFor(levelId)
  if (theme === undefined) return INK
  let palette = PALETTES.get(levelId)
  if (palette === undefined) {
    palette = { ...INK, ...theme.ink }
    PALETTES.set(levelId, palette)
  }
  return palette
}

/** The painted-sky palette a level draws with. Unknown ids (and 1-1) get the base. */
export function skyFor(levelId: string): SkyPalette {
  const theme = themeFor(levelId)
  if (theme === undefined) return SKY
  let sky = SKIES.get(levelId)
  if (sky === undefined) {
    const kit = artKitFor(levelId)
    const late = kit?.name === 'brasswater-harbour' && kit.light === 'afternoon'
    sky = { ...SKY, ...theme.sky, ...(late ? HARBOUR_AFTERNOON_SKY : {}) }
    SKIES.set(levelId, sky)
  }
  return sky
}

/** Every palette the game can draw, base included — the greyscale and contrast tests sweep it. */
export function allPalettes(): readonly { id: string; ink: Palette; sky: SkyPalette }[] {
  return [
    { id: '1-1', ink: INK, sky: SKY },
    ...Object.keys(THEMES).map((id) => ({ id, ink: paletteFor(id), sky: skyFor(id) })),
    ...Object.entries(KIT_THEMES).map(([name, theme]) => ({
      id: `kit ${name}`,
      ink: { ...INK, ...theme.ink },
      sky: { ...SKY, ...theme.sky },
    })),
  ]
}
