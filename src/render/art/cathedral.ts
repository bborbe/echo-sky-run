// The cathedral of 3-4, pixel by pixel: the church far off, the nave behind the last door with its great window, and
// the portal round that door. Each is worked out once and kept as a picture (`cathedral-draw.ts`).
//
// Its stone is the cavern's own far rock, so nothing of it looks like a place to stand. Its glass is the one warm
// light in World 3: `asleep` is how it stands in the dark, `awake` with the sun behind it.
import { hash } from './kit-grid.ts'
import type { PRISM_PAINT } from './palette.ts'

export type ChurchInk = keyof typeof PRISM_PAINT
export interface GlassPixel {
  readonly asleep: ChurchInk
  readonly awake: ChurchInk
}
const both = (ink: ChurchInk): GlassPixel => ({ asleep: ink, awake: ink })
const LEAD: GlassPixel = { asleep: 'rockNear', awake: 'amberDeep' }

/** The panes in turn: what each is in the dark, and in the sun. */
const PANES: readonly GlassPixel[] = [
  { asleep: 'amberDeep', awake: 'amberLit' },
  { asleep: 'violetDeep', awake: 'amber' },
  { asleep: 'roseDeep', awake: 'roseLit' },
  { asleep: 'violetDeep', awake: 'gill' },
  { asleep: 'cyanDeep', awake: 'cyanLit' },
]
const pane = (i: number): GlassPixel => PANES[((i % PANES.length) + PANES.length) % PANES.length]

const PETALS = 12
/** The crack through the great rose: its way from the upper right to the lower left, as steps across for each step down. */
const crackAt = (dy: number, R: number): number => -dy * 0.55 + Math.round(3 * Math.sin((dy / R) * 9)) + 2

/** A rose window of reach `R`: a ring of stone, twelve petals, an inner ring, a heart. Broken panes are the dark behind it. */
export function rosePixel(dx: number, dy: number, R: number): GlassPixel | null {
  const r = Math.hypot(dx, dy)
  if (r > R) return null
  if (r > R - Math.max(1.6, R * 0.1)) return dx + dy < 0 ? both('chain') : both('chainShade')
  if (Math.abs(dx - crackAt(dy, R)) < (R > 20 ? 1.1 : 0.6)) return { asleep: 'rockNear', awake: 'heart' }
  const turn = ((Math.atan2(dx, -dy) / (Math.PI * 2)) * PETALS + PETALS) % PETALS
  const petal = Math.round(turn) % PETALS
  const side = Math.abs(turn - Math.round(turn))
  const k = r / R
  if (k < 0.17) return { asleep: 'roseDeep', awake: 'heart' }
  if (k < 0.23) return LEAD
  if (k < 0.47) {
    const half = ((Math.atan2(dx, -dy) / (Math.PI * 2)) * PETALS) / 2 + PETALS
    return Math.abs(half - Math.round(half)) * 2 > 1 - 1.2 / Math.max(1.3, (r * Math.PI * 2) / PETALS) ? LEAD : pane(Math.round(half) * 2 + 1)
  }
  if (k < 0.53) return LEAD
  // A petal is round at its outer end; between two of them there is stone.
  const long = (k - 0.53) / 0.37
  const wide = 0.44 * (long > 0.6 ? Math.sqrt(Math.max(0, 1 - ((long - 0.6) / 0.46) ** 2)) : 1)
  if (side > wide) return LEAD
  // Three panes have fallen out along the crack.
  return petal === 1 || petal === 7 ? { asleep: 'rockNear', awake: 'heart' } : pane(petal)
}

/** True inside a pointed arch `half` px wide each way, its sides upright up to `spring` px. */
export function inArch(dx: number, up: number, half: number, spring: number): boolean {
  if (up < 0 || Math.abs(dx) > half) return false
  return up <= spring || (Math.abs(dx) + half) ** 2 + (up - spring) ** 2 <= (2 * half) ** 2
}
/** How high such an arch is. */
export const archHeight = (half: number, spring: number): number => spring + half * Math.sqrt(3)

