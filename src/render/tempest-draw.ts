// What moves in Tempest Works: the air, the fans and what they say, the lamps, the light in the last shaft, and
// the board at the start. Everything here reads the simulation's own frame count and changes nothing.
//
// The air is the level's subject, so it is told three times over: the streaks show where it goes now, the fan's
// wheel turns with it, and the box beside the wheel counts down to the turn and shows the way it blows next.

import { FAN_CLOCK, fanCycleAt, fanDirection, fanTravel, type FanClock } from '../game/forces.ts'
import type { OxPaint } from '../boss/ox.ts'
import type { FanSignal, TempestKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { FAN_LEFT, FAN_RIGHT, UPDRAFT, WIND_LEFT, WIND_RIGHT, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { TEMPEST_PAINT as P, TEMPEST_TERRAIN as T, type Palette } from './art/palette.ts'
import type { EnemyLight } from './art/prism.ts'
import { SHADE_H } from './art/tempest.ts'
import { VIEW_H } from './camera.ts'
import { Afloat } from './tempest-afloat.ts'
import { STORM_START, drawStorm, inStorm, stepStorm, stormAt, type StormState } from './tempest-storm.ts'
import { TempestFlags } from './tempest-flag.ts'
import { TempestMachines } from './tempest-machines.ts'
import type { BoardArt, BoardPaint, PropCell } from './world.ts'

type Ctx = CanvasRenderingContext2D

function canvasOf(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return [canvas, ctx]
}

// ---------------------------------------------------------------------------------------------------
// What the fan does, and does next
// ---------------------------------------------------------------------------------------------------

/** For so many frames before a fan blows again its hanging streaks already point the new way, as in every other look. */
export const TURN_SHOWN_F = 15

export interface FanSays {
  /** The way it blows, 1 right, -1 left, 0 while it is still. */
  readonly now: -1 | 0 | 1
  /** The way it blows after the next turn. */
  readonly next: -1 | 1
  /** How much of the time until that turn is gone, 0 to 1. */
  readonly due: number
}

/** What a fan that starts to the right (`dir` 1) or to the left says on `frame`, on the room's clock. */
export function fanSays(frame: number, dir: 1 | -1 = 1, clock: FanClock = FAN_CLOCK): FanSays {
  const half = clock.blowF + clock.stillF
  // The frames into the half: one blow and its still.
  const t = fanCycleAt(frame, clock) % half
  return { now: fanDirection(frame, dir, clock), next: fanDirection(frame - t + half, dir, clock) as -1 | 1, due: t / half }
}

/** What a fan's streaks show on `frame`: the way they point, whether they already show the turn, and the clock's half. */
export interface FanLook {
  readonly now: -1 | 0 | 1
  /** The way the streaks point: the wind's way, or the next wind's while they hang and turn. */
  readonly way: 1 | -1
  readonly turning: boolean
  readonly due: number
  readonly half: number
}

/** The drawn wind of one fan cell: read by the Tempest Works painter and the plain fan painter alike. */
export function fanLook(frame: number, dir: 1 | -1 = 1, clock: FanClock = FAN_CLOCK): FanLook {
  const { now, next, due } = fanSays(frame, dir, clock)
  const half = clock.blowF + clock.stillF
  const turning = due * half >= half - TURN_SHOWN_F
  const way = now !== 0 ? now : turning ? next : (-next as 1 | -1)
  return { now, way, turning, due, half }
}

// ---------------------------------------------------------------------------------------------------
// The air
// ---------------------------------------------------------------------------------------------------

/** One piece of a streak: from and to behind its tip, and from and to across its line; its strength. */
type Piece = readonly [from: number, to: number, lo: number, hi: number, alpha: number]
/**
 * A broad arrow with barbs, a solid shaft and a long tail that breaks into sparks: what points is wide and
 * bright and leads, what trails is thin and fades. It carries a dark rim of its own, for the moon and the windows.
 */
export const ARROW: readonly Piece[] = [
  [0, 2, -1, 1, 1], [1, 3, -2, 2, 1], [2, 4, -3, 3, 1], [3, 6, -4, -2, 1], [3, 6, 2, 4, 1], [4, 12, -1, 1, 1], [12, 17, -1, 1, 0.55], [19, 21, 0, 1, 0.5], [24, 25, 0, 1, 0.4],
]
export const AIR_INK = '#F4FFFB'
const AIR_RIM = T.hole
/** How strong the dark rim round a streak is. */
const RIM = 0.9
/** The faint light that fills the whole stream, so its edges show. */
const HAZE = { ink: '#8FE0D4', alpha: 0.1 } as const
/** The hazard orange of streaks that have turned round and are about to go. */
export const TURN_INK = '#FFB052'

/** A lane holds one streak every three tiles: enough to read the way at a glance, and Pip stays the liveliest thing. */
const AIR_PERIOD = 3 * TILE
/** How far the second lane's streaks lie behind the first's, and each column's or row's behind the one before. */
const LANE_SHIFT = 25
const LINE_SHIFT = 19
const AIR_LANES = [4, 12] as const
/** A steady draught's arrows: how fast they go, in px a frame, and how strong they are beside a fan's. */
const DRAUGHT_PACE = 0.5
const DRAUGHT_STRENGTH = 0.45

/**
 * One piece's span along a rightward arrow whose tip is at `tip`: the bright head (from 0) ends at the tip and
 * the fading tail (to 25) trails to its left. The live streaks and the side-wind board share this transform,
 * so the board's arrows point the way the hall's wind does.
 */
export function arrowPieceSpan(tip: number, from: number, to: number, grow = 0): { readonly lo: number; readonly hi: number } {
  return { lo: tip - to - grow, hi: tip - from + grow }
}

/** The share of one lane's streaks that lies in this cell, so a streak runs on over a field's cells and never out of it. */
function drawStreak(ctx: Ctx, cell: PropCell, upright: boolean, lane: number, tip: number, dir: 1 | -1, strength: number, ink: string): void {
  const top = cell.floor - TILE
  const start = upright ? top : cell.x
  const side = upright ? cell.x : top
  const at = (((tip - start) % AIR_PERIOD) + AIR_PERIOD) % AIR_PERIOD
  for (let pass = 0; pass < 2; pass++) {
    const grow = pass === 0 ? 1 : 0
    ctx.fillStyle = pass === 0 ? AIR_RIM : ink
    for (const [from, to, lo, hi, alpha] of ARROW) {
      ctx.globalAlpha = strength * alpha * (pass === 0 ? RIM : 1)
      const near = Math.max(0, lane + lo - grow)
      const far = Math.min(TILE, lane + hi + grow)
      for (let lap = -AIR_PERIOD; lap <= AIR_PERIOD; lap += AIR_PERIOD) {
        const span = dir > 0 ? arrowPieceSpan(at + lap + 1, from, to, grow) : { lo: at + lap + from - grow, hi: at + lap + to + grow }
        const low = Math.max(0, span.lo)
        const high = Math.min(TILE, span.hi)
        if (high <= low) continue
        if (upright) ctx.fillRect(side + near, start + low, far - near, high - low)
        else ctx.fillRect(start + low, side + near, high - low, far - near)
      }
    }
  }
  ctx.globalAlpha = 1
}

/**
 * One cell of moving air. False when the tile is none, and the caller draws it as every plain room does; the other
 * forces are machines and are drawn before this pass (`tempest-machines.ts`). Air above or below the view is not painted, when `viewTop`, the level's row of pixels at the view's top, is given.
 */
export function drawTempestForce(ctx: Ctx, ch: string, cell: PropCell, frames: number, viewTop?: number, fanClock: FanClock = FAN_CLOCK, paint?: OxPaint): boolean {
  const draught = ch === WIND_LEFT || ch === WIND_RIGHT
  if (ch !== UPDRAFT && ch !== FAN_RIGHT && ch !== FAN_LEFT && !draught) return false
  if (viewTop !== undefined && (cell.floor <= viewTop || cell.floor - TILE >= viewTop + VIEW_H)) return true
  if (ch === UPDRAFT) {
    const lift = paint?.lift ?? 1
    if (lift <= 0) return true
    haze(ctx, cell, lift)
    const col = Math.floor(cell.x / TILE)
    AIR_LANES.forEach((lane, i) => {
      const strength = lift * (paint === undefined ? 1 : shaftBesideFace(cell.x + lane, cell.floor))
      if (strength > 0) drawStreak(ctx, cell, true, lane, col * LINE_SHIFT + i * LANE_SHIFT - frames + (paint?.late ?? 0), -1, strength, AIR_INK)
    })
    return true
  }
  if (draught) {
    // A draught never turns and pushes a quarter as hard as a fan: the same arrows, slow and faint.
    const way = ch === WIND_RIGHT ? 1 : -1
    haze(ctx, cell, 0.5)
    const line = Math.floor(cell.floor / TILE)
    drawStreak(ctx, cell, false, AIR_LANES[0], line * LINE_SHIFT + way * Math.floor(frames * DRAUGHT_PACE), way, DRAUGHT_STRENGTH, AIR_INK)
    return true
  }
  const dir = ch === FAN_RIGHT ? 1 : -1
  if (paint !== undefined) {
    // The Stormwright's room: the streaks ease with the ox's own drawn travel, so a jump of his
    // clock never makes them jump — they slow down, stop and start the other way.
    const { now } = fanSays(frames, dir, fanClock)
    haze(ctx, cell, now === 0 ? 0.5 : 1)
    const row = Math.floor(cell.floor / TILE)
    const travel = paint.travel + paint.way * 8
    AIR_LANES.forEach((lane, i) =>
      drawStreak(ctx, cell, false, lane, row * LINE_SHIFT + i * LANE_SHIFT + travel, paint.way, paint.strength, paint.turning ? TURN_INK : AIR_INK),
    )
    return true
  }
  const { now, way, turning } = fanLook(frames, dir, fanClock)
  haze(ctx, cell, now === 0 ? 0.5 : 1)
  const row = Math.floor(cell.floor / TILE)
  const travel = fanTravel(frames, dir, fanClock) + way * 8
  const strength = now !== 0 ? 1 : turning ? 0.95 : 0.4
  AIR_LANES.forEach((lane, i) => drawStreak(ctx, cell, false, lane, row * LINE_SHIFT + i * LANE_SHIFT + travel, way, strength, turning ? TURN_INK : AIR_INK))
  return true
}

/** The ox's face in his shaft, level px: from his cheek to his cheek, and down to his chin. */
const OX_FACE = { left: 168, right: 216, chin: 144 } as const
/**
 * How strong a streak of the updraft is in the Stormwright's room. Below his chin the shaft is as anywhere; in front
 * of his face only its two outer lanes run on, up to the fans' air, because his look tells the player what comes.
 */
export function shaftBesideFace(x: number, floor: number): number {
  if (floor > OX_FACE.chin + TILE) return 1
  if (x < OX_FACE.left || x > OX_FACE.right) return 0.7
  return floor > OX_FACE.chin ? 0.4 : 0
}

function haze(ctx: Ctx, cell: PropCell, strength: number): void {
  ctx.globalAlpha = HAZE.alpha * strength
  ctx.fillStyle = HAZE.ink
  ctx.fillRect(cell.x, cell.floor - TILE, TILE, TILE)
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------------------------------------------
// The machinery and the light
// ---------------------------------------------------------------------------------------------------

const BLADES = 6
/** Steps of a wheel from one blade's place to the next one's. */
const WHEEL_STEPS = 12
/** How far a wheel runs on, in px of air, while its fan comes to rest. */
const COAST_PX = 7

/** The way the fan of a wheel or a signal starts, as the forces count it. */
const startOf = (part: { readonly starts?: 'right' | 'left' }): 1 | -1 => (part.starts === 'left' ? -1 : 1)

/**
 * The px of air a wheel has turned for: it runs with the air, coasts to a stop, and starts back from there. A fan
 * that starts to the left (`dir` -1) is the same machine the other way round.
 */
export function wheelTravel(frame: number, dir: 1 | -1 = 1, clock: FanClock = FAN_CLOCK): number {
  const { now, due, next } = fanSays(frame, 1, clock)
  const half = clock.blowF + clock.stillF
  const gone = now !== 0 ? 0 : (due * half - clock.blowF) / clock.stillF
  const rest = COAST_PX * (1 - (1 - gone) ** 2)
  // `next` is the way back: after the first half the coast is there to stay until the second half's takes it away.
  return dir * (fanTravel(frame, 1, clock) + (next < 0 ? (now === 0 ? rest : 0) : COAST_PX - (now === 0 ? rest : 0)))
}

/** How wide and high the signal box is, in px. */
export const SIGNAL_W = 46
export const SIGNAL_H = 22
const SIGNAL_LAMPS = 6
/** Frames the orange arrow is lit, and dark, in turn. */
const FLASH_F = 10
/** How far the shaft's side beams reach out, in px. */
const SKIRT = 80
/** Half the width of a pendant's light at its foot, and how far it falls. */
const CONE_W = 46
const CONE_H = 104

/** What the look draws over its baked grid. One for each painter of a Tempest Works level. */
export class TempestArt {
  /** Water, belts, saws, switches and doors. */
  readonly machines = new TempestMachines()
  /** Pip and the Echoes in the water. */
  readonly afloat = new Afloat()
  /** The checkpoints' flags. */
  readonly flags = new TempestFlags()
  private readonly kit: TempestKit
  private readonly palette: Palette
  private readonly wheels = new Map<number, readonly HTMLCanvasElement[]>()
  private readonly glows = new Map<string, HTMLCanvasElement>()
  private beam: HTMLCanvasElement | null = null
  private cone: HTMLCanvasElement | null = null
  /** The storm of the moment: when the last flash began and how many there have been (`stepStorm`'s rule). */
  private storm: StormState = STORM_START

  constructor(kit: TempestKit, palette: Palette) {
    this.kit = kit
    this.palette = palette
  }

  /**
   * All of it that lies behind Pip, the enemies and the air. `frames` drives the scenery and stands still under reduced
   * motion. With `pipX`, `pipY` (the top of his box) and `viewTop` given, the storm of the moment (`kit.storm`) strikes
   * while Pip rides the flood in its stretch, and not while he is carried back below the flood.
   */
  draw(ctx: Ctx, map: TileMap, viewW: number, camX: number, clock: number, still: boolean, fanClock: FanClock = FAN_CLOCK, paint?: OxPaint, pipX?: number, pipY?: number, viewTop?: number): void {
    const frames = still ? 0 : clock
    const seen = (x: number, reach: number): boolean => x + reach >= camX && x - reach <= camX + viewW
    this.drawLight(ctx, map, seen, frames)
    for (const d of this.kit.decor ?? []) {
      if (d.kind === 'pipe') {
        // Like the rain, no drop hangs in the air under reduced motion.
        for (const col of still ? [] : (d.leaks ?? [])) if (seen(col * TILE, 8)) this.drawLeak(ctx, map, d.points, col, frames)
        continue
      }
      if (d.kind === 'pendant') {
        this.drawCone(ctx, Math.round(d.col * TILE), d.row * TILE + d.drop + SHADE_H, seen, frames)
        continue
      }
      if (d.kind !== 'lamp' && d.kind !== 'walllamp') continue
      const x = Math.round(d.col * TILE)
      const y = d.kind === 'lamp' ? d.floorRow * TILE - d.height - 4 : Math.round(d.row * TILE) - 3
      const r = 60
      if (!seen(x, r)) continue
      ctx.globalAlpha = 0.66 * (0.85 + 0.15 * Math.sin(frames / 37 + x))
      ctx.drawImage(this.glow(P.lamp, r), x - r, y - r)
      ctx.globalAlpha = 1
    }
    for (const w of this.kit.wheels ?? []) {
      const x = Math.round(w.col * TILE)
      if (!seen(x, w.reach)) continue
      const art = this.wheelArt(w.reach)
      // A room with its own drawn travel (the Stormwright's) turns its wheels by that, so a jump of
      // the clock never snaps them round.
      const step = Math.floor(still ? 0 : (paint !== undefined ? paint.travel : wheelTravel(clock, startOf(w), fanClock)) * 0.9)
      ctx.drawImage(art[((step % WHEEL_STEPS) + WHEEL_STEPS) % WHEEL_STEPS], x - w.reach, Math.round(w.row * TILE) - w.reach)
    }
    for (const s of this.kit.signals ?? []) if (seen(s.col * TILE, SIGNAL_W)) this.drawSignal(ctx, s, clock, still, fanClock)
    // The storm of the moment: scenery, and under reduced motion it stays calm. Leaving the zone (below the
    // flood or out of the columns) ends a running flash for good (`cut`): nothing more is lit, not even its
    // second stroke, and a new flash waits for the pause since the last start.
    if (this.kit.storm !== undefined && pipX !== undefined && pipY !== undefined && viewTop !== undefined) {
      const inside = inStorm(this.kit, pipX, pipY)
      this.storm = stepStorm(this.storm, inside, clock)
      if (!still && inside && !this.storm.cut && this.storm.from !== null) {
        const storm = stormAt(clock - this.storm.from, this.storm.n)
        if (storm !== null) drawStorm(ctx, storm, this.kit, camX, viewW, viewTop, map.rows * TILE)
      }
    }
  }

  /** A new run starts the storm over: the old run's flash is not carried into it. */
  resetStorm(): void {
    this.storm = STORM_START
  }

  /** The halo behind an Echo: a hall's back wall hides the one on the painted canvas. */
  drawHalo(ctx: Ctx, x: number, y: number): void {
    const r = 30
    ctx.globalAlpha = 0.55
    ctx.drawImage(this.glow(this.palette.echo, r), Math.round(x) - r, Math.round(y) - r)
    ctx.globalAlpha = 1
  }

  /**
   * The dark plate behind an Echo's timer ring, `r` px to its rim: whether he hangs before the moon or a pale window,
   * lit and spent parts of the ring stand on the same ground.
   */
  drawRingPlate(ctx: Ctx, cx: number, cy: number, r: number): void {
    ctx.fillStyle = T.hole
    for (let j = -r; j <= r; j++) {
      const half = Math.floor(Math.sqrt((r + 0.4) ** 2 - j * j))
      ctx.fillRect(cx - half, cy + j, half * 2 + 1, 1)
    }
  }

  /** The pale rim an enemy carries in the dark, over its own dark edge: one holds on the wall, the other on the moon. */
  enemyLight(enemy: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): EnemyLight {
    return { x: Math.round(enemy.x + enemy.w / 2), y: Math.round(enemy.y + enemy.h / 2), r: 24, colour: P.water, rim: T.trimLit }
  }

  private glow(colour: string, r: number): HTMLCanvasElement {
    const key = `${colour}${r}`
    let img = this.glows.get(key)
    if (img === undefined) {
      const [canvas, ctx] = canvasOf(r * 2, r * 2)
      const g = ctx.createRadialGradient(r, r, 1, r, r, r)
      g.addColorStop(0, `${colour}C8`)
      g.addColorStop(0.4, `${colour}50`)
      g.addColorStop(1, `${colour}00`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, r * 2, r * 2)
      img = canvas
      this.glows.set(key, img)
    }
    return img
  }

  /**
   * The light in the shaft: the moon stands over its open top, so the light is a column straight up the way he
   * goes, white where he comes out, with a soft skirt of beams to either side. In the open cells alone.
   */
  private drawLight(ctx: Ctx, map: TileMap, seen: (x: number, reach: number) => boolean, frames: number): void {
    const s = this.kit.light
    if (s === undefined) return
    const x = s.fromCol * TILE
    const y = s.fromRow * TILE
    const w = (s.toCol + 1) * TILE - x
    const h = (s.toRow + 1) * TILE - y
    if (!seen(x + w / 2, w / 2 + SKIRT)) return
    if (this.beam === null) {
      const [canvas, c] = canvasOf(w + SKIRT * 2, h)
      const column = (from: number, to: number, footFrom: number, footTo: number, stops: readonly (readonly [number, string])[]): void => {
        const fall = c.createLinearGradient(0, 0, 0, h)
        for (const [at, alpha] of stops) fall.addColorStop(at, `${P.ray}${alpha}`)
        c.fillStyle = fall
        c.beginPath()
        c.moveTo(SKIRT + from, 0)
        c.lineTo(SKIRT + to, 0)
        c.lineTo(SKIRT + footTo, h)
        c.lineTo(SKIRT + footFrom, h)
        c.closePath()
        c.fill()
      }
      column(0, w, 0, w, [[0, '58'], [0.45, '44'], [0.75, '1C'], [1, '00']])
      column(w * 0.18, w * 0.82, w * 0.1, w * 0.9, [[0, '60'], [0.5, '34'], [1, '00']])
      for (const [at, lean] of [[-0.1, -0.9], [0.05, -0.45], [0.95, 0.45], [1.1, 0.9]] as const) column(w * at - 7, w * at + 7, w * (at + lean) - 16, w * (at + lean) + 16, [[0, '30'], [0.5, '18'], [0.85, '00']])
      for (let row = s.fromRow; row <= s.toRow; row++) {
        for (let cx = 0; cx < w + SKIRT * 2; cx++) {
          if (isSolid(tileAt(map, Math.floor((x - SKIRT + cx) / TILE), row))) c.clearRect(cx, row * TILE - y, 1, TILE)
        }
      }
      this.beam = canvas
    }
    ctx.globalAlpha = 0.92 + 0.08 * Math.sin(frames / 60)
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(this.beam, x - SKIRT, y)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  /** The warm light a pendant throws on the wall below it. */
  private drawCone(ctx: Ctx, x: number, y: number, seen: (x: number, reach: number) => boolean, frames: number): void {
    if (!seen(x, CONE_W)) return
    if (this.cone === null) {
      const [canvas, c] = canvasOf(CONE_W * 2, CONE_H)
      for (const [top, foot, alpha] of [[14, CONE_W, '20'], [12, CONE_W * 0.82, '18'], [10, CONE_W * 0.62, '18']] as const) {
        const fall = c.createLinearGradient(0, 0, 0, CONE_H)
        fall.addColorStop(0, `${P.lamp}${alpha}`)
        fall.addColorStop(0.5, `${P.lamp}12`)
        fall.addColorStop(1, `${P.lamp}00`)
        c.fillStyle = fall
        c.beginPath()
        c.moveTo(CONE_W - top, 0)
        c.lineTo(CONE_W + top, 0)
        c.lineTo(CONE_W + foot, CONE_H)
        c.lineTo(CONE_W - foot, CONE_H)
        c.closePath()
        c.fill()
      }
      this.cone = canvas
    }
    ctx.globalAlpha = 0.9 + 0.1 * Math.sin(frames / 53 + x)
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(this.cone, x - CONE_W, y)
    ctx.globalAlpha = 0.6
    ctx.drawImage(this.glow(P.lamp, 26), x - 26, y - 24)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  /** A drop that swells under a leaking pipe, falls, and breaks on the floor below it. */
  private drawLeak(ctx: Ctx, map: TileMap, points: readonly (readonly [number, number])[], col: number, frames: number): void {
    const over = points.findIndex(([c, r], i) => i > 0 && r === points[i - 1][1] && Math.min(c, points[i - 1][0]) <= col && Math.max(c, points[i - 1][0]) >= col)
    if (over < 0) return
    const x = Math.round(col * TILE)
    const top = Math.round(points[over][1] * TILE) + 4
    let row = Math.floor(top / TILE)
    while (row < map.rows && !isSolid(tileAt(map, Math.floor(col), row))) row++
    const floor = row * TILE
    ctx.fillStyle = P.drip
    const t = (frames + Math.floor(col * 37)) % 130
    if (t < 60) {
      ctx.fillRect(x, top, 2, 1 + Math.floor(t / 20))
      return
    }
    const y = top + ((t - 60) ** 2) * 0.09
    if (y < floor - 4) ctx.fillRect(x, Math.round(y), 2, 4)
    else {
      const since = t - 60 - Math.sqrt(Math.max(0, floor - 4 - top) / 0.09)
      if (since > 10) return
      const out = 2 + Math.floor(since / 2)
      ctx.fillRect(x - out, floor - 2 - Math.floor(since / 3), 2, 1)
      ctx.fillRect(x + out, floor - 2 - Math.floor(since / 3), 2, 1)
    }
  }

  private wheelArt(reach: number): readonly HTMLCanvasElement[] {
    let art = this.wheels.get(reach)
    if (art === undefined) {
      art = Array.from({ length: WHEEL_STEPS }, (_, step) => {
        const [canvas, ctx] = canvasOf(reach * 2 + 1, reach * 2 + 1)
        const hub = Math.max(4, reach * 0.24)
        for (let y = -reach; y <= reach; y++) {
          for (let x = -reach; x <= reach; x++) {
            const d = Math.hypot(x, y)
            if (d > reach - 2) continue
            // Swept blades: the turn lags towards the rim, so the wheel shows which way it goes even in a still.
            const turn = ((Math.atan2(y, x) / (Math.PI * 2)) * BLADES - step / WHEEL_STEPS + (d / reach) * 0.55 + BLADES * 2) % 1
            const ink = d < hub - 2 ? T.trimLit : d < hub ? T.trimDark : turn < 0.1 ? T.trimLit : turn < 0.4 ? T.trim : turn < 0.5 ? T.bodyDeep : null
            if (ink === null) continue
            ctx.fillStyle = d > reach - 7 && d > hub && turn < 0.4 ? T.hazard : ink
            ctx.fillRect(x + reach, y + reach, 1, 1)
          }
        }
        // The guard in front of it.
        ctx.fillStyle = T.trimDark
        ctx.fillRect(1, reach, reach * 2 - 1, 1)
        ctx.fillRect(reach, 1, 1, reach * 2 - 1)
        return canvas
      })
      this.wheels.set(reach, art)
    }
    return art
  }

  /**
   * The signal box. While the fan blows, the arrow that way shines white and the row of lamps under both fills up.
   * When the row is full the fan turns; from the moment the air stands still the other arrow flashes orange.
   */
  private drawSignal(ctx: Ctx, s: FanSignal, clock: number, still: boolean, fanClock: FanClock = FAN_CLOCK): void {
    const x = Math.round(s.col * TILE)
    const y = Math.round(s.row * TILE)
    const half = fanClock.blowF + fanClock.stillF
    const { now, next, due } = fanSays(clock, startOf(s), fanClock)
    const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
      ctx.fillStyle = colour
      ctx.fillRect(x + rx, y + ry, w, h)
    }
    rect(this.palette.outline, 0, 0, SIGNAL_W, SIGNAL_H)
    rect(T.trimLit, 1, 1, SIGNAL_W - 2, SIGNAL_H - 2)
    rect(T.trim, 2, 2, SIGNAL_W - 3, SIGNAL_H - 3)
    rect(T.bore, 3, 3, SIGNAL_W - 6, SIGNAL_H - 6)
    // It flashes from the moment the air stands, three times a second at most, and is lit as the fan sets off.
    const flash = still || Math.floor((due * half - fanClock.blowF) / FLASH_F) % 2 === 0
    for (const way of [-1, 1] as const) {
      const lit = now === way ? '#FFFFFF' : now === 0 && next === way && flash ? TURN_INK : T.bodyDeep
      const tip = way < 0 ? 5 : SIGNAL_W - 6
      if (lit !== T.bodyDeep) {
        ctx.globalAlpha = 0.6
        ctx.drawImage(this.glow(lit === TURN_INK ? P.lamp : P.drip, 14), x + tip - way * 7 - 14, y + 9 - 14)
        ctx.globalAlpha = 1
      }
      for (let k = 0; k < 5; k++) rect(lit, way < 0 ? tip + k : tip - k, 9 - k, 1, 2 * k + 1)
      rect(lit, way < 0 ? tip + 5 : tip - 13, 8, 9, 3)
    }
    // The countdown, from the middle of the box's foot outwards in time.
    const full = Math.min(SIGNAL_LAMPS, Math.floor(due * SIGNAL_LAMPS) + 1)
    for (let i = 0; i < SIGNAL_LAMPS; i++) {
      const colour = i >= full ? T.bodyDeep : i >= SIGNAL_LAMPS - 2 ? TURN_INK : T.glass
      rect(colour, 5 + i * 6, SIGNAL_H - 7, 5, 3)
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// The board at the start
// ---------------------------------------------------------------------------------------------------

/** The board ends where the first updraft begins, so the real thing goes on beside its picture. */
export const RISE_BOARD_W = 78
export const RISE_BOARD_H = 60
const RISE_POST = 9
const RISE_F = 170

/** How far up the Echo in the picture is, 0 to 1, on `frame` of a showing. It waits, rises, and stays up a while. */
export function riseAt(frame: number): number {
  return Math.max(0, Math.min(1, ((frame % RISE_F) - 36) / 90))
}

/**
 * What the level is about, without a word: Pip jumps and the Echo's key goes down; in the moving air beside it the
 * Echo rises with him on it. `frame` is null under reduced motion: the picture then stands half way up.
 */
export function drawRiseBoard(ctx: Ctx, cell: PropCell, art: BoardArt, key: string, frame: number | null, paint: BoardPaint): void {
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, w, h)
  }
  const W = RISE_BOARD_W
  const H = RISE_BOARD_H
  const x = cell.x + TILE / 2 - W / 2
  const y = cell.floor - RISE_POST - H
  for (const px of [x + 10, x + W - 14]) {
    rect(paint.post, px, y - 3, 4, H + RISE_POST + 3)
    rect(paint.postLit, px, y - 3, 1, H + RISE_POST + 3)
  }
  rect(paint.post, x, y, W, H)
  rect(paint.postLit, x, y, W, 1)
  rect(paint.face, x + 3, y + 3, W - 6, H - 6)
  // Left: Pip in the air, and the key to press there. It goes down as the Echo appears.
  const t = frame === null ? RISE_F / 2 : frame % RISE_F
  const pressed = frame !== null && t >= 14 && t < 30
  const floor = y + H - 5
  ctx.drawImage(art.leap, x + 17 - Math.round(art.leap.width / 2), y + 10)
  rect(paint.arrow, x + 16, y + 29, 2, 3)
  for (let i = 0; i < 3; i++) rect(paint.arrow, x + 14 + i, y + 32 + i, 6 - i * 2, 1)
  const keyW = Math.max(17, textWidth(key) + 8)
  const kx = x + 17 - Math.floor(keyW / 2)
  const ky = floor - 17 + (pressed ? 2 : 0)
  rect('#4A5878', kx, ky, keyW, floor - ky)
  rect('#FFFFFF', kx + 1, ky + 1, keyW - 2, 12)
  rect(paint.keySide, kx + 1, ky + 13, keyW - 2, floor - ky - 14)
  let gx = kx + Math.floor((keyW - textWidth(key)) / 2)
  for (const ch of key) {
    ctx.drawImage(art.glyph(ch), gx, ky + 4)
    gx += GLYPH_W + GLYPH_GAP
  }
  // Right: the updraft in the level's own streaks, and the Echo going up in it.
  const ax = x + 33
  const aw = 40
  const ay = y + 5
  const ah = H - 10
  rect(paint.seam, ax, ay, aw, ah)
  ctx.save()
  ctx.beginPath()
  ctx.rect(ax, ay, aw, ah)
  ctx.clip()
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      AIR_LANES.forEach((lane, k) => {
        drawStreak(ctx, { x: ax - 4 + i * TILE, floor: ay + (j + 1) * TILE, wave: 0 }, true, lane, ay + i * LINE_SHIFT + k * LANE_SHIFT - (frame ?? 0), -1, 1, AIR_INK)
      })
    }
  }
  const up = frame === null ? 0.5 : riseAt(t)
  const foot = Math.round(ay + ah - 7 - up * (ah - 7 - art.ride.height - 2))
  const mid = ax + aw / 2
  if (frame === null || t >= 14) {
    ctx.drawImage(art.platform, Math.round(mid - art.platform.width / 2), foot)
    if (t < 26 && frame !== null) ctx.drawImage(art.leap, Math.round(mid - art.leap.width / 2), foot - art.leap.height - 6)
    else ctx.drawImage(art.ride, Math.round(mid - art.ride.width / 2), foot - art.ride.height + 1)
  } else ctx.drawImage(art.leap, Math.round(mid - art.leap.width / 2), foot - art.leap.height - Math.round(t / 2))
  ctx.restore()
}

// ---------------------------------------------------------------------------------------------------
// The side-wind board (4-1's fan hall)
// ---------------------------------------------------------------------------------------------------

/** The side-wind board's size, and how far its frame stands off the ground on its posts. */
export const WIND_BOARD_W = 52
export const WIND_BOARD_H = 32
const WIND_POST = 9

/**
 * One of the hall's own wind arrows: the same pieces, ink and dark rim the fan air is drawn with (`ARROW`,
 * `AIR_INK`, `AIR_RIM`), drawn rightward by the live streak's own transform (`arrowPieceSpan`): its bright
 * head ends at `tipX` and its fading tail trails left of it. Used by the side-wind board, so the picture and
 * the real air read as one thing.
 */
export function drawWindArrow(ctx: Ctx, tipX: number, y: number): void {
  const draw = (ink: string, grow: number): void => {
    ctx.fillStyle = ink
    for (const [from, to, lo, hi, alpha] of ARROW) {
      ctx.globalAlpha = alpha
      const span = arrowPieceSpan(tipX, from, to, grow)
      ctx.fillRect(span.lo, y + lo - grow, span.hi - span.lo, hi - lo + 1 + grow * 2)
    }
    ctx.globalAlpha = 1
  }
  draw(AIR_RIM, 1)
  draw(AIR_INK, 0)
}

/**
 * The wind board's painted box: the board and its posts, whose tips stand 3 px above the board's top and whose
 * feet reach the floor line. The cull and the drawing read the same box, so nothing of the board pops in late.
 */
export function windBoardBox(col: number, floorRow: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const base = floorRow * TILE
  return { x: Math.round(col * TILE), y: base - WIND_POST - WIND_BOARD_H - 3, w: WIND_BOARD_W, h: WIND_BOARD_H + WIND_POST + 3 }
}

/**
 * The side-wind board: all of Pip in the game's own small jump sprite, whole (16 x 16), and two of the hall's
 * wind arrows pushing him, one above the other and clearly apart — so a player sees the side wind pushes the
 * fox in the air too. `frame` is unused (the picture stands still); kept for the other boards' signature.
 */
export function drawWindBoard(ctx: Ctx, x: number, base: number, art: BoardArt, _frame: number | null, paint: BoardPaint): void {
  const W = WIND_BOARD_W
  const H = WIND_BOARD_H
  const y = base - WIND_POST - H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x + rx, y + ry, w, h)
  }
  for (const px of [12, W - 16]) {
    rect(paint.post, px, -3, 4, H + WIND_POST + 3)
    rect(paint.postLit, px, -3, 1, H + WIND_POST + 3)
  }
  rect(paint.post, 0, 0, W, H)
  rect(paint.postLit, 0, 0, W, 1)
  rect(paint.face, 3, 3, W - 6, H - 6)
  // Two of the hall's wind arrows, one above the other, clearly apart (with their rims: y 4..14 and y 17..27,
  // two rows of face between them), their heads pointing right at Pip (tips at x + 30; tails at x + 5).
  drawWindArrow(ctx, x + 30, y + 9)
  drawWindArrow(ctx, x + 30, y + 22)
  // All of Pip in his jump sprite, whole, at the right (x 32..48, y 8..24).
  ctx.drawImage(art.leap, x + W - art.leap.width - 4, y + Math.round((H - art.leap.height) / 2))
}
