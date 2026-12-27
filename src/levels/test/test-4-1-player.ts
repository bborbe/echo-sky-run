/**
 * Scripted players for `test-4-1`. They play the room through the real fixed step with key presses alone,
 * and the camera follows them, so a head out of the picture is seen.
 */
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, VIEW_H, logicalViewWidth, lookBottomMargin, lookRight, lookTop } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { FAN_BLOW_F, FAN_PERIOD_F, FAN_STILL_F } from '../../game/forces.ts'
import { FAR_BANK, GROUND, HALL_AIR, HALL_BANK, HANG, LEFT_LEDGE, LEVEL_META, LEVEL_ROWS, LOOKS, LOOP, RIGHT_LEDGE, SHAFT_TOP, WINDOW_SILL } from './test-4-1.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES: SimRules = profileRules(LEVEL_META)
export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** One Echo he left: where, when, and the frames until he next stood on something solid. */
export interface EchoUse {
  readonly col: number
  readonly row: number
  readonly at: number
  toSolid: number | null
}

export class Pilot {
  readonly sim: SimState
  readonly camera = new Camera()
  readonly echoes: EchoUse[] = []
  outOfPicture = 0
  /** Hold the run key whenever he moves. */
  run: boolean

  constructor(run = false, sim: SimState = createSim(MAP, undefined, RULES)) {
    this.run = run
    this.sim = sim
    this.camera.setViewWidth(logicalViewWidth(1920, 1080))
  }

  get feet(): number {
    return this.sim.player.y + this.sim.player.h
  }

  /** On the map's own ground, not on an Echo. */
  get onSolid(): boolean {
    return this.sim.player.grounded && !this.sim.player.onPlatform
  }

  step(keys: Partial<SimInput> = {}): void {
    const before = this.sim.field.airCharges
    stepSim(this.sim, { ...IDLE, ...keys })
    const p = this.sim.player
    if (keys.echoPressed === true && this.sim.field.airCharges < before) {
      this.echoes.push({ col: p.x / TILE, row: this.feet / TILE, at: this.sim.frames, toSolid: null })
    }
    const last = this.echoes.at(-1)
    if (last !== undefined && last.toSolid === null && this.onSolid) last.toSolid = this.sim.frames - last.at
    const right = lookRight(LOOKS, p.x, p.y)
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded, 1, undefined, right, lookTop(LOOKS, p.x, p.y), right === undefined ? undefined : CAMERA_LOOK_MARGIN_X, false, false, lookBottomMargin(LOOKS, p.x, p.y))
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
  }

  wait(frames: number): void {
    for (let f = 0; f < frames; f++) this.step()
  }

  /** Step with `keys` until `done`, at most `limit` frames. */
  until(what: string, done: () => boolean, keys: () => Partial<SimInput> = () => ({}), limit = 600): void {
    for (let f = 0; f < limit; f++) {
      if (done()) return
      this.step(keys())
    }
    const p = this.sim.player
    throw new Error(`${what}: not after ${limit} frames, at ${(p.x / TILE).toFixed(2)},${(this.feet / TILE).toFixed(2)}`)
  }

  /** The keys that bring him to rest at `x`, braking in time. */
  private steer(x: number): Partial<SimInput> {
    const p = this.sim.player
    const grip = p.onPlatform ? 3 : 0.125
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / grip
    return { right: ahead > 1.5, left: ahead < -1.5 }
  }

  /** Walk to the column (his left edge) and stand there. */
  walkTo(col: number, limit = 1500): void {
    const p = (): SimState['player'] => this.sim.player
    this.until(`walk to ${col}`, () => Math.abs(p().x - col * TILE) <= 3 && p().vx === 0 && p().grounded, () => this.steer(col * TILE), limit)
  }

  /** Go right, or left, until his left edge has passed the column. */
  pass(col: number, limit = 1500): void {
    const x = col * TILE
    const right = this.sim.player.x < x
    this.until(`pass ${col}`, () => (right ? this.sim.player.x >= x : this.sim.player.x <= x), () => ({ right, left: !right, sprint: this.run }), limit)
  }

  /**
   * Jump and steer towards `col` in the air, holding jump for `hold` frames, with an Echo `echoAt` frames
   * after the jump. Ends as he stands on something.
   */
  jump(col: number, { hold = 40, echoAt = -1 }: { hold?: number; echoAt?: number } = {}): void {
    const press = (t: number): Partial<SimInput> => ({
      ...this.steer(col * TILE),
      sprint: this.run,
      jump: t < hold,
      jumpPressed: t === 0,
      echoPressed: t === echoAt,
    })
    for (let t = 0; t < 400; t++) {
      this.step(press(t))
      if (t > 3 && this.sim.player.grounded) return
    }
    throw new Error(`jump to ${col}: never landed`)
  }

  /** Stand on the Echo until his feet are at `row` or above, or it stops for `calm` frames. */
  rideTo(row: number): void {
    this.until(`ride to ${row}`, () => this.feet <= row * TILE, () => ({}), 240)
  }

  /** Steer to the column and stand on solid ground there. */
  stepTo(col: number): void {
    this.until(`step to ${col}`, () => this.onSolid && Math.abs(this.sim.player.x - col * TILE) < TILE, () => this.steer(col * TILE), 200)
  }
}

