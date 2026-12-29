// Tile-sized props: the ? block, the Mushroom, the flags and the Echo sign. All 16 px wide.

import { PISTON_CYCLE_F, PISTON_EXTEND_PX } from '../../game/props.ts'
import { CLEAR, outlined, type Keys, type Mask } from './mask.ts'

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
  r: 'capRed',
  W: 'white',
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

/**
 * The flag that makes Pip big: the same pole, with a taller pennant and a small mushroom on its
 * cloth — a 6×7 patch in the Mushroom's own colours (cap red, white spots, cream stem) — so the one
 * flag that grows him Super is told apart before and after it is claimed, at 960×540 and 640×480.
 * The cloth below the patch keeps its grey or green, so claimed still reads as claimed.
 */
function superCheckpoint(pennant: readonly string[]): Mask {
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

/** The marked pennant, three wave frames: the mushroom patch on the cloth and a cloth tail below it. */
const SUPER_PENNANT_CLAIMED: readonly (readonly string[])[] = [
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohgGGGGgo',
    '.......ohggggggo',
    '.......ohooooooo',
  ],
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohgGgoooo',
    '.......ohgggoooo',
    '.......ohooooooo',
  ],
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohgGGggoo',
    '.......ohgggggoo',
    '.......ohooooooo',
  ],
]

const SUPER_PENNANT_OPEN: readonly (readonly string[])[] = [
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohfFFFFfo',
    '.......ohffffffo',
    '.......ohooooooo',
  ],
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohfFfoooo',
    '.......ohfffoooo',
    '.......ohooooooo',
  ],
  [
    '.......ohooooooo',
    '.......ohooooooo',
    '.......ohorWWroo',
    '.......ohorrrroo',
    '.......ohooooooo',
    '.......ohoowwooo',
    '.......ohoowwooo',
    '.......ohooooooo',
    '.......ohfFFffoo',
    '.......ohfffffoo',
    '.......ohooooooo',
  ],
]

export const CHECKPOINT_SUPER_OPEN: readonly Mask[] = SUPER_PENNANT_OPEN.map(superCheckpoint)
export const CHECKPOINT_SUPER_CLAIMED: readonly Mask[] = SUPER_PENNANT_CLAIMED.map(superCheckpoint)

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

export const ECHO_GOGGLES_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  l: 'lens',
  L: 'echoRim',
}

/**
 * The Echo Goggles: two cyan lenses in a brass rim, the glint sliding from the lower edge to the
 * upper as the vault's lamps catch them. The level's own grant, drawn as the HUD badge.
 */
export const ECHO_GOGGLES: readonly Mask[] = [
  [
    '................',
    '..bbbb....bbbb..',
    '.bllllb..bllllb.',
    'bllllllbbllllllb',
    'bllLlllbblllLllb',
    'bllllllbbllllllb',
    '.bllllb..bllllb.',
    '..bbbb....bbbb..',
    '................',
    '................',
  ],
  [
    '................',
    '..bbbb....bbbb..',
    '.bllllb..bllllb.',
    'blLllllbbllllLlb',
    'bllllllbbllllllb',
    'bllllllbbllllllb',
    '.bllllb..bllllb.',
    '..bbbb....bbbb..',
    '................',
    '................',
  ],
]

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

// ---- The piston: a scissor lift with a timing gauge ------------------------------------------------
//
// Every part below is generated from rectangles and 1 px strokes, the way the operator's picked mockup
// drew it (2026-12-07: head H2 "timing gauge", mount M2 "rotor base", effects FX1–FX4), so the masks are
// that mockup's pixels rather than a hand-typed copy of them.

/** One ink map for every piston part: brass shell, steel legs and shoe, cream dial, hazard lamp. */
export const PISTON_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  S: 'steel',
  l: 'steelLight',
  d: 'steelDeep',
  c: 'cream',
  a: 'hazard',
  H: 'hazard',
  D: 'hazardDark',
}

