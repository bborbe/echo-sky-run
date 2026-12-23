// The creatures and machines of 3-3, as masks: the Mirror-Slime with a face, the Chaser-Bot as a machine with one
// big eye, and the gate that a weight on a plate holds open. A room of the Prism Hollow kit asks for each of them by
// name (`PrismKit`); everywhere else the two enemies and the gates keep their shared pictures.
//
// Eyes are drawn without their pupils: those go where the creature looks, on every frame (`reflections-draw.ts`).

import { CLEAR, type Keys, type Mask } from './mask.ts'

function mask(w: number, h: number, ink: (x: number, y: number) => string): Mask {
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ink(x, y)).join(''))
}

// ---------------------------------------------------------------------------------------------------
// The slime
// ---------------------------------------------------------------------------------------------------

export const LIVE_SLIME_KEYS: Keys = {
  o: 'outline',
  V: 'violet',
  v: 'violetDark',
  L: 'violetLight',
  R: 'rose',
  r: 'roseDark',
  p: 'roseLight',
  w: 'white',
}

/** Every pose is drawn on the same sheet, its feet on the lowest row and its middle between columns 11 and 12. */
export const SLIME_W = 24
export const SLIME_H = 22

interface SlimeShape {
  readonly w: number
  readonly h: number
  /** `wide` is alarm, `shut` two closed lines. */
  readonly eyes: 'open' | 'wide' | 'shut'
  readonly mouth: 'grin' | 'gape' | 'none'
  /** About to leap it glows from inside. */
  readonly bright?: boolean
}

/** The poses: breathing in and out, the crouch before a leap, the leap, the puddle, and its way back up. */
export const SLIME_SHAPES = {
  rest: [
    { w: 18, h: 16, eyes: 'open', mouth: 'grin' },
    { w: 19, h: 15, eyes: 'open', mouth: 'grin' },
    { w: 20, h: 14, eyes: 'open', mouth: 'grin' },
  ],
  blink: [{ w: 19, h: 15, eyes: 'shut', mouth: 'grin' }],
  crouch: [
    { w: 23, h: 11, eyes: 'wide', mouth: 'gape', bright: true },
    { w: 21, h: 13, eyes: 'wide', mouth: 'gape', bright: true },
  ],
  leap: [{ w: 15, h: 20, eyes: 'wide', mouth: 'gape', bright: true }],
  land: [{ w: 23, h: 10, eyes: 'shut', mouth: 'none' }],
  flat: [{ w: 24, h: 6, eyes: 'shut', mouth: 'none' }],
  swell: [
    { w: 23, h: 9, eyes: 'open', mouth: 'none' },
    { w: 21, h: 12, eyes: 'wide', mouth: 'grin' },
  ],
} as const satisfies Record<string, readonly SlimeShape[]>
export type SlimePose = keyof typeof SLIME_SHAPES

