// FISTS, rounds 2 and 3 and the fall: the poses and effects that round 1 does not have, built from the
// parts of `fists.ts` so that they are the same gentleman.
//
// He is drawn facing left where a pose has a direction; the field mirrors it. Every body pose is on the
// standing body's canvas (56 × 95, its last row on the floor), so its sprite never leaves the rule boxes'
// 56 px: running he is 40 high (rows 55..94), lying flat 45 (rows 50..94). What reaches further, his coat
// and legs behind him, is the separate `FISTS_TAIL`, which nothing in the rules knows and nobody can touch.

import { FISTS_CROUCH_DY, FISTS_LEAN_DX, FISTS_LEAN_DY, FISTS_LYING_DY, FISTS_TAIL_H, FISTS_TAIL_W } from '../../boss/fists-pose.ts'
import { blank, ellipse, fistsBody, fistsHead, FISTS_HAT, FISTS_LAMP_DARK, mask, put, stamp, type FistsFace } from './fists.ts'
import { outlined, type Mask } from './mask.ts'

/** A part drawn on its own canvas and given its own dark edge, so it stands off from what it lies on. */
function part(w: number, h: number, draw: (g: string[][]) => void): Mask {
  const g = blank(w, h)
  draw(g)
  return outlined(mask(g))
}

/** A thick line with round ends. */
function limb(g: string[][], x0: number, y0: number, x1: number, y1: number, r: number, ch: string): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2))
  for (let i = 0; i <= n; i++) ellipse(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r, r, ch)
}

/** Shade a filled patch: a light top left edge and a dark bottom right one. */
function shade(g: string[][], from: string, light: string, dark: string, deep = 3): void {
  const h = g.length
  const w = g[0].length
  const at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && g[y][x] !== '.'
  const out: [number, number, string][] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y][x] !== from) continue
      if (!at(x - 1, y - 2) || !at(x - 2, y - 1)) out.push([x, y, light])
      else if (!at(x + deep - 1, y + deep)) out.push([x, y, dark])
    }
  }
  for (const [x, y, ch] of out) g[y][x] = ch
}

/** Turned a quarter to the left: what was on top points left. */
function turnedLeft(m: Mask): Mask {
  const w = m[0].length
  return Array.from({ length: w }, (_, r) => m.map((row) => row[w - 1 - r]).join(''))
}

/** A shoe of the standing pose's size, its sole down, pointing left. */
const SHOE = part(16, 8, (g) => {
  put(g, 1, 1, 14, 7, 'n')
  put(g, 0, 3, 15, 7, 'n')
  put(g, 1, 1, 5, 2, 'm')
  put(g, 0, 6, 15, 7, 'N')
})
/** The same shoe in the air, its sole up. */
const SHOE_UP: Mask = part(10, 15, (g) => {
  put(g, 1, 0, 8, 14, 'n')
  put(g, 0, 1, 9, 12, 'n')
  put(g, 1, 1, 2, 9, 'm')
  put(g, 7, 1, 9, 12, 'N')
})

/** The head moved to `ox`, `oy` from its place on the standing body, with its own edge. */
function putHead(g: string[][], face: FistsFace, ox: number, oy: number): void {
  stamp(g, outlined(fistsHead(face)), ox, oy)
}

/** Standing with the head drawn in between the shoulders and pushed forward: he takes aim. */
function lean(stamping: boolean): Mask {
  const g = blank(56, 95)
  const body = stamping ? walk('attack', 0) : fistsBody('attack')
  stamp(g, body.map((row, y) => (y < 43 ? '.'.repeat(56) : row)), 0, 0)
  putHead(g, 'attack', FISTS_LEAN_DX, FISTS_LEAN_DY)
  return mask(g)
}

/** Folded down on bent knees, half way between standing and lying. */
function crouch(face: FistsFace): Mask {
  const g = blank(56, 95)
  const coat = part(56, 95, (c) => {
    ellipse(c, 28, 84, 28, 19, 'v')
    put(c, 0, 90, 55, 94, '.')
    shade(c, 'v', 'l', 'V')
    for (let y = 66; y < 90; y++) put(c, 28 - Math.max(4, 10 - ((y - 66) >> 2)), y, 27 + Math.max(4, 10 - ((y - 66) >> 2)), y, 'C')
    put(c, 27, 84, 28, 85, 'y')
  })
  stamp(g, SHOE, 6, 87)
  stamp(g, SHOE, 34, 87)
  stamp(g, coat, 0, 0)
  putHead(g, face, 0, FISTS_CROUCH_DY)
  return mask(g)
}

/**
 * Running with the hat in front like a ram: lamp, hat and brim fill the 40 px, the angry face looks out
 * behind the brim. Two frames: the front foot out, and under him.
 */
