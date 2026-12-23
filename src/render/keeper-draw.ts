// The Prism Keeper on screen. The fight says what he does (`KeeperLook`); here he does it: he moves from pose to
// pose, turns round, and, being a mole, goes from place to place under the floor. What is remembered between two
// frames is only how far he has got, counted in the run's own frames, so a pause holds him.

import { KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_FLOOR_Y } from '../boss/keeper.ts'
import type { KeeperLook } from '../game/sim.ts'
import { drawKeeperRig, KEEPER_POSE_KEYS, KEEPER_RIG_H, KEEPER_RIG_INKS, KEEPER_RIG_W, KEEPER_RIG_X, KEEPER_RIG_Y, KEEPER_STAND, type KeeperDomeLook, type KeeperPose } from './art/keeper-rig.ts'
import { keeperPose, smooth } from './art/keeper-poses.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './art/palette.ts'
import { fade } from './prism-scene.ts'
import type { FixtureSprite, WorldState } from './world.ts'

type Ctx = CanvasRenderingContext2D

/** Down into the floor, and up out of it again somewhere else; up faster when his back is a target at once. */
export const KEEPER_SINK_F = 12
export const KEEPER_RISE_F = 20
const KEEPER_RISE_STUCK_F = 8
/** All of him, crown included, is under the floor at this depth. */
const DEEP = 104
/** A leap longer than this is a way under the floor. He never walks so far in one frame. */
const STRIDE = 8
/** After a hit he turns round in this frame, at the lowest of his crouch. */
const FLIP_F = 12
/** Frames without a picture after which he does not move on but simply stands there. */
const LOST_F = 20
/** The light of his dome: how far it reaches. */
const GLOW_R = 46

/** Which of the fight's sprites are parts of him, and drawn with him. */
const PARTS: ReadonlySet<string> = new Set(['keeper-dome-lit', 'keeper-dome-dark', 'keeper-dome-cracked', 'keeper-shutter'])

export class KeeperPainter {
  private readonly pose: { -readonly [K in keyof KeeperPose]: KeeperPose[K] } = { ...KEEPER_STAND }
  private readonly goal: { -readonly [K in keyof KeeperPose]: KeeperPose[K] } = { ...KEEPER_STAND }
  private clock = -1
  private x = 0
  private dir: -1 | 1 = -1
  /** Where he went down, which way he looked, and when. */
  private readonly left = { x: 0, dir: 1 as -1 | 1, at: -1000 }
  private flipAt = -1
  private readonly inks: Uint32Array
  private sheet: { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx; readonly image: ImageData; readonly data: Uint32Array } | null = null
  private halo: HTMLCanvasElement | null = null

  private readonly palette: Palette

  constructor(palette: Palette) {
    this.palette = palette
    this.inks = new Uint32Array(KEEPER_RIG_INKS.length + 1)
    KEEPER_RIG_INKS.forEach((name, i) => {
      const n = parseInt(palette[name].slice(1), 16)
      this.inks[i + 1] = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0
    })
  }

  /** Draw one of his sprites; false when it is not his to draw. */
  draw(ctx: Ctx, s: FixtureSprite, look: KeeperLook, state: WorldState): boolean {
    if (PARTS.has(s.name)) return true
    if (s.name !== 'keeper-body') return false
    const still = state.juice.reducedMotion
    const clock = state.frames + Math.max(0, look.ending)
    this.move(look, clock, still)
    this.paint(ctx, look, clock, still)
    return true
  }

  /** Bring him to this frame, one step for each frame since the last picture. */
  private move(look: KeeperLook, clock: number, still: boolean): void {
    const steps = clock - this.clock
    const pull = keeperPose(look, clock, still, this.goal)
    if (this.clock < 0 || steps < 0 || steps > LOST_F || still) {
      Object.assign(this.pose, this.goal)
      this.x = look.bodyX
      this.dir = look.dir
      this.flipAt = -1
      this.left.at = -1000
      this.clock = clock
      return
    }
    this.clock = clock
    if (steps === 0) return
    if (Math.abs(look.bodyX - this.x) > STRIDE * steps) {
      this.left.x = this.x
      this.left.dir = this.dir
      this.left.at = clock
      this.dir = look.dir
      this.flipAt = -1
    } else if (look.dir !== this.dir) {
      if (this.flipAt < 0) this.flipAt = clock + FLIP_F
      if (clock >= this.flipAt) {
        this.dir = look.dir
        this.flipAt = -1
        // His face goes on looking where it looked, and comes round after his body.
        this.pose.turn = -this.pose.turn
        this.pose.tilt = -this.pose.tilt
      } else {
        // Down he goes, and looks round already.
        const down = smooth(clock, this.flipAt - 6, this.flipAt)
        this.goal.duck += 9 * down
        this.goal.turn += (-0.8 - this.goal.turn) * down
      }
    }
    this.x = look.bodyX
    const far = 1 - (1 - pull) ** steps
    for (const key of KEEPER_POSE_KEYS) {
      // Feet stand where they stand, and a lid drops at once.
      if (key === 'f1' || key === 'f2' || key === 'u1' || key === 'u2' || key === 'flash') this.pose[key] = this.goal[key]
      else this.pose[key] += (this.goal[key] - this.pose[key]) * (key === 'lid' ? Math.max(far, 0.6) : far)
    }
  }

