// Tile-sized props: the ? block, the Mushroom, the flags and the Echo sign. All 16 px wide.

import { outlined, type Keys, type Mask } from './mask.ts'

export const BLOCK_KEYS: Keys = {
  o: 'outline',
  a: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  q: 'steel',
  Q: 'steelLight',
  r: 'copper',
  w: 'white',
  k: 'copperDark',
}

/** A brass ? block with rivets; the shimmer sweeps across over 3 frames. */
export const QBLOCK_FULL: readonly Mask[] = [
  [
    'oooooooooooooooo',
    'ohhhhhhhhhhhhhao',
    'ohraaaaaaaaaarso',
    'ohaaaaqqqqaaaaso',
    'ohaaaqqQQqqaaaso',
    'ohaaaqqaaqqaaaso',
    'ohaaaaaaaqqaaaso',
    'ohaaaaaaqqaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaaaaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohraaaaaaaaaarso',
    'oassssssssssssso',
    'oooooooooooooooo',
  ],
  [
    'oooooooooooooooo',
    'ohhhhhhhhhhhhhao',
    'ohrahaaaaaaaarso',
    'ohahhaqqqqaaaaso',
    'ohhhaqqQQqqaaaso',
    'ohhaaqqaaqqaaaso',
    'ohaaaaaaaqqaaaso',
    'ohaaaaaaqqaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaaaaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohraaaaaaaaaarso',
    'oassssssssssssso',
    'oooooooooooooooo',
  ],
  [
    'oooooooooooooooo',
    'ohhhhhhhhhhhhhao',
    'ohraaaaaaaaaarso',
    'ohaaaaqqqqaaaaso',
    'ohaaaqqQQqqaaaso',
    'ohaaaqqaaqqaaaso',
    'ohaaaaaaaqqaaaso',
    'ohaaaaaaqqaahaso',
    'ohaaaaaqqaahhaso',
    'ohaaaaaqqahhaaso',
    'ohaaaaaaahhaaaso',
    'ohaaaaaqqhaaaaso',
    'ohaaaaaqqaaaaaso',
    'ohraaaaaaaaaarso',
    'oassssssssssssso',
    'oooooooooooooooo',
  ],
]

/** An emptied block: dark bronze, rivets, no glyph. */
export const QBLOCK_USED: Mask = [
  'oooooooooooooooo',
  'osssssssssssssko',
  'osaksssssssskako',
  'oskssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'osssssssssssssko',
  'oskssssssssssko',
  'osaksssssssskako',
  'okkkkkkkkkkkkkko',
  'oooooooooooooooo',
].map((row) => row.padEnd(16, 'o'))

export const MUSHROOM_KEYS: Keys = {
  o: 'outline',
  r: 'capRed',
  k: 'copperDark',
  w: 'cream',
  W: 'white',
  e: 'outline',
}

/** The Mushroom: a red cap with cream spots on a cream stem. */
export const MUSHROOM: Mask = [
  '................',
  '.....oooooo.....',
  '...oorrrWWrroo..',
  '..orrrrrWWrrrro.',
  '.orWWrrrrrrrWWro',
  '.orWWrrrrrrrWWro',
  'orrrrrrrrrrrrrro',
  'orrrrWWrrrWWrrro',
  'okrrrWWrrrWWrrko',
  '.okkkkkkkkkkkko.',
  '..oowwwwwwwwoo..',
  '...owweewwewo...',
  '...owweewwewo...',
  '...owwwwwwwwo...',
  '....owwwwwwo....',
  '.....oooooo.....',
].map((row) => row.replace(/e/g, 'o'))

export const FLAG_KEYS: Keys = {
  o: 'outline',
  a: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  g: 'grass',
  G: 'grassLit',
  w: 'cream',
  b: 'fur',
  f: 'steel',
  F: 'steelLight',
}

/**
 * The checkpoint: a brass pole with a pennant, 16×48 (three tiles, its base tile at the bottom).
 * Grey until claimed, green after; the pennant waves over 3 frames.
 */
