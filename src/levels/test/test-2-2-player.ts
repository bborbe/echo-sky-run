/**
 * A player for the moment of `test-2-2`: he plays it through the real fixed step with key presses alone.
 * The camera follows him on every step, so a head out of the picture is seen.
 */
import { cargoPeriodF, type CargoSpec, type HungCargo } from '../../game/cargo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../../game/sim.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { ACCEL, PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { Camera, VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { CARGO, CARGO_INDEX, CLOCK, DOCK_ROW, GOODS_ROW, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT } from './test-2-2.level.ts'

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

const liftPath = (sim: SimState): HungCargo['path'] => (sim.cargo.cargo[CARGO_INDEX.lift].spec as HungCargo).path

/** The frame of the moment's round, 0 as the lift leaves the dock. */
export function roundF(sim: SimState): number {
  const { holdF, phase = 0 } = liftPath(sim)
  return (((sim.frames + phase - holdF) % CLOCK.round) + CLOCK.round) % CLOCK.round
}

/** He stands on the launch spot of the lift, down on the dock, `before` frames before a new round. */
export function atTheLift(before: number, { cargo, tall = false }: { cargo?: readonly CargoSpec[]; tall?: boolean } = {}): SimState {
  const sim = createSim(MAP, undefined, cargo === undefined ? RULES : { ...RULES, cargo })
  const p = sim.player
  sim.enemies.enemies.length = 0
  if (tall) {
    sim.power = 'super'
    p.h = 26
  }
  p.x = LAUNCH_X
  p.y = DOCK_ROW * TILE - p.h
  while (roundF(sim) !== CLOCK.round - before) stepSim(sim, IDLE)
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

/** Launch at frame `at` of the round, from a stand. */
export function launch(at: number, keys: Ride, options: { cargo?: readonly CargoSpec[]; tall?: boolean } = {}, watcher?: Watcher): number | null {
  const sim = atTheLift(4, options)
  for (let f = -4; f < at; f++) stepSim(sim, IDLE)
  return ride(sim, keys, watcher)
}

/** The launch frames of a round, up to `until`, from which a ride leads through. */
export function launchesThrough(keys: Ride, options: { cargo?: readonly CargoSpec[]; tall?: boolean } = {}, until = 60): number[] {
  const through: number[] = []
  for (let at = 0; at < until; at++) if (launch(at, keys, options) !== null) through.push(at)
  return through
}

/** Where a sprint starts: on the lift itself, or far back on the dock, so that he runs over the lift as it leaves. */
export type RunUp = 'lift' | 'dock'
const RUN_UP = { lift: { x: LAUNCH_X - 29, frames: 20 }, dock: { x: LAUNCH_X - 150, frames: 0 } } as const

/** He runs at a full sprint and is about to jump at frame `at` of the round; null when he is in the air then. */
function sprinting(at: number, from: RunUp, options: { cargo?: readonly CargoSpec[] }): SimState | null {
  const { x } = RUN_UP[from]
  let { frames } = RUN_UP[from]
  // The meter is full, as after a long run: the fastest he can be.
  const start = (before: number): SimState => {
    const sim = atTheLift(before, options)
    sim.player.meter = 112
    return sim
  }
  if (from === 'dock') {
    const probe = start(1)
    probe.player.x = x
    for (; probe.player.x < LAUNCH_X && frames < 200; frames++) stepSim(probe, { ...IDLE, right: true, sprint: true })
  }
  const sim = start(Math.max(4, frames - at))
  for (let f = -Math.max(4, frames - at); f < at - frames; f++) stepSim(sim, IDLE)
  sim.player.x = from === 'dock' ? x : Math.min(sim.player.x, x)
  sim.player.meter = 112
  for (let f = 0; f < frames; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
  return sim.player.grounded ? sim : null
}

export interface Sweep {
  readonly from: RunUp
  readonly launches: readonly number[]
  readonly presses: readonly number[]
  /** Try to leave the Echo on every `every`-th frame of its life, still or moving. */
  readonly every: number
  readonly cargo?: readonly CargoSpec[]
}

/** Every way a sprint with an Echo left at that speed gets to the far dock, as `launch/press/leave`; and how many were tried. */
export function sprintsThrough({ from, launches, presses, every, cargo }: Sweep): { through: string[]; tried: number } {
  const through: string[] = []
  let tried = 0
  for (const at of launches) {
    const ready = sprinting(at, from, { cargo })
    if (ready === null) continue
    for (const echoAt of presses) {
      const riding = cloneSim(ready)
      if (!leaveEcho(riding, { run: true, echoAt })) continue
      tried += 1
      for (let leave = 1; leave < 240; leave++) {
        if (leave % every === 0 && leaves(cloneSim(riding))) {
          through.push(`${at}/${echoAt}/${leave}`)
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

/** How he sets off: frames after the lift's arrival, px of run-up on the lift, px short of its edge, the Echo's frame. */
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
 * run-up is at a run and starts on the standing lift, or before it stands when there is no time for it.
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
  let runF = 0
  for (let x = 0, vx = 0; x < runUp; runF++) x += vx += ACCEL
  const rises = Math.abs(spec.path.tiles * TILE) / spec.path.speed
  const jumpAt = spec.path.holdF + rises + cargoPeriodF(spec.path) + after
  while (sim.frames < jumpAt) stepSim(sim, { ...IDLE, right: sim.frames >= jumpAt - runF, sprint: true })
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
