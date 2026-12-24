// The Prism Keeper on screen. The fight says what he does (`KeeperLook`); here he does it: he moves from pose to
// pose, turns round, and, being a mole, goes from place to place under the floor. What is remembered between two
// frames is only how far he has got, counted in the run's own frames, so a pause holds him.

import { KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_CAGE_HALF, KEEPER_DOME_BACK_PX, KEEPER_DOME_HALF_W, KEEPER_DOME_Y, KEEPER_ENDING_EXIT_F, KEEPER_ENDING_FALL_EVERY_F, KEEPER_ENDING_FALL_F, KEEPER_ENDING_MOLE_F, KEEPER_ENDING_PIECES, KEEPER_FLOOR_Y, KEEPER_HAMMER_DOWN_F, KEEPER_HAMMER_DOWN_Y, KEEPER_HAMMER_W, KEEPER_ROOM_LEFT, KEEPER_ROOM_RIGHT, KEEPER_WALL_H, KEEPER_WALL_TOP_Y, KEEPER_WALL_W } from '../boss/keeper.ts'
import { KEEPER_HIT_CUE_F, KEEPER_LAMP_H, KEEPER_LAMP_W, KEEPER_LAMP_Y, keeperLampOutX } from '../boss/keeper-field.ts'
import { KEEPER_ENTRANCE_SHAKE_F, keeperEntranceSink } from '../boss/keeper-entrance.ts'
import type { KeeperLook } from '../game/sim.ts'
import { drawKeeperRig, KEEPER_POSE_KEYS, KEEPER_RIG_H, KEEPER_RIG_INKS, KEEPER_RIG_W, KEEPER_RIG_X, KEEPER_RIG_Y, KEEPER_STAND, type KeeperDomeLook, type KeeperPose } from './art/keeper-rig.ts'
import { KEEPER_CHAIN_X, keeperPose, smooth } from './art/keeper-poses.ts'
import { KEEPER_KEYS, KEEPER_LAMP_LIT, KEEPER_MOLE } from './art/keeper.ts'
import { flipMask } from './art/mask.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './art/palette.ts'
import { paint } from './atlas.ts'
import { fade } from './prism-scene.ts'
import type { FixtureSprite, WorldState } from './world.ts'

type Ctx = CanvasRenderingContext2D

/**
 * Down into the floor, and up out of it again somewhere else. Where his back is a target he does not come up slowly:
 * a dome that can be hit is seen, lit and in its place, from the same frame on.
 */
export const KEEPER_SINK_F = 12
export const KEEPER_RISE_F = 20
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
const PARTS: ReadonlySet<string> = new Set([
  'keeper-dome-lit', 'keeper-dome-dark', 'keeper-dome-cracked', 'keeper-shutter', 'keeper-shutter-lamp-lit', 'keeper-shutter-lamp-dark',
])

/** Half the width of the light that goes up out of the broken dome. */
const BEAM_PX = 26
/** How wide the light is that runs through the cave at the end. */
const SWEEP_PX = 72
/** How high the rose light stands over floor that is about to hurt. */
const ROSE_PX = 34
/** The cave's roof: chains and lamps hang from here. */
const ROOF_Y = KEEPER_WALL_TOP_Y
/** Frames a wall takes to come down in splinters, the light to break out of an opened shutter, and the dust of a blow to settle. */
const FALL_F = 26
const OPEN_F = 20
const DUST_F = 22
/** Frames the dome is trodden flat by a landing. It ends before FLIP_F, while the dome is still where it was hit. */
export const KEEPER_PRESS_F = 10
/** Frames the light of a hit takes from the dome to the lamp it puts out. */
export const KEEPER_SPARK_F = 10
/**
 * Frames a landed hit flashes on the dome: one ring and eight rays, once. It ends no later than FLIP_F, while the
 * dome is still drawn where it was hit.
 */
export const KEEPER_HIT_BURST_F = 12
/** A chain's link, and how fast it runs through his paws: once hand over hand, as he hauls. */
const LINK = 6