/** One needed Echo: where he jumps, when he presses, how high he rides and where he gets off. */
export interface Lift {
  /** The column he jumps from and steers back to. */
  readonly col: number
  readonly hold: number
  /** Frames from the jump to the Echo's press. */
  readonly echoAt: number
  /** He rides until his feet are at this row. */
  readonly offRow: number
  /** Where he gets off, and whether with a jump. */
  readonly toCol: number
  readonly hop: boolean
}

export const LIFTS = {
  first: { col: 11.5, hold: 20, echoAt: 14, offRow: GROUND - 5.5, toCol: 16.5, hop: false },
  lower: { col: 49, hold: 20, echoAt: 16, offRow: LEFT_LEDGE - 0.5, toCol: 46, hop: false },
  upper: { col: 45.6, hold: 30, echoAt: 16, offRow: RIGHT_LEDGE - 0.5, toCol: 49, hop: false },
  shaft: { col: 157.6, hold: 20, echoAt: 16, offRow: SHAFT_TOP - 0.5, toCol: 161, hop: false },
} as const satisfies Record<string, Lift>

/** Jump, leave the Echo, ride it, get off. */
export function lift(p: Pilot, { col, hold, echoAt, offRow, toCol, hop }: Lift): void {
  p.walkTo(col)
  p.jump(col, { hold, echoAt })
  if (p.onSolid) throw new Error(`lift at ${col}: he missed his Echo`)
  p.rideTo(offRow)
  if (hop) p.jump(toCol, { hold: 20 })
  p.stepTo(toCol)
}

/** Step 3b: where he jumps off the lip, and how many frames later he presses. */
export interface Hung {
  readonly from?: number
  readonly echoAt?: number
  /** Off the rising Echo with a jump, before it is up. */
  readonly hop?: boolean
}

/** Off the lip, the Echo late in the jump, up with it, and off onto the bank. */
export function hang(p: Pilot, { from = HANG.lip.col + 0.3, echoAt = 30, hop = false }: Hung = {}): void {
  if (p.sim.player.x > (from - 0.5) * TILE) p.walkTo(HANG.lip.col - 2)
  p.pass(from)
  for (let t = 0; t < 200; t++) {
    p.step({ right: t <= echoAt, sprint: p.run && t <= echoAt, jump: t <= echoAt, jumpPressed: t === 0, echoPressed: t === echoAt })
    if (t > 3 && p.sim.player.grounded) break
  }
  if (p.onSolid) throw new Error('hang: he missed his Echo')
  // Off the rising Echo onto the bank from a row or two under its top: riding it all the way up takes longer than the
  // 3-second rule allows from some presses.
  p.rideTo(hop ? HANG.bank.row + 2 : HANG.bank.row + 3)
  p.jump(HANG.bank.fromCol + 2, { hold: hop ? 30 : 30 })
  p.stepTo(HANG.bank.fromCol + 2)
  if (p.feet !== HANG.bank.row * TILE) throw new Error('hang: not on the bank')
}