function checkpoint(pennant: readonly string[]): Mask {
  const pole = '.......oho......'
  const rows: string[] = [
    '......oooo......',
    '.....ohhaao.....',
    '.....ohaaso.....',
    '......osso......',
    ...pennant,
  ]
  while (rows.length < 45) rows.push(pole)
  rows.push('.....oaaaso.....', '....oassssso....', '....ooooooo.....')
  return rows.map((r) => r.slice(0, 16).padEnd(16, '.'))
}

const PENNANT_CLAIMED: readonly (readonly string[])[] = [
  ['.......ohoooo...', '.......ohgGGgoo.', '.......ohgGggggo', '.......ohggggoo.', '.......ohoooo...'],
  ['.......ohooo....', '.......ohgGGooo.', '.......ohgGggggo', '.......ohgggggo.', '.......ohooooo..'],
  ['.......ohoooo...', '.......ohgGggoo.', '.......ohgGgggo.', '.......ohggggggo', '.......ohoooooo.'],
]

const PENNANT_OPEN: readonly (readonly string[])[] = PENNANT_CLAIMED.map((p) =>
  p.map((row) => row.replace(/g/g, 'f').replace(/G/g, 'F')),
)

export const CHECKPOINT_OPEN: readonly Mask[] = PENNANT_OPEN.map(checkpoint)
export const CHECKPOINT_CLAIMED: readonly Mask[] = PENNANT_CLAIMED.map(checkpoint)

/** The goal: a taller pole with a gear finial and a cream banner bearing Pip's orange mark. 16×48. */
function goal(banner: readonly string[]): Mask {
  const pole = '.......oho......'
  const rows: string[] = [
    '.....o.oo.o.....',
    '....ohoahoao....',
    '.....oaoosao....',
    '....oaao.oaso...',
    '.....oaoosao....',
    '....ohoasoao....',
    '.....o.oo.o.....',
    ...banner,
  ]
  while (rows.length < 45) rows.push(pole)
  rows.push('.....oaaaso.....', '....oassssso....', '....ooooooo.....')
  return rows.map((r) => r.slice(0, 16).padEnd(16, '.'))
}

const BANNERS: readonly (readonly string[])[] = [
  [
    '.......ohooooooo',
    '.......ohwbwwbwo',
    '.......ohwbbbbwo',
    '.......ohwaaaawo',
    '.......ohwwbbwwo',
    '.......ohooooooo',
  ],
  [
    '.......ohoooooo.',
    '.......ohwbwwbwo',
    '.......ohwbbbbwo',
    '.......ohwaaaawo',
    '.......ohwwbbwo.',
    '.......ohoooooo.',
  ],
  [
    '.......ohooooo..',
    '.......ohwbwwboo',
    '.......ohwbbbbwo',
    '.......ohwaaaawo',
    '.......ohwwbbwwo',
    '.......ohwwwwwwo',
    '.......ohooooooo',
  ],
]

export const GOAL_FLAG: readonly Mask[] = BANNERS.map(goal)

export const SIGN_KEYS: Keys = {
  o: 'outline',
  p: 'earthLight',
  P: 'pebble',
  d: 'earthDark',
  a: 'brass',
  c: 'cream',
  q: 'steel',
}

/**
 * The Echo sign: a wooden plate on a post, showing C / Y (keyboard and pad). 16×32, the post's foot
 * on the sign's own tile. The letters are 3×5 glyphs stamped into the plate.
 */
export const SIGN: Mask = [
  '................',
  'oooooooooooooooo',
  'oaPPPPPPPPPPPPao',
  'oPpppppppppppppo',
  'oPpqqqppqpqpqppo',
  'oPpqpppqppqpqppo',
  'oPpqppqpppqqqppo',
  'oPpqppqppppqpppo',
  'oPpqqqqppppqpppo'.slice(0, 16),
  'oPpppppppppppppo',
  'oaddddddddddddao',
  'oooooooooooooooo',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '......opPo......',
  '.....oppPPo.....',
  '....oppppPPo....',
  '....odddddddo...'.slice(0, 16),
  '....ooooooooo...'.slice(0, 16),
]

