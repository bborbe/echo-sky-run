/**
 * Level 2-4's scripted routes. Last Departure is World 2's exam: every beat puts two old things
 * together, so the general rightward autopilot cannot play it — the level has its own waypoint plans,
 * driven by `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_2_4_ROUTE` is the careful one: it never presses the run key except where an Echo must be fast,
 * stops before every hard spot and hops over the flag that would make Pip Super. It is the clear the
 * medals, the preview and the tools read.
 * `LEVEL_2_4_FAST_ROUTE` is the expert's line: the run key held, let go only for the two Echoes that have
 * to be slow (the ferry and the messenger) and for the two short jumps at the water.
 * `LEVEL_2_4_COIN_ROUTE` takes all three Relic Coins in one run. `LEVEL_2_4_MISS_ROUTE` misses the
 * moment on purpose: he jumps off the container without an Echo, falls into the channel and comes back at
 * the mole, and the next try lands. Every wait looks at the thing it waits for, never at a frame count.
 *
 * Re-derive the waypoints after a change to the physics, an enemy, the cargo or the layout.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import type { HungCargo } from '../game/cargo.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import {
  CARGO, CARGO_INDEX, COIN_COLS, DOCK_ROW, DOWN, GATE, GOODS_ROW, LEDGE_ROW, LEVEL_2_4_ROWS, LEVEL_2_4_SECTION_BOUNDS,
  LEVEL_META, LIFT, MOMENT, PRACTICE, WATER, YARD, YARD_ROW,
} from './level2-4.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'

type Seen = (sim: SimState) => boolean

/** The x that puts his box in the middle of a column. */
const mid = (col: number): number => col * TILE + (TILE - PLAYER_W) / 2
const feet = ({ player: p }: SimState): number => p.y + p.h
const past = (col: number): Seen => (sim) => sim.player.x >= col * TILE

