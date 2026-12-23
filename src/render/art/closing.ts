// The things of World 3 that run on a clock, as masks: a switch-started door with its lamps and leaves, the
// switch that starts it, the slab of crystal that sweeps a tunnel with the stops it turns at, and the gem that
// is a Relic Coin down here. A room of the Prism Hollow kit asks for each of them by name (`PrismKit`).
//
// One picture language: whatever is brass belongs to a clock, whatever is lit still has time.

import type { Keys, Mask } from './mask.ts'
import { PRISM_TERRAIN, type InkName, type Palette } from './palette.ts'

export const CLOCK_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  c: 'cream',
  d: 'steelDeep',
  e: 'echoRim',
  g: 'glowCyan',
}

function mask(w: number, h: number, ink: (x: number, y: number) => string): Mask {
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ink(x, y)).join(''))
}

/** The switch: a brass cog round a clock face, 16×16. Lit, its face shines and its hand is dark on it. */
function clockSwitch(lit: boolean): Mask {
  return mask(16, 16, (x, y) => {
    const dx = x - 7.5
    const dy = y - 7.5
    const r = Math.hypot(dx, dy)
    if (r < 4.4) {
      const hand = (Math.abs(dx) < 1 && dy <= 0.5 && dy > -3.6) || (Math.abs(dy) < 1 && dx >= 0 && dx < 3)
      return hand ? (lit ? 'o' : 'h') : lit ? (r < 3.2 ? 'e' : 'g') : 'd'
    }
    if (r < 5.2) return 'o'
    if (r < 6.6) return dx + dy < -2 ? 'h' : dx + dy > 4 ? 's' : 'b'
    return r < 8.3 && Math.cos(8 * Math.atan2(dy, dx)) > 0.1 ? 'b' : '.'
  })
}
export const CLOCK_SWITCH: Mask = clockSwitch(false)
export const CLOCK_SWITCH_LIT: Mask = clockSwitch(true)

/** The door's lintel, with a socket for each second its clock runs, and the width of a jamb. */
export const DOOR_LINTEL_H = 10
export const DOOR_JAMB_W = 3
export const DOOR_LEAF_W = 5
export const DOOR_LEAF_H = 48 - DOOR_LINTEL_H

/** The frame that always stands, 16×48: two jambs and a lintel with three dark lamps. */
export const CLOCK_DOOR_FRAME: Mask = mask(16, 48, (x, y) => {
  if (y >= DOOR_LINTEL_H) {
    if (x >= DOOR_JAMB_W && x < 16 - DOOR_JAMB_W) return '.'
    return y >= 45 ? 's' : x < 8 ? 'h' : 'b'
  }
  if (y === 1) return 'h'
  if (y >= 3 && y <= 6 && doorLampAt(x) >= 0) return 'd'
  return y === DOOR_LINTEL_H - 2 ? 's' : 'b'
})

/** Which of the lintel's three lamps column `x` belongs to, or -1. Each is two px wide. */
export function doorLampAt(x: number): number {
  const i = Math.floor((x - 3) / 4)
  return i >= 0 && i < 3 && (x - 3) % 4 < 2 ? i : -1
}

/** One leaf of the shutter, slat over slat; the other is its mirror. */
export const CLOCK_DOOR_LEAF: Mask = mask(DOOR_LEAF_W, DOOR_LEAF_H, (_, y) => (y % 6 === 1 ? 'h' : y % 6 === 5 ? 's' : 'b'))

/** The small clock face where the shut leaves meet: the same face the switch wears. */
export const CLOCK_DOOR_SEAL: Mask = mask(10, 10, (x, y) => {
  const dx = x - 4.5
  const dy = y - 4.5
  const r = Math.hypot(dx, dy)
  if (r > 5) return '.'
  if (r > 3.6) return 'o'
  return (Math.abs(dx) < 1 && dy <= 0.5) || (Math.abs(dy) < 1 && dx >= 0) ? 'h' : 'd'
})

/** The stop at an end of the slab's track: an iron buffer with a brass lamp on it, 7×18. */
export const TRACK_STOP: Mask = mask(7, 18, (x, y) => {
  if (y < 6) return Math.hypot(x - 3, y - 2.5) > 3.1 ? '.' : y < 2 ? 'h' : 'b'
  if (y === 7 || y === 12) return 'l'
  return y > 14 || (x > 0 && x < 6) ? (x < 3 ? 'm' : 'd') : '.'
})
export const TRACK_KEYS: Keys = { o: 'outline', b: 'brass', h: 'brassLight', d: 'steelDeep', m: 'steel', l: 'steelLight' }

/** A Relic Coin in the cave: a cut gem of gold, 14×14. */
export const RELIC_GEM: Mask = mask(14, 14, (x, y) => {
  const dx = x - 6.5
  const dy = y - 6.5
  if (Math.abs(dx) + Math.abs(dy) > 7) return '.'
  if (dx < -0.5 && dy < -0.5 && Math.abs(dx + 2.5) + Math.abs(dy + 2.5) < 1.6) return 'c'
  return dy < 0 ? (dx < 0 ? 'h' : 'b') : dx < 0 ? 'b' : 's'
})

// ---------------------------------------------------------------------------------------------------
// The slab
// ---------------------------------------------------------------------------------------------------

type SlabInk = keyof typeof PRISM_TERRAIN | InkName

/** Heights of its cut faces and of the iron that holds it, in px. */
const CUT = 36
const BAND_EVERY = 40
const BAND_H = 5
const SHOE_H = 9