/** Who has fallen beside the wind goes back up over the step to the lip. */
function backToTheLip(p: Pilot): void {
  if (p.feet === GROUND * TILE) {
    p.walkTo(HANG.step.col + 2)
    p.jump(HANG.step.col, { hold: 30 })
  }
  if (p.feet === HANG.step.row * TILE) p.jump(HANG.lip.col - 1, { hold: 30 })
}

/** A ride on the fan: up beside the start, across with the fan, up again and off. */
export interface Crossing {
  /** The first updraft's right half, where he jumps. */
  readonly col: number
  /** The lower row of the fan's air. */
  readonly air: number
  /** The far bank, and where he comes to stand on it. */
  readonly bank: number
  readonly toCol: number
}
export const HALL: Crossing = { col: 98.6, air: HALL_AIR, bank: HALL_BANK, toCol: 105.5 }

/** The frame of the fan's cycle at which he jumps: the air has almost stopped blowing at him. */
export const FAN_CALL = 220
export interface Crossed {
  readonly call?: number
  readonly echoAt?: number
  /** Off the rising Echo with a jump, before it is up. */
  readonly hop?: boolean
}

/** Wait for the fan, then ride it across. */
export function cross(p: Pilot, { col, air, bank, toCol }: Crossing, { call = FAN_CALL, echoAt = 28, hop = false }: Crossed = {}): void {
  p.walkTo(col)
  p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
  p.jump(col, { hold: 30, echoAt })
  // Once the second wind has them he leans on the far wall, and walks off at its top.
  const offRow = hop ? bank + 2 : bank
  p.until('the far side', () => p.feet <= offRow * TILE, () => ({ right: p.feet < (air - 1) * TILE }), 240)
  if (hop) p.jump(toCol, { hold: 30 })
  p.stepTo(toCol)
}

/** The frame of the fan's cycle at which he jumps out over the pit in step 5: it has begun to blow away from him. */
export const LOOP_CALL = 27
export interface Loop {
  readonly call?: number
  /** Frames from the jump to the Echo's press. */
  readonly echoAt?: number
}

/** Step 5: out with the fan, up, and stand still until it turns and brings him back over the ledge. */
export function loop(p: Pilot, { call = LOOP_CALL, echoAt = 28 }: Loop = {}): void {
  p.walkTo(118.6)
  p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
  p.jump(LOOP.wind, { hold: 30, echoAt })
  const { field, player } = p.sim
  const echo = (): number => field.echoes.at(-1)?.x ?? Infinity
  const aloft = (): boolean => p.feet < (LOOP.ledge + 0.5) * TILE
  // Until the Echo is as good as over the ledge, or the air stops short of it.
  const still = (): boolean => p.sim.frames % FAN_PERIOD_F >= 2 * FAN_BLOW_F + FAN_STILL_F
  p.until('the way back', () => aloft() && echo() < (LOOP.edge + 4) * TILE && (echo() < (LOOP.edge + 2.2) * TILE || still()), () => ({}), 240)
  p.until('the Echo’s end', () => player.x <= echo() - 4 || p.onSolid, () => ({ left: true }), 60)
  if (!p.onSolid) p.jump(LOOP.edge - 2, { hold: 12 })
  if (!p.onSolid || p.feet > LOOP.ledge * TILE) throw new Error('loop: he missed the ledge')
}

/** From the ledge onto the block at its end, and from there onto the roof. */
function climbOut(p: Pilot): void {
  if (p.feet === LOOP.ledge * TILE) {
    p.walkTo(116)
    p.jump(113.8, { hold: 30 })
  }
  p.jump(119, { hold: 30 })
}

/** Watch until the way ahead is clear, then go: `go` is first tried on a copy, and it must cost neither a hit nor a life. */
function whenClear(p: Pilot, what: string, go: (q: Pilot) => void): void {
  const clear = (): boolean => {
    const q = new Pilot(p.run, cloneSim(p.sim))
    const { deaths, power } = q.sim
    try {
      go(q)
    } catch {
      return false
    }
    return q.sim.deaths === deaths && q.sim.power === power
  }
  p.until(what, clear, () => ({}), 900)
  go(p)
}