/**
 * The hint stone's mark: an amber diamond, deliberately not a `?`. The stone teaches help; the `?`
 * block dispenses an item. Drawn as the `?` block's own sprite — even translucent and lifted — the
 * mark still read as the object it introduces, so the operator learned the wrong lesson from it
 * (2026-11-29: "the second ? does not show anything"). A diamond cannot be mistaken for a block.
 */
export const HINT_MARK_KEYS: Keys = {
  o: 'outline',
  a: 'brass',
  h: 'brassLight',
  s: 'brassDark',
}

export const HINT_MARK: Mask = [
  '................',
  '................',
  '.......aa.......',
  '......hhaa......',
  '.....hhhaaa.....',
  '....hhhhaaaa....',
  '...hhhhaaaaaa...',
  '..hhhhssaaaaaa..',
  '..hhhhssaaaaaa..',
  '...hhhhaaaaaa...',
  '....hhhhaaaa....',
  '.....hhhaaa.....',
  '......hhaa......',
  '.......aa.......',
  '................',
  '................',
]

// ---- World 1's Echo switch, Echo door, pistons and windmills (spec § 4) --------------------------

export const ECHO_SWITCH_KEYS: Keys = {
  o: 'outline',
  s: 'steelMid',
  S: 'steelPale',
  e: 'echo',
  c: 'copper',
}

/** The Echo switch: a blue-geared plate that lights while pressed. 16×16, tile-sized. */
export const ECHO_SWITCH: Mask = [
  '..oo........oo..',
  '..oso......oso..',
  '..ossoooooosso..',
  '..osssssssssso..',
  '.osssSeeeesssso.',
  '.osssSeeeesssso.',
  'osssseeeeeesssso',
  'osssseeeeeesssso',
  '.osssSeeeesssso.',
  '.osssSeeeesssso.',
  '..osssssssssso..',
  '..ossoooooosso..',
  '..oso......oso..',
  '..oo........oo..',
  '................',
  '................',
]

/**
 * The secret switch: the Echo switch's plate in brass rather than echo-blue, so a switch that
 * unlocks the secret level reads as its own thing at a glance. Same 16×16 mask; only the ink differs.
 */
export const SECRET_SWITCH_KEYS: Keys = {
  o: 'outline',
  s: 'brassDark',
  S: 'brassLight',
  e: 'brass',
  c: 'copper',
}

export const SECRET_SWITCH: Mask = ECHO_SWITCH

export const ECHO_DOOR_KEYS: Keys = ECHO_SWITCH_KEYS

/** The Echo door: a steel portal banded in cyan light, three tiles tall. 16×48. */
function echoDoorMask(): Mask {
  const rows: string[] = []
  rows.push('oooooooooooooooo')
  rows.push('oSSSSSSSSSSSSSSo')
  rows.push('oSssssssssssssSo')
  for (let panel = 0; panel < 3; panel++) {
    rows.push('oSseeeeeeeeeeSSo')
    for (let i = 0; i < 12; i++) rows.push('oSssssssssssssSo')
    rows.push('oSseeeeeeeeeeSSo')
  }
  rows.push('oSssssssssssssSo')
  rows.push('oSSSSSSSSSSSSSSo')
  rows.push('oooooooooooooooo')
  return rows
}

export const ECHO_DOOR: Mask = echoDoorMask()

export const PISTON_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  S: 'steel',
  c: 'copper',
}

/** One row of the piston's 36-wide body: an outlined brass block with steel bands. */
function pistonBodyRow(y: number, h: number): string {
  const W = 36
  if (y === 0 || y === h - 1) return 'o'.repeat(W)
  if (y === 1) return 'o' + 'h'.repeat(W - 2) + 'o'
  if (y === h - 2) return 'o' + 's'.repeat(W - 2) + 'o'
  const inner = y % 6 === 0 ? 'S'.repeat(W - 2) : 'b'.repeat(W - 2)
  return 'o' + inner + 'o'
}