/** An eye's white: its upper left corner on the sheet and its size. */
export interface Eye {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
/** Where the two eyes of a shape sit. A flat one's are two lines. */
export function slimeEyes(s: SlimeShape): readonly [Eye, Eye] {
  const w = s.eyes === 'wide' ? 6 : 5
  const h = s.eyes === 'shut' ? 1 : Math.min(s.eyes === 'wide' ? 6 : 5, Math.max(3, Math.round(s.h * 0.42)))
  const y = SLIME_H - Math.round(s.h * 0.62) - Math.floor(h / 2)
  return [{ x: 11 - w, y, w, h }, { x: 13, y, w, h }]
}

function inEye(eye: Eye, x: number, y: number): boolean {
  if (x < eye.x || x >= eye.x + eye.w || y < eye.y || y >= eye.y + eye.h) return false
  // Round corners, but for the closed line.
  return eye.h < 3 || !((x === eye.x || x === eye.x + eye.w - 1) && (y === eye.y || y === eye.y + eye.h - 1))
}

function slime(s: SlimeShape): Mask {
  const eyes = slimeEyes(s)
  const [left, right] = eyes
  const mid = SLIME_W / 2 - 0.5
  return mask(SLIME_W, SLIME_H, (x, y) => {
    const up = SLIME_H - 1 - y
    if (up >= s.h) return CLEAR
    // A drop with a skirt: widest near the ground, with lobes where it clings to the floor.
    const v = (up + 0.5) / s.h
    const round = v < 0.3 ? 1 - (0.3 - v) * 0.35 : Math.sqrt(Math.max(0, 1 - ((v - 0.3) / 0.7) ** 2))
    const dx = x - mid
    const half = (s.w / 2) * round
    if (Math.abs(dx) > half) return CLEAR
    if (up === 0 && s.h > 8 && Math.abs(Math.round(dx)) % 6 === 3) return CLEAR
    for (const eye of eyes) {
      if (inEye(eye, x, y)) return s.eyes === 'shut' ? 'o' : 'w'
      // A dark rim round the eye, and over it a brow that slants down to the middle: it is not friendly.
      if (s.eyes === 'shut') continue
      const inner = eye === left ? eye.x + eye.w - 1 : eye.x
      const brow = eye.y - 1 + Math.max(0, 1 - Math.floor(Math.abs(x - inner) / 2))
      if (x >= eye.x - 1 && x <= eye.x + eye.w && y === brow) return 'o'
    }
    const mouthY = SLIME_H - Math.max(3, Math.round(s.h * 0.3))
    if (s.mouth !== 'none' && x >= left.x + 1 && x < right.x + right.w - 1) {
      // Teeth, one up and one down by turns: this is a thing that bites.
      const tooth = (x - left.x) % 3
      const tall = s.mouth === 'gape' ? 3 : 2
      if (y >= mouthY && y < mouthY + tall) return y === mouthY ? (tooth === 0 ? 'w' : 'o') : y === mouthY + tall - 1 ? (tooth === 1 ? 'w' : 'o') : 'o'
    }
    const lean = dx / Math.max(1, half)
    // The mirror in it: two slanting streaks of light on its left shoulder.
    const streak = Math.floor(dx + up * 0.8 + 20 - s.h * 0.35)
    if (v > 0.55 && lean < -0.05 && (streak === 14 || streak === 15 || streak === 17)) return 'w'
    if (s.bright === true) return v < 0.3 ? 'R' : lean > 0.6 ? 'R' : 'p'
    if (v < 0.28) return lean > 0.55 ? 'r' : lean < -0.6 ? 'p' : 'R'
    // Light violet nearly all over: on this cave's rock a dark one is only a hole with teeth.
    return lean > 0.72 ? 'v' : lean > 0.3 || (v < 0.42 && lean > -0.5) ? 'V' : 'L'
  })
}
const poses = (name: SlimePose): readonly Mask[] => SLIME_SHAPES[name].map(slime)
export const LIVE_SLIME: Readonly<Record<SlimePose, readonly Mask[]>> = {
  rest: poses('rest'), blink: poses('blink'), crouch: poses('crouch'), leap: poses('leap'), land: poses('land'), flat: poses('flat'), swell: poses('swell'),
}
/** The slime of a picture on a board, at rest and leaping: with its pupils in it, and no empty rows over its head. */
function withPupils(s: SlimeShape, dx: number, dy: number): Mask {
  const eyes = slimeEyes(s)
  return slime(s).map((row, y) => [...row].map((ch, x) => (eyes.some((e) => Math.abs(x - (e.x + e.w / 2 - 0.5 + dx)) < 1.1 && Math.abs(y - (e.y + e.h / 2 - 0.5 + dy)) < 1.1) ? 'o' : ch)).join('')).slice(SLIME_H - s.h)
}
export const BOARD_SLIME: Mask = withPupils({ w: 18, h: 15, eyes: 'open', mouth: 'grin' }, -1, 0)
export const BOARD_SLIME_LEAP: Mask = withPupils({ w: 15, h: 16, eyes: 'wide', mouth: 'gape', bright: true }, -1, 1)

/**
 * Its reflection, where it is about to land: the outline of the slime at rest, turned round as in a mirror, and
 * nothing inside but every other line. Loose pixels of light, no body.
 */
export const SLIME_IMAGE: Mask = LIVE_SLIME.rest[1].map((row, y) => {
  const at = (x: number, yy: number): boolean => (LIVE_SLIME.rest[1][yy]?.[x] ?? CLEAR) !== CLEAR
  return [...row]
    .map((_, i) => {
      const x = row.length - 1 - i
      if (!at(x, y)) return CLEAR
      const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)
      const eye = slimeEyes(SLIME_SHAPES.rest[1]).some((e) => inEye(e, x, y))
      return eye ? 'w' : edge ? 'p' : y % 2 === 0 ? 'R' : CLEAR
    })
    .join('')
})

// ---------------------------------------------------------------------------------------------------
// The guard
// ---------------------------------------------------------------------------------------------------