/** Step 2: into the turtle's pen, over the turtle and out. */
function overTurtle(p: Pilot): void {
  if (p.sim.player.x < 28 * TILE) p.walkTo(27.8)
  whenClear(p, 'the turtle', (q) => {
    q.jump(60, { hold: 30 })
    if (q.sim.player.x > 40 * TILE || q.sim.player.x < 29 * TILE) return
    if (q.sim.player.x < 38.4 * TILE) q.pass(38.4)
    q.jump(60, { hold: 14 })
  })
}

/** Step 6: over the block when the Gust-Wing is out of the way, and on to the drop. */
function pastWing(p: Pilot): void {
  const over = p.sim.player.x > 139 * TILE || p.feet < FAR_BANK * TILE
  if (!over) p.walkTo(135)
  whenClear(p, 'the wing', (q) => {
    if (!over) q.jump(152, { hold: 20 })
    q.pass(145)
  })
}

export interface Way {
  readonly run: boolean
  readonly coins: boolean
  /** Skip what nobody needs: the first ride. */
  readonly direct: boolean
  readonly hop: boolean
}

/** The whole room from start to flag. */
export function playRoom(way: Way): Pilot {
  const p = new Pilot(way.run)
  playOn(p, way)
  return p
}

/** From wherever he stands to the flag: every step that still lies ahead of him, in order. */
export function playOn(p: Pilot, { run, coins, direct, hop }: Way): void {
  const ahead = (col: number): boolean => p.sim.player.x < col * TILE
  if (!direct) {
    lift(p, LIFTS.first)
    if (coins) p.walkTo(18.4)
  }
  // Over the stairs: from the foot, or off the slab.
  if (ahead(22)) {
    if (ahead(20.05)) p.pass(20.05)
    else p.walkTo(20.4)
    p.until('the ground', () => p.onSolid)
    p.jump(40, { hold: 20 })
  }
  if (ahead(40)) overTurtle(p)
  if (ahead(53) && p.feet > LEFT_LEDGE * TILE) lift(p, LIFTS.lower)
  const inTower = ahead(53) && p.feet > RIGHT_LEDGE * TILE
  if (inTower && coins) {
    // To the end of the wind, a hop to the coin, down on the Echo again, and off.
    const { col, hold, echoAt, toCol } = LIFTS.upper
    p.walkTo(col)
    p.jump(col, { hold, echoAt })
    p.rideTo(RIGHT_LEDGE - 1.6)
    p.jump(44.6, { hold: 30 })
    p.stepTo(toCol)
  } else if (inTower) lift(p, { ...LIFTS.upper, hop })
  if (ahead(HANG.bank.fromCol - 0.7) && (ahead(HANG.lip.col) || p.feet > HANG.bank.row * TILE)) {
    if (ahead(HANG.lip.col - 3)) p.pass(HANG.lip.col - 3)
    p.until('the ground', () => p.onSolid)
    if (p.feet > HANG.lip.row * TILE) backToTheLip(p)
    hang(p, { hop })
  }
  if (ahead(104)) {
    if (ahead(90)) p.pass(90)
    cross(p, HALL, { hop })
  }
  if (ahead(110)) p.pass(110)
  if (ahead(120) && p.feet > LOOP.ledge * TILE) loop(p)
  if (ahead(120) && p.feet > FAR_BANK * TILE) climbOut(p)
  if (ahead(144)) pastWing(p)
  const below = ahead(160) || p.feet > SHAFT_TOP * TILE
  if (below && coins) {
    lift(p, { ...LIFTS.shaft, offRow: WINDOW_SILL + 0.5, toCol: 153.5 })
    // Out of the window with a step, and a fresh Echo as he falls.
    p.pass(156.8)
    p.step({ echoPressed: true })
    p.until('the Echo', () => p.sim.player.grounded)
    p.rideTo(LIFTS.shaft.offRow)
    p.stepTo(LIFTS.shaft.toCol)
  } else if (below) lift(p, LIFTS.shaft)
  const past = p.sim.player.x > 168 * TILE
  p.until('the flag', () => p.sim.goalReached, () => ({ right: !past, left: past, sprint: run }), 300)
}
