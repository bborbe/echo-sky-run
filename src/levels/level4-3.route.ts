/**
 * Level 4-3's scripted routes. In Assembly Required he leaves Echoes over belts, rides them, steps off one that goes on
 * without him and waits for saws and a lift, so the general rightward autopilot cannot play it: the level has its own
 * waypoint plans, driven by `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_4_3_ROUTE` is the careful one: it never presses the run key and stops before every hard spot. It is the clear
 * the medals, the preview and the tools read. `LEVEL_4_3_FAST_ROUTE` is the expert's line: the run key held, the dips
 * jumped, and through the saws at the first moment that leads through. `LEVEL_4_3_COIN_ROUTE` takes all three Relic
 * Coins in one run. Every wait looks at the thing it waits for: the saw, the lift, the Echo.
 *
 * Re-derive the waypoints after a change to the physics, a force or the layout.
 */

import { SAW_CUT_F, SAW_PERIOD_F, sawState } from '../game/forces.ts'
import { PISTON_CYCLE_F, PISTON_HALF_F } from '../game/props.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_4_3_ROWS, LEVEL_4_3_SECTION_BOUNDS, LEVEL_META } from './level4-3.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'
import { BANK_A, BELT_A, BLOCK, CORRIDOR, CORRIDOR_SAW, DRAFT_BANK, DRAFT_BANK_ROW, EXIT, EXIT_ROW, FEED_BELT, GROUND, LEDGE, LEDGE_COL, LONE_BELT, PISTON_COL, ROW_A, SAW_A, WALL_A } from './test/test-4-3.level.ts'

type Seen = (sim: SimState) => boolean