/** The piston: a 36×36 brass block, plus an 8-wide steel rod out the top when extended. */
function pistonMask(bodyH: number, rodH: number): Mask {
  const W = 36
  const rows: string[] = []
  if (rodH > 0) {
    const rodW = 8
    const pad = (W - rodW) / 2
    for (let y = 0; y < rodH; y++) rows.push('.'.repeat(pad) + 'o' + 'S'.repeat(rodW - 2) + 'o' + '.'.repeat(pad))
  }
  for (let y = 0; y < bodyH; y++) rows.push(pistonBodyRow(y, bodyH))
  return rows
}

export const PISTON_RETRACTED: Mask = pistonMask(36, 0)
export const PISTON_EXTENDED: Mask = pistonMask(36, 12)

export const WINDMILL_KEYS: Keys = {
  o: 'outline',
  s: 'steel',
  d: 'steelDeep',
  l: 'steelLight',
  c: 'copper',
  r: 'brassDark',
  b: 'copperDark',
  h: 'brass',
  H: 'brassLight',
}

/** The drawn wheel: 72×72, so the 64 px blade sweep is 89 % of it (the spec § 4 forgiveness band). */
const WINDMILL_ART_PX = 72
/**
 * Frames per quarter turn. The wheel has four-fold symmetry, so a quarter turn is the whole
 * animation; nine frames are 10° apart, and at one turn per 3 s each is held exactly five steps.
 */
export const WINDMILL_SPIN_FRAMES = 9

/**
 * A 72×72 wind wheel, `step` tenths of a quarter turn round: a brass hub, four steel sails that widen
 * toward a copper tip, and a thin brass rim.
 *
 * Every part answers something the sim does. A sail is the shape of the hazard wedge — 16 px across
 * at the tip, where `WINDMILL_BLADE_HALF_ANGLE` puts the wedge 16.5 px wide — so the steel a player
 * sees is the steel that kills. The hub is the 16 px block that is solid ground. The rim marks the
 * disc the blades sweep and keeps every frame the same 72 px across: a bare four-sail wheel is only
 * 51 px wide on its diagonal, narrower than its own hitbox.
 *
 * The angle runs the way `windmillAngle` does — atan2 with y down, so clockwise on screen — which is
 * what lets nine frames show the direction the old axis/diagonal pair could not.
 */
function windmillMask(step: number): Mask {
  const N = WINDMILL_ART_PX
  const centre = N / 2
  const theta = (step * Math.PI) / 2 / WINDMILL_SPIN_FRAMES
  const quarter = Math.PI / 2
  const rows: string[] = []
  for (let py = 0; py < N; py++) {
    let row = ''
    for (let px = 0; px < N; px++) {
      const dx = px + 0.5 - centre
      const dy = py + 0.5 - centre
      const r = Math.hypot(dx, dy)
      // The pixel's angle from the nearest sail's axis, in [-45°, 45°).
      const rel = Math.atan2(dy, dx) - theta
      const phi = ((((rel + quarter / 2) % quarter) + quarter) % quarter) - quarter / 2
      const along = r * Math.cos(phi)
      const across = Math.abs(r * Math.sin(phi))

      let ch = '.'
      if (r >= 32.5 && r <= 36) ch = 'r'
      if (along >= 6 && along <= 35 && across <= 1.2) ch = 'd'
      if (along >= 12 && along <= 34.5) {
        const halfWidth = 2.5 + ((along - 12) * 5.5) / 22
        if (across <= halfWidth) {
          const rib = [16, 21, 26].some((at) => Math.abs(along - at) < 0.75)
          ch = along >= 30.5 ? 'c' : across <= 1.2 ? 'd' : rib ? 'l' : 's'
        }
      }
      if (r <= 8) ch = r <= 2 ? 'H' : r <= 5.5 ? 'h' : 'b'
      row += ch
    }
    rows.push(row)
  }
  return outlined(rows)
}

export const WINDMILL_SPIN: readonly Mask[] = Array.from({ length: WINDMILL_SPIN_FRAMES }, (_, step) =>
  windmillMask(step),
)
