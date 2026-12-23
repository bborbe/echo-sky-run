// The Crown's guards as masks. What hurts is drawn at most two px wider than the box that hurts, and never taller than
// two px over it, so a player who clears the picture clears the box.
//
// The boxes are the ones of the branch the enemies live on (`feat/level-5-1-lamp`, `src/game/enemies.ts`); its numbers are
// repeated here until both are joined, and the test beside this file holds the pictures to them.

import type { Mask } from './mask.ts'
import { Sketch } from './sketch.ts'

/** The Royal Beetle's box, and how much its spikes add to the height. */
export const BEETLE_BOX = { w: 16, h: 16, spikes: 20 } as const
/** Frames it shakes before the spikes are out. */
export const BEETLE_SHAKE_F = 18

/** The letters the guards are drawn in. */
export const GUARD_INKS: Readonly<Record<string, string>> = {
  o: '#1A1330',
  G: '#FFD873', g: '#D79B35', d: '#93602A',
  I: '#FFF7E2', i: '#E2C9A4', j: '#B99C86',
  // enamel, and the shadow inside a visor
  E: '#6A62A4', e: '#443D7C', f: '#2E2A5C', n: '#1A1634',
  // steel spikes: nothing else in the world is this grey
  S: '#A9A2B4', s: '#6C6480', t: '#4A4360', T: '#FFFFFF',
  l: '#3A2A3E',
}

/** One px free on each side: it jumps sideways while it shakes. */
export const BEETLE_W = 22
/** The picture's height, folded or raised: its last row is the floor's edge. */
export const BEETLE_H = 38
const CROWN: Mask = ['G..G..G', 'GgGgGgd', 'ggggggd']

/** Legs, dome and head; `step` moves the legs, `x` shifts the body over them. */
function body(s: Sketch, step: 0 | 1, x: number): void {
  const foot = BEETLE_H - 1
  for (const [at, turn] of [[5, 0], [11, 1], [16, 0]] as const) {
    const out = turn === step ? -1 : 1
    s.rect(at, foot - 3, 1, 2, 'l').rect(at + (step === turn ? 0 : out), foot - 1, 1, 1, 'l').rect(at + (step === turn ? -1 : 0), foot, 2, 1, 'l')
  }
  const base = foot - 4
  s.area(0, base - 8, BEETLE_W - 1, base, (px, y) => {
    const u = (px - x - 11.5) / 8
    const v = (y - base - 0.5) / 8.6
    if (u * u + v * v > 1 || px - x < 4) return null
    if (y === base) return px - x < 8 ? 'G' : px - x > 15 ? 'd' : 'g'
    if (px - x === 12) return 'g'
    return u + v * 0.6 < -0.62 ? 'E' : u + v * 0.5 < 0.28 ? 'e' : 'f'
  })
  // The head, low in front, with one eye.
  s.put(['.II', 'IIi', 'Ino', 'iii'], 2 + x, base - 4)
}

/** Folded: the crown on its back, and closed slits where the spikes are. It can be stomped, and looks like it. */
export function beetleFolded(step: 0 | 1): Mask {
  const s = new Sketch(BEETLE_W, BEETLE_H)
  body(s, step, 0)
  const top = BEETLE_H - 5 - 8
  s.put(CROWN, 9, top - 3)
  for (const [x, y] of [[8, 3], [10, 5], [14, 3], [16, 5]] as const) s.rect(x, top + y, 1, 2, 'S')
  return s.outline().rows
}

/** Shaking: the crown is thrown up, the shell jumps from side to side, and points push out of the slits, further each time. */
export function beetleShaking(stage: 0 | 1 | 2, side: 0 | 1): Mask {
  const s = new Sketch(BEETLE_W, BEETLE_H)
  const top = BEETLE_H - 5 - 8
  const long = 2 + stage * 2
  for (const x of [6, 11, 16]) s.rect(x - side, top - long + (x === 11 ? 0 : 2), 2, long + 4, 'S').dot(x - side, top - long + (x === 11 ? 0 : 2), 'T')
  body(s, 0, -side)
  s.put(CROWN, 9 - side, top - long - 5)
  s.outline()
  // Short strokes on both sides: something is about to happen.
  for (const [x, y] of [[1, top - 1], [21, top - 1], [2, top - 6], [20, top - 6]] as const) s.rect(x, y - side, 1, 3, 'o')
  return s.rows
}

/** The blades from left to right: their first column, how wide they are, and how far under the picture's top they begin. */
const BLADES: readonly (readonly [x: number, w: number, top: number])[] = [[2, 2, 22], [5, 3, 10], [9, 4, 1], [14, 3, 10], [18, 2, 22]]
/** Raised: five blades, as high as a Pip and a half. There is nowhere to land. */
export function beetleSpiked(step: 0 | 1): Mask {
  const s = new Sketch(BEETLE_W, BEETLE_H)
  const foot = BEETLE_H - 6
  for (const [x, w, top] of BLADES) {
    for (let y = top; y <= foot; y++) {
      // A blade widens by a px every few rows, from its point down.
      const n = Math.min(w, 1 + Math.floor((y - top) / 4))
      const left = x + ((w - n) >> 1)
      for (let i = 0; i < n; i++) s.dot(left + i, y, y - top < 3 ? 'T' : i === 0 ? 'S' : i < n - 1 || n < 3 ? 's' : 't')
    }
  }
  s.outline()
  body(s, step, 0)
  return s.outline().rows
}
