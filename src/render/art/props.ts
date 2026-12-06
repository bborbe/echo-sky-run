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

/**
 * The body's height is the hitbox's height — 32 px, `PISTON_H` in the sim — not the hazard table's
 * 36. The head is a surface a rider stands on, so its drawn top row must be the solid top: a taller
 * sprite is bottom-anchored (`spriteOrigin`), which leaves its extra rows *above* the solid top and a
 * rider standing on the box reads as sunk 4 px into the head (operator, 2026-12-06: "character is not
 * on top of piston"). Only the width keeps the hazard convention — 36 px over a 32 px box, 2 px a
 * side, where nothing is stood on.
 */
const PISTON_BODY_H = 32

/** The piston: a 36×32 brass block, plus an 8-wide steel rod out the top when extended. */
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

export const PISTON_RETRACTED: Mask = pistonMask(PISTON_BODY_H, 0)
export const PISTON_EXTENDED: Mask = pistonMask(PISTON_BODY_H, 12)

export const PISTON_LAMP_KEYS: Keys = {
  o: 'outline',
  a: 'amber',
  h: 'brassLight',
  s: 'brassDark',
}

/**
 * The warning lamp: an amber lens on the body's base, lit for the last 18 frames of the descent. It is
 * its own sprite rather than a tint of the body so the state is a shape and a light, not only a hue —
 * the cue must survive a colour-blind or muted player (spec § Presentation contract).
 */
export const PISTON_LAMP: Mask = [
  '..oooo..',
  '.ohhaao.',
  'ohhaaaao',
  'ohaaaaho',
  'oaaaaaao',
  'oaaaaaao',
  '.osssso.',
  '..oooo..',
]

export const PISTON_HOUSING_KEYS: Keys = {
  o: 'outline',
  h: 'steelLight',
  S: 'steel',
  d: 'steelDeep',
}

/**
 * The floor housing: a machined steel plate the piston rod descends into. 36×5 — as wide as the
 * body — with its top edge on the box's floor line, drawn in the same rectangle on every frame. It
 * does not move with the stroke, so the visible rod length (body bottom down to this plate) is what
 * reads the extension: rest, rising, full reach and sinking are all told by the gap above it.
 */
export const PISTON_HOUSING: Mask = [
  'o'.repeat(36),
  'o' + 'h'.repeat(34) + 'o',
  'o' + 'S'.repeat(34) + 'o',
  'o' + 'd'.repeat(34) + 'o',
  'o'.repeat(36),
]

export const WINDMILL_KEYS: Keys = {
  o: 'outline',
  s: 'steelPale',
  l: 'steelMid',
  d: 'copperDark',
  r: 'brassDark',
  b: 'copperDark',
  h: 'brass',
  H: 'brassLight',
}

/** The drawn wheel: 144×144 around a hub at its centre, so the 64 px tread circle sits inside it. */
const WINDMILL_ART_PX = 144
/** The radius the treads travel at — `WINDMILL_RADIUS` in the sim. The rim is drawn on it. */
const WINDMILL_ART_RADIUS = 64
/**
 * Frames per quarter turn. The wheel has four-fold symmetry, so a quarter turn is the whole
 * animation, and it is drawn once per simulation step: 75 frames, 1.2° apart, at one turn per 5 s.
 * Fewer frames stutter against the treads, which move every step — at 15 frames the sails ticked at
 * 12 fps under treads moving at 60 (operator, 2026-12-04: "looks a bit stuttering"). The test pins
 * this to `WINDMILL_CYCLE_F / 4`, so a change of turn speed cannot bring the stutter back.
 */
export const WINDMILL_SPIN_FRAMES = 75

/**
 * The wind wheel, `step` simulation steps into a quarter turn: a brass hub, four pale cloth sails on
 * wooden spars, and a brass rim.
 *
 * The wheel is scenery. Nothing on it is stood on and nothing on it hurts, so it is drawn pale and
 * open — cloth, not steel — and the one thing a player uses, the tread hanging from each spar's tip,
 * is its own sprite (`WINDMILL_TREAD`), drawn level on top of this one. The rim is the circle the
 * treads travel, so the path of the next tread is on screen before the tread is.
 *
 * The angle runs the way `windmillAngle` does — atan2 with y down, so clockwise on screen.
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
      // The pixel's angle from the nearest spar, in [-45°, 45°).
      const rel = Math.atan2(dy, dx) - theta
      const phi = ((((rel + quarter / 2) % quarter) + quarter) % quarter) - quarter / 2
      const along = r * Math.cos(phi)
      const across = Math.abs(r * Math.sin(phi))

      let ch = '.'
      if (r >= WINDMILL_ART_RADIUS - 1.5 && r <= WINDMILL_ART_RADIUS + 2) ch = 'r'
      if (along >= 20 && along <= 56) {
        const halfWidth = 3 + ((along - 20) * 9) / 36
        if (across <= halfWidth) {
          const rib = [26, 32, 38, 44, 50].some((at) => Math.abs(along - at) < 0.75)
          ch = rib ? 'l' : 's'
        }
      }
      if (along >= 8 && along <= WINDMILL_ART_RADIUS && across <= 1.5) ch = 'd'
      if (r <= 9) ch = r <= 2.5 ? 'H' : r <= 6.5 ? 'h' : 'b'
      row += ch
    }
    rows.push(row)
  }
  return outlined(rows)
}

export const WINDMILL_SPIN: readonly Mask[] = Array.from({ length: WINDMILL_SPIN_FRAMES }, (_, step) =>
  windmillMask(step),
)

export const WINDMILL_TREAD_KEYS: Keys = {
  o: 'outline',
  H: 'brassLight',
  h: 'brass',
  r: 'brassDark',
}

/**
 * A tread: the level step that hangs from a spar's tip, and the only part of a windmill a player
 * stands on. 32×6 — as wide as the sim's tread box, with its top row on the box's top, so the bright
 * edge a player aims for is the surface that takes him.
 */
export const WINDMILL_TREAD: Mask = [
  'o'.repeat(32),
  'o' + 'H'.repeat(30) + 'o',
  'o' + 'h'.repeat(30) + 'o',
  'o' + 'h'.repeat(30) + 'o',
  'o' + 'r'.repeat(30) + 'o',
  'o'.repeat(32),
]
