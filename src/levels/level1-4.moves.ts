/**
 * Pip's moves through level 1-4, for its tests: small plans that watch the live sim and yield one
 * input a frame. They wait for a piston the way a player does, by looking at it.
 */
import type { SimInput, SimState } from '../game/sim.ts'
import { pistonCycleT, pistonExtension, type Prop } from '../game/props.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { BALCONY, BELL, BLOCK, GATE, GEAR_ROW, GHOST, GROUND_ROW, LANDING_ROW, LIFTS, LOFT, MILL, PRESS, PRESS_ROW, STEP, SWITCH, TERRACE } from './level1-4.level.ts'

export type Plan = Generator<SimInput, void, void>
type Input = { -readonly [K in keyof SimInput]: SimInput[K] }

const idle = (): Input => ({ left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })

/** Pip's middle in tiles, and the row his feet are on. */
export const col = (sim: SimState): number => (sim.player.x + PLAYER_W / 2) / TILE
export const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE

/** The piston whose left column is `at`, and how far out it is, in px. */
export function pistonAt(sim: SimState, at: number): Prop {
  const found = sim.props.props.find((p) => p.kind === 'piston' && p.x === at * TILE)
  if (found === undefined) throw new Error(`no piston at col ${at}`)
  return found
}
export const reach = (sim: SimState, at: number): number => pistonExtension(pistonAt(sim, at), sim.frames)
export const rising = (sim: SimState, at: number): boolean => pistonCycleT(pistonAt(sim, at), sim.frames) < 60

/** Head for `x` and brake in time; true once he stands there. */
function steer(sim: SimState, x: number, input: Input): boolean {
  const p = sim.player
  const d = x - col(sim)
  if (Math.abs(d) < 0.06 && Math.abs(p.vx) < 0.2) return true
  const braking = p.vx * d > 0 && Math.abs(d) <= (p.vx * p.vx) / (2 * 0.09375) / TILE + 0.03
  input.right = braking ? d < 0 : d > 0
  input.left = !input.right
  return false
}

export function* wait(frames: number): Plan {
  for (let f = 0; f < frames; f++) yield idle()
}

export function* until(ready: () => boolean, max = 300): Plan {
  for (let f = 0; f < max && !ready(); f++) yield idle()
}

export function* go(sim: SimState, x: number, max = 400): Plan {
  for (let f = 0; f < max; f++) {
    const input = idle()
    if (steer(sim, x, input) && sim.player.grounded) return
    yield input
  }
}

export interface Jump {
  /** Where he steers; straight up when absent. */
  readonly to?: number
  readonly hold?: number
  /** Leaves an Echo this many frames in, and lets go of the jump. */
  readonly echo?: number
}

/** A jump, over once he stands again. */
export function* jump(sim: SimState, o: Jump = {}): Plan {
  const hold = o.hold ?? (o.echo === undefined ? 40 : o.echo + 2)
  for (let f = 0; f < 300; f++) {
    const input = idle()
    input.jump = f < hold
    input.jumpPressed = f === 0
    input.echoPressed = f === o.echo
    if (o.to !== undefined) steer(sim, o.to, input)
    yield input
    if (f > 1 && sim.player.grounded && f > (o.echo ?? 0) + 1) return
  }
}

/** Run at `x` and hop whenever something stops him. */
export function* hopTo(sim: SimState, x: number, max = 900): Plan {
  for (let f = 0; f < max; ) {
    const input = idle()
    if (steer(sim, x, input) && sim.player.grounded) return
    const before = sim.player.x
    yield input
    f++
    if (!sim.player.grounded || Math.abs(sim.player.x - before) > 0.01 || !(input.left || input.right)) continue
    yield* jump(sim, { to: x, hold: 30 })
    f += 30
  }
}

/** Up the first lift to its block. */
export function* firstLift(sim: SimState): Plan {
  const { col: at } = LIFTS.first
  yield* hopTo(sim, at + 1)
  yield* until(() => rising(sim, at) && reach(sim, at) > 36)
  yield* jump(sim, { to: BLOCK.fromCol + 1 })
}

/** From the block up the plank to the landing, the floor of the ghost's storey. */
export function* upFromBlock(sim: SimState): Plan {
  yield* go(sim, BLOCK.toCol - 0.2)
  yield* jump(sim)
  if (feet(sim) < BLOCK.row) yield* jump(sim)
}