/** A pixel grid the piston generators paint into; `.` until painted. Built once, at module load. */
type Grid = string[][]

function grid(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => CLEAR))
}

/** Fill a rectangle with one key, clipped to the grid. */
function rect(g: Grid, x: number, y: number, w: number, h: number, key: string): void {
  for (let py = Math.max(0, y); py < Math.min(g.length, y + h); py++) {
    for (let px = Math.max(0, x); px < Math.min(g[py].length, x + w); px++) g[py][px] = key
  }
}

/** A straight stroke of `w × w` squares from one point to the other — the scissor bars. */
function stroke(g: Grid, x0: number, y0: number, x1: number, y1: number, w: number, key: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) {
    rect(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w, key)
  }
}

function toMask(g: Grid): Mask {
  return g.map((row) => row.join(''))
}

/** The head is the sim's box plus the hazard convention's 2 px a side: 36×32. */
const PISTON_HEAD_W = 36
/**
 * The head's height is the hitbox's height — 32 px, `PISTON_H` in the sim — not the hazard table's
 * 36. The head is a surface a rider stands on, so its drawn top row must be the solid top: a taller
 * sprite is bottom-anchored (`spriteOrigin`), which leaves its extra rows *above* the solid top and a
 * rider standing on the box reads as sunk 4 px into the head (operator, 2026-12-06: "character is not
 * on top of piston"). Only the width keeps the hazard convention — 36 px over a 32 px box, 2 px a
 * side, where nothing is stood on.
 */
const PISTON_HEAD_H = 32

/** Where the dial's 20×11 box sits in the head: the lamp is blitted here, and the needle turns in it. */
export const PISTON_DIAL_X = 8
export const PISTON_DIAL_Y = 12
/** The dial's hub: the centre of the half-disc, on its bottom row. */
const DIAL_CX = 18
const DIAL_CY = 22
/** The last 15 % of the needle's arc is the danger zone — the warning window is the last 15 % of the cycle. */
const DIAL_DANGER_FROM = 0.85

/**
 * One pixel of the half-dial, by its offset from the hub: `'rim'` on the outline ring, `'danger'` in
 * the hatched last 15 % of the arc, `'face'` on the plain cream, `null` outside the disc.
 */
function dialPixel(dx: number, dy: number): 'rim' | 'danger' | 'face' | null {
  const r = Math.hypot(dx + 0.5, dy)
  if (r > 10) return null
  if (r > 9) return 'rim'
  // 0 at the left end of the arc, 1 at the right. `dy` is never positive, and `Math.abs` keeps the
  // bottom row's 0 from becoming -0 — `atan2(-0, negative)` is -π, which would hatch the row's left half.
  const frac = 1 - Math.atan2(Math.abs(dy), dx + 0.5) / Math.PI
  return frac >= DIAL_DANGER_FROM && r > 3 ? 'danger' : 'face'
}

/**
 * The head: a brass shell with a 32 px light tread on rows 1–2, a riveted plate, a dark-brass frame and
 * a deep-steel inset holding a cream half-dial (H2). The dial's right-hand end is hatched — outline and
 * cream in a checker — so the danger zone is a texture before it is a colour. The bottom rows 28–30 are
 * the toothed crush face (FX4): 3 px blocks of light steel and dark brass under an outline row, marking
 * the dangerous edge by shape. The needle is not in the mask; the painter draws it per frame.
 */
