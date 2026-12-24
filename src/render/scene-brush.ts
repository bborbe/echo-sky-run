// The brushes a kit's painted horizon is made with, and the strip they paint on. Smooth canvas work in
// logical pixels, off the pixel grid; which colours and which landmarks is each kit's own business.

/** A strip's scroll and fade — the part of `Layer` the background needs to place it. */
export interface SceneLayer {
  readonly name: string
  readonly factor: number
  readonly width: number
  readonly blur: number
  readonly fadeFrom: number
  readonly fadeTo: number
  /** Extra leftward drift in logical px per simulated frame: clouds, and nothing else. */
  readonly drift?: number
  /** How far the strip rides up and down, in logical px: something afloat or aloft, and nothing else. */
  readonly bob?: number
  /** Where the strip is not repeated, how far its own pictures go, in px: past them it is empty. */
  readonly once?: number
  /** It never sinks with the land when the camera climbs: what stands in the sky. */
  readonly fixed?: true
  readonly paint: (c: CanvasRenderingContext2D) => void
}

export type Ctx = CanvasRenderingContext2D

export function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function poly(c: Ctx, colour: string | CanvasGradient, ...pts: readonly (readonly [number, number])[]): void {
  c.fillStyle = colour
  c.beginPath()
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.closePath()
  c.fill()
}

export function blob(c: Ctx, colour: string, x: number, y: number, rx: number, ry: number = rx): void {
  c.fillStyle = colour
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fill()
}

export function rect(c: Ctx, colour: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = colour
  c.fillRect(x, y, w, h)
}

export function shade(c: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: readonly string[]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((s, i) => g.addColorStop(i / Math.max(1, stops.length - 1), s))
  return g
}

/** A ridge line that meets itself at the strip's seam: whole waves only. */
export type Ridge = (x: number) => number
export function ridge(width: number, base: number, ...waves: readonly (readonly [number, number, number])[]): Ridge {
  return (x) => waves.reduce((y, [n, amp, phase]) => y + amp * Math.sin((x / width) * n * Math.PI * 2 + phase), base)
}

/** A cumulus bank: cool undersides, cream shoulders, white crowns, one flat base. */
export function cumulus(c: Ctx, x: number, y: number, s: number, seed: number, cool: string, warm: string): void {
  const r = rng(seed)
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const u = i / 8 - 0.5
    return { x: x + u * 84 * s, y: y - (0.25 - u * u) * 46 * s * (0.7 + 0.6 * r()), r: (15 - 16 * Math.abs(u) + 5 * r()) * s }
  })
  c.save()
  c.beginPath()
  c.roundRect(x - 52 * s, y - 80 * s, 104 * s, 85 * s, 9 * s)
  c.clip()
  for (const p of puffs) blob(c, cool, p.x + 1.5 * s, p.y + 5 * s, p.r)
  for (const p of puffs) blob(c, warm, p.x - 0.5 * s, p.y, p.r * 0.94)
  for (const p of puffs) blob(c, '#FFFFFF', p.x - 2.2 * s, p.y - 2.4 * s, p.r * 0.76)
  c.restore()
}