function ram(step: 0 | 1): Mask {
  const g = blank(56, 95)
  // The front leg below the chin.
  const leg = part(56, 95, (c) => {
    if (step === 0) limb(c, 52, 82, 43, 89, 3.4, 's')
    else limb(c, 53, 82, 52, 89, 3.4, 's')
  })
  stamp(g, leg, 0, 0)
  stamp(g, SHOE, step === 0 ? 33 : 41, 87)
  putHead(g, 'attack', 13, 40)
  stamp(g, outlined(turnedLeft(FISTS_HAT)), 8, 55)
  stamp(g, outlined(turnedLeft(FISTS_LAMP_DARK)), 0, 69)
  return mask(g)
}

/** Flat on his front, chin on the floor. */
function lying(face: FistsFace): Mask {
  const g = blank(56, 95)
  const coat = part(56, 95, (c) => {
    // The shoulders spread to both ends of his box, the back rises to where his legs are.
    ellipse(c, 28, 90, 28, 15, 'v')
    ellipse(c, 38, 84, 17, 21, 'v')
    put(c, 0, 90, 55, 94, 'v')
    shade(c, 'v', 'l', 'V')
  })
  stamp(g, coat, 0, 0)
  putHead(g, face, 0, FISTS_LYING_DY)
  return mask(g)
}

/** Walking back: the standing body with one foot off the floor. */
function walk(face: FistsFace, step: 0 | 1): Mask {
  const g = fistsBody(face).map((row) => row.split(''))
  const x0 = step === 0 ? 11 : 28
  const x1 = step === 0 ? 27 : 44
  for (let y = 83; y <= 94; y++) for (let x = x0; x <= x1; x++) g[y][x] = y + 4 <= 94 ? g[y + 4][x] : '.'
  return mask(g)
}

/** The poses of `fists-body`, in the order of `FISTS_POSE`. */
export const FISTS_BODY_FRAMES: readonly Mask[] = [
  fistsBody('normal'),
  fistsBody('attack'),
  fistsBody('hit'),
  fistsBody('shock'),
  fistsBody('dazed'),
  lean(false),
  crouch('attack'),
  crouch('dazed'),
  ram(0),
  ram(1),
  lying('dazed'),
  lying('hit'),
  walk('attack', 0),
  walk('attack', 1),
  fistsBody('left'),
  fistsBody('right'),
  fistsBody('asleep'),
  lean(true),
  crouch('asleep'),
]

function runningTail(step: 0 | 1): Mask {
  const g = blank(FISTS_TAIL_W, FISTS_TAIL_H)
  const legs = part(FISTS_TAIL_W, FISTS_TAIL_H, (c) => {
    if (step === 0) limb(c, 22, 38, 41, 46, 3.4, 's')
    else limb(c, 22, 38, 33, 46, 3.4, 's')
  })
  stamp(g, legs, 0, 0)
  if (step === 0) stamp(g, SHOE_UP, 40, 37)
  else stamp(g, SHOE, 26, 48)
  stamp(
    g,
    part(FISTS_TAIL_W, FISTS_TAIL_H, (c) => {
      ellipse(c, 15, 31, 21, 13.5, 'v')
      // The two tails of the coat, blown back.
      const up = step === 0 ? 0 : 2
      for (let i = 0; i < 22; i++) {
        put(c, 28 + i, 24 + up + (i >> 2), 28 + i, 30 + up - (i >> 3), 'v')
        put(c, 26 + i, 32 - up + (i >> 3), 26 + i, 39 - up - (i >> 2), 'v')
      }
      shade(c, 'v', 'l', 'V')
    }),
    0,
    0,
  )
  return mask(g)
}
function lyingTail(kick: 0 | 1): Mask {
  const g = blank(FISTS_TAIL_W, FISTS_TAIL_H)
  // Both legs bent up behind him, the soles in the air.
  for (const [x, y] of [[36, 3 + kick * 3], [49, 6 - kick * 3]] as const) {
    stamp(g, part(FISTS_TAIL_W, FISTS_TAIL_H, (c) => limb(c, x + 4, y + 13, x - 4, 50, 3.4, 's')), 0, 0)
    stamp(g, SHOE_UP, x, y)
  }
  stamp(
    g,
    part(FISTS_TAIL_W, FISTS_TAIL_H, (c) => {
      ellipse(c, 16, 46, 32, 18, 'v')
      put(c, 0, 55, 44, 55, 'v')
      shade(c, 'v', 'l', 'V')
    }),
    0,
    0,
  )
  return mask(g)
}
/** Coat and legs behind him: running (two steps), lying (two kicks). */
export const FISTS_TAIL: readonly Mask[] = [runningTail(0), runningTail(1), lyingTail(0), lyingTail(1)]

// --- Effects --------------------------------------------------------------------------------------

/** One round link of a chain arm, 6 × 6: painted once, where an arm needs up to 21 of them. */
export const FISTS_LINK: Mask = ['.oooo.', 'oSSsso', 'oSSsso', 'osssso', 'ossskk', '.oooo.']

/** The arrows in round 2 and 3: over the near fist one head, over the lit lamp two. 11 wide. */
function heads(n: number): Mask {
  const g = blank(11, 1 + 6 * n)
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) {
    put(g, k, i * 6 + k - 2, k, i * 6 + k, 'R')
    put(g, 10 - k, i * 6 + k - 2, 10 - k, i * 6 + k, 'R')
  }
  return mask(g)
}
export const FISTS_ARROW_ONE: Mask = heads(1)
export const FISTS_ARROW_TWO: Mask = heads(2)