/** He stands on the level's own floor whose top is `row`. */
const onFloor = (row: number): Seen => (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === row * TILE
/** He holds a net, with his feet at `row` or higher. */
const holding = (row = Infinity): Seen => (sim) => sim.player.climb && feet(sim) <= row * TILE + 0.01
/** He holds the net in column `col`. */
const caught = (col: number): Seen => (sim) =>
  sim.player.climb && sim.player.x + PLAYER_W > col * TILE && sim.player.x < (col + 1) * TILE

const cargo = (index: number): HungCargo => CARGO[index] as HungCargo
const riding = (index: number): Seen => (sim) => sim.cargoRiding === index
/** A piece of cargo stands at the start of its path. */
const home = (index: number): Seen => (sim) => {
  const c = sim.cargo.cargo[index]!
  return c.x === cargo(index).col * TILE && c.prevX === c.x
}
/** The container of the water stands at its far end, by the dock. */
const waterBoxFar: Seen = (sim) => sim.cargo.cargo[CARGO_INDEX.crab]!.x === (WATER.fromCol + 12) * TILE
/** The container of the moment stands at the far end of its swing, over the channel. */
const boxFar: Seen = (sim) => sim.cargo.cargo[CARGO_INDEX.box]!.x === (MOMENT.boxCol + MOMENT.boxTiles) * TILE
/** The lift has taken him to the top of its stroke. */
const liftUp: Seen = (sim) => sim.player.grounded && feet(sim) <= (DOCK_ROW - 1.6) * TILE
/** The Crate-Crab is on the right half of its container and walking away from him. */
const crabAway: Seen = (sim) => {
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')
  const box = sim.cargo.cargo[CARGO_INDEX.crab]!
  return crab === undefined || (crab.x > box.x + 4 * TILE && (crab.vx ?? 0) > 0)
}
/** The Crate-Crab has turned and is coming back toward him. */
const crabNear: Seen = (sim) => {
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')
  return crab === undefined || (crab.vx !== undefined && crab.vx < 0 && crab.x - sim.player.x < 44 && sim.player.grounded)
}
const crabDead: Seen = (sim) => {
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab')
  return crab === undefined || crab.dead === true
}
/** Both Spike-Beetles of the yard are away on the left and walking away. */
const beetlesAway: Seen = (sim) => {
  const beetles = sim.enemies.enemies.filter((e) => e.kind === 'spike-beetle')
  return beetles.length === 2 && beetles.every((b) => b.x < (YARD.toCol - 1) * TILE && (b.vx ?? 0) < 0)
}
/** A Spike-Beetle of the yard is on the floor just ahead of him, to the left. */
const beetleAhead: Seen = (sim) =>
  sim.enemies.enemies.some((e) => e.kind === 'spike-beetle' && sim.player.x - e.x > 0 && sim.player.x - e.x < 32)
/** The Relic Coin in column `col` has been taken. */
const coinTaken = (col: number): Seen => (sim) => sim.relicCoins.coins.some((c) => c.x === col * TILE && c.collected)
/** He is standing on the tender's deck. */
const onTender: Seen = riding(CARGO_INDEX.tender)
/** He is standing on the steamer's deck. */
const onShip: Seen = riding(CARGO_INDEX.ship)
/** He stands on the mole beside its flag, where a missed moment puts him back. */
const onMole = (sim: SimState): boolean => sim.player.grounded && !sim.player.onPlatform && feet(sim) === DOCK_ROW * TILE && sim.player.x > MOMENT.mole.from * TILE - 12

/** Walk to `x` and stand there. */
const walkTo = (x: number, dir: 'left' | 'right' = 'right'): RouteWaypoint => ({ dir, x, stop: true, end: 'stop' })
/** Go right until something is so. */
const until = (when: Seen, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', x: Infinity, end: 'when', when, ...more })
/** A hop from where he stands that lands at `x`, over whatever is between. */
const hopTo = (x: number, more: Partial<RouteWaypoint> = {}): RouteWaypoint =>
  ({ dir: 'right', x: 0, jump: true, landX: x, holdF: 30, end: 'grounded', ...more })

/** The lift's planks, the net on the goods' face, and onto the goods at the first flag. */
const TO_THE_GOODS: readonly RouteWaypoint[] = [
  walkTo(mid(LIFT.col) + 8),
  { dir: 'right', x: mid(LIFT.col) + 8, jump: true, up: true, ready: liftUp, end: 'when', when: caught(LIFT.netFromCol) },
  { dir: 'none', up: true, end: 'when', when: holding(GOODS_ROW) },
  until(onFloor(GOODS_ROW), { up: true }),
  walkTo(mid(22)),
]
/** The ferry: a slow Echo over the beetles' yard, and off it onto the far goods. */
const THE_FERRY: readonly RouteWaypoint[] = [
  { dir: 'right', x: mid(YARD.fromCol - 1), jump: true, echo: true, end: 'standing' },
  { dir: 'right', x: 0, ready: past(YARD.toCol - 3), jump: true, holdF: 30, end: 'grounded' },
]
/** The pallet waits for him and lets him down to the dock, and on to the water's edge. */
const DOWN_TO_THE_WATER: readonly RouteWaypoint[] = [
  walkTo(mid(DOWN.col + 1)),
  { dir: 'none', end: 'when', when: (sim) => sim.player.grounded && feet(sim) === DOCK_ROW * TILE },
  walkTo(mid(61)),
]
/** The water: wait for the crab to be away, hop aboard, stomp it, ride across, hop ashore. */
const ACROSS_THE_WATER: readonly RouteWaypoint[] = [
  walkTo(mid(64)),
  { dir: 'right', x: mid(64), jump: true, holdF: 8, ready: crabAway, end: 'cargo' },
  { dir: 'right', x: 0, ready: crabNear, jump: true, holdF: 14, end: 'when', when: crabDead },
  { dir: 'none', end: 'when', when: (sim) => waterBoxFar(sim) && sim.player.grounded },
  { dir: 'right', x: (WATER.fromCol + 12 + 7) * TILE - 40, jump: true, holdF: 30, end: 'grounded' },
  walkTo(mid(87)),
]
/** Up the ledge, the Echo glides over the roof to the switch, and he drops to the gate and walks through. */
const THROUGH_THE_GATE: readonly RouteWaypoint[] = [
  hopTo(mid(GATE.ledgeEnd - 6) + 8),
  hopTo(mid(GATE.ledgeEnd - 3)),
  { dir: 'right', x: mid(GATE.ledgeEnd) - 8, jump: true, echo: true, end: 'standing' },
  walkTo(mid(GATE.col - 1) - 4),
  walkTo(mid(121)),
]
/** Where he jumps from the dock's end for the tender. */
const CATCH_X = PRACTICE.dockEnd * TILE + 2
/** Off the dock's end, a fast Echo, and off it onto the tender's deck. */
const CATCH_THE_TENDER: readonly RouteWaypoint[] = [
  { dir: 'right', x: CATCH_X, jump: true, echo: true, sprint: true, end: 'standing' },
  { dir: 'right', x: Infinity, ready: (sim) => sim.player.x > sim.cargo.cargo[CARGO_INDEX.tender]!.x - TILE - 4, end: 'when', when: onTender },
  { dir: 'none', end: 'when', when: (sim) => onTender(sim) && sim.player.vx === 0 },
]
/** Her ride to the pier, and over the flag that would make him Super, to the moment's run-up. */
const TO_THE_MOMENT: readonly RouteWaypoint[] = [
  { dir: 'none', end: 'when', when: (sim) => sim.cargo.cargo[CARGO_INDEX.tender]!.sailed === PRACTICE.tiles * TILE },
  { dir: 'right', x: Infinity, end: 'when', when: (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === DOCK_ROW * TILE && sim.player.x > (PRACTICE.pierCol + 1) * TILE },
  walkTo(mid(179)),
  hopTo(mid(185)),
  walkTo(mid(184), 'left'),
]
/** Where he jumps from the pier's end for the container on its crane. */
const OUT_X = MOMENT.pierEnd * TILE + 2
/** Where he jumps from the container's far end for the ship. */
const ON_X = (MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols) * TILE - 16
/** The first launch: a fast Echo out to the mole, where the beam stops it, and down onto the mole. */
const THE_WAY_OUT: readonly RouteWaypoint[] = [
  { dir: 'right', x: OUT_X, jump: true, echo: true, sprint: true, end: 'standing' },
  { dir: 'right', x: Infinity, ready: (sim) => sim.player.x > (MOMENT.mole.from - 4) * TILE, end: 'when', when: onMole },
  walkTo(mid(MOMENT.mole.to)),
  { dir: 'right', x: mid(MOMENT.mole.to), jump: true, holdF: 8, ready: home(CARGO_INDEX.box), end: 'cargo' },
  { dir: 'none', end: 'when', when: (sim) => boxFar(sim) && sim.player.grounded },
]
/** The second launch: a fast Echo, and off it onto the ship's deck. */
const THE_LAST_DEPARTURE: readonly RouteWaypoint[] = [
  { dir: 'right', x: ON_X, jump: true, echo: true, sprint: true, end: 'standing' },
  { dir: 'right', x: Infinity, ready: (sim) => sim.player.x > sim.cargo.cargo[CARGO_INDEX.ship]!.x - TILE - 4, end: 'when', when: onShip },
  { dir: 'none', end: 'when', when: (sim) => onShip(sim) && sim.player.vx === 0 },
]
/** Her ride home, and the goal on the quay. */
const TO_THE_GOAL: readonly RouteWaypoint[] = [
  { dir: 'none', end: 'when', when: (sim) => sim.cargo.cargo[CARGO_INDEX.ship]!.sailed === MOMENT.shipTiles * TILE },
  { dir: 'right', x: Infinity, end: 'when', when: (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === DOCK_ROW * TILE && sim.player.x > MOMENT.quayCol * TILE },
  { dir: 'right', x: (MOMENT.quayCol + 5) * TILE, end: 'goal' },
]

/** The careful route: slow where it may be, and small Pip to the end. */
export const LEVEL_2_4_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_GOODS,
  ...THE_FERRY,
  ...DOWN_TO_THE_WATER,
  ...ACROSS_THE_WATER,
  ...THROUGH_THE_GATE,
  ...CATCH_THE_TENDER,
  ...TO_THE_MOMENT,
  ...THE_WAY_OUT,
  ...THE_LAST_DEPARTURE,
  ...TO_THE_GOAL,
]

/** The yard's coin: down into the beetles' yard and back out on the near side, then the ferry again. */
const THE_YARD_COIN: readonly RouteWaypoint[] = [
  walkTo(mid(YARD.toCol + 1)),
  { dir: 'none', landX: mid(COIN_COLS.yard), ready: beetlesAway, end: 'when', when: (sim) => sim.player.grounded && feet(sim) === YARD_ROW * TILE },
  walkTo(mid(COIN_COLS.yard), 'left'),
  // Back over the yard to its planks, jumping each beetle that comes within reach.
  { dir: 'left', x: mid(YARD.fromCol) + 4, end: 'when', when: beetleAhead },
  { dir: 'left', x: Infinity, jump: true, holdF: 30, end: 'grounded' },
  { dir: 'left', x: mid(YARD.fromCol) + 4, end: 'when', when: beetleAhead },
  { dir: 'left', x: Infinity, jump: true, holdF: 30, end: 'grounded' },
  walkTo(mid(YARD.fromCol) + 4),
  { dir: 'none', jump: true, holdF: 30, end: 'grounded' },
  { dir: 'left', x: Infinity, jump: true, holdF: 30, landX: mid(24), end: 'grounded' },
]
/** The roof's coin: over the gap from the ledge, along the roof, and back on the ledge. */
const THE_ROOF_COIN: readonly RouteWaypoint[] = [
  hopTo(mid(GATE.ledgeEnd - 6) + 8),
  hopTo(mid(GATE.ledgeEnd - 3)),
  walkTo(mid(GATE.ledgeEnd) - 20),
  { dir: 'right', x: GATE.ledgeEnd * TILE, jump: true, holdF: 30, end: 'grounded' },
  until(coinTaken(COIN_COLS.roof)),
  { dir: 'left', x: -Infinity, end: 'when', when: (sim) => sim.player.grounded && feet(sim) > LEDGE_ROW * TILE },
  { dir: 'left', x: Infinity, jump: true, holdF: 30, landX: mid(GATE.ledgeEnd - 1), end: 'grounded' },
]
/** The channel's coin: straight up off the first Echo as it passes under the coin, and down on it again. */
const THE_CHANNEL_COIN: readonly RouteWaypoint[] = [
  { dir: 'right', x: 0, ready: (sim) => sim.player.x >= COIN_COLS.channel * TILE - 24, jump: true, holdF: 30, sprint: true, end: 'platform' },
]
/** All three Relic Coins in one run: the yard's, the roof's and the channel's. */
export const LEVEL_2_4_COIN_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_GOODS,
  ...THE_FERRY,
  ...THE_YARD_COIN,
  ...THE_FERRY,
  ...DOWN_TO_THE_WATER,
  ...ACROSS_THE_WATER,
  ...THE_ROOF_COIN,
  { dir: 'right', x: mid(GATE.ledgeEnd) - 8, jump: true, echo: true, end: 'standing' },
  walkTo(mid(GATE.col - 1) - 4),
  walkTo(mid(121)),
  ...CATCH_THE_TENDER,
  ...TO_THE_MOMENT,
  { dir: 'right', x: OUT_X, jump: true, echo: true, sprint: true, end: 'standing' },
  ...THE_CHANNEL_COIN,
  ...THE_WAY_OUT.slice(1),
  ...THE_LAST_DEPARTURE,
  ...TO_THE_GOAL,
]

/** The moment missed once: he jumps off the container without an Echo, falls into the channel and comes back at the mole. */
export const LEVEL_2_4_MISS_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_GOODS,
  ...THE_FERRY,
  ...DOWN_TO_THE_WATER,
  ...ACROSS_THE_WATER,
  ...THROUGH_THE_GATE,
  ...CATCH_THE_TENDER,
  ...TO_THE_MOMENT,
  ...THE_WAY_OUT,
  { dir: 'right', x: ON_X, jump: true, holdF: 30, sprint: true, end: 'when', when: (sim) => sim.deaths > 0 },
  walkTo(mid(MOMENT.mole.to)),
  { dir: 'right', x: mid(MOMENT.mole.to), jump: true, holdF: 8, ready: home(CARGO_INDEX.box), end: 'cargo' },
  { dir: 'none', end: 'when', when: (sim) => boxFar(sim) && sim.player.grounded },
  ...THE_LAST_DEPARTURE,
  ...TO_THE_GOAL,
]

/** Holds the run key through every move of a route. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

/**
 * The expert's line: the run key held through every move it can carry, no stop it does not need, and
 * the run key let go only where the Echo has to be slow (the ferry and the messenger) or a jump is a
 * short one (the hop onto the water's container and the stomp of its crab).
 */
export const LEVEL_2_4_FAST_ROUTE: readonly RouteWaypoint[] = [
  // Up the lift and the net, and straight into the ferry.
  ...sprinting(TO_THE_GOODS.slice(0, 4)),
  ...THE_FERRY,
  // Down the pallet and on to the water.
  ...sprinting(DOWN_TO_THE_WATER.slice(0, 2)),
  // The hop aboard and the stomp are short ones, without the run key.
  ...sprinting(ACROSS_THE_WATER).map((move, i) => (i === 1 || i === 2 ? { ...move, sprint: false } : move)),
  // The messenger's Echo must be slow enough to stay under the roof; the gate is walked through at a run.
  ...sprinting(THROUGH_THE_GATE.slice(0, 3)).map((move, i) => (i === 2 ? { ...move, sprint: false } : move)),
  walkTo(mid(GATE.col - 1) - 4),
  { dir: 'right', x: Infinity, end: 'when', when: (sim) => sim.player.x > (GATE.col + 1) * TILE && feet(sim) === DOCK_ROW * TILE },
  ...sprinting(CATCH_THE_TENDER),
  // Her ride to the pier, over the flag that would make him Super, and straight into the moment.
  { dir: 'none', end: 'when', when: (sim) => sim.cargo.cargo[CARGO_INDEX.tender]!.sailed === PRACTICE.tiles * TILE },
  { dir: 'right', x: Infinity, end: 'when', when: (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === DOCK_ROW * TILE && sim.player.x > (PRACTICE.pierCol + 1) * TILE },
  { ...hopTo(mid(185)), sprint: true },
  { dir: 'right', x: OUT_X, jump: true, echo: true, sprint: true, end: 'standing' },
  // Down on the mole, and straight onto the container.
  { dir: 'right', x: Infinity, ready: (sim) => sim.player.x > (MOMENT.mole.from - 4) * TILE, end: 'when', when: onMole },
  { dir: 'right', x: mid(MOMENT.mole.to), jump: true, holdF: 8, ready: home(CARGO_INDEX.box), end: 'cargo' },
  { dir: 'none', end: 'when', when: (sim) => boxFar(sim) && sim.player.grounded },
  ...sprinting(THE_LAST_DEPARTURE),
  ...sprinting(TO_THE_GOAL),
]

/** The fast route's measured clear, in frames. */
export const LEVEL_2_4_FAST_FRAMES = 3023

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_2_4_PROFILE: LevelToolkitProfile = {
  id: '2-4',
  rows: LEVEL_2_4_ROWS,
  // The level's first Echo is the ferry over the beetles' yard.
  echoAtX: (YARD.fromCol - 1) * TILE,
  sectionBounds: LEVEL_2_4_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel24RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_2_4_ROUTE)
}

/** Play 2-4 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel24Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_4_ROUTE, { rows: LEVEL_2_4_ROWS, rules: LEVEL_2_4_PROFILE.rules, ...options })
}

/** Play 2-4's coin route on the populated level. It is the longest run of the four, past the default 4000 frames. */
export function runLevel24CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_4_COIN_ROUTE, { rows: LEVEL_2_4_ROWS, rules: LEVEL_2_4_PROFILE.rules, maxFrames: 6000, ...options })
}

/** Play 2-4 along the expert's line. */
export function runLevel24FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_4_FAST_ROUTE, { rows: LEVEL_2_4_ROWS, rules: LEVEL_2_4_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level24RouteInputs(rows: readonly string[] = LEVEL_2_4_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_4_ROUTE, rows, LEVEL_2_4_PROFILE.rules)
}
