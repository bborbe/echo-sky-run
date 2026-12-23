/**
 * A player for the moment of `test-2-2`: he plays it through the real fixed step with key presses alone.
 * The camera follows him on every step, so a head out of the picture is seen.
 */
import { type CargoSpec, type HungCargo } from '../../game/cargo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { CARGO, CARGO_INDEX, DOCK_ROW, GOODS_ROW, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT } from './test-2-2.level.ts'

export const MAP = parseLevel(LEVEL_ROWS)
export const RULES: SimRules = profileRules(LEVEL_META)
export const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** Where he stands to launch: his toes at the lift's right edge. */
export const LAUNCH_X = (MOMENT.lift.col + MOMENT.lift.cols) * TILE - 17

/** A camera that follows a run and counts the steps on which he was not wholly in the picture. */
export class Watcher {
  readonly camera = new Camera()
  outOfPicture = 0

  constructor() {
    this.camera.setViewWidth(logicalViewWidth(1920, 1080))
  }

  step({ player: p }: SimState): void {
    this.camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded)
    if (p.y < this.camera.y || p.y + p.h > this.camera.y + VIEW_H) this.outOfPicture += 1
  }
}

/** Where a piece of cargo stands at the far end of its path, in px. */
export function farY(spec: HungCargo): number {
  return (spec.row + spec.path.tiles) * TILE
}

export interface LiftOptions {
  readonly cargo?: readonly CargoSpec[]
  readonly tall?: boolean
  /** Frames to stand still on the raised lift before returning. */
  readonly wait?: number
}

/**
 * Stand Pip over the piece `piece`, let it carry him to its far end and wait there `wait` frames.
 * He is placed on the home top of the lift, inside its span; a called lift rises as soon as he stands
 * on it. An enemy-free room, as the moment is played.
 */
export function onRaisedLift(piece: number, { cargo, tall = false, wait = 0 }: LiftOptions = {}): SimState {
  const sim = createSim(MAP, undefined, cargo === undefined ? RULES : { ...RULES, cargo })
  const p = sim.player
  sim.enemies.enemies.length = 0
  if (tall) {
    sim.power = 'super'
    p.h = 26
  }
  const spec = CARGO[piece] as HungCargo
  p.x = (spec.col + spec.cols) * TILE - 17
  p.y = spec.row * TILE - p.h
  const top = farY(spec)
  for (let f = 0; f < 600; f++) {
    const c = sim.cargo.cargo[piece]
    if (c.y === top && sim.cargoRiding === piece) break
    stepSim(sim, IDLE)
  }
  for (let f = 0; f < wait; f++) stepSim(sim, IDLE)
  return sim
}

/** Walk to `x` and stand there. */
export function walkTo(sim: SimState, x: number, watcher?: Watcher): void {
  const p = sim.player
  for (let f = 0; f < 600; f++) {
    if (Math.abs(p.x - x) <= 2 && p.vx === 0 && p.grounded) return
    const ahead = x - p.x - (p.vx * Math.abs(p.vx)) / 0.125
    stepSim(sim, { ...IDLE, right: ahead > 1.5, left: ahead < -1.5 })
    watcher?.step(sim)
  }
  throw new Error(`he never came to ${x}`)
}

/** One ride: the run key, and the frames after the jump for the Echo and for the hop off it. */
export interface Ride {
  readonly run: boolean
  readonly echoAt: number
  readonly hopAt: number
}
/** The moment as it is meant. */
export const SLOW_RIDE: Ride = { run: false, echoAt: 19, hopAt: 125 }

export const onFarDock = ({ player: p }: SimState): boolean =>
  p.grounded && !p.onPlatform && p.y + p.h === HIGH_ROW * TILE && p.x + PLAYER_W > MOMENT.farDock.from * TILE

/** The jump and the Echo. False when he came down before the Echo's frame. */
export function leaveEcho(sim: SimState, { run, echoAt }: Pick<Ride, 'run' | 'echoAt'>, watcher?: Watcher): boolean {
  for (let t = 0; t <= echoAt; t++) {
    stepSim(sim, { ...IDLE, right: true, sprint: run, jump: t < echoAt, jumpPressed: t === 0, echoPressed: t === echoAt })
    watcher?.step(sim)
    // On the Echo's own frame he may stand on it already: at the top of the jump it catches him at once.
    if (t > 3 && t < echoAt && sim.player.grounded) return false
  }
  return sim.field.echoes.length > 0
}

