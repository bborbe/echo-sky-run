/**
 * Level 2-3's scripted routes. Hook and Sail climbs nets, rides cargo and lures its gulls and its bot, so the
 * general rightward autopilot cannot play it: the level has its own waypoint plans, driven by
 * `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_2_3_ROUTE` is the careful one: it never presses the run key, stops before every hard spot and hops over
 * the flag that would make Pip Super. It is the clear the medals, the preview and the tools read.
 * `LEVEL_2_3_FAST_ROUTE` is the expert's line: the run key held, let go only around the bot and for the three
 * Echoes, a leap from the container straight to the next net, and running jumps at the gulls.
 * `LEVEL_2_3_COIN_ROUTE` takes all three Relic Coins in one run. `LEVEL_2_3_MISS_ROUTE` misses the moment on
 * purpose: he turns round on the Echo, hops back to the quay, waits for the gull and lands the next try.
 * Every wait looks at the thing it waits for, never at a frame count.
 *
 * Re-derive the waypoints after a change to the physics, an enemy, the cargo or the layout.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import type { HungCargo } from '../game/cargo.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import {
  BOT, BOT_DECK_ROW, CARGO, CARGO_INDEX, DOCK_ROW, GULL_DOCK_ROW, HATCH, HOP, LEVEL_2_3_ROWS, LEVEL_2_3_SECTION_BOUNDS, LEVEL_META,
  MOMENT, NET_DECK_ROW, SHIP, SHIP_ROW, STACK_ROW,
} from './level2-3.level.ts'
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
/** Past everything: right is held until the move is over. */
const FAR = LEVEL_2_3_ROWS[0].length * TILE
const feet = ({ player: p }: SimState): number => p.y + p.h
const past = (col: number): Seen => (sim) => sim.player.x >= col * TILE

