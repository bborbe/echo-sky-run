// The Prism Keeper's cave (`PrismKit.keeperCave`). He has taken the light out of everything that shone here and carries
// it on his back: so the hollow behind the fight lies in the dark, its crystals are dead stone, and the only other
// thing to see is the likeness of himself he has scratched into the wall. When he is beaten the light runs through
// it from left to right, and each crystal gets its colour back.
//
// Two pictures, asleep and awake, painted with the level. What of which is shown is read off the end's own clock.

import { KEEPER_ENDING_CRACK_F, KEEPER_ENDING_LIGHT_F, KEEPER_FLOOR_Y, KEEPER_ROOM_LEFT, KEEPER_ROOM_RIGHT, KEEPER_WALL_TOP_Y } from '../boss/keeper.ts'
import type { KeeperLook } from '../game/sim.ts'
import { PRISM_PAINT as P, type Palette } from './art/palette.ts'
import { fade, glow, spire, type Tones } from './prism-scene.ts'
import { blob } from './scene-brush.ts'

type Ctx = CanvasRenderingContext2D

const W = KEEPER_ROOM_RIGHT - KEEPER_ROOM_LEFT
const H = KEEPER_FLOOR_Y - KEEPER_WALL_TOP_Y

/** How dark it is while he has the light, and how much of the dark each hit takes away. */
const DARK = 0.62
const DARK_PER_HIT = 0.03

/** The crystals of the back wall: from the floor or, with a negative height, from the roof. x is in the cave. */
const CLUSTERS: readonly (readonly [number, number])[] = [
  [22, 46], [74, 30], [122, 54], [176, 26], [226, 48], [282, 36], [330, 58],
  [44, -30], [104, -22], [262, -26], [314, -34],
]

/** The colour the light has got to at `x`: red on the left, violet on the right. */
function rainbow(palette: Palette): readonly Tones[] {
  return [
    [P.roseLit, P.rose, P.roseDeep],
    [P.amberLit, P.amber, P.amberDeep],
    [palette.cream, palette.brassLight, palette.brassDark],
    [P.heart, palette.leaf, palette.leafDark],
    [P.cyanLit, P.cyan, P.cyanDeep],
    [P.violetLit, P.violet, P.violetDeep],
  ]
}

/** Where the light has got to, in px from the cave's left: 0 before it, `W` once it is through. */
export function keeperLightAt(ending: number): number {
  return W * Math.max(0, Math.min(1, (ending - KEEPER_ENDING_CRACK_F) / KEEPER_ENDING_LIGHT_F))
}

function canvasOf(w: number, h: number): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return { canvas, ctx }
}

/** The tallest a floor rock stands: about half of small Pip (14 px), so it never reads as a spike. */
const ROCK_MAX_H = 7

/**
 * One cluster of the cave's back wall. On the floor it is a low, broad, round-topped rock in the painted cave's
 * own tones — these hurt nobody and must never look like the Keeper's real shards, which are the only spikes
 * here. On the roof it stays a blunt crystal that leans away from the tall one.
 */
function cluster(c: Ctx, x: number, high: number, tones: Tones, root: string): void {
  const long = Math.abs(high)
  if (high > 0) {
    const [lit, mid, deep] = tones
    const h = Math.max(4, Math.min(ROCK_MAX_H, Math.round(long * 0.16)))
    const w = Math.max(22, Math.round(long * 0.95))
    // A broad mound with a smaller shoulder each side, all sitting on the floor and clipped by the cave's edge.
    blob(c, root, x, H + 2, w / 2, h + 2)
    blob(c, deep, x, H + 2, w / 2 - 2, h)
    blob(c, deep, x - w * 0.32, H + 2, w * 0.24, h * 0.72)
    blob(c, deep, x + w * 0.3, H + 2, w * 0.26, h * 0.8)
    blob(c, mid, x - 1, H + 1, w / 2 - 4, h - 1)
    blob(c, mid, x - w * 0.32, H + 1, w * 0.2, h * 0.58)
    blob(c, mid, x + w * 0.3, H + 1, w * 0.22, h * 0.66)
    blob(c, lit, x - w * 0.16, H - h * 0.45, w * 0.22, h * 0.3)
    return
  }
  const y = -2
  const turn = Math.PI
  for (const [dx, len, wide, lean] of [[-9, 0.62, 0.26, -0.34], [10, 0.72, 0.28, 0.3], [-3, 0.45, 0.2, -0.12], [1, 1, 0.32, 0.05]] as const) {
    spire(c, x + dx * (long / 46), y, long * len, Math.max(6, long * wide), turn - lean, tones, root, true)
  }
}

