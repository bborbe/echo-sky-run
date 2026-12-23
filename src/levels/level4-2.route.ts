/**
 * Level 4-2's scripted routes. In The Spillway he leaves Echoes in moving water, jumps back off them and waits for an
 * eel and a fan, so the general rightward autopilot cannot play it: the level has its own waypoint plans, driven by
 * `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_4_2_ROUTE` is the careful one: it never presses the run key and stops before every hard spot. It is the clear
 * the medals, the preview and the tools read. `LEVEL_4_2_FAST_ROUTE` is the expert's line: the run key held, and into
 * the water at the first moment that leads through. `LEVEL_4_2_COIN_ROUTE` takes all three Relic Coins in one run.
 * Every wait looks at the thing it waits for: the crab, the eel, the fan's air.
 *
 * Re-derive the waypoints after a change to the physics, a force, an enemy or the layout.
 */

import { EEL_CALM_F, EEL_PERIOD_F, FAN_PERIOD_F } from '../game/forces.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import {
  BRINK, DECK, EEL_1, EEL_2, FIRST, FLAG, GATES, GOAL_COL, GROUND, LAST, LEVEL_4_2_ROWS, LEVEL_4_2_SECTION_BOUNDS, LEVEL_META,
  POOL, STREAM,
} from './level4-2.level.ts'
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