function pistonHeadMask(): Mask {
  const g = grid(PISTON_HEAD_W, PISTON_HEAD_H)
  rect(g, 0, 0, 36, 32, 'o')
  rect(g, 1, 1, 34, 30, 'b')
  // The tread a rider stands on.
  rect(g, 2, 1, 32, 2, 'h')
  rect(g, 1, 1, 1, 2, 's')
  rect(g, 34, 1, 1, 2, 's')
  // Plate rivets, then the seam under the plate.
  for (let rx = 3; rx < 34; rx += 6) rect(g, rx, 4, 1, 1, 's')
  rect(g, 1, 6, 34, 1, 's')
  rect(g, 1, 7, 34, 1, 'o')
  // The dark frame around the face.
  rect(g, 1, 8, 2, 23, 's')
  rect(g, 33, 8, 2, 23, 's')
  rect(g, 3, 8, 30, 1, 'h')
  // The deep-steel inset.
  rect(g, 6, 10, 24, 16, 'o')
  rect(g, 7, 11, 22, 14, 'd')
  rect(g, 7, 11, 22, 1, 'S')
  // The toothed crush face: the hazard pair's diagonal stripes, so the crushing edge reads as danger
  // the same way the press floor under a lift and the saw's warning do.
  rect(g, 1, 27, 34, 1, 'o')
  for (let y = 28; y <= 30; y++) {
    for (let x = 1; x <= 34; x++) rect(g, x, y, 1, 1, Math.floor((x + y) / 3) % 2 === 0 ? 'H' : 'D')
  }
  // The half-dial. Its danger zone — the last 15 % of the arc, the warning window — is hazard
  // stripes rather than a checker, so the right end of the gauge reads as danger and not as a goal.
  for (let dy = -10; dy <= 0; dy++) {
    for (let dx = -10; dx <= 9; dx++) {
      const kind = dialPixel(dx, dy)
      if (kind === null) continue
      const key = kind === 'rim' ? 'o' : kind === 'danger' ? (((dx + dy) & 1) === 0 ? 'H' : 'D') : 'c'
      rect(g, DIAL_CX + dx, DIAL_CY + dy, 1, 1, key)
    }
  }
  // The needle's hub cap.
  rect(g, DIAL_CX - 2, DIAL_CY - 2, 4, 3, 'o')
  rect(g, DIAL_CX - 1, DIAL_CY - 1, 2, 1, 'h')
  return toMask(g)
}

export const PISTON_HEAD: Mask = pistonHeadMask()

/**
 * The warning lamp: the dial's danger zone filled hazard orange, blitted over the head at
 * (`PISTON_DIAL_X`, `PISTON_DIAL_Y`) on the lit beats of the warning window. The hatch stays under it
 * on the dark beats, so the state is a texture and a light, not only a hue — the cue must survive a
 * colour-blind or muted player (spec § Presentation contract). A light, not a body: loose pixels with
 * no outline of their own.
 */
function pistonLampMask(): Mask {
  const g = grid(20, 11)
  for (let dy = -10; dy <= 0; dy++) {
    for (let dx = -10; dx <= 9; dx++) {
      if (dialPixel(dx, dy) === 'danger') rect(g, dx + 10, dy + 10, 1, 1, 'a')
    }
  }
  return toMask(g)
}

export const PISTON_LAMP: Mask = pistonLampMask()

/** The needle's two inks, as the painter's table numbers them. */
export const NEEDLE_OUTLINE = 0
export const NEEDLE_COPPER = 1

/**
 * The needle, for each frame `t` of the 120-frame cycle: `(x, y, ink)` triples in head-local pixels,
 * in paint order. It sweeps left → right once per cycle — angle π at `t` 0, 0 at `t` 120 — as a 1 px
 * outline line 8 long with a dark-copper line 7 long beside it. Pixels under the hub cap are left out,
 * since the cap is part of the head and the needle is painted over it. Built once here so the painter
 * only walks a typed array: no trigonometry and no allocation per frame.
 */
function pistonNeedle(cycle: number): readonly Int8Array[] {
  const frames: Int8Array[] = []
  for (let t = 0; t < cycle; t++) {
    const a = Math.PI * (1 - t / cycle)
    const px: number[] = []
    const line = (x0: number, y0: number, len: number, ink: number): void => {
      const x1 = Math.round(x0 + Math.cos(a) * len)
      const y1 = Math.round(y0 - Math.sin(a) * len)
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n)
        const y = Math.round(y0 + ((y1 - y0) * i) / n)
        const underCap = x >= DIAL_CX - 2 && x < DIAL_CX + 2 && y >= DIAL_CY - 2 && y < DIAL_CY + 1
        if (!underCap) px.push(x, y, ink)
      }
    }
    line(DIAL_CX, DIAL_CY - 1, 8, NEEDLE_OUTLINE)
    line(DIAL_CX - 1, DIAL_CY - 1, 7, NEEDLE_COPPER)
    frames.push(Int8Array.from(px))
  }
  return frames
}