export const GUARD_KEYS: Keys = {
  o: 'outline',
  s: 'steelMid',
  S: 'steelPale',
  d: 'steelDeep',
  f: 'steel',
  b: 'brass',
  h: 'brassLight',
  k: 'copper',
}
export const GUARD_W = 22
export const GUARD_H = 20
/** The middle of its eye on the sheet, and how far the eye's glass reaches. */
export const GUARD_EYE = { x: 10.5, y: 8, r: 4.6 } as const
/** The steps of its tracks: their links move on by one px a step. */
export const GUARD_STEPS = 4

/** The guard of 3-3: a riveted hood round one great eye, on two running tracks. No legs: it was taken for a table. */
export const GUARD: readonly Mask[] = Array.from({ length: GUARD_STEPS }, (_, step) =>
  mask(GUARD_W, GUARD_H, (x, y) => {
    const dx = x - GUARD_EYE.x
    const r = Math.hypot(dx, y - GUARD_EYE.y)
    if (r < GUARD_EYE.r) return 'd'
    if (r < GUARD_EYE.r + 1.1) return 'o'
    if (r < GUARD_EYE.r + 2.4) return dx + y - GUARD_EYE.y < -1 ? 'h' : 'b'
    // The tracks: a loop with links that run, and two wheels in it.
    if (y >= 14) {
      const end = Math.abs(dx) > 9.5 && (y === 14 || y === GUARD_H - 1)
      if (end) return CLEAR
      // The loop's own edge is dark, so the links run just inside it.
      if (y === 15 || y === GUARD_H - 2) return (x + (y === 15 ? GUARD_STEPS - step : step)) % 4 < 2 ? 'S' : 'f'
      if (y === 14 || y === GUARD_H - 1) return 'o'
      return Math.abs(Math.abs(dx) - 5.5) < 1.6 ? 'k' : Math.abs(dx) > 9.5 ? 'f' : 'o'
    }
    // The hood, with a stubby aerial.
    if (y < 2) return x === 15 ? 'S' : CLEAR
    const half = y < 4 ? 5.5 : y < 6 ? 7.5 : 9
    if (Math.abs(dx) > half) return CLEAR
    if ((y === 7 || y === 11) && Math.abs(Math.abs(dx) - 7.5) < 0.6) return 'S'
    return dx < -5 ? 'S' : dx > 5 ? 'f' : 's'
  }),
)

// ---------------------------------------------------------------------------------------------------
// The gate and the plate
// ---------------------------------------------------------------------------------------------------

// The doors of 3-2 again, a shutter in a standing frame, but in steel: brass is what runs on a clock, steel and
// cyan is what a weight holds. Its seal and its lintel show the plate.
export const WEIGHT_KEYS: Keys = {
  o: 'outline',
  s: 'steelMid',
  S: 'steelPale',
  f: 'steel',
  d: 'steelDeep',
  g: 'glowCyan',
  e: 'echoRim',
}
export const GATE_LINTEL_H = 10
export const GATE_JAMB_W = 3
export const GATE_LEAF_W = 5

/** The frame that always stands, 16×48. The window in its lintel is dark; it is lit while the gate is held open. */
export const WEIGHT_GATE_FRAME: Mask = mask(16, 48, (x, y) => {
  if (y >= GATE_LINTEL_H) {
    if (x >= GATE_JAMB_W && x < 16 - GATE_JAMB_W) return CLEAR
    return y >= 45 ? 'f' : x < 8 ? 'S' : 's'
  }
  if (y === 1) return 'S'
  if (y >= 4 && y <= 6 && x >= 3 && x <= 12) return 'd'
  return y === GATE_LINTEL_H - 2 ? 'f' : 's'
})
/** One leaf of the shutter; the other is its mirror. */
export const WEIGHT_GATE_LEAF: Mask = mask(GATE_LEAF_W, 48 - GATE_LINTEL_H, (_, y) => (y % 6 === 1 ? 'S' : y % 6 === 5 ? 'f' : 's'))
/** The seal where the shut leaves meet: a plate, up. */
export const WEIGHT_GATE_SEAL: Mask = mask(10, 9, (x, y) => {
  if (y === 0 || y === 8 || x === 0 || x === 9) return (x === 0 || x === 9) && (y === 0 || y === 8) ? CLEAR : 'o'
  return y === 3 && x > 1 && x < 8 ? 'g' : y > 3 && y < 6 && x > 1 && x < 8 ? 's' : y === 6 ? 'S' : 'd'
})