/** Jump now and ride. Returns the frames from the Echo's press to the landing on the far dock, or null when he drops to the low one. */
export function ride(sim: SimState, keys: Ride, watcher?: Watcher): number | null {
  if (!leaveEcho(sim, keys, watcher)) return null
  for (let t = keys.echoAt + 1; t < 400; t++) {
    const off = t >= keys.hopAt
    stepSim(sim, { ...IDLE, right: off, sprint: off && keys.run, jump: off && t < keys.hopAt + 40, jumpPressed: t === keys.hopAt })
    watcher?.step(sim)
    if (onFarDock(sim)) return t - keys.echoAt
    if (sim.player.grounded && !sim.player.onPlatform) return null
  }
  return null
}

/** Launch off the raised moment lift after waiting `wait` frames on it. */
export function launch(wait: number, keys: Ride, options: LiftOptions = {}, watcher?: Watcher): number | null {
  return ride(onRaisedLift(CARGO_INDEX.lift, { ...options, wait }), keys, watcher)
}

/** The Echo press frames (after the jump) that lead through, from `from` up to `until`. */
export function pressesThrough(keys: Omit<Ride, 'echoAt'>, options: LiftOptions = {}, from = 0, until = 60): number[] {
  const through: number[] = []
  for (let echoAt = from; echoAt <= until; echoAt++) if (launch(options.wait ?? 0, { ...keys, echoAt }, options) !== null) through.push(echoAt)
  return through
}

/** Where a sprint starts: on the lift itself, or far back on the dock, so that he runs over the lift as it leaves. */
export type RunUp = 'lift' | 'dock'