/** One entry per frame of the sim's cycle, indexed by `pistonCycleT`. */
export const PISTON_NEEDLE: readonly Int8Array[] = pistonNeedle(PISTON_CYCLE_F)

/** The scissor bars' fixed length: the feet slide in as the head rises, as a real scissor lift's do. */
const LEG_BAR = 28
/** The legs' tallest frame is the sim's full travel; below `PISTON_LEGS_MIN` px of reach none is drawn. */
export const PISTON_LEGS_MAX = PISTON_EXTEND_PX
export const PISTON_LEGS_MIN = 3

/** A joint: a 4×4 outlined pin with a brass glint. */
function pin(g: Grid, x: number, y: number): void {
  rect(g, x, y, 4, 4, 'o')
  rect(g, x + 1, y + 1, 2, 2, 's')
  rect(g, x + 1, y + 1, 1, 1, 'b')
}

/**
 * The scissor legs for a head `reach` px out: two stages of crossed bars of fixed length, centred under
 * the head, standing on the mask's last row with their top `reach` rows up. The rear brace is deep
 * steel, the front brace light steel, each in a 1 px outline, with a pin at every joint. The mask is
 * always 36×48 so the animation has one size; the painter blits only the bottom `reach` rows.
 */
function pistonLegsMask(reach: number): Mask {
  const g = grid(PISTON_HEAD_W, PISTON_LEGS_MAX)
  const y0 = PISTON_LEGS_MAX - reach
  const stage = reach / 2
  const span = Math.max(8, Math.round(Math.sqrt(Math.max(0, LEG_BAR * LEG_BAR - stage * stage))))
  const xl = 18 - Math.round(span / 2)
  const xr = xl + span - 4
  for (let i = 0; i < 2; i++) {
    const a = Math.round(y0 + i * stage)
    const b = Math.round(y0 + (i + 1) * stage) - 4
    stroke(g, xl, a, xr, b, 4, 'o')
    stroke(g, xl + 1, a + 1, xr + 1, b + 1, 2, 'd')
    stroke(g, xr, a, xl, b, 4, 'o')
    stroke(g, xr + 1, a + 1, xl + 1, b + 1, 2, 'l')
    pin(g, Math.round((xl + xr) / 2), Math.round((a + b) / 2))
    pin(g, xl, a)
    pin(g, xr, a)
    pin(g, xl, b)
    pin(g, xr, b)
  }
  return toMask(g)
}

/** Frame `i` is the legs for a reach of `i + PISTON_LEGS_MIN` px: 3 px up to the full 48. */
export const PISTON_LEGS: readonly Mask[] = Array.from({ length: PISTON_LEGS_MAX - PISTON_LEGS_MIN + 1 }, (_, i) =>
  pistonLegsMask(i + PISTON_LEGS_MIN),
)

/**
 * The shoe: the machined steel plate the legs stand on, with the slot the sliding foot runs in. 36×5 —
 * as wide as the head — with its top edge on the box's floor line, drawn in the same rectangle on every
 * frame. It does not move with the stroke, so the height of the legs above it is what reads the
 * extension: rest, rising, full reach and sinking are all told by the gap above it.
 */
function pistonShoeMask(): Mask {
  const g = grid(PISTON_HEAD_W, 5)
  rect(g, 0, 0, 36, 5, 'o')
  rect(g, 1, 1, 34, 1, 'l')
  rect(g, 1, 2, 34, 1, 'S')
  rect(g, 1, 3, 34, 1, 'd')
  rect(g, 9, 2, 22, 1, 'o')
  return toMask(g)
}

