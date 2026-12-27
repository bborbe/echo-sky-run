/**
 * Level 1-4's scripted routes. The way through The Red Mill turns twice: right through the hall, left past the
 * presses, right again under the gate. The general rightward autopilot cannot play that, so this is 1-4's own
 * waypoint plan, driven by `scripted-route.ts` wherever the level needs an automatic clear.
 *
 * There are two. `LEVEL_1_4_ROUTE` is the careful one, without a sprint: it stops where a player stops, and
 * it is the clear the medals, the preview and the tools read. `LEVEL_1_4_FAST_ROUTE` is the expert's line:
 * it sprints from the first step, passes both presses in one dash and leaves the Echo in the gear at a run.
 *
 * Both wait for the pistons by looking at them (`ready`), never by counting frames, so a late jump costs time
 * and not the run. Neither looks at the turtle: re-derive the first waypoints after a change to the physics, an
 * enemy or the field.
 */

import { pistonCycleT, pistonExtension } from '../game/props.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { BELL, BLOCK, GHOST, LEVEL_1_4_ROWS, LEVEL_1_4_SECTION_BOUNDS, LEVEL_META, LIFTS, PRESS, STEP, SWITCH, TERRACE } from './level1-4.level.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'
import { profileRules } from './level-rules.ts'

/** Pip's left edge when his middle is at `col`. */
const at = (col: number): number => col * TILE - PLAYER_W / 2

/** The piston at column `col` is on its way up and its head between `from` and `to` pixels out. */
function rising(col: number, from: number, to = 48): (sim: SimState) => boolean {
  return (sim) => {
    const rod = sim.props.props.find((prop) => prop.kind === 'piston' && prop.x === col * TILE)
    if (rod === undefined || pistonCycleT(rod, sim.frames) >= 60) return false
    const out = pistonExtension(rod, sim.frames)
    return out >= from && out <= to
  }
}

/** He stands on the lift's head, and it has lifted him `up` tiles over its planks. */
const lifted = (lift: { readonly row: number }, up: number) => (sim: SimState): boolean =>
  sim.player.grounded && sim.player.y + sim.player.h <= (lift.row - up) * TILE