/** Past everything: a direction is held until the move is over. */
const FAR = LEVEL_4_3_ROWS[0].length * TILE
const feet = ({ player: p }: SimState): number => p.y + p.h
/** He stands on the level's own floor whose top is `row`. */
const onFloor = (row: number): Seen => (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === row * TILE
/** He stands on an Echo, not on the lift or the block. */
const onEcho: Seen = (sim) => sim.player.grounded && sim.player.onPlatform && sim.cargoRiding < 0
const past = (col: number): Seen => (sim) => sim.player.x >= col * TILE
const both = (...all: readonly Seen[]): Seen => (sim) => all.every((seen) => seen(sim))
/** The left end of the Echo he left last. */
const echoLeft = (sim: SimState): number => sim.field.echoes.at(-1)?.x ?? -Infinity
const coins = (n: number): Seen => (sim) => sim.relicCoins.collected >= n

/** Every saw of the level runs on one clock. It has just gone in: the whole harmless time lies ahead. */
const sawRests: Seen = (sim) => sim.frames % SAW_PERIOD_F >= SAW_CUT_F && sim.frames % SAW_PERIOD_F < SAW_CUT_F + 60
/** It is in, or as good as in when he gets there. */
const sawLetsHimIn: Seen = (sim) => sawState(sim.frames + 12) === 'in' && sawState(sim.frames + 60) !== 'out'
const liftAt = (sim: SimState): number => sim.frames % PISTON_CYCLE_F
/** The lift's head is all the way down, or nearly. */
const liftLow: Seen = (sim) => liftAt(sim) > PISTON_CYCLE_F - 20 || liftAt(sim) < 4
/** It is as good as at its top. */
const liftHigh: Seen = (sim) => Math.abs(liftAt(sim) - PISTON_HALF_F) <= 2

/** Walk to the column and stand there. */
const walkTo = (col: number, dir: 'left' | 'right' = 'right'): RouteWaypoint => ({ dir, x: col * TILE, stop: true, end: 'stop' })
/** Hold a direction until something is so. */
const until = (when: Seen, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', x: FAR, end: 'when', when, ...more })
/** Let go until something is so. */
const waitFor = (when: Seen): RouteWaypoint => ({ dir: 'none', end: 'when', when })
/** Jump at a column, leave an Echo at the top of the jump, and stand on it. */
const leaveEcho = (col: number): readonly RouteWaypoint[] => [{ dir: 'right', x: col * TILE, jump: true, echo: true, end: 'standing' }, waitFor(onEcho)]
const hop = (holdF: number, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', jump: true, holdF, end: 'grounded', ...more })

/** Step 1: on an Echo over the dips, and off it where the belt ends. */
const RIDE: readonly RouteWaypoint[] = [...leaveEcho(8.4), waitFor(past(18.2)), until(both(onFloor(GROUND), past(20)))]
/** Step 1 with the coin: a hop from the Echo, which goes on below him. */
const RIDE_WITH_COIN: readonly RouteWaypoint[] = [...leaveEcho(8.4), waitFor(past(14.4)), hop(40, { landX: 17.4 * TILE, end: 'platform' }), waitFor(past(18.2)), until(both(onFloor(GROUND), past(20)))]
/** Step 1 without an Echo: one jump over the dips. */
const OVER_THE_DIPS: readonly RouteWaypoint[] = [hop(40, { x: 10.6 * TILE })]
/** Step 2: against the belt and up. */
const UP_THE_LEDGE: readonly RouteWaypoint[] = [hop(40, { x: 28.8 * TILE })]
/** Step 3: stand before the slot, and through while the blade is in. */
const throughTheSaw = (ready: Seen): readonly RouteWaypoint[] => [
  walkTo(CORRIDOR_SAW[0] - 2.4),
  until(both(onFloor(CORRIDOR), past(CORRIDOR_SAW[1] + 1.2)), { ready }),
  until(both(onFloor(GROUND), past(51))),
]
/** Steps 4 and 5: onto the lift while it is low. */
const ONTO_THE_LIFT: readonly RouteWaypoint[] = [
  // The belt before the lift pushes him back, so he walks on the spot while he waits.
  until(past(PISTON_COL - 2.6)),
  { dir: 'right', x: (PISTON_COL - 2.2) * TILE, end: 'when', when: liftLow },
  hop(30, { landX: (PISTON_COL + 0.6) * TILE, end: 'platform' }),
  waitFor((sim) => sim.player.vx === 0),
]
/** From its top an Echo, and from that the ledge. */
const UP_FROM_THE_LIFT: readonly RouteWaypoint[] = [
  { dir: 'none', jump: true, echo: true, end: 'standing', ready: liftHigh },
  waitFor(onEcho),
  hop(40, { landX: (LEDGE_COL + 2) * TILE }),
]
/** The Echo he rides has come up this far: its top is `rows` tiles or less below the bank. */
const upTo = (rows: number): Seen => (sim) => (sim.field.echoes.at(-1)?.y ?? Infinity) <= (DRAFT_BANK_ROW + rows) * TILE
/** Step 5b: an Echo from the take-off `col`, up on it in the wind until it is `rows` below the bank, over, and down behind it. */
const upTheDraft = (col: number, rows: number): readonly RouteWaypoint[] => [
  ...leaveEcho(col),
  waitFor(upTo(rows)),
  hop(40, { landX: (DRAFT_BANK[0] + 1.5) * TILE }),
  until(both(onFloor(LEDGE), past(DRAFT_BANK[1] + 1))),
]
/** Step 6: ride up to the block, hop onto it, watch the Echo come out, and down on it. */
const OVER_THE_BLOCK: readonly RouteWaypoint[] = [
  walkTo(LONE_BELT[0] - 1.4),
  ...leaveEcho(LONE_BELT[0] - 0.6),
  waitFor((sim) => sim.player.x >= BLOCK[0] * TILE - 14),
  hop(30, { end: 'cargo' }),
  walkTo(BLOCK[1] + 0.1),
  waitFor((sim) => echoLeft(sim) + 32 > (BLOCK[1] + 1) * TILE + 14),
  until(onEcho),
  waitFor((sim) => echoLeft(sim) >= (EXIT - 2) * TILE),
  hop(40, { landX: (EXIT + 1) * TILE }),
]
/** Step 7: over the pit to the wall, and over the slot while the blade is in. */
const overThePit = (ready: Seen): readonly RouteWaypoint[] => [
  until(both(onFloor(ROW_A), past(EXIT + 4))),
  walkTo(BELT_A[0] - 2),
  ...leaveEcho(BELT_A[0] - 0.6),
  waitFor((sim) => echoLeft(sim) >= (WALL_A - 2) * TILE),
  hop(40, { ready, landX: (SAW_A[1] + 1.4) * TILE }),
  until(both(onFloor(BANK_A), past(SAW_A[1] + 1))),
  { dir: 'right', x: FAR, end: 'goal' },
]

/** The careful route: never the run key, and a stop before every hard spot. */
export const LEVEL_4_3_ROUTE: readonly RouteWaypoint[] = [
  ...RIDE,
  ...UP_THE_LEDGE,
  ...throughTheSaw(sawRests),
  ...ONTO_THE_LIFT,
  ...UP_FROM_THE_LIFT,
  ...upTheDraft(FEED_BELT[0] - 1, 0.8),
  ...OVER_THE_BLOCK,
  ...overThePit(sawRests),
]

/** All three Relic Coins in one run: over the first ride, beside the lift, and over the exit. */
export const LEVEL_4_3_COIN_ROUTE: readonly RouteWaypoint[] = [
  ...RIDE_WITH_COIN,
  ...UP_THE_LEDGE,
  ...throughTheSaw(sawRests),
  ...ONTO_THE_LIFT,
  // Off the lift's top to the coin, down on the belt, and up on the lift again.
  { dir: 'left', x: (PISTON_COL - 0.3) * TILE, stop: true, end: 'stop' },
  { dir: 'left', jump: true, holdF: 40, ready: liftHigh, landX: (PISTON_COL - 2.8) * TILE, end: 'grounded' },
  ...ONTO_THE_LIFT,
  ...UP_FROM_THE_LIFT,
  ...upTheDraft(FEED_BELT[0] - 1, 0.8),
  ...OVER_THE_BLOCK,
  { dir: 'none', jump: true, holdF: 40, end: 'when', when: both(coins(3), onFloor(EXIT_ROW)) },
  ...overThePit(sawRests),
]

/** Holds the run key through every move of a route but the jumps that leave an Echo: out of a sprint they go higher than a belt pulls. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: move.echo !== true }))

/** The expert's line: the run key held, no ride where a jump does it, and past the saws at the first good moment. */
export const LEVEL_4_3_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  ...OVER_THE_DIPS,
  ...UP_THE_LEDGE,
  ...throughTheSaw(sawLetsHimIn),
  ...ONTO_THE_LIFT,
  ...UP_FROM_THE_LIFT,
  // From the belt's end the Echo is in the wind at once.
  ...upTheDraft(FEED_BELT[0] + 4, 2.5),
  ...OVER_THE_BLOCK,
  ...overThePit(sawLetsHimIn),
])

/** The fast route's measured clear, in frames. */
export const LEVEL_4_3_FAST_FRAMES = 1413

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_4_3_PROFILE: LevelToolkitProfile = {
  id: '4-3',
  rows: LEVEL_4_3_ROWS,
  // The level's first Echo is the one over the first belt.
  echoAtX: 8.4 * TILE,
  sectionBounds: LEVEL_4_3_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel43RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_4_3_ROUTE)
}

/** Play 4-3 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel43Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_3_ROUTE, { rows: LEVEL_4_3_ROWS, rules: LEVEL_4_3_PROFILE.rules, ...options })
}

/** Play 4-3 along the expert's line. */
export function runLevel43FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_3_FAST_ROUTE, { rows: LEVEL_4_3_ROWS, rules: LEVEL_4_3_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level43RouteInputs(rows: readonly string[] = LEVEL_4_3_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_4_3_ROUTE, rows, LEVEL_4_3_PROFILE.rules)
}