export const PISTON_SHOE: Mask = pistonShoeMask()

/** How far below the floor line the rotor sprite starts: on the shoe's bottom outline row. */
export const PISTON_ROTOR_DROP = 4
/** Each rotor's mast, by the left column of its 2 px width, and the widest blade's half-width. */
const ROTOR_MASTS: readonly number[] = [8, 26]
export const PISTON_ROTOR_BLADE = 8
/** The left column of each wide blade in the sprite — where the painter lays the translucent sweep. */
export const PISTON_ROTOR_SWEEP_X: readonly number[] = ROTOR_MASTS.map((hx) => hx + 1 - PISTON_ROTOR_BLADE)

/**
 * The rotor base (M2), for a piston whose shoe hangs in the air: a brass hub under the shoe's middle
 * and two masts each carrying a rotor. 36×12 — exactly the shoe's width, with a clear column at each
 * end and a gap between the blades, so two floating pistons side by side never join blades into one
 * long bar. Its first row repeats the shoe's bottom outline row, so it is blitted `PISTON_ROTOR_DROP`
 * px below the floor line and the hub's light top row stays an inside pixel rather than an edge. The
 * blade is `halfBlade` px either side of its mast: wide on one frame and narrow on the next, which is
 * all a spinning blade seen edge-on is.
 */
function pistonRotorMask(halfBlade: number): Mask {
  const g = grid(PISTON_HEAD_W, 12)
  rect(g, 0, 0, 36, 1, 'o')
  rect(g, 12, 1, 12, 5, 'o')
  rect(g, 13, 1, 10, 4, 'b')
  rect(g, 13, 1, 10, 1, 'h')
  for (const hx of ROTOR_MASTS) {
    rect(g, hx, 1, 2, 5, 'o')
    rect(g, hx - 1, 5, 4, 4, 'o')
    rect(g, hx, 6, 2, 2, 'h')
    rect(g, hx + 1 - halfBlade, 9, halfBlade * 2, 3, 'o')
    rect(g, hx + 2 - halfBlade, 10, halfBlade * 2 - 2, 1, 'l')
  }
  return toMask(g)
}

/** The wide blade, then the narrow one. */
export const PISTON_ROTOR: readonly Mask[] = [pistonRotorMask(PISTON_ROTOR_BLADE), pistonRotorMask(PISTON_ROTOR_BLADE / 2)]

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

/** The Echo hatch: three Echo doors side by side in a floor, drawn as one 48 x 48 hatch. */
function hatchMask(open: boolean): Mask {
  const W = 48
  const g: Grid = grid(W, W)
  rect(g, 0, 0, W, W, 'o')
  rect(g, 1, 1, W - 2, W - 2, 'S')
  if (!open) {
    rect(g, 2, 2, W - 4, W - 4, 's')
    for (const y of [6, 22, 38]) rect(g, 2, y, W - 4, 2, 'e')
    for (const x of [15, 16, 31, 32]) rect(g, x, 2, 1, W - 4, 'S')
    for (const x of [4, 19, 35, 43]) for (const y of [4, 43]) rect(g, x, y, 2, 2, 'c')
  } else {
    rect(g, 2, 2, W - 4, W - 4, 'e')
    rect(g, 3, 3, W - 6, W - 6, 'o')
    rect(g, 4, 4, W - 8, W - 8, CLEAR)
    for (const [x, y] of [[1, 1], [45, 1], [1, 45], [45, 45]]) rect(g, x, y, 2, 2, 'c')
  }
  return g.map((row) => row.join(''))
}

/** The hatch shut: a steel lid with three leaves and their echo bands. 48 x 48. */
export const HATCH_SHUT: Mask = hatchMask(false)

/** The hatch open: only the frame stands, the middle clear to fall through. 48 x 48. */
export const HATCH_OPEN: Mask = hatchMask(true)