/** The great window: a pointed arch with a rose in its head and three lights under it. `up` counts from its sill. */
export const GREAT_HALF = 36
export const GREAT_SPRING = 84
export function greatWindowPixel(dx: number, up: number): GlassPixel | null {
  if (!inArch(dx, up, GREAT_HALF, GREAT_SPRING)) return null
  if (!inArch(dx, up - 3, GREAT_HALF - 3, GREAT_SPRING - 3)) return dx < 0 ? both('chain') : both('chainShade')
  const rose = rosePixel(dx, GREAT_SPRING + 15 - up, 27)
  if (rose !== null) return rose
  for (let i = -1; i <= 1; i++) {
    const x = dx - i * 22
    if (!inArch(x, up - 6, 9, 46 + (i === 0 ? 0 : 6))) continue
    if (!inArch(x, up - 7, 8, 45 + (i === 0 ? 0 : 6))) return LEAD
    // Lead in lozenges, and colours in bands that climb from cold to warm.
    const a = Math.floor((x + up + 60) / 9)
    const b = Math.floor((up - x + 60) / 9)
    if ((x + up + 63) % 9 === 0 || (up - x + 63) % 9 === 0) return LEAD
    // Out of the right light's foot panes are gone.
    if (i === 1 && up < 24 && hash(a + 40, b + 7) > 0.45) return { asleep: 'rockNear', awake: 'heart' }
    return pane(Math.floor(up / 13) + a * 2 + b * 3 + i)
  }
  return { asleep: 'rockMid', awake: 'rockFar' }
}

/** The nave's wall behind the window: courses of far rock, a pillar at each end and one beside the window. */
export function naveStone(x: number, y: number, w: number): ChurchInk {
  const pillar = (at: number, half: number): ChurchInk | null => {
    const d = x - at
    if (Math.abs(d) > half) return null
    // Capital and foot are wider bands across it.
    if (y % 96 > 90) return 'rockRim'
    return d === -half ? 'rockRim' : d > half - 2 ? 'rockNear' : d < 0 ? 'rockFar' : 'rockMid'
  }
  const p = pillar(w - 6, 6) ?? pillar(w - 62, 5)
  if (p !== null) return p
  const row = Math.floor(y / 12)
  const joint = (x + (row % 2) * 13) % 26
  if (y % 12 === 0 || joint === 0) return 'rockNear'
  return hash(Math.floor((x + (row % 2) * 13) / 26), row) > 0.7 ? 'rockFar' : 'rockMid'
}

/** The church far off, `up` px over its foot, for a height of `H`: two towers, one broken, and the rose in its gable. */
export function churchPixel(dx: number, up: number, H: number): GlassPixel | null {
  const u = dx / H
  const v = up / H
  const rose = rosePixel(dx, H * 0.47 - up, H * 0.15)
  if (rose !== null) return rose
  for (let i = -1; i <= 1; i++) if (inArch(dx - i * H * 0.1, up - H * 0.06, H * 0.034, H * 0.14)) return pane(i + 1)
  const stone = (d: number, half: number): GlassPixel => (d < -half + 1.2 ? both('rockRim') : d > half * 0.45 ? both('rockNear') : both('rockMid'))
  for (const side of [-1, 1]) {
    const d = dx - side * H * 0.27
    const half = H * 0.075
    // The left tower has its spire; the right one is broken off.
    const top = side < 0 ? 0.74 : 0.66 + 0.05 * hash(Math.floor(d / 2), 3)
    if (Math.abs(d) <= half && v <= top) return Math.abs(d) < H * 0.02 && v > 0.5 && v < 0.62 ? { asleep: 'amberDeep', awake: 'amber' } : stone(d, half)
    if (side < 0 && v > top && Math.abs(d) <= half * 1.1 * (1 - (v - top) / 0.26)) return stone(d, half * (1 - (v - top) / 0.26))
  }
  // The nave between them, and its gable.
  if (Math.abs(u) <= 0.2 && v <= 0.62) return stone(dx, H * 0.2)
  if (v > 0.62 && Math.abs(u) <= 0.21 * (1 - (v - 0.62) / 0.24)) return stone(dx, H * 0.21 * (1 - (v - 0.62) / 0.24))
  return null
}

/**
 * The portal round the last door, `up` px over the floor: three arches one inside the other, a small rose over the
 * shutters, and stone in the dark beside them.
 */
export const PORTAL_HALF = 27
export const PORTAL_SPRING = 62
export function portalPixel(dx: number, up: number): GlassPixel | null {
  const inside = (k: number): boolean => inArch(dx, up, PORTAL_HALF - k, PORTAL_SPRING)
  if (!inside(0)) return null
  if (!inside(1)) return { asleep: 'amberDeep', awake: 'amberLit' }
  if (!inside(5)) return dx < 0 ? { asleep: 'rockRim', awake: 'agate' } : { asleep: 'rockFar', awake: 'rockRim' }
  if (!inside(6)) return { asleep: 'rockNear', awake: 'amber' }
  if (!inside(10)) return dx < 0 ? { asleep: 'chainShade', awake: 'chain' } : { asleep: 'rockFar', awake: 'chainShade' }
  if (!inside(11)) return { asleep: 'rockNear', awake: 'amberDeep' }
  return rosePixel(dx, 66 - up, 13) ?? { asleep: 'rockNear', awake: up > 50 ? 'amberDeep' : 'rockNear' }
}
