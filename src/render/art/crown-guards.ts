// The Crown's guards as masks. What hurts is drawn at most two px wider than the box that hurts and never taller than
// three px over it: the Royal Chaser's crown reaches three px over his box, and his open hand six px out in front when
// he reaches, where who only meets the hand is not caught. So a player who clears the picture clears the box.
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
  // the Chaser's eyes, lit from inside
  Y: '#FFB021',
}

/** One px free on each side: it jumps sideways while it shakes. */
export const BEETLE_W = 22
/** The picture's height, folded or raised: its last row is the floor's edge. */
export const BEETLE_H = 38
/** The rows of legs at the picture's foot, under the shell's gold edge. */
export const BEETLE_LEGS = 3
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

// ---------------------------------------------------------------------------------------------------
// The Royal Chaser
// ---------------------------------------------------------------------------------------------------

/** His box, from his rules (5-2 § 5): a passage three tiles high leaves no way over him. */
export const CHASER_BOX = { w: 16, h: 36 } as const
/** How far his open hand stands out in front when he reaches. The box stays as it is: who only meets the hand is not caught. */
export const CHASER_HAND = 6
/** Frames he stands and turns in when his target changes. */
export const CHASER_TURN_F = 18
/** The picture: his box's middle is its middle, its last row is the floor's edge. */
export const CHASER_W = 28
export const CHASER_H = 40
/** The steps of his rollers, a quarter turn in all. */
export const ROLLER_STEPS = 4

export interface ChaserPose {
  /** The masks face right; `front` is the middle of a turn. */
  readonly view: 'right' | 'front'
  /** `up` is who looks out of a shaft: his head lies back, both hands reach for the edge over him. */
  readonly arm: 'down' | 'reach' | 'up'
  readonly wheel: number
  /** How far his top leans the way he goes, in px. */
  readonly lean: 0 | 1 | 2
  /** On Pip he has two round eyes; after a ghost the visor is a single band. */
  readonly prey: 'pip' | 'ghost'
}

/**
 * The Royal Chaser: a tower of a guard in one piece, like a man on a chessboard, on a broad base with three rollers. He
 * has no legs and no knees, and all his weight sits at the bottom, so one sees that he can roll and cannot jump.
 */