/**
 * The colour of one pixel of the sweeping slab, `up` px over its foot: cut crystal in the very colours of the
 * kit's one-way slabs, so it reads as something solid, clamped in iron and standing on an iron shoe. It gives
 * no light: a bar of light is what a player takes for a beam.
 */
export function slabInk(x: number, up: number, w = 16): SlabInk {
  if (x === 0 || x === w - 1) return 'outline'
  const iron = up < SHOE_H ? up : (up - SHOE_H) % BAND_EVERY >= BAND_EVERY - BAND_H ? ((up - SHOE_H) % BAND_EVERY) - (BAND_EVERY - BAND_H) : -1
  if (iron >= 0) {
    const top = up < SHOE_H ? SHOE_H - 1 : BAND_H - 1
    if (iron === 0 || iron === top) return 'outline'
    if (iron === top - 1) return 'steelPale'
    if (iron === Math.floor(top / 2) && (x === 3 || x === w - 4)) return 'steelPale'
    return x < 4 ? 'steelLight' : x < w - 5 ? 'steelMid' : 'steel'
  }
  // Cut in great wedges, one from each side by turns: the left ones take the light, the right ones lie in shade.
  const v = (up + CUT / 4) % CUT
  const ridge = 3 + Math.round((1 - Math.abs((2 * v) / CUT - 1)) * (w - 7))
  const upper = v > CUT / 2
  if (x === ridge) return 'lip'
  if (x < ridge) return x === 1 || !upper ? 'slabLit' : 'crust'
  return upper ? (x === ridge + 1 ? 'crustDark' : 'slab') : 'crustDark'
}

/** The hex of a slab pixel in the level's palette. */
export function slabColour(ink: SlabInk, palette: Palette): string {
  return ink in PRISM_TERRAIN ? PRISM_TERRAIN[ink as keyof typeof PRISM_TERRAIN] : palette[ink as InkName]
}

// ---------------------------------------------------------------------------------------------------
// The great clock
// ---------------------------------------------------------------------------------------------------

/** The great clock's rim, its hub and its twelve crystals: one goes out every fifteen frames of a door's clock. */
export const GREAT_PETALS = 12
type ClockInk = 'chain' | 'chainLit' | 'chainShade' | 'violet' | 'violetDeep' | 'violetLit' | 'rose' | 'roseLit' | 'roseDeep' | 'heart' | 'gill' | 'rockNear' | 'rockMid' | 'rockFar' | 'rockRim'

/**
 * One pixel of the clock: its colour asleep, in the cavern's own far rock, so that it stands behind the scene; its
 * colour awake; and, inside a crystal, which one it is and its colour while that burns.
 */
export interface GreatClockPixel {
  readonly asleep: ClockInk
  readonly awake: ClockInk
  /** The crystal's number, clockwise from the top, or -1 outside them all. */
  readonly petal: number
  readonly lit: ClockInk
}

const PETAL_ASLEEP = ['rockFar', 'rockMid', 'rockMid'] as const
const PETAL_AWAKE = ['violet', 'roseDeep', 'violetDeep'] as const
const PETAL_LIT = ['heart', 'roseLit', 'rose'] as const
const iron = (awake: ClockInk, asleep: ClockInk): GreatClockPixel => ({ asleep, awake, petal: -1, lit: awake })

/** The pixel (dx, dy) from the hub: iron rim with its hour marks, crystals, hub. Null where the cavern shows through. */
export function greatClockPixel(dx: number, dy: number, reach: number): GreatClockPixel | null {
  const r = Math.hypot(dx, dy)
  if (r > reach) return null
  const turn = (Math.atan2(dx, -dy) / (Math.PI * 2)) * GREAT_PETALS + GREAT_PETALS
  if (r > reach - 5) {
    if (r > reach - 1 || r < reach - 4) return iron('rockNear', 'rockMid')
    const mark = Math.min(turn % 1, 1 - (turn % 1)) * ((r * Math.PI * 2) / GREAT_PETALS)
    return mark < 1.6 ? iron('gill', 'rockRim') : iron(dx + dy < 0 ? 'chainLit' : r > reach - 2.5 ? 'chainShade' : 'chain', 'rockFar')
  }
  // Each crystal stands on its own hour: how far out along it the pixel lies, and how far to its side.
  const petal = Math.round(turn) % GREAT_PETALS
  const mid = (petal / GREAT_PETALS) * Math.PI * 2
  const across = dx * Math.cos(mid) + dy * Math.sin(mid)
  const u = (dx * Math.sin(mid) - dy * Math.cos(mid) - reach * 0.32) / (reach * 0.54)
  if (u >= 0 && u <= 1 && r <= reach * 0.88) {
    const half = (u < 0.62 ? 0.055 + 0.085 * (u / 0.62) : 0.14 * ((1 - u) / 0.38)) * reach
    // Its left face is turned to the light, its right one away from it.
    const face = across < -half * 0.2 ? 0 : across < half * 0.35 ? 1 : 2
    if (Math.abs(across) <= half) return { asleep: PETAL_ASLEEP[face], awake: PETAL_AWAKE[face], petal, lit: PETAL_LIT[face] }
  }
  if (r < reach * 0.26) return iron(r > reach * 0.26 - 1.5 ? 'rockNear' : r > reach * 0.2 ? 'chain' : r > reach * 0.12 ? 'violetDeep' : 'rose', r > reach * 0.2 ? 'rockFar' : 'rockMid')
  return null
}