export class KeeperPainter {
  private readonly pose: { -readonly [K in keyof KeeperPose]: KeeperPose[K] } = { ...KEEPER_STAND }
  private readonly goal: { -readonly [K in keyof KeeperPose]: KeeperPose[K] } = { ...KEEPER_STAND }
  private clock = -1
  private x = 0
  private dir: -1 | 1 = -1
  /** Where he went down, which way he looked, and when. */
  private readonly left = { x: 0, dir: 1 as -1 | 1, at: -1000 }
  private flipAt = -1
  /** The dome as it was last drawn: what is over it, its left and upper edge. */
  readonly shown = { dome: 'gone' as KeeperDomeLook, x: 0, y: 0 }
  /** What stood last frame, and when and where it came down. */
  private readonly stood = { wall: false, wallX: 0, cage: 0, cageX: 0, shut: false, hammerY: 0 }
  private readonly fell = { wallAt: -1000, wallX: 0, cageAt: -1000, cageX: 0, openAt: -1000, blowAt: -1000, blowX: 0 }
  private readonly inks: Uint32Array
  private sheet: { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx; readonly image: ImageData; readonly data: Uint32Array } | null = null
  private halo: HTMLCanvasElement | null = null
  private rose: HTMLCanvasElement | null = null
  private band: HTMLCanvasElement | null = null
  private beam: HTMLCanvasElement | null = null
  private small: HTMLCanvasElement | null = null
  private lamp: HTMLCanvasElement | null = null
  /** The middle of the dome that was hit last: he turns away, the light still comes from there. */
  private hitX = 0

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
    const still = state.juice.reducedMotion
    const clock = state.frames + Math.max(0, look.ending)
    switch (s.name) {
      case 'keeper-body':
        if (look.entrance >= 0) {
          this.entrance(ctx, look, state)
          return true
        }
        this.move(look, clock, still)
        this.paint(ctx, look, clock, still)
        this.debris(ctx, clock)
        return true
      case 'keeper-hammer':
        this.chain(ctx, look.hammerX, ROOF_Y, look.hammerY + 2, look.hammerY)
        return false
      case 'keeper-lamp-lit':
      case 'keeper-lamp-dark':
        this.hanger(ctx, s, s.name === 'keeper-lamp-lit')
        return false
      case 'keeper-hit-tag':
        this.lampOut(ctx, look, still)
        return false
      case 'keeper-ring':
        this.floorLight(ctx, s, s.alpha ?? 1)
        return false
      case 'keeper-corner-glow':
      case 'keeper-corner-glow-wide':
        // It grows for as long as the claw is up, and never flickers.
        this.floorLight(ctx, s, 0.5 + 0.5 * smooth(look.strike, 0, 70))
        return false
      case 'keeper-shards':
      case 'keeper-shards-wide':
        this.floorLight(ctx, s, 1)
        return false
      case 'keeper-light':
        this.sweep(ctx, s)
        return true
      case 'keeper-mole':
      case 'keeper-mole-bow': {
        // A little light of his own, so that everybody sees who it was.
        const halo = (this.halo ??= this.makeHalo())
        ctx.globalAlpha = 0.7
        ctx.drawImage(halo, s.x + s.w / 2 - 26, s.y + s.h / 2 - 26, 52, 52)
        ctx.globalAlpha = 1
        return false
      }
      case 'keeper-exit-open':
        this.daylight(ctx, s, look.ending)
        return false
      default:
        return false
    }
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
      this.fell.wallAt = this.fell.cageAt = this.fell.openAt = this.fell.blowAt = -1000
      this.remember(look)
      this.clock = clock
      return
    }
    this.clock = clock
    if (steps === 0) return
    this.watch(look, clock)
    if (Math.abs(look.bodyX - this.x) > STRIDE * steps) {
      this.left.x = this.x
      this.left.dir = this.dir
      this.left.at = clock
      this.dir = look.dir
      this.flipAt = -1
    } else if (look.dome === 'lit') {
      // A target is never drawn the wrong way round.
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

  /** What has come down, opened or struck since the last picture. */
  private watch(look: KeeperLook, clock: number): void {
    const { stood, fell } = this
    if (stood.wall && !look.wall) {
      fell.wallAt = clock
      fell.wallX = stood.wallX
    }
    // The walls of a cage that failed sink by themselves; one that goes at a stroke was broken.
    if (stood.cage > KEEPER_WALL_H / 2 && look.cage === 0) {
      fell.cageAt = clock
      fell.cageX = stood.cageX
    }
    if (stood.shut && look.dome === 'lit') fell.openAt = clock
    if (look.hammer && look.hammerY >= KEEPER_HAMMER_DOWN_Y && stood.hammerY > 0 && stood.hammerY < KEEPER_HAMMER_DOWN_Y - 6) {
      fell.blowAt = clock
      fell.blowX = look.hammerX
    }
    this.remember(look)
  }

  private remember(look: KeeperLook): void {
    this.stood.wall = look.wall
    this.stood.wallX = look.wallX
    this.stood.cage = look.cage
    this.stood.cageX = look.hammerX
    this.stood.shut = look.dome === 'shut'
    this.stood.hammerY = look.hammer ? look.hammerY : 0
  }

  private paint(ctx: Ctx, look: KeeperLook, clock: number, still: boolean): void {
    const gone = clock - this.left.at
    const x = Math.round(look.bodyX)
    const target = look.dome === 'lit'
    // On his way to the hammer he is under the floor when the blow falls.
    const dive = look.dive >= 0 && !still ? look.dive / KEEPER_HAMMER_DOWN_F : 0
    // A hit that ends a round sends him elsewhere at once: the dome that was hit goes down with him where he was.
    const elsewhere = look.hurt >= 0 && gone <= look.hurt
    if (look.hurt >= 0 && look.hurt < KEEPER_PRESS_F) {
      const [from, dir] = elsewhere ? [this.left.x, this.left.dir] : [x, this.dir]
      this.hitX = dir > 0 ? from + KEEPER_DOME_BACK_PX : from + KEEPER_BODY_W - KEEPER_DOME_BACK_PX
    }
    if (gone < KEEPER_SINK_F && !target) {
      this.put(ctx, this.left.x, this.left.dir, elsewhere ? domeShown(look, still) : 'dark', DEEP * (gone / KEEPER_SINK_F) ** 1.6, 0, -1)
      this.earth(ctx, this.left.x + KEEPER_BODY_W / 2, gone)
    }
    const up = target ? 0 : gone < KEEPER_RISE_F ? DEEP * (1 - gone / KEEPER_RISE_F) ** 1.8 : DEEP * dive
    if (target) {
      this.light(ctx, x, clock, still, 1)
      this.burst(ctx, x, clock - this.fell.openAt)
    }
    if (look.phase === 'hammer-up' || (look.phase === 'interlude' && look.hammer && look.t < 150)) {
      // The chain he hauls on comes down out of the roof beside him.
      const at = this.dir > 0 ? x + KEEPER_CHAIN_X : x + KEEPER_BODY_W - KEEPER_CHAIN_X
      this.chain(ctx, at, ROOF_Y, KEEPER_FLOOR_Y - 8, -look.hammerY)
    }
    if (look.phase === 'stuck') this.haft(ctx, look)
    if (look.ending >= 0) this.end(ctx, x, look.ending, look.hurt >= 0 && look.hurt < KEEPER_PRESS_F && !still)
    else this.put(ctx, x, this.dir, elsewhere ? look.dome : domeShown(look, still), up, 0, look.lamps)
    // A hit that has just landed flashes once on the dome: a ring opening out and eight short rays.
    if (look.hurt >= 0 && look.hurt < KEEPER_HIT_BURST_F && !still) this.strikeBurst(ctx, look.hurt)
    // His hurried retreat to the start of his sweep: dust kicks up behind his heels.
    if (look.phase === 'back' && !still) this.scurry(ctx, look, x)
    if (gone < KEEPER_RISE_F + 10) this.earth(ctx, x + KEEPER_BODY_W / 2, gone + (target ? 6 : 0))
    if (dive > 0) {
      this.earth(ctx, x + KEEPER_BODY_W / 2, look.dive)
      this.earth(ctx, look.diveX + KEEPER_BODY_W / 2, look.dive)
    }
  }

  /**
   * His entrance: the floor at his home place shakes and dust rises (0-30), he comes up out of it (30-45,
   * drawn with the dive's own sink, hidden under the floor's edge), settles (45-60) and stands in the
   * push-announce's planted pose while his wall grows (60-75) and his name goes up (60-96). Only existing
   * drawings: the earth heap and clods of the floor thrown up, the dust puffs of his scurry, his own body.
   */
  private entrance(ctx: Ctx, look: KeeperLook, state: WorldState): void {
    const f = look.entrance
    const still = state.juice.reducedMotion
    // The pose runs on the entrance's own frames, and the fight's first frame continues from where it stands.
    keeperPose(look, f, still, this.goal)
    Object.assign(this.pose, this.goal)
    this.x = look.bodyX
    this.dir = look.dir
    this.clock = state.frames
    const cx = Math.round(look.bodyX + KEEPER_BODY_W / 2)
    if (f < KEEPER_ENTRANCE_SHAKE_F) {
      // The floor shakes (a pixel either way, held still with motion reduced) and dust rises off it.
      const jitter = still ? 0 : f % 4 < 2 ? 1 : -1
      this.earth(ctx, cx + jitter, 13)
      this.dustUp(ctx, cx, f, still)
      return
    }
    this.put(ctx, Math.round(look.bodyX), this.dir, look.dome, keeperEntranceSink(f), 0, -1)
    const e = f - KEEPER_ENTRANCE_SHAKE_F
    if (e < 26) this.earth(ctx, cx, e)
  }

  /** The dust that rises while the floor at his home place shakes: the same puffs his scurry kicks up. */
  private dustUp(ctx: Ctx, x: number, f: number, still: boolean): void {
    for (let k = 0; k < 8; k++) {
      const age = (f % 3) + k * 3
      if (age >= 24) continue
      const size = 2 + Math.floor(age / 6)
      const side = k % 2 === 0 ? -1 : 1
      const drift = still ? 0 : side * Math.floor(age / 4)
      const px = x + side * (4 + k * 2) + drift - size / 2
      const py = KEEPER_FLOOR_Y - 1 - size - Math.floor(age / 2)
      ctx.globalAlpha = 0.9 * (1 - age / 24)
      this.fill(ctx, k % 2 === 0 ? PRISM_PAINT.stem : PRISM_PAINT.chainLit, px, py, size, size)
    }
    ctx.globalAlpha = 1
  }

  /** The end of him: piece by piece the armour goes, and somebody small climbs down out of what it hung on. */
  private end(ctx: Ctx, x: number, f: number, pressed: boolean): void {
    const shed = f < KEEPER_ENDING_FALL_F ? 0 : Math.min(KEEPER_ENDING_PIECES, 1 + Math.floor((f - KEEPER_ENDING_FALL_F) / KEEPER_ENDING_FALL_EVERY_F))
    const gone = smooth(f, KEEPER_ENDING_MOLE_F - 24, KEEPER_ENDING_MOLE_F)
    // The light goes up out of the broken dome, and thins as the cave takes it.
    const ray = smooth(f, 1, 10) * (1 - smooth(f, 44, 90))
    if (ray > 0) {
      const mid = this.dir > 0 ? x + KEEPER_DOME_BACK_PX : x + KEEPER_BODY_W - KEEPER_DOME_BACK_PX
      if (this.beam === null) {
        const { canvas, ctx: c } = canvasOf(2 * BEAM_PX, 1)
        const g = c.createLinearGradient(0, 0, 2 * BEAM_PX, 0)
        for (const [at, ink, much] of [[0, PRISM_PAINT.amber, 0], [0.25, PRISM_PAINT.amberLit, 0.35], [0.42, this.palette.white, 0.9], [0.58, this.palette.white, 0.9], [0.75, PRISM_PAINT.amberLit, 0.35], [1, PRISM_PAINT.amber, 0]] as const) g.addColorStop(at, fade(ink, much))
        c.fillStyle = g
        c.fillRect(0, 0, 2 * BEAM_PX, 1)
        this.beam = canvas
      }
      ctx.globalAlpha = ray
      ctx.drawImage(this.beam, mid - BEAM_PX, ROOF_Y, 2 * BEAM_PX, KEEPER_DOME_Y + 6 - ROOF_Y)
      ctx.globalAlpha = 1
    }
    this.put(ctx, x, this.dir, shed >= 5 ? 'gone' : pressed ? 'pressed' : 'cracked', 70 * gone, shed, -1)
    if (shed < 4) return
    // Out of the great head's place he looks down, then jumps.
    const seat = KEEPER_BODY_TOP_Y + 18
    const jump = Math.max(0, Math.min(1, (f - 96) / (KEEPER_ENDING_MOLE_F - 96)))
    const floor = KEEPER_FLOOR_Y - 16
    const y = seat + (floor - seat) * jump ** 2 - 14 * Math.sin(jump * Math.PI)
    const at = this.dir > 0 ? x + 34 : x + KEEPER_BODY_W - 34 - 16
    ctx.drawImage(this.mole(), Math.round(at + (x + 24 - at) * jump), Math.round(y))
  }

  /** The small mole with his glasses on, looking left, where Pip is. */
  private mole(): HTMLCanvasElement {
    return (this.small ??= paint(flipMask(KEEPER_MOLE[0]), KEEPER_KEYS, this.palette))
  }

  /** The light on its way through the cave: every colour, soft at both sides. */
  private sweep(ctx: Ctx, s: FixtureSprite): void {
    if (this.band === null) {
      const { canvas, ctx: c } = canvasOf(SWEEP_PX, 1)
      const p = this.palette
      const g = c.createLinearGradient(0, 0, SWEEP_PX, 0)
      const inks = [PRISM_PAINT.violet, PRISM_PAINT.cyan, p.leaf, p.brassLight, PRISM_PAINT.amber, PRISM_PAINT.rose]
      g.addColorStop(0, fade(inks[0], 0))
      inks.forEach((ink, i) => g.addColorStop(0.12 + i * 0.1, fade(ink, 0.55)))
      g.addColorStop(0.72, fade(p.white, 0.85))
      g.addColorStop(1, fade(p.white, 0))
      c.fillStyle = g
      c.fillRect(0, 0, SWEEP_PX, 1)
      this.band = canvas
    }
    const right = Math.min(KEEPER_ROOM_RIGHT, Math.round(s.x + s.w / 2 + SWEEP_PX * 0.28))
    const left = Math.max(KEEPER_ROOM_LEFT, right - SWEEP_PX)
    ctx.drawImage(this.band, SWEEP_PX - (right - left), 0, right - left, 1, left, s.y, right - left, s.h)
  }

  /** Day comes in at the open door and lies on the floor before it. */
  private daylight(ctx: Ctx, s: FixtureSprite, f: number): void {
    const much = smooth(f, KEEPER_ENDING_EXIT_F, KEEPER_ENDING_EXIT_F + 24)
    const halo = (this.halo ??= this.makeHalo())
    ctx.globalAlpha = 0.9 * much
    ctx.drawImage(halo, s.x + s.w / 2 - 44, s.y + s.h / 2 - 44, 88, 88)
    ctx.globalAlpha = 0.5 * much
    for (let i = 0; i < 3; i++) this.fill(ctx, PRISM_PAINT.amberLit, s.x - 14 - i * 8, KEEPER_FLOOR_Y - 1 - (2 - i), 16 + i * 8, 1)
    ctx.globalAlpha = 1
  }

  private put(ctx: Ctx, bodyX: number, dir: -1 | 1, dome: KeeperDomeLook, sink: number, shed: number, lamps: number): void {
    const s = (this.sheet ??= this.makeSheet())
    const px = drawKeeperRig(this.pose, dome, sink, shed, lamps)
    const { data } = s
    for (let y = 0; y < KEEPER_RIG_H; y++) {
      const row = y * KEEPER_RIG_W
      for (let i = 0; i < KEEPER_RIG_W; i++) data[row + i] = this.inks[px[row + (dir > 0 ? i : KEEPER_RIG_W - 1 - i)]]
    }
    s.ctx.putImageData(s.image, 0, 0)
    const at = dir > 0 ? bodyX - KEEPER_RIG_X : bodyX + KEEPER_BODY_W + KEEPER_RIG_X - KEEPER_RIG_W
    ctx.drawImage(s.canvas, Math.round(at), KEEPER_BODY_TOP_Y - KEEPER_RIG_Y)
    this.shown.dome = dome
    this.shown.x = (dir > 0 ? bodyX + KEEPER_DOME_BACK_PX : bodyX + KEEPER_BODY_W - KEEPER_DOME_BACK_PX) - KEEPER_DOME_HALF_W
    this.shown.y = KEEPER_DOME_Y + Math.round(sink)
  }

  private fill(ctx: Ctx, ink: string, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = ink
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }

  /** A chain from `y0` down to `y1`. `run` is how far its links have run through. */
  private chain(ctx: Ctx, x: number, y0: number, y1: number, run: number): void {
    const p = this.palette
    const mid = Math.round(x)
    const from = y0 + (((Math.round(run) % (2 * LINK)) + 2 * LINK) % (2 * LINK)) - 2 * LINK
    for (let y = from, i = 0; y < y1; y += LINK, i++) {
      const top = Math.max(y, y0)
      const low = Math.min(y + LINK + 1, y1)
      if (low <= top) continue
      // Links seen flat and links seen on edge, by turns.
      const flat = i % 2 === 0
      this.fill(ctx, p.outline, mid - (flat ? 3 : 1), top, flat ? 6 : 3, low - top)
      this.fill(ctx, p.steelLight, mid - (flat ? 2 : 0), top, flat ? 4 : 1, Math.max(0, low - top - 1))
      if (flat && low - top > 4) this.fill(ctx, p.outline, mid - 1, top + 2, 2, low - top - 4)
    }
  }

  /** The hammer's haft, from the head out to his paws. */
  private haft(ctx: Ctx, look: KeeperLook): void {
    const p = this.palette
    const out = this.dir > 0 ? -1 : 1
    const from = look.hammerX + (out * KEEPER_HAMMER_W) / 2
    const long = 26
    const x = out > 0 ? from : from - long
    const y = look.hammerY + 9
    this.fill(ctx, p.outline, x, y - 1, long, 7)
    this.fill(ctx, p.timber, x, y, long, 5)
    this.fill(ctx, p.timberLight, x, y, long, 1)
    this.fill(ctx, p.timberDark, x, y + 4, long, 1)
    for (let i = 4; i < long; i += 7) this.fill(ctx, p.timberDark, x + i, y + 2, 3, 1)
  }

  /** What a hit lamp gives off: a soft halo round it while it is lit. It sits in its socket on the plate. */
  private hanger(ctx: Ctx, s: FixtureSprite, lit: boolean): void {
    if (!lit) return
    const mid = Math.round(s.x + s.w / 2)
    const halo = (this.halo ??= this.makeHalo())
    ctx.globalAlpha = 0.6
    ctx.drawImage(halo, mid - 13, s.y + 5 - 13, 26, 26)
    ctx.globalAlpha = 1
  }

  /** Rose light standing over a stretch of floor that is about to hurt, or does. */
  private floorLight(ctx: Ctx, s: FixtureSprite, much: number): void {
    if (this.rose === null) {
      const { canvas, ctx: c } = canvasOf(1, ROSE_PX)
      const g = c.createLinearGradient(0, 0, 0, ROSE_PX)
      g.addColorStop(0, fade(this.palette.glowRose, 0))
      g.addColorStop(1, fade(this.palette.glowRose, 0.7))
      c.fillStyle = g
      c.fillRect(0, 0, 1, ROSE_PX)
      this.rose = canvas
    }
    ctx.globalAlpha = much
    ctx.drawImage(this.rose, s.x, KEEPER_FLOOR_Y - ROSE_PX, s.w, ROSE_PX)
    ctx.globalAlpha = 1
  }

  /** Splinters of a wall that has come down, and the dust of the hammer. */
  private debris(ctx: Ctx, clock: number): void {
    const { fell } = this
    this.splinters(ctx, fell.wallX, clock - fell.wallAt)
    this.splinters(ctx, fell.cageX - KEEPER_CAGE_HALF - KEEPER_WALL_W, clock - fell.cageAt)
    this.splinters(ctx, fell.cageX + KEEPER_CAGE_HALF, clock - fell.cageAt)
    const f = clock - fell.blowAt
    if (f >= DUST_F) return
    const t = f / DUST_F
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const out = KEEPER_HAMMER_W / 2 + (8 + (i >> 1) * 7) * (1 - (1 - t) ** 2)
      const size = 5 - Math.floor(t * 4)
      ctx.globalAlpha = 0.9 * (1 - t)
      this.fill(ctx, i % 3 === 0 ? PRISM_PAINT.stem : PRISM_PAINT.agate, fell.blowX + side * out - size / 2, KEEPER_FLOOR_Y - size - t * (4 + (i % 4) * 6), size, size)
    }
    ctx.globalAlpha = 1
  }

  private splinters(ctx: Ctx, x: number, f: number): void {
    if (f < 0 || f >= FALL_F) return
    const p = this.palette
    for (let i = 0; i < 24; i++) {
      // Each piece falls from where it was in the wall, a little outward, and is gone on the floor.
      const y0 = KEEPER_WALL_TOP_Y + ((i * 53) % KEEPER_WALL_H)
      const y = y0 + 0.24 * f * f
      const h = 4 + (i % 4) * 2
      if (y + h > KEEPER_FLOOR_Y) continue
      const px = x + ((i * 7) % 13) + (((i * 5) % 7) - 3) * 0.16 * f
      this.fill(ctx, p.outline, px - 1, y - 1, 5, h + 2)
      this.fill(ctx, i % 3 === 0 ? p.grassLip : i % 3 === 1 ? p.grassLit : p.earthPale, px, y, 3, h)
    }
  }

  /** The light he hoards shines out of his back: slow as breath. */
  private light(ctx: Ctx, x: number, clock: number, still: boolean, much: number): void {
    const halo = (this.halo ??= this.makeHalo())
    ctx.globalAlpha = much * (0.8 + (still ? 0 : 0.12 * Math.sin(clock / 28)))
    const mid = this.dir > 0 ? x + 14 : x + KEEPER_BODY_W - 14
    ctx.drawImage(halo, mid - GLOW_R, KEEPER_BODY_TOP_Y + 43 - GLOW_R)
    ctx.globalAlpha = 1
  }

  /** The shutter is open, all of it at once, and what it held in breaks out: seven rays, once. */
  private burst(ctx: Ctx, x: number, f: number): void {
    if (f < 0 || f >= OPEN_F) return
    const mid = this.dir > 0 ? x + KEEPER_DOME_BACK_PX : x + KEEPER_BODY_W - KEEPER_DOME_BACK_PX
    const t = f / OPEN_F
    ctx.globalAlpha = 1 - t * t
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / 6)
      const from = 17 + 16 * t
      const long = 5 + 12 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)
      for (let r = from; r < from + long; r += 1.5) {
        const wide = i % 2 === 0 ? 3 : 2
        this.fill(ctx, r < from + long * 0.6 ? this.palette.brassLight : PRISM_PAINT.amber, mid + Math.cos(a) * r * 1.25 - wide / 2, KEEPER_DOME_Y + 10 - Math.sin(a) * r - wide / 2, wide, wide)
      }
    }
    ctx.globalAlpha = 1
  }

  /** The dust his scurry kicks up: a puff at his heels every four frames, left behind as he backs off. */
  private scurry(ctx: Ctx, look: KeeperLook, x: number): void {
    // He always backs off the way he did not face: the rear edge is the one the dust leaves from.
    const travel = -this.dir
    const rear = travel > 0 ? x : x + KEEPER_BODY_W
    // One puff leaves his heels every three frames: the trail is the five of them still in the air.
    for (let k = 0; k < 5; k++) {
      const age = (look.t % 3) + k * 3
      if (age >= 15) continue
      const size = 3 + Math.floor(age / 4)
      const px = rear - travel * (2 + 3 * age + age * 0.5) - size / 2
      const py = KEEPER_FLOOR_Y - 1 - size - Math.floor(age / 3)
      ctx.globalAlpha = 0.9 * (1 - age / 15)
      this.fill(ctx, k % 2 === 0 ? PRISM_PAINT.stem : PRISM_PAINT.chainLit, px, py, size, size)
    }
    ctx.globalAlpha = 1
  }

  /** A landed hit, on the dome: one ring of light opening out and eight short rays, gone in a breath. */
  private strikeBurst(ctx: Ctx, f: number): void {
    const mid = this.hitX
    const cy = KEEPER_DOME_Y + 6
    const t = f / KEEPER_HIT_BURST_F
    ctx.globalAlpha = 1 - t * t
    // The ring: a flat ellipse round the dome.
    const rx = 18 + 14 * t
    const ry = 8 + 8 * t
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24
      this.fill(ctx, i % 2 === 0 ? this.palette.white : PRISM_PAINT.amberLit, mid + Math.cos(a) * rx - 1, cy + Math.sin(a) * ry - 1, 2, 2)
    }
    // The rays, the even ones white, the odd amber.
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + Math.PI / 8
      const from = 16 + 14 * t
      const long = 5 + 4 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)
      for (let r = from; r < from + long; r += 1.5) {
        const wide = i % 2 === 0 ? 2 : 1
        this.fill(ctx, i % 2 === 0 ? this.palette.white : PRISM_PAINT.amberLit, mid + Math.cos(a) * r * 1.25 - wide / 2, cy + Math.sin(a) * r * 0.8 - wide / 2, wide, wide)
      }
    }
    ctx.globalAlpha = 1
  }

  /**
   * What the hit costs him: the light trodden out of the dome runs up to its lamp, and the lamp breaks. Until then it
   * is still drawn lit. With motion reduced there is only the ring round the empty socket.
   */
  private lampOut(ctx: Ctx, look: KeeperLook, still: boolean): void {
    if (look.hurt < 0 || look.hurt >= KEEPER_HIT_CUE_F) return
    const left = keeperLampOutX(look.hits)
    const x = left + KEEPER_LAMP_W / 2
    const y = KEEPER_LAMP_Y + KEEPER_LAMP_H / 2
    const p = this.palette
    if (look.hurt < KEEPER_SPARK_F && !still) {
      ctx.drawImage((this.lamp ??= paint(KEEPER_LAMP_LIT, KEEPER_KEYS, p)), left, KEEPER_LAMP_Y)
      const from = KEEPER_DOME_Y + 4
      for (let i = 7; i >= 0; i--) {
        const t = (look.hurt + 1) / KEEPER_SPARK_F - i * 0.05
        if (t <= 0) continue
        const size = i === 0 ? 6 : Math.max(2, 5 - (i >> 1))
        this.fill(ctx, i < 2 ? p.white : i < 5 ? p.brassLight : p.amber, this.hitX + (x - this.hitX) * t - size / 2, from + (y - from) * t - size / 2, size, size)
      }
      return
    }
    const f = still ? 0 : look.hurt - KEEPER_SPARK_F
    const fades = Math.min(1, (KEEPER_HIT_CUE_F - look.hurt) / 10)
    ctx.globalAlpha = fades
    // One ring opens round the socket and stays.
    const r = still ? 10 : 6 + Math.min(4, f)
    for (let i = 0; i < 28; i++) {
      const a = (Math.PI * 2 * i) / 28
      this.fill(ctx, p.white, x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 2, 2)
    }
    // Its glass falls out of it.
    for (let i = 0; i < 9 && !still; i++) {
      const size = 2 + (i % 3)
      this.fill(ctx, i % 3 === 0 ? p.white : i % 3 === 1 ? p.brassLight : p.amber, x + (i - 4) * (1 + 0.32 * f) - size / 2, y - (1 + (i % 4) * 0.5) * f + 0.13 * f * f, size, size)
    }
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

/** The dome as it is to be drawn: a landing treads it flat, then it hangs empty until the lid is shut over it. */
function domeShown(look: KeeperLook, still: boolean): KeeperDomeLook {
  if (look.dome === 'lit' || look.hurt < 0 || look.hurt >= KEEPER_HIT_CUE_F) return look.dome
  return look.hurt < KEEPER_PRESS_F && !still ? 'pressed' : 'sunken'
}

function canvasOf(w: number, h: number): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return { canvas, ctx }
}