/** Himself, as he sees himself: crown, great glasses and all, scratched into the rock. */
function likeness(c: Ctx, x: number, y: number, line: string): void {
  c.save()
  c.translate(x, y)
  c.strokeStyle = line
  c.lineWidth = 1.6
  const path = (...pts: number[]): void => {
    c.beginPath()
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
    c.stroke()
  }
  for (const r of [31, 28]) {
    c.beginPath()
    c.ellipse(0, 0, r, r, 0, 0, Math.PI * 2)
    c.stroke()
  }
  // In profile, nose in the air: crown, brow, the long snout with its round nose, and a proud chin.
  path(-6, -10, -9, -20, -3, -14, 1, -23, 5, -14, 11, -20, 12, -9, -6, -10)
  path(-6, -10, -11, -4, -17, 3, -18, 9, -10, 12, -4, 12, 0, 17, 13, 17, 17, 4, 12, -9)
  path(-12, 11, -8, 8, -2, 8)
  c.beginPath()
  c.ellipse(-19, 6, 3.2, 3.2, 0, 0, Math.PI * 2)
  c.fillStyle = line
  c.fill()
  for (const [x, r] of [[-5, 4.2], [4.5, 5.2]] as const) {
    c.beginPath()
    c.ellipse(x, -3, r, r, 0, 0, Math.PI * 2)
    c.stroke()
    c.fillStyle = line
    c.fillRect(x - 3, -4, 2.4, 2.4)
  }
  // Rays all round: the light is his.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    path(Math.cos(a) * 34, Math.sin(a) * 34, Math.cos(a) * (i % 2 === 0 ? 41 : 38), Math.sin(a) * (i % 2 === 0 ? 41 : 38))
  }
  c.restore()
}

export class KeeperCave {
  private readonly palette: Palette
  private asleep: HTMLCanvasElement | null = null
  private awake: HTMLCanvasElement | null = null

  constructor(palette: Palette) {
    this.palette = palette
  }

  bake(): void {
    const stone: Tones = [P.rockRim, P.rockFar, P.rockMid]
    const a = canvasOf(W, H)
    likeness(a.ctx, W / 2, 68, fade(P.rockRim, 0.6))
    for (const [x, high] of CLUSTERS) cluster(a.ctx, x, high, stone, P.rockNear)
    this.asleep = a.canvas

    const b = canvasOf(W, H)
    const tones = rainbow(this.palette)
    const at = (x: number): Tones => tones[Math.min(tones.length - 1, Math.floor((x / W) * tones.length))]
    // The colours lie in the air, each running into the next.
    const g = b.ctx.createLinearGradient(0, 0, W, 0)
    tones.forEach((t, i) => g.addColorStop((i + 0.5) / tones.length, fade(t[1], 0.34)))
    b.ctx.fillStyle = g
    b.ctx.fillRect(0, 0, W, H)
    for (const [x, high] of CLUSTERS) glow(b.ctx, at(x)[0], x, high > 0 ? H - high * 0.5 : -high * 0.5, Math.abs(high) * 1.15, 0.6)
    likeness(b.ctx, W / 2, 68, fade(this.palette.brassLight, 0.8))
    for (const [x, high] of CLUSTERS) cluster(b.ctx, x, high, at(x), at(x)[2])
    this.awake = b.canvas
  }

  /** Behind the rock and everything that plays: the dark, and what the light has reached. */
  draw(ctx: Ctx, look: KeeperLook | undefined, frames: number, still: boolean): void {
    if (this.asleep === null || this.awake === null) return
    const ending = look?.ending ?? -1
    const lit = Math.round(ending < 0 ? 0 : keeperLightAt(ending))
    const [x, y] = [KEEPER_ROOM_LEFT, KEEPER_WALL_TOP_Y]
    if (lit < W) {
      ctx.globalAlpha = DARK - DARK_PER_HIT * (look?.hits ?? 0)
      ctx.fillStyle = P.rockNear
      ctx.fillRect(x + lit, y, W - lit, H)
      ctx.globalAlpha = 1
      ctx.drawImage(this.asleep, lit, 0, W - lit, H, x + lit, y, W - lit, H)
    }
    if (lit <= 0) return
    ctx.drawImage(this.awake, 0, 0, lit, H, x, y, lit, H)
    if (still) return
    // Motes of it go up everywhere, each in the colour of its place.
    const tones = rainbow(this.palette)
    const clock = frames + Math.max(0, ending)
    for (let i = 0; i < 34; i++) {
      const mx = ((i * 67) % W) + 5 * Math.sin(clock / 40 + i)
      if (mx >= lit) continue
      const t = ((clock + i * 29) % 160) / 160
      ctx.globalAlpha = 0.9 * Math.sin(t * Math.PI)
      ctx.fillStyle = tones[Math.min(5, Math.max(0, Math.floor((mx / W) * 6)))][0]
      ctx.fillRect(Math.round(x + mx), Math.round(y + H - 6 - t * (60 + (i % 5) * 12)), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1)
    }
    ctx.globalAlpha = 1
  }
}