/** He is at the jump point after a full sprint, about to jump with `echoAt`; null when he is in the air then. */
function sprinting(from: RunUp, wait: number, options: { cargo?: readonly CargoSpec[]; tall?: boolean }): SimState | null {
  const sim = createSim(MAP, undefined, options.cargo === undefined ? RULES : { ...RULES, cargo: options.cargo })
  const p = sim.player
  sim.enemies.enemies.length = 0
  if (options.tall === true) {
    sim.power = 'super'
    p.h = 26
  }
  // The meter is full, as after a long run: the fastest he can be.
  sim.player.meter = 112
  if (from === 'lift') {
    const raised = onRaisedLift(CARGO_INDEX.lift, { ...options, wait })
    raised.player.meter = 112
    raised.player.x = LAUNCH_X - 29
    for (let f = 0; f < 20; f++) stepSim(raised, { ...IDLE, right: true, sprint: true })
    return raised.player.grounded ? raised : null
  }
  p.x = LAUNCH_X - 150
  p.y = DOCK_ROW * TILE - p.h
  for (let f = 0; f < wait; f++) stepSim(sim, IDLE)
  for (let f = 0; f < 200 && p.x < LAUNCH_X; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
  return p.grounded ? sim : null
}

export interface Sweep {
  readonly from: RunUp
  /** Frames waited before the sprint starts. */
  readonly waits: readonly number[]
  readonly presses: readonly number[]
  /** Try to leave the Echo on every `every`-th frame of its life, still or moving. */
  readonly every: number
  readonly cargo?: readonly CargoSpec[]
}

/**
 * Every way a sprint with an Echo left at that speed gets to the far dock from a fresh lift (one launch per
 * `waits` entry), as `wait/press/leave`; and how many were tried.
 */
export function sprintsThrough({ from, waits, presses, every, cargo }: Sweep): { through: string[]; tried: number } {
  const through: string[] = []
  let tried = 0
  for (const wait of waits) {
    const ready = sprinting(from, wait, { cargo })
    if (ready === null) continue
    for (const echoAt of presses) {
      const riding = cloneSim(ready)
      if (!leaveEcho(riding, { run: true, echoAt })) continue
      tried += 1
      for (let leave = 1; leave < 240; leave++) {
        if (leave % every === 0 && leaves(cloneSim(riding))) {
          through.push(`${wait}/${echoAt}/${leave}`)
          break
        }
        const p = riding.player
        stepSim(riding, p.grounded ? IDLE : { ...IDLE, right: true, sprint: true })
        if (p.grounded && !p.onPlatform) break
      }
    }
  }
  return { through, tried }
}

/** Off the Echo with a jump at full pace: does he reach the far dock? */
function leaves(sim: SimState): boolean {
  for (let k = 0; k < 90; k++) {
    stepSim(sim, { ...IDLE, right: true, sprint: true, jump: k < 40, jumpPressed: k === 0 })
    if (onFarDock(sim)) return true
    if (k > 2 && sim.player.grounded && !sim.player.onPlatform) return false
    if (sim.player.y > (HIGH_ROW + 3) * TILE && sim.player.vy > 0) return false
  }
  return false
}

/** A ride of the room: the lift it starts from, and the bank it leads to. */
export interface Crossing {
  readonly piece: number
  readonly landCol: number
  readonly landRow: number
  /** From here on he is over the bank as well, and any ground is as good. */
  readonly beyondCol: number
}
export const PRACTICE: Crossing = { piece: CARGO_INDEX.practiceLift, landCol: 134, landRow: GOODS_ROW, beyondCol: 141 }
export const THE_MOMENT: Crossing = { piece: CARGO_INDEX.lift, landCol: MOMENT.farDock.from, landRow: HIGH_ROW, beyondCol: MOMENT.farDock.to + 1 }

/** How he sets off: frames waited on the raised lift, px of run-up on the lift, px short of its edge, the Echo's frame. */
export interface Start {
  readonly after: number
  readonly runUp: number
  readonly short: number
  readonly echoAt: number
  /** The run key as the Echo is left, and during the hop. */
  readonly run: boolean
  readonly tall: boolean
}

/**
 * How long he may take to jump off the Echo: the frames on which a jump off it lands on the far bank, and how
 * long before the Echo's end the first of them comes. `holes` counts frames in between that do not land. The
 * run-up is at a run and starts on the standing lift.
 */
export function jumpOffTime(c: Crossing, { after, runUp, short, echoAt, run, tall }: Start): { frames: number; beforeEnd: number; holes: number } {
  const sim = createSim(MAP, undefined, RULES)
  const p = sim.player
  const spec = CARGO[c.piece] as HungCargo
  sim.enemies.enemies.length = 0
  if (tall) {
    sim.power = 'super'
    p.h = 26
  }
  const edge = (spec.col + spec.cols) * TILE - 17 - short
  p.x = edge - runUp
  p.y = spec.row * TILE - p.h
  const top = farY(spec)
  for (let f = 0; f < 600; f++) {
    if (sim.cargo.cargo[c.piece].y === top && sim.cargoRiding === c.piece) break
    stepSim(sim, IDLE)
  }
  for (let f = 0; f < after; f++) stepSim(sim, IDLE)
  for (let f = 0; f < 120 && p.x < edge; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
  if (!leaveEcho(sim, { run, echoAt })) return { frames: 0, beforeEnd: 0, holes: 0 }
  const lands: number[] = []
  let f = 0
  for (; sim.field.echoes.length > 0; f++) {
    if (p.onPlatform && hopLands(cloneSim(sim), c, run)) lands.push(f)
    stepSim(sim, IDLE)
  }
  if (lands.length === 0) return { frames: 0, beforeEnd: 0, holes: 0 }
  return { frames: lands.length, beforeEnd: f - lands[0], holes: lands[lands.length - 1] - lands[0] + 1 - lands.length }
}

function hopLands(sim: SimState, c: Crossing, run: boolean): boolean {
  const p = sim.player
  for (let k = 0; k < 160; k++) {
    stepSim(sim, { ...IDLE, right: true, sprint: run, jump: k < 30, jumpPressed: k === 0 })
    if (k > 3 && p.grounded && !p.onPlatform) {
      return p.x + PLAYER_W > c.landCol * TILE && (p.y + p.h <= c.landRow * TILE || p.x >= c.beyondCol * TILE)
    }
  }
  return false
}
