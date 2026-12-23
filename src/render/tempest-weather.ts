// The weather over Tempest Works that moves by itself: when lightning strikes a collector, and how it looks.
//
// It is scenery: it hurts nobody and lights nothing but its own patch of cloud. The picture as a whole never
// flashes, a strike comes seldom and fades softly, and under reduced motion there is none at all.

import { rng, type Ctx } from './scene-brush.ts'

/** Frames between two strikes, and how long one is seen. */
export const STRIKE_EVERY_F = 420
export const STRIKE_F = 26
/** The first strike waits until the player has looked round. */
const FIRST_F = 150

export interface Strike {
  /** How many strikes there have been before this one: it picks the collector and the shape of the bolt. */
  readonly n: number
  /** 1 as it hits, fading to 0. */
  readonly glow: number
}

/** The strike that is seen on `frame`, or null. Frame 0 is what reduced motion shows, so it never has one. */
export function strikeAt(frame: number): Strike | null {
  const t = frame - FIRST_F
  if (t < 0) return null
  const age = t % STRIKE_EVERY_F
  if (age >= STRIKE_F) return null
  // It comes up over a few frames instead of all at once.
  const glow = age < 4 ? (age + 1) / 4 : 1 - (age - 3) / (STRIKE_F - 3)
  return { n: Math.floor(t / STRIKE_EVERY_F), glow }
}

/** The corners of a bolt from the clouds down to (x, y), and one branch that dies on the way. */
export function boltPath(n: number, x: number, y: number, top: number): { readonly main: readonly (readonly [number, number])[]; readonly branch: readonly (readonly [number, number])[] } {
  const r = rng(n * 31 + 5)
  const steps = 9
  const lean = (r() - 0.5) * 60
  const main = Array.from({ length: steps + 1 }, (_, i): readonly [number, number] => {
    const t = i / steps
    return [x + lean * (1 - t) + (i === steps ? 0 : (r() - 0.5) * 15), top + (y - top) * t]
  })
  const from = main[4]
  const side = r() > 0.5 ? 1 : -1
  const branch = Array.from({ length: 5 }, (_, i): readonly [number, number] => [from[0] + side * i * (5 + r() * 5), from[1] + i * (6 + r() * 4)])
  return { main, branch }
}

/** Draw a strike on the ball of a collector at (x, y). */
export function drawStrike(c: Ctx, strike: Strike, x: number, y: number, top: number, bolt: string, halo: string): void {
  const { main, branch } = boltPath(strike.n, x, y, top)
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const [w, colour, alpha] of [[9, halo, 0.22], [4.4, halo, 0.5], [1.7, bolt, 1]] as const) {
    c.globalAlpha = alpha * strike.glow
    c.strokeStyle = colour
    for (const [path, thin] of [[main, 1], [branch, 0.6]] as const) {
      c.lineWidth = w * thin
      c.beginPath()
      path.forEach(([px, py], i) => (i === 0 ? c.moveTo(px, py) : c.lineTo(px, py)))
      c.stroke()
    }
  }
  c.restore()
}