export function chaserMask({ view, arm, wheel, lean, prey }: ChaserPose): Mask {
  const s = new Sketch(CHASER_W, CHASER_H)
  const front = view === 'front'
  const foot = CHASER_H - 1
  const mid = 13.5
  const shift = (y: number): number => (y > 27 ? 0 : y > 15 ? Math.min(lean, 1) : lean)
  // The rollers, close together under the base.
  for (const cx of [7.5, 13.5, 19.5]) {
    s.area(Math.floor(cx - 3), foot - 5, Math.ceil(cx + 3), foot, (x, y) => {
      const d = Math.hypot(x - cx, y - (foot - 2.5))
      return d > 3 ? null : d < 1 ? 'G' : 'n'
    })
    const turn = (wheel / ROLLER_STEPS) * (Math.PI / 2)
    for (const k of [0, 1, 2, 3]) s.dot(cx + Math.cos(turn + (k * Math.PI) / 2) * 2.1, foot - 2.5 + Math.sin(turn + (k * Math.PI) / 2) * 2.1, 'j')
  }
  // The base: two broad steps of brass, a stud over each roller.
  s.rect(5, foot - 9, 18, 4, 'g').rect(5, foot - 9, 18, 1, 'G').rect(5, foot - 6, 18, 1, 'd').rect(18, foot - 8, 5, 2, 'd')
  for (const x of [7, 13, 19]) s.rect(x, foot - 8, 2, 2, 'I')
  s.rect(6, foot - 11, 16, 2, 'g').rect(6, foot - 11, 9, 1, 'G').rect(17, foot - 10, 5, 1, 'd')
  // The body: a fluted column that narrows to the neck.
  s.area(0, 17, CHASER_W - 1, foot - 12, (x, y) => {
    const u = x - mid - shift(y)
    const half = 5 + Math.floor((y - 17) / 5)
    if (Math.abs(u) > half + 0.5) return null
    return Math.abs(u) > half - 1 ? (u < 0 ? 'E' : 'f') : (Math.floor(u + 30) % 3 === 0 ? 'f' : u < -1 ? 'E' : 'e')
  })
  // The clock in his chest, at five minutes to twelve.
  const cx = mid + shift(22) + (front ? 0 : 1)
  s.area(0, 17, CHASER_W - 1, 27, (x, y) => {
    const d = Math.hypot(x - cx, y - 22)
    return d < 2.9 ? 'I' : d < 4.6 ? (x + y < cx + 22 ? 'G' : 'g') : null
  })
  s.rect(Math.round(cx), 20, 1, 3, 'o').dot(cx - 1, 20, 'o')
  // The collar.
  s.area(0, 15, CHASER_W - 1, 16, (x, y) => (Math.abs(x - mid - shift(y)) > 6.6 ? null : y === 15 ? 'G' : 'd'))
  // The helmet: a barrel with a dark slit.
  const back = arm === 'up' ? -1 : 0
  const hx = mid + shift(8) + back
  const slit = arm === 'up' ? 7 : 9
  const nose = front ? 0 : 1
  s.area(0, 5, CHASER_W - 1, 14, (x, y) => {
    const u = x - hx
    if (Math.abs(u) > (y === 5 ? 4.5 : 6.5)) return null
    if (y >= slit && y < slit + 3 && u > (front ? -5.2 : -3.2)) return 'n'
    if (y === slit - 1) return 'g'
    if (y > slit + 3 && y < 14 && (Math.floor(u + 30) & 1) === 0 && u > (front ? -4 : -2)) return 'j'
    return u < -2.5 ? 'I' : u < 3 ? 'i' : 'j'
  })
  const eyes = prey === 'pip' ? (front ? [-4, 2] : [-1, 3]) : []
  for (const u of eyes) s.rect(Math.round(hx + u - 0.5 + nose), slit, 2, prey === 'pip' ? 3 : 1, 'Y')
  if (prey === 'ghost') s.rect(Math.round(hx + (front ? -4.5 : -2.5)), slit + 1, front ? 9 : 8, 1, 'Y')
  // The crown, tipped back when he looks up.
  s.put(['G..G..G..G', 'GG.GG.GG.g', 'gggggggggd'], Math.round(hx - 4.5) + back, 2)
  // The key in his back.
  if (!front) s.rect(6 + shift(20), 21, 2, 1, 'd').put(wheel % 2 === 0 ? ['GG', 'G.', 'gg'] : ['.G', '.g', '.g'], 5, 20)
  // The arms: ivory gauntlets.
  const sx = Math.round(mid + 6 + shift(18))
  if (arm === 'down') {
    s.rect(sx - 1, 18, 3, 6, 'i').rect(sx - 1, 18, 1, 6, 'I').rect(sx - 1, 24, 3, 3, 'G')
    if (front) s.rect(5, 18, 3, 6, 'i').rect(5, 18, 1, 6, 'I').rect(5, 24, 3, 3, 'G')
  } else if (arm === 'reach') {
    s.rect(19, 18, 4, 3, 'i').rect(19, 18, 4, 1, 'I').rect(23, 17, 1, 5, 'G').rect(24, 17, 2, 1, 'G').rect(24, 19, 2, 1, 'G').rect(24, 21, 2, 1, 'g')
  } else {
    for (const [x, dir] of [[sx - 1, 1], [Math.round(mid - 8), -1]] as const) {
      s.rect(x, 9, 3, 10, 'i').rect(x, 9, 1, 10, 'I').rect(x, 5, 3, 4, 'G').rect(x + (dir > 0 ? 0 : 2), 3, 1, 2, 'G').rect(x + (dir > 0 ? 2 : 0), 3, 1, 2, 'g')
    }
  }
  return s.outline().rows
}