/** Past everything: a direction is held until the move is over. */
const FAR = LEVEL_4_2_ROWS[0].length * TILE
const feet = ({ player: p }: SimState): number => p.y + p.h
/** He stands on the level's own floor whose top is `row`. */
const onFloor = (row: number): Seen => (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === row * TILE
const past = (col: number): Seen => (sim) => sim.player.x >= col * TILE
const both = (...all: readonly Seen[]): Seen => (sim) => all.every((seen) => seen(sim))
/** He floats: his feet are at the surface, or as good as. */
const wet = (surface: number): Seen => (sim) => feet(sim) >= (surface - 0.03) * TILE
/** The left end of the Echo he left last. */
const echoLeft = (sim: SimState): number => sim.field.echoes.at(-1)?.x ?? -Infinity
const coins = (n: number): Seen => (sim) => sim.relicCoins.collected >= n

/** All eels of the level run on one clock: calm, announcement, shock. */
const eelPhase = (sim: SimState): number => sim.frames % EEL_PERIOD_F
/** The eel has just gone dark: the whole calm lies ahead. */
const eelRests: Seen = (sim) => eelPhase(sim) < 20
/** The last eel lights up, or shocks, or has just gone dark: an Echo left now drifts in when the shock is over, and is past it before the next. */
const lastEelTires: Seen = (sim) => eelPhase(sim) >= EEL_CALM_F + 15 || eelRests(sim)
/** Dark, with time to swim through; or as good as dark when he gets there. */
const eelLetsHimIn: Seen = (sim) => eelPhase(sim) < 95 || eelPhase(sim) >= EEL_PERIOD_F - 15
/** The last lamps before the fan turns his way: with the run and the jump he is on his Echo as it does. */
const fanTurns: Seen = (sim) => sim.frames % FAN_PERIOD_F >= 180 && sim.frames % FAN_PERIOD_F < 225
/** It has blown his way as long as it does. */
const fanRests: Seen = (sim) => sim.frames % FAN_PERIOD_F >= 88 && sim.frames % FAN_PERIOD_F < 110
/** The crab is at the near end of its pen, or on its way there: one jump goes in over it, and the way out is free. */
const crabNear: Seen = (sim) => {
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab' && !e.dead)
  return crab === undefined || crab.x < (crab.vx < 0 ? 50 : 47.4) * TILE
}

/** Walk to the column and stand there. */
const walkTo = (col: number, dir: 'left' | 'right' = 'right'): RouteWaypoint => ({ dir, x: col * TILE, stop: true, end: 'stop' })
/** Hold a direction until something is so. */
const until = (when: Seen, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', x: FAR, end: 'when', when, ...more })
const leftUntil = (when: Seen): RouteWaypoint => ({ dir: 'left', x: 0, end: 'when', when })
/** Let go until something is so. */
const waitFor = (when: Seen): RouteWaypoint => ({ dir: 'none', end: 'when', when })
/** Where he floats, press the Echo key: the Echo comes up under him, and he stands on it. */
const LEAVE_ECHO: RouteWaypoint = { dir: 'none', echoHold: true, end: 'when', when: (sim) => sim.player.grounded && sim.player.onPlatform }
/** Into the water up to a column, and an Echo there. One left over the water would hang in the air. */
const echoAt = (col: number, surface: number, more: Partial<RouteWaypoint> = {}): readonly RouteWaypoint[] => [until(past(col), more), waitFor(wet(surface)), LEAVE_ECHO]
const hop = (dir: 'left' | 'right', holdF: number, landCol?: number): RouteWaypoint =>
  ({ dir, jump: true, holdF, end: 'grounded', ...(landCol === undefined ? {} : { landX: landCol * TILE }) })

/** Step 1: down the shaft, in under the wall, and up with the water. */
const DIVE: readonly RouteWaypoint[] = [until(past(17))]
const UP_WITH_THE_WATER: readonly RouteWaypoint[] = [waitFor((sim) => feet(sim) <= (GROUND + 0.1) * TILE), until(both(onFloor(GROUND), past(20)))]
/** Step 2: an Echo in the stream, out from under the roof on it, and onto the wall. */
const OUT_OF_THE_STREAM: readonly RouteWaypoint[] = [...echoAt(FIRST.from + 2, GROUND), waitFor(past(FIRST.end - 4)), hop('right', 30)]
/** Step 3: onto the crab or over it, and over the second post. He brakes behind it, or he comes down on step 4's ledge. */
const OVER_THE_CRAB: readonly RouteWaypoint[] = [
  walkTo(43.8),
  { ...hop('right', 30), ready: crabNear },
  { ...hop('right', 20, 57.6), x: 54 * TILE },
]
/** Step 4: the Echo into the pool, up onto the ledge, from there onto the walk, and through the gate. */
const ROUND_THE_POOL: readonly RouteWaypoint[] = [
  ...echoAt(POOL.from + 0.8, DECK),
  hop('left', 30, 63),
  hop('right', 30),
  // He may have come down before the step in the walk.
  { ...hop('right', 12), x: POOL.walk * TILE, unlessPast: (POOL.walk + 0.5) * TILE },
  until(past(GATES[0] + 1)),
]
/** Step 5: from an Echo onto the grating, over the first eel and down behind it. */
const OVER_THE_EEL: readonly RouteWaypoint[] = [
  ...echoAt(EEL_1.from + 3, STREAM),
  waitFor(past(EEL_1.walk - 2.5)),
  hop('right', 30),
  until(both(onFloor(STREAM), past(EEL_1.end + 2))),
]
/** Then through the second one's water. */
const throughTheEel = (ready: Seen): readonly RouteWaypoint[] => [walkTo(EEL_2.from - 1.5), until(both(onFloor(STREAM), past(EEL_2.end)), { ready })]
/** Step 6: off the bank, the Echo in the air at the top of the jump, over the pit on it, and up onto the ledge. */
const OVER_THE_PIT: readonly RouteWaypoint[] = [
  walkTo(BRINK.from - 4.5),
  { dir: 'right', x: (BRINK.from - 1.1) * TILE, ready: fanTurns, jump: true, echo: true, end: 'standing' },
  waitFor((sim) => sim.player.grounded && sim.player.onPlatform),
  { dir: 'right', x: FAR, end: 'when', when: (sim) => sim.player.x >= echoLeft(sim) + 16 },
  waitFor((sim) => echoLeft(sim) + 32 >= (BRINK.far - 2.5) * TILE || fanRests(sim)),
  { dir: 'right', jump: true, holdF: 30, end: 'grounded' },
]
/** Step 7: the Echo in as the eel goes dark, off it onto the walk, along above it and through the gate. */
const lastEcho = (ready: Seen): readonly RouteWaypoint[] => [walkTo(LAST.from - 1.5), ...echoAt(LAST.walk - 3, STREAM, { ready })]
const ALONG_THE_LAST_STREAM: readonly RouteWaypoint[] = [
  hop('right', 30, LAST.walk + 0.6),
  { dir: 'right', x: (LAST.end - 5) * TILE, jump: true, holdF: 12, end: 'grounded' },
  { dir: 'right', x: GOAL_COL * TILE, end: 'goal' },
]

/** The careful route: never the run key, and a stop before every hard spot. */
export const LEVEL_4_2_ROUTE: readonly RouteWaypoint[] = [
  ...DIVE,
  ...UP_WITH_THE_WATER,
  ...OUT_OF_THE_STREAM,
  ...OVER_THE_CRAB,
  ...ROUND_THE_POOL,
  ...OVER_THE_EEL,
  ...throughTheEel(eelRests),
  ...OVER_THE_PIT,
  ...lastEcho(eelRests),
  ...ALONG_THE_LAST_STREAM,
]

/** All three Relic Coins in one run: in the niche of the well, on the first roof, and beside the last switch. */
export const LEVEL_4_2_COIN_ROUTE: readonly RouteWaypoint[] = [
  ...DIVE,
  leftUntil(coins(1)),
  until(past(17)),
  ...UP_WITH_THE_WATER,
  ...OUT_OF_THE_STREAM,
  // Back over the opening onto the roof's end, to the coin, and out of the stream once more.
  walkTo(FLAG.crab + 0.5),
  { dir: 'left', x: (FIRST.end - 0.4) * TILE, jump: true, end: 'grounded', landX: 33 * TILE },
  leftUntil(coins(2)),
  until(past(36.2)),
  ...echoAt(FIRST.end - 4, GROUND),
  hop('right', 30),
  ...OVER_THE_CRAB,
  ...ROUND_THE_POOL,
  ...OVER_THE_EEL,
  ...throughTheEel(eelRests),
  ...OVER_THE_PIT,
  // In on the Echo, under the walk and past the eel, up to the coin; then into the corner the eel does not reach, and
  // back through its water in the next calm.
  ...lastEcho(eelRests),
  waitFor(coins(3)),
  until((sim) => feet(sim) >= STREAM * TILE && sim.player.x > (LAST.end - 0.8) * TILE),
  { dir: 'left', x: 0, ready: eelRests, end: 'when', when: both(onFloor(STREAM), (sim) => sim.player.x < LAST.from * TILE) },
  ...lastEcho(eelRests),
  ...ALONG_THE_LAST_STREAM,
]

/** Holds the run key through every move of a route. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

/** The expert's line: the run key held, and the last Echo in the water while the shock is still on. */
export const LEVEL_4_2_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  ...DIVE,
  ...UP_WITH_THE_WATER,
  ...OUT_OF_THE_STREAM,
  ...OVER_THE_CRAB,
  ...ROUND_THE_POOL,
  ...OVER_THE_EEL,
  ...throughTheEel(eelLetsHimIn),
  ...OVER_THE_PIT,
  ...lastEcho(lastEelTires),
  ...ALONG_THE_LAST_STREAM,
])

/** The fast route's measured clear, in frames. */
export const LEVEL_4_2_FAST_FRAMES = 1856

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_4_2_PROFILE: LevelToolkitProfile = {
  id: '4-2',
  rows: LEVEL_4_2_ROWS,
  // The level's first Echo is the one in the first stream.
  echoAtX: (FIRST.from + 2) * TILE,
  sectionBounds: LEVEL_4_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel42RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_4_2_ROUTE)
}

/** Play 4-2 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel42Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_2_ROUTE, { rows: LEVEL_4_2_ROWS, rules: LEVEL_4_2_PROFILE.rules, ...options })
}

/** Play 4-2 along the expert's line. */
export function runLevel42FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_2_FAST_ROUTE, { rows: LEVEL_4_2_ROWS, rules: LEVEL_4_2_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level42RouteInputs(rows: readonly string[] = LEVEL_4_2_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_4_2_ROUTE, rows, LEVEL_4_2_PROFILE.rules)
}