  private paint(ctx: Ctx, look: KeeperLook, clock: number, still: boolean): void {
    const gone = clock - this.left.at
    const rise = look.phase === 'stuck' ? KEEPER_RISE_STUCK_F : KEEPER_RISE_F
    const x = Math.round(look.bodyX)
    if (gone < KEEPER_SINK_F) {
      this.put(ctx, this.left.x, this.left.dir, 'dark', DEEP * (gone / KEEPER_SINK_F) ** 1.6, 0)
      this.earth(ctx, this.left.x + KEEPER_BODY_W / 2, gone)
    }
    const up = gone < rise ? DEEP * (1 - gone / rise) ** 1.8 : 0
    if (look.dome === 'lit') this.light(ctx, x, clock, still, gone < rise ? gone / rise : 1)
    this.put(ctx, x, this.dir, look.dome, up, 0)
    if (gone < rise + 10) this.earth(ctx, x + KEEPER_BODY_W / 2, gone)
  }

  private put(ctx: Ctx, bodyX: number, dir: -1 | 1, dome: KeeperDomeLook, sink: number, shed: number): void {
    const s = (this.sheet ??= this.makeSheet())
    const px = drawKeeperRig(this.pose, dome, sink, shed)
    const { data } = s
    for (let y = 0; y < KEEPER_RIG_H; y++) {
      const row = y * KEEPER_RIG_W
      for (let i = 0; i < KEEPER_RIG_W; i++) data[row + i] = this.inks[px[row + (dir > 0 ? i : KEEPER_RIG_W - 1 - i)]]
    }
    s.ctx.putImageData(s.image, 0, 0)
    const at = dir > 0 ? bodyX - KEEPER_RIG_X : bodyX + KEEPER_BODY_W + KEEPER_RIG_X - KEEPER_RIG_W
    ctx.drawImage(s.canvas, Math.round(at), KEEPER_BODY_TOP_Y - KEEPER_RIG_Y)
  }

  /** The light he hoards shines out of his back: slow as breath. */
  private light(ctx: Ctx, x: number, clock: number, still: boolean, much: number): void {
    const halo = (this.halo ??= this.makeHalo())
    ctx.globalAlpha = much * (0.8 + (still ? 0 : 0.12 * Math.sin(clock / 28)))
    const mid = this.dir > 0 ? x + 14 : x + KEEPER_BODY_W - 14
    ctx.drawImage(halo, mid - GLOW_R, KEEPER_BODY_TOP_Y + 43 - GLOW_R)
    ctx.globalAlpha = 1
  }

  /** The floor thrown up where he goes through it: a heap, and clods out of it. */
  private earth(ctx: Ctx, x: number, f: number): void {
    const p = PRISM_TERRAIN
    const high = Math.round(7 * Math.sin(Math.min(1, f / 26) * Math.PI))
    for (let i = 0; i < high; i++) {
      const half = Math.round(36 * Math.sqrt(1 - i / high))
      ctx.fillStyle = i === high - 1 ? p.crust : i > high - 3 ? p.crustDark : p.basaltLit
      ctx.fillRect(Math.round(x) - half, KEEPER_FLOOR_Y - 1 - i, 2 * half, 1)
    }
    for (let i = 0; i < 12; i++) {
      const vx = (i - 5.5) * 0.42
      const y = f * (2.6 + ((i * 7) % 5) * 0.35) - 0.15 * f * f
      if (y < 0) continue
      const size = 3 + (i % 3)
      ctx.fillStyle = this.palette.outline
      ctx.fillRect(Math.round(x + (i - 5.5) * 5 + vx * f) - 1, Math.round(KEEPER_FLOOR_Y - y - size) - 1, size + 2, size + 2)
      ctx.fillStyle = i % 2 === 0 ? p.crust : p.crustDark
      ctx.fillRect(Math.round(x + (i - 5.5) * 5 + vx * f), Math.round(KEEPER_FLOOR_Y - y - size), size, size)
    }
  }

  private makeSheet(): NonNullable<KeeperPainter['sheet']> {
    const { canvas, ctx } = canvasOf(KEEPER_RIG_W, KEEPER_RIG_H)
    const image = ctx.createImageData(KEEPER_RIG_W, KEEPER_RIG_H)
    return { canvas, ctx, image, data: new Uint32Array(image.data.buffer) }
  }

  private makeHalo(): HTMLCanvasElement {
    const { canvas, ctx } = canvasOf(2 * GLOW_R, 2 * GLOW_R)
    const g = ctx.createRadialGradient(GLOW_R, GLOW_R, 6, GLOW_R, GLOW_R, GLOW_R)
    g.addColorStop(0, fade(PRISM_PAINT.amberLit, 0.75))
    g.addColorStop(0.45, fade(PRISM_PAINT.amber, 0.3))
    g.addColorStop(1, fade(PRISM_PAINT.amber, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 2 * GLOW_R, 2 * GLOW_R)
    return canvas
  }
}

function canvasOf(w: number, h: number): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return { canvas, ctx }
}