/** He stands on the level's own floor whose top is `row`. */
const onFloor = (row: number): Seen => (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === row * TILE
/** He holds a net, with his feet at `row` or higher. */
const holding = (row = Infinity): Seen => (sim) => sim.player.climb && feet(sim) <= row * TILE
/** He holds the net in column `col`. */
const caught = (col: number): Seen => (sim) =>
  sim.player.climb && sim.player.x + PLAYER_W > col * TILE && sim.player.x < (col + 1) * TILE

const lift = CARGO[CARGO_INDEX.lift] as HungCargo
const box = CARGO[CARGO_INDEX.container] as HungCargo
const boxFar = (box.col + box.path.tiles) * TILE
const liftTop = (lift.row + lift.path.tiles) * TILE
const ridingBox: Seen = (sim) => sim.cargoRiding === CARGO_INDEX.container
const ridingLift: Seen = (sim) => sim.cargoRiding === CARGO_INDEX.lift
/** The container rests at its left end. */
const boxHome: Seen = ({ cargo: { cargo } }) => cargo[CARGO_INDEX.container].x === box.col * TILE && cargo[CARGO_INDEX.container].prevX === box.col * TILE
/** The container has come to its right end, next to the second net. */
const boxThere: Seen = ({ cargo: { cargo } }) => cargo[CARGO_INDEX.container].x === boxFar
/** The lift rests in the deck. */
const liftHome: Seen = ({ cargo: { cargo } }) => cargo[CARGO_INDEX.lift].y === lift.row * TILE && cargo[CARGO_INDEX.lift].prevY === lift.row * TILE
/** The lift stands at its top. */
const liftUp: Seen = ({ cargo: { cargo } }) => cargo[CARGO_INDEX.lift].y === liftTop
/** The Chaser-Bot is a jump away in front of him. Without the bot, he is where it would stand. */
const nearBot: Seen = (sim) => {
  const bot = sim.enemies.enemies.find((e) => e.kind === 'chaser-bot')
  return bot === undefined ? past(BOT.col - 4)(sim) : bot.x - sim.player.x < 56
}

/** The gull of the moment hovers at its place again. */
const gullBack: Seen = (sim) => {
  const gull = sim.enemies.enemies.find((e) => e.kind === 'hook-gull' && e.homeX === MOMENT.gullCol * TILE)
  return gull === undefined || (gull.x === gull.homeX && gull.y === gull.baseY && (gull.dive ?? 0) === 0)
}
/** He has taken this many Relic Coins. */
const coins = (n: number): Seen => (sim) => sim.relicCoins.collected === n

/** Walk to `x` and stand there. */
const walkTo = (x: number, dir: 'left' | 'right' = 'right'): RouteWaypoint => ({ dir, x, stop: true, end: 'stop' })
/** Climb the net he stands in front of until his feet are at `row`. */
const climbTo = (row: number): RouteWaypoint => ({ dir: 'none', up: true, end: 'when', when: holding(row) })
/** Go right until something is so. */
const until = (when: Seen, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', x: FAR, end: 'when', when, ...more })
/** Leap off a net, Up held all the way, and catch the net in column `col`. */
const leapTo = (dir: 'left' | 'right', col: number, holdF: number): RouteWaypoint =>
  ({ dir, jump: true, holdF, up: true, end: 'when', when: caught(col) })

/** Up the first net, and over the goods to the first flag. */
const TO_THE_STACK: readonly RouteWaypoint[] = [walkTo(mid(11) - 2), climbTo(STACK_ROW), until(onFloor(STACK_ROW)), walkTo(mid(16))]
/** Down, up the next net, and onto the container as it rests beside it. */
const ONTO_THE_BOX: readonly RouteWaypoint[] = [
  until(onFloor(DOCK_ROW)),
  walkTo(mid(24)),
  climbTo(STACK_ROW),
  until(ridingBox, { ready: boxHome }),
]
/** Off the container at its far end, up the second net. */
const OFF_THE_BOX: readonly RouteWaypoint[] = [
  { dir: 'none', end: 'when', when: boxThere },
  until(holding(), { up: true }),
  climbTo(GULL_DOCK_ROW),
  until(onFloor(GULL_DOCK_ROW)),
]

/** Where he jumps for the first gull. */
const HATCH_JUMP_X = mid(54) - 20
/** The first lure: a slow Echo to the right, then Up and right all the way, up the net and through the hatch. */
const THROUGH_THE_HATCH: readonly RouteWaypoint[] = [
  walkTo(HATCH_JUMP_X),
  { dir: 'right', jump: true, echo: true, end: 'standing' },
  until(onFloor(BOT_DECK_ROW), { up: true }),
]

/** Where he turns to send the Echo back: far enough past the bot that it is not on him before the jump. */
const BOT_JUMP_X = 85.2 * TILE
/** Over the bot. */
const OVER_THE_BOT: RouteWaypoint = { dir: 'right', jump: true, holdF: 30, end: 'grounded' }
/** The second lure: the Echo glides off to the left, and the bot runs after it. */
const BOT_LURE: RouteWaypoint = { dir: 'left', jump: true, echo: true, end: 'standing' }
/** Past the bot, the ghost sent back, and up the lift while the bot is away. He sets off as the lift comes home. */
const PAST_THE_BOT: readonly RouteWaypoint[] = [
  walkTo(mid(63)),
  until(nearBot, { ready: liftHome }),
  OVER_THE_BOT,
  walkTo(BOT_JUMP_X),
  BOT_LURE,
  walkTo((BOT.liftCol - 1) * TILE),
  until(ridingLift, { ready: liftHome }),
  walkTo(mid(BOT.liftCol + 2)),
  until(holding(), { ready: liftUp, up: true }),
  climbTo(NET_DECK_ROW),
  until(onFloor(NET_DECK_ROW)),
  // Over the flag, not through it: touching it would make him Super. It claims all the same.
  walkTo(mid(91) + 4),
  { dir: 'right', jump: true, holdF: 30, landX: mid(98), end: 'grounded' },
]

/** The zigzag: right, back left, and far right onto the quay. */
const FROM_NET_TO_NET: readonly RouteWaypoint[] = [
  until(holding(), { up: true }),
  climbTo(HOP.nets[0].top),
  leapTo('right', HOP.nets[1].col, 4),
  climbTo(HOP.nets[1].top),
  leapTo('left', HOP.nets[2].col, 30),
  climbTo(HOP.nets[2].top),
  { dir: 'right', jump: true, holdF: 30, landX: 116.4 * TILE, end: 'grounded' },
]

/** Where he jumps off the quay's plank. */
const MOMENT_JUMP_X = mid(MOMENT.quayEnd) + 4
/** The third lure, which he rides: a slow Echo out over the sea. */
const MOMENT_LAUNCH: readonly RouteWaypoint[] = [
  walkTo(MOMENT_JUMP_X),
  { dir: 'right', jump: true, echo: true, end: 'standing' },
]
/** Off the Echo and into the rigging: the gull has begun its dive, and is in the sea a moment before he holds the net. */
const MOMENT_LEAP: RouteWaypoint = { dir: 'right', ready: past(141), jump: true, holdF: 30, up: true, end: 'when', when: holding() }
/** Up the rigging, and over the deck to the goal. */
const TO_THE_GOAL: readonly RouteWaypoint[] = [
  climbTo(SHIP_ROW),
  until(onFloor(SHIP_ROW)),
  { dir: 'right', x: SHIP.goalCol * TILE, end: 'goal' },
]

/** The careful route: slow all the way, and small Pip to the end. */
export const LEVEL_2_3_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...ONTO_THE_BOX,
  ...OFF_THE_BOX,
  ...THROUGH_THE_HATCH,
  ...PAST_THE_BOT,
  ...FROM_NET_TO_NET,
  ...MOMENT_LAUNCH,
  MOMENT_LEAP,
  ...TO_THE_GOAL,
]

/** All three Relic Coins in one run: over the container, on the deck behind the hatch, and left of the rigging. */
export const LEVEL_2_3_COIN_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...ONTO_THE_BOX,
  // Under the first coin, up for it, and down on the container, which has gone on.
  { dir: 'right', ready: past(29.2), jump: true, holdF: 30, landX: 34 * TILE, end: 'cargo' },
  ...OFF_THE_BOX,
  ...THROUGH_THE_HATCH,
  // Back over the open hatch for the second, and over it again.
  walkTo(mid(HATCH.col + 1)),
  { dir: 'left', jump: true, holdF: 30, end: 'grounded' },
  walkTo(mid(53), 'left'),
  walkTo(mid(HATCH.col - 2)),
  { dir: 'right', jump: true, holdF: 30, end: 'grounded' },
  ...PAST_THE_BOT,
  ...FROM_NET_TO_NET,
  ...MOMENT_LAUNCH,
  MOMENT_LEAP,
  // A small hop out of the rigging for the third, and back into it.
  climbTo(22),
  { dir: 'left', jump: true, holdF: 4, up: true, end: 'when', when: coins(3) },
  until(holding(), { up: true }),
  ...TO_THE_GOAL,
]