export const LEVEL_1_4_ROUTE: readonly RouteWaypoint[] = [
  // The field: up the two steps, over the kerb and the plank past the turtle, and on to the mill.
  { dir: 'right', x: 110, jump: true, end: 'grounded' },
  { dir: 'right', x: 172, jump: true, end: 'grounded' },
  { dir: 'right', x: 254, jump: true, end: 'grounded' },
  { dir: 'right', x: 332, jump: true, end: 'grounded' },
  // Through the hall, over the millstones, onto the first lift's planks.
  { dir: 'right', x: 670, jump: true, end: 'grounded' },
  { dir: 'right', x: at(LIFTS.first.col + 1), stop: true, end: 'stop' },
  // Up with it, off its head onto the block, and by the plank to the landing.
  { dir: 'right', x: at(LIFTS.first.col + 1), jump: true, ready: rising(LIFTS.first.col, 36), landX: at(BLOCK.fromCol + 1), end: 'grounded' },
  { dir: 'right', x: at(BLOCK.toCol), stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'none', jump: true, end: 'grounded' },
  // The Echo at the gear, which opens the shutter. Off it to the left on to the block, and back right over it.
  { dir: 'left', x: at(GHOST.gear.col + 0.1), stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: GHOST.gear.row * TILE - 4, end: 'standing' },
  { dir: 'left', x: at(GHOST.gear.col - 0.2), jump: true, landX: at(GHOST.block.toCol + 0.3), end: 'grounded' },
  { dir: 'right', x: at(GHOST.block.toCol + 0.6), jump: true, landX: at(GHOST.shutter.col + 1.5), end: 'grounded' },
  // Along the ledge, and by the planks up to the presses.
  { dir: 'right', x: at(GHOST.planks.fromCol + 1.5), stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'none', jump: true, end: 'grounded' },
  // Under each press while it goes up, with a stop between the two.
  { dir: 'left', x: at(PRESS.cols[0] + 2.7), stop: true, end: 'stop' },
  { dir: 'left', x: at(PRESS.cols[1] + 3.5), stop: true, ready: rising(PRESS.cols[0], 29, 36), end: 'stop' },
  { dir: 'left', x: at(LIFTS.second.col + 1), stop: true, ready: rising(PRESS.cols[1], 29, 36), end: 'stop' },
  // The second lift, an Echo at the top of the jump, and off it past the step onto the gear's floor.
  { dir: 'none', jump: true, echo: true, ready: rising(LIFTS.second.col, 36), end: 'bounced' },
  { dir: 'right', x: at(STEP.toCol), holdJump: true, jump: true, end: 'grounded' },
  // The Echo in the gear. Down onto the last lift, up with it, and through the gate.
  { dir: 'right', x: at(SWITCH.col + 0.5), stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: SWITCH.row * TILE + 2, end: 'standing' },
  { dir: 'right', x: at(LIFTS.last.col + 1), stop: true, end: 'stop' },
  { dir: 'right', x: at(LIFTS.last.col + 1), jump: true, ready: lifted(LIFTS.last, 1.5), landX: at(TERRACE.fromCol + 0.5), end: 'grounded' },
  // Under the bell, an Echo, and a spring from it.
  { dir: 'right', x: at(BELL.col + 0.5), stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  { dir: 'none', jump: true, holdJump: true, end: 'goal' },
]

const sprinting = (route: readonly RouteWaypoint[]): readonly RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

export const LEVEL_1_4_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  { dir: 'right', x: 110, jump: true, end: 'grounded' },
  { dir: 'right', x: 172, jump: true, end: 'grounded' },
  { dir: 'right', x: 254, jump: true, end: 'grounded' },
  { dir: 'right', x: 340, jump: true, unlessPast: 352, end: 'grounded' },
  { dir: 'right', x: 670, jump: true, end: 'grounded' },
  { dir: 'right', x: at(LIFTS.first.col + 1), stop: true, end: 'stop' },
  { dir: 'right', x: at(LIFTS.first.col + 1), jump: true, ready: rising(LIFTS.first.col, 34), landX: at(BLOCK.fromCol + 1), end: 'grounded' },
  { dir: 'right', x: at(BLOCK.fromCol + 1), jump: true, landX: at(BLOCK.fromCol + 1.5), end: 'grounded' },
  { dir: 'none', jump: true, end: 'grounded' },
  // The Echo at the gear in passing, on the way down from a jump that goes higher than the gear. Off it on to the
  // block, back over it through the shutter, and in one more jump on to the planks.
  { dir: 'left', x: at(GHOST.gear.col + 4), jump: true, echo: true, echoFrom: GHOST.gear.row * TILE, landX: at(GHOST.gear.col + 0.5), end: 'standing' },
  { dir: 'left', x: at(GHOST.gear.col - 0.1), jump: true, landX: at(GHOST.block.toCol + 0.3), end: 'grounded' },
  { dir: 'right', x: at(GHOST.block.toCol + 1.1), jump: true, end: 'grounded' },
  { dir: 'right', x: at(GHOST.planks.fromCol + 0.2), jump: true, landX: at(GHOST.planks.fromCol + 0.7), end: 'grounded' },
  { dir: 'none', jump: true, end: 'grounded' },
  // Both presses in one dash: the first on its way up, the second half a turn later on its own.
  { dir: 'left', x: at(PRESS.cols[0] + 3.5), stop: true, end: 'stop' },
  { dir: 'left', x: at(LIFTS.second.col + 1), stop: true, ready: rising(PRESS.cols[0], 20, 32), end: 'stop' },
  { dir: 'none', jump: true, echo: true, ready: rising(LIFTS.second.col, 34), end: 'bounced' },
  // From that Echo over the step at a run, the next one into the gear in passing, and on to the lift.
  { dir: 'right', x: 740, jump: true, holdJump: true, echo: true, echoFrom: SWITCH.row * TILE + 2, end: 'standing' },
  // Off the lift's head the moment he touches it, and through the gate.
  { dir: 'right', x: at(LIFTS.last.col), jump: true, end: 'grounded' },
  // The Echo flies in under the bell, and he comes down on it and up again.
  { dir: 'right', x: 1060, jump: true, echo: true, end: 'bounced' },
  { dir: 'right', x: at(BELL.col + 0.5), stop: true, holdJump: true, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_1_4_FAST_FRAMES = 1257

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_1_4_PROFILE: LevelToolkitProfile = {
  id: '1-4',
  rows: LEVEL_1_4_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_4_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel14RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_1_4_ROUTE)
}

/** Play 1-4 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel14Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_4_ROUTE, { rows: LEVEL_1_4_ROWS, rules: LEVEL_1_4_PROFILE.rules, ...options })
}

/** Play 1-4 along the expert's line. */
export function runLevel14FastRoute(): AutopilotRun {
  return runScriptedRoute(LEVEL_1_4_FAST_ROUTE, { rows: LEVEL_1_4_ROWS, rules: LEVEL_1_4_PROFILE.rules })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level14RouteInputs(rows: readonly string[] = LEVEL_1_4_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_4_ROUTE, rows, LEVEL_1_4_PROFILE.rules)
}