/** An Echo at the gear, off it on to the block, and back over it through the shutter on to the ledge. */
export function* backOverGhost(sim: SimState, dawdle = 0): Plan {
  const { gear, block, shutter } = GHOST
  yield* go(sim, gear.col + 0.2)
  yield* jump(sim, { echo: 24 })
  if (sim.field.echoes.length === 0) return
  yield* wait(dawdle)
  yield* jump(sim, { to: block.toCol + 0.4 })
  yield* wait(dawdle)
  yield* jump(sim, { to: shutter.col + 1.6 })
  // A big Pip may come down on the sill first.
  if (feet(sim) === GHOST.ledge.row) yield* go(sim, shutter.col + 1.6)
}

/** From the ledge by the planks up to the presses. */
export function* upFromLedge(sim: SimState): Plan {
  yield* go(sim, GHOST.planks.fromCol + 1.5)
  yield* jump(sim)
  if (feet(sim) > PRESS_ROW) yield* jump(sim)
}

/** Past the press whose piston stands at `at`, to `to`: under it while it goes up. */
export function* pastPress(sim: SimState, at: number, to: number): Plan {
  yield* until(() => rising(sim, at) && reach(sim, at) > 29 && reach(sim, at) < 36)
  yield* go(sim, to)
}

/** The second lift, an Echo at the top of the jump, and up onto the gear storey. */
export function* secondLift(sim: SimState): Plan {
  const { col: at } = LIFTS.second
  yield* go(sim, at + 1)
  yield* until(() => rising(sim, at) && reach(sim, at) > 36)
  yield* jump(sim, { echo: 24 })
  if (sim.field.echoes.length > 0) yield* jump(sim, { to: STEP.fromCol + 0.8 })
}

/** The Echo on the gear. `ready` is what he waits for before he jumps. */
export function* echoOnGear(sim: SimState, ready: () => boolean = () => true, echo = 24): Plan {
  yield* hopTo(sim, SWITCH.col + 0.5)
  yield* until(ready)
  yield* jump(sim, { echo })
}

/** Down onto the lift, up with it, and off its head through the gate. Without an `x` he runs on until the wall stops him. */
export function* gateRide(sim: SimState, x?: number): Plan {
  if (x !== undefined) yield* go(sim, x)
  for (let f = 0; x === undefined && f < 120 && !(sim.player.grounded && col(sim) > LIFTS.last.col + 0.5); f++) yield { ...idle(), right: true }
  // A head that is already over his feet passes him by: he has to be standing on it.
  yield* until(() => feet(sim) <= LIFTS.last.row - 1.2, 130)
  yield* jump(sim, { to: TERRACE.fromCol + 0.5 })
}

/** Under the bell, an Echo, and a spring from it. */
export function* ringBell(sim: SimState): Plan {
  yield* go(sim, BELL.col + 0.5)
  yield* jump(sim, { echo: 24 })
  yield* jump(sim)
}

/** From wherever he stands to the bell: what a player who knows the way does next, over and over. */
export function* onward(sim: SimState): Plan {
  for (;;) {
    yield* until(() => sim.player.grounded)
    const at = col(sim)
    const row = feet(sim)
    if (at > TERRACE.fromCol) yield* row <= BALCONY.row ? ringBell(sim) : wait(1)
    else if (at < MILL.fromCol) yield* hopTo(sim, MILL.toCol, 60)
    else if (row <= GATE.toRow + 1 && at > GATE.fromCol) yield* go(sim, TERRACE.fromCol + 1)
    else if (row <= STEP.row && at >= STEP.fromCol) {
      yield* echoOnGear(sim)
      yield* gateRide(sim)
    } else if (row <= PRESS_ROW && row > GEAR_ROW) {
      const [first, second] = PRESS.cols
      if (at > first + 2) {
        yield* go(sim, first + 2.7)
        yield* pastPress(sim, first, first - 1.5)
      } else if (at > second + 2 && at < first) {
        yield* go(sim, second + 3.5)
        yield* pastPress(sim, second, second - 1.5)
      } else if (at > second) yield* go(sim, (at > first ? first : second) - 1.5)
      else yield* secondLift(sim)
    } else if (row > PRESS_ROW && row <= LANDING_ROW) yield* row <= GHOST.ledge.row && at > GHOST.shutter.col - 0.5 ? upFromLedge(sim) : backOverGhost(sim)
    else if (row <= BLOCK.row && at >= BLOCK.fromCol) yield* upFromBlock(sim)
    else if (row < GROUND_ROW - 1 && at < LOFT.toCol + 1) yield* hopTo(sim, LIFTS.first.col + 1, 120)
    else yield* firstLift(sim)
    yield idle()
  }
}