/** The bang of something hard on something hard: rays around an empty middle, 48 × 36. */
export const FISTS_BANG: Mask = (() => {
  const g = blank(48, 36)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26
    const from = i % 2 === 0 ? 0.62 : 0.72
    const to = i % 2 === 0 ? 0.98 : 0.88
    for (let t = from; t <= to; t += 0.02) {
      const x = Math.round(23.5 + Math.cos(a) * 23 * t)
      const y = Math.round(17.5 + Math.sin(a) * 17 * t)
      put(g, x, y, x + (i % 2 === 0 ? 1 : 0), y + 1, i % 2 === 0 ? 'a' : 'y')
    }
  }
  return mask(g)
})()

/** One of the stars that circle over a dazed head: 9 × 9. */
export const FISTS_STAR: Mask = [
  '....o....',
  '...oyo...',
  '...oyo...',
  'oooywyooo',
  'oyywwyybo',
  '.oyyyybo.',
  '.oyybybo.',
  'oybooobyo',
  'ooo...ooo',
]

/** The cloud he goes up in when he is somewhere else at once, 64 × 48: thick, coming apart, a few wisps. */
export const FISTS_CLOUD: readonly Mask[] = [
  [[12, 32, 11], [22, 18, 12], [34, 12, 11], [46, 19, 12], [53, 33, 10], [32, 30, 17], [20, 39, 8], [44, 39, 8]],
  [[9, 32, 9], [17, 39, 6], [12, 17, 7], [20, 12, 8], [44, 11, 7], [52, 17, 8], [56, 33, 7], [48, 39, 6], [31, 25, 5]],
  [[5, 30, 4], [14, 9, 4], [35, 4, 3.4], [55, 11, 4], [60, 33, 3], [25, 24, 2.6]],
].map((puffs) => {
  const g = blank(64, 48)
  for (const [x, y, r] of puffs) ellipse(g, x, y, r, r, 'h')
  for (const [x, y, r] of puffs) ellipse(g, x - 0.6, y - 1.2, r - 1.4, r - 1.4, 'w')
  return mask(g)
})

/** A spring out of him, 9 × 13: steel coils with a brass foot. */
export const FISTS_SPRING: Mask = [
  '..ooooo..',
  '.oSSSSSo.',
  'oSwSSSsso',
  '.ooosSSo.',
  '.oSSSsoo.',
  'oSwSsooo.',
  'oSSSSSSo.',
  '.ooosSSSo',
  '.ooSSSsso',
  'oSwSSsoo.',
  'oSSsoooo.',
  'obbbbbbdo',
  '.ooooooo.',
]

/** A small brass gear, 13 × 13, in two turns. */
export const FISTS_GEAR: readonly Mask[] = [0, 1].map((turn) => {
  const g = blank(13, 13)
  for (let i = 0; i < 8; i++) {
    const a = ((i + turn / 2) / 8) * Math.PI * 2
    ellipse(g, 6.5 + Math.cos(a) * 4.6, 6.5 + Math.sin(a) * 4.6, 1.5, 1.5, 'b')
  }
  ellipse(g, 6.5, 6.5, 4.4, 4.4, 'b')
  shade(g, 'b', 'y', 'd', 2)
  ellipse(g, 6.5, 6.5, 1.6, 1.6, 'o')
  return outlined(mask(g))
})

/** Three streaks behind something fast that goes left, 26 × 22. */
export const FISTS_SPEED: Mask = (() => {
  const g = blank(26, 22)
  put(g, 4, 1, 19, 2, 'q')
  put(g, 0, 10, 25, 11, 'q')
  put(g, 7, 19, 20, 20, 'q')
  return mask(g)
})()

/** Steam out of his collar when he gets angry, blowing to the left: 18 × 14, three sizes. */
export const FISTS_STEAM: readonly Mask[] = [
  [[14, 9, 3]],
  [[13, 9, 3.4], [8, 7, 3.6]],
  [[12, 9, 2.6], [8, 6, 4], [3.5, 4, 3]],
].map((puffs) => {
  const g = blank(18, 14)
  for (const [x, y, r] of puffs) ellipse(g, x, y, r + 1, r + 1, 'h')
  for (const [x, y, r] of puffs) ellipse(g, x, y - 0.4, r, r, 'w')
  return mask(g)
})

/** Out of the clap this way: two white heads with a dark edge, pointing left, 15 × 9. */
export const FISTS_AWAY: Mask = (() => {
  const g = blank(15, 9)
  const head = part(8, 9, (c) => {
    for (let y = 0; y < 9; y++) put(c, Math.abs(y - 4), y, Math.abs(y - 4) + 3, y, 'w')
  })
  stamp(g, head, 0, 0)
  stamp(g, head, 7, 0)
  return mask(g)
})()
