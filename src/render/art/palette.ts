// Style C, "painted sky, crisp clockwork" — the art direction in the game description § 9. Every
// colour the play layer and the painted background use is named here once; the sprite masks map
// their letters onto these names, so a palette change is one edit and the palette test can prove
// no sprite reaches for a colour outside it.

import { artKitFor, type ArtKitName, type PrismKitName } from '../../levels/art-kit.ts'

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

  /** The overlay panel behind the pixel font: opaque, so text sits on one known colour. */
  panel: '#1C1826',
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
 * Per-level themes. 1-1 is absent on purpose: it resolves to the base palette, so its rendered look
 * is unchanged. Each themed level keeps the Echo's cyan and the UI colours.
 */
export const THEMES: Readonly<Record<string, LevelTheme>> = {
  '1-2': {
    ink: {
      // jade ground over plum earth, oxidized bronze machinery
      grassLip: '#1F4634',
      grass: '#3F8A5E',
      grassLit: '#7FC090',
      earth: '#4A2F44',
      earthDark: '#35203A',
      earthLight: '#5E3F52',
      earthPale: '#8A6B80',
      pebble: '#6E4E63',
      brass: '#9A7B45',
      brassDark: '#5E4622',
      brassLight: '#D8B878',
      copper: '#8A5A3A',
      copperDark: '#5A3522',
      copperLight: '#B08060',
      steel: '#3A4A48',
      steelLight: '#60706C',
      steelMid: '#6E7E78',
      steelPale: '#A8B4AC',
      steelDeep: '#2A3834',
      leaf: '#5E9A6A',
      leafDark: '#2F5A3F',
      cloudShade: '#A8B8A8',
    },
    sky: {
      top: '#8FB8A8',
      mid: '#CFE0D4',
      horizon: '#F2E4C8',
      sunGlow: '#FFF0CC',
      farIsland: '#C8DCC8',
      farIslandShade: '#B0CCB4',
      hill: '#C0DCC0',
      hillShade: '#A8C8AC',
      ruin: '#DCCBA0',
      bush: '#B4D0A8',
      bushShade: '#9CB88F',
      haze: '#EDEFE4',
    },
  },
  '1-3': {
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
  '1-4': {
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
  // The secret Relic Vault: amethyst masonry over violet earth, its clockwork gilt and warmed by the
  // vault's own lamps. Every value is a different hex from 1-3's on the same key, and each key's
  // luminance bucket is held level with 1-3's so the hazards stay distinguishable in greyscale.
  '1-S': {
    ink: {
      grassLip: '#4A2F5C',
      grass: '#6A4F8A',
      grassLit: '#C8A8E0',
      earth: '#3A2A4A',
      earthDark: '#2A1F38',
      earthLight: '#5A4A7A',
      earthPale: '#8A7AA8',
      pebble: '#6E5F8A',
      brass: '#D8C87A',
      brassDark: '#8A7A50',
      brassLight: '#F0E0A8',
      copper: '#B07858',
      copperDark: '#7A4A30',
      copperLight: '#D8A080',
      steel: '#3A4A60',
      steelLight: '#6878A0',
      steelMid: '#7A88B0',
      steelPale: '#B8C0D8',
      steelDeep: '#303650',
      leaf: '#6E96A8',
      leafDark: '#3A6A7A',
      cloudShade: '#B8C0C8',
    },
    sky: {
      top: '#9A8AC8',
      mid: '#C8B8E0',
      horizon: '#F0D8E8',
      sunGlow: '#FFE8F0',
      farIsland: '#C8B8E0',
      farIslandShade: '#B0A0D0',
      hill: '#C8B8D8',
      hillShade: '#B0A0C8',
      ruin: '#DCC8D0',
      bush: '#B8A8C8',
      bushShade: '#A090B8',
      haze: '#F0E8F4',
    },
  },
}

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
} as const

/** The kit's own terrain colours, beyond the ground inks every palette already carries. */
export const MEADOW_TERRAIN = {
  earthSeam: '#91492F',
  earthDeep: '#54271D',
  stone: '#CDAA7E',
  stoneLit: '#EFD6A8',
  stoneShade: '#A6825E',
  mortar: '#6E4B36',
} as const

/**
 * World 3's shared ground: what both Prism Hollow looks change in the play layer. The cavern is dark, so
 * the machinery is lifted a step instead of lowered, and the sprite outline goes from brown to ink violet.
 */
const PRISM_INK: Partial<Palette> = {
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
}

/** Look A, "the drowned hall": near-black indigo, lit from below by the water. */
const PRISM_A_THEME: LevelTheme = {
  ink: {
    ...PRISM_INK,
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

/** Look B, "inside the geode": violet haze under a rose skylight, crystal on every side. */
const PRISM_B_THEME: LevelTheme = {
  ink: {
    ...PRISM_INK,
    outline: '#1D0F33',
    grassLip: '#FFD0E2',
    grass: '#573A74',
    grassLit: '#D98BB8',
    earth: '#34234F',
    earthDark: '#221538',
    earthLight: '#4B346C',
    earthPale: '#8062A4',
    pebble: '#654A88',
  },
  sky: {
    top: '#8A5296',
    mid: '#5A3D8C',
    horizon: '#644A98',
    sunGlow: '#94588F',
    cloud: '#6A4A92',
    farIsland: '#553C88',
    farIslandShade: '#4A347C',
    hill: '#4F3A84',
    hillShade: '#443274',
    ruin: '#6A4488',
    bush: '#44306E',
    bushShade: '#3A2962',
    haze: '#6C4488',
  },
}

/** The names both Prism Hollow looks paint with. Rock is dark by rule; what grows in it gives the light. */
export interface PrismPaint {
  readonly rockFar: string
  readonly rockMid: string
  readonly rockNear: string
  readonly rockRim: string
  readonly roseLit: string
  readonly rose: string
  readonly roseDeep: string
  readonly cyanLit: string
  readonly cyan: string
  readonly cyanDeep: string
  readonly violetLit: string
  readonly violet: string
  readonly violetDeep: string
  readonly agate: string
  readonly agateDark: string
  readonly heart: string
  readonly waterLit: string
  readonly water: string
  readonly waterDeep: string
  readonly chain: string
  readonly chainLit: string
  readonly chainShade: string
  readonly capLit: string
  readonly cap: string
  readonly capShade: string
  readonly gill: string
  readonly stem: string
  readonly stemShade: string
}

export const PRISM_PAINT: Readonly<Record<PrismKitName, PrismPaint>> = {
  'prism-hollow-a': {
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
    violetLit: '#B9A2F6',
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
  },
  'prism-hollow-b': {
    rockFar: '#513A86',
    rockMid: '#42306F',
    rockNear: '#2C1D50',
    rockRim: '#8A5CA6',
    roseLit: '#FFC2D6',
    rose: '#EE7FA8',
    roseDeep: '#9C4682',
    cyanLit: '#9CEFF0',
    cyan: '#4FBCD4',
    cyanDeep: '#3A6AA6',
    violetLit: '#CDB2FA',
    violet: '#8A69CC',
    violetDeep: '#573F96',
    agate: '#F0B6C8',
    agateDark: '#7A4B98',
    heart: '#FFE9DC',
    waterLit: '#DDFBFF',
    water: '#7FCBE6',
    waterDeep: '#5480BE',
    chain: '#A98A6E',
    chainLit: '#E6C89A',
    chainShade: '#6E5464',
    capLit: '#A6F4EA',
    cap: '#46BFC6',
    capShade: '#2E7596',
    gill: '#FFF0C0',
    stem: '#D9BEE6',
    stemShade: '#9878B4',
  },
}

/** Fractured basalt. `lip` is the one bright line in the kit's terrain: it marks what Pip can stand on. */
export interface PrismTerrain {
  readonly lip: string
  readonly crust: string
  readonly crustDark: string
  readonly basalt: string
  readonly basaltLit: string
  readonly basaltDark: string
  readonly basaltDeep: string
  readonly crack: string
  readonly vein: string
  readonly veinLit: string
  readonly slab: string
  readonly slabLit: string
}

export const PRISM_TERRAIN: Readonly<Record<PrismKitName, PrismTerrain>> = {
  'prism-hollow-a': {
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
  },
  'prism-hollow-b': {
    lip: '#FFDCE9',
    crust: '#E08DB6',
    crustDark: '#94568F',
    basalt: '#33224E',
    basaltLit: '#47305F',
    basaltDark: '#271A40',
    basaltDeep: '#1C1230',
    crack: '#120A24',
    vein: '#A84C86',
    veinLit: '#F290B6',
    slab: '#A35C98',
    slabLit: '#F5A9C8',
  },
}

const KIT_THEMES: Readonly<Record<ArtKitName, LevelTheme>> = {
  'windmill-meadows': MEADOW_THEME,
  'prism-hollow-a': PRISM_A_THEME,
  'prism-hollow-b': PRISM_B_THEME,
}

/** The kits set in the dark, where the Echo's bright glass does the work its dark edge does by day. */
const DARK_KITS: readonly string[] = Object.keys(PRISM_PAINT)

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
    sky = { ...SKY, ...theme.sky }
    SKIES.set(levelId, sky)
  }
  return sky
}

/** Every palette the game can draw, base included — the greyscale and contrast tests sweep it. */
export function allPalettes(): readonly { id: string; ink: Palette; sky: SkyPalette; dark?: boolean }[] {
  return [
    { id: '1-1', ink: INK, sky: SKY },
    ...Object.keys(THEMES).map((id) => ({ id, ink: paletteFor(id), sky: skyFor(id) })),
    ...Object.entries(KIT_THEMES).map(([name, theme]) => ({
      id: `kit ${name}`,
      ink: { ...INK, ...theme.ink },
      sky: { ...SKY, ...theme.sky },
      dark: DARK_KITS.includes(name),
    })),
  ]
}