/** The moment missed on purpose: he turns round on the Echo, the gull dives at it without him, and the next try lands. */
export const LEVEL_2_3_MISS_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...ONTO_THE_BOX,
  ...OFF_THE_BOX,
  ...THROUGH_THE_HATCH,
  ...PAST_THE_BOT,
  ...FROM_NET_TO_NET,
  ...MOMENT_LAUNCH,
  { dir: 'left', ready: past(137.5), jump: true, holdF: 40, end: 'grounded' },
  walkTo(mid(129), 'left'),
  { ...walkTo(MOMENT_JUMP_X), ready: gullBack },
  ...MOMENT_LAUNCH,
  MOMENT_LEAP,
  ...TO_THE_GOAL,
]

/** Holds the run key through every move of a route. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

/**
 * The expert's line: the run key held, except around the bot, where he has to stop and turn, and for the three
 * Echoes, which have to be slow. He jumps for the gulls out of the run.
 */
export const LEVEL_2_3_FAST_ROUTE: readonly RouteWaypoint[] = [
  ...sprinting([
    until(onFloor(STACK_ROW), { up: true }),
    // Off the stack into the next net, up it, and onto the container as it comes.
    until(ridingBox, { up: true }),
    // He does not wait for the far end: one leap to the second net.
    { dir: 'right', ready: past(28), jump: true, up: true, end: 'when', when: caught(37) },
    until(onFloor(GULL_DOCK_ROW), { up: true }),
    until(past(50)),
  ]),
  { dir: 'right', x: HATCH_JUMP_X, jump: true, echo: true, end: 'standing' },
  ...sprinting([until(onFloor(BOT_DECK_ROW), { up: true }), until(past(68))]),
  until(nearBot),
  OVER_THE_BOT,
  walkTo(BOT_JUMP_X),
  BOT_LURE,
  until(ridingLift),
  walkTo(mid(BOT.liftCol + 2)),
  ...sprinting([
    until(onFloor(NET_DECK_ROW), { ready: liftUp, up: true }),
    { dir: 'right', x: mid(91), jump: true, holdF: 30, end: 'grounded' },
    until(holding(), { up: true }),
    climbTo(HOP.nets[0].top),
    leapTo('right', HOP.nets[1].col, 6),
    climbTo(HOP.nets[1].top + 1),
    leapTo('left', HOP.nets[2].col, 30),
    climbTo(HOP.nets[2].top + 2),
    { dir: 'right', jump: true, holdF: 30, landX: 116.4 * TILE, end: 'grounded' },
    until(past(129)),
  ]),
  { dir: 'right', x: MOMENT_JUMP_X, jump: true, echo: true, end: 'standing' },
  { ...MOMENT_LEAP, ready: past(138.5), sprint: true },
  ...sprinting([until(onFloor(SHIP_ROW), { up: true }), { dir: 'right', x: SHIP.goalCol * TILE, end: 'goal' }]),
]

/** The fast route's measured clear, in frames. */
export const LEVEL_2_3_FAST_FRAMES = 2112

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_2_3_PROFILE: LevelToolkitProfile = {
  id: '2-3',
  rows: LEVEL_2_3_ROWS,
  // The level's first Echo is the lure at the hatch.
  echoAtX: HATCH_JUMP_X,
  sectionBounds: LEVEL_2_3_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel23RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_2_3_ROUTE)
}

/** Play 2-3 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel23Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_3_ROUTE, { rows: LEVEL_2_3_ROWS, rules: LEVEL_2_3_PROFILE.rules, ...options })
}

/** Play 2-3 along the expert's line. */
export function runLevel23FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_3_FAST_ROUTE, { rows: LEVEL_2_3_ROWS, rules: LEVEL_2_3_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level23RouteInputs(rows: readonly string[] = LEVEL_2_3_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_3_ROUTE, rows, LEVEL_2_3_PROFILE.rules)
}
