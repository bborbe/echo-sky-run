/**
 * Level 4-1's scripted routes. Updraft turns round twice, and its way hangs on the wind and on the fan's clock, so the
 * general rightward autopilot cannot play it: the level has its own waypoint plans, driven by `scripted-route.ts`
 * wherever it needs an automatic clear.
 *
 * `LEVEL_4_1_ROUTE` is the careful one: it never presses the run key, takes the first ride, stops before every hard
 * spot, rides every Echo to where a step takes him off it, and lets the Gust-Wing go by. It is the clear the medals,
 * the preview and the tools read. `LEVEL_4_1_FAST_ROUTE` is the expert's line: the run key held, the first ride left
 * out, and off each rising Echo with a jump. `LEVEL_4_1_COIN_ROUTE` takes all three Relic Coins in one run.
 * Every wait looks at the thing it waits for: the fan's air, the goomba, the wing.
 *
 * Re-derive the waypoints after a change to the physics, a force, an enemy or the layout.
 */

import { FAN_BLOW_F, FAN_PERIOD_F, FAN_STILL_F } from '../game/forces.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import {
  FAN_GROUND, GOAL_COL, GROUND, HALL_AIR, HALL_BANK, HANG, LEFT_LEDGE, LEVEL_4_1_ROWS, LEVEL_4_1_SECTION_BOUNDS, LEVEL_META, LOOP,
  RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL,
} from './level4-1.level.ts'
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
const FAR = LEVEL_4_1_ROWS[0].length * TILE
const feet = ({ player: p }: SimState): number => p.y + p.h
/** He stands on the level's own floor whose top is `row`. */
const onFloor = (row: number): Seen => (sim) => sim.player.grounded && !sim.player.onPlatform && feet(sim) === row * TILE
/** The Echo has carried him up to `row`. */
const upTo = (row: number): Seen => (sim) => feet(sim) <= row * TILE
/** The left end of the Echo he left last. */
const echoLeft = (sim: SimState): number => sim.field.echoes.at(-1)?.x ?? Infinity

/** The fan's cycle: `FAN_BLOW_F` away from him, still, `FAN_BLOW_F` towards him, still. */
const fanPhase = (sim: SimState): number => sim.frames % FAN_PERIOD_F
const TURNS_BACK_F = FAN_BLOW_F + FAN_STILL_F
/** The air that blew towards him has just stopped: an Echo left now is up as it turns. */
const fanStops: Seen = (sim) => fanPhase(sim) >= TURNS_BACK_F + FAN_BLOW_F + 4 && fanPhase(sim) < TURNS_BACK_F + FAN_BLOW_F + 14
/** The air has blown away from him for a moment. */
const fanBlows: Seen = (sim) => fanPhase(sim) >= 26 && fanPhase(sim) < 36
/** The air that brings him back has stopped. */
const fanDone: Seen = (sim) => fanPhase(sim) >= TURNS_BACK_F + FAN_BLOW_F

const foe = (sim: SimState, kind: string): { readonly x: number; readonly vx: number } | undefined => sim.enemies.enemies.find((e) => e.kind === kind && !e.dead)

/** Walk to the column and stand there. */
const walkTo = (col: number, dir: 'left' | 'right' = 'right'): RouteWaypoint => ({ dir, x: col * TILE, stop: true, end: 'stop' })
/** Hold a direction until something is so. */
const until = (when: Seen, more: Partial<RouteWaypoint> = {}): RouteWaypoint => ({ dir: 'right', x: FAR, end: 'when', when, ...more })
const leftUntil = (when: Seen): RouteWaypoint => ({ dir: 'left', x: 0, end: 'when', when })
/** Straight up, and an Echo at the top of the jump, which he stands on. */
const LEAVE_ECHO: RouteWaypoint = { dir: 'none', jump: true, echo: true, end: 'standing' }
/** Stand on the Echo until it has carried him up to `row`. */
const rideTo = (row: number): RouteWaypoint => ({ dir: 'none', end: 'when', when: upTo(row) })

/** The goomba is at the near end of its pen, or on its way there: one jump goes in over it, and the way out is free. */
const goombaNear: Seen = (sim) => {
  const goomba = foe(sim, 'gear-goomba')
  return goomba === undefined || goomba.x < (goomba.vx < 0 ? 33.6 : 31.2) * TILE
}
/** The Gust-Wing is over the block and flies on, or far behind it: the block is free. */
const wingGone: Seen = (sim) => {
  const wing = foe(sim, 'gust-wing')
  return wing === undefined || wing.x > (wing.vx > 0 ? 139 : 143.6) * TILE
}

/** Step 1: the first ride, off to the right onto the slab, and down at its end. */
const FIRST_RIDE: readonly RouteWaypoint[] = [walkTo(11.5), LEAVE_ECHO, rideTo(GROUND - 5.5), until(onFloor(GROUND - 5)), until(onFloor(GROUND))]
/** Over the stairs. */
const OVER_THE_STAIRS: RouteWaypoint = { dir: 'right', x: 20.05 * TILE, jump: true, holdF: 20, landX: 26 * TILE, end: 'grounded' }
/** Step 2: into the goomba's pen, over it and out. */
const PAST_THE_GOOMBA: readonly RouteWaypoint[] = [
  walkTo(27.8),
  { dir: 'right', ready: goombaNear, jump: true, holdF: 30, end: 'grounded' },
  { dir: 'right', x: 38.4 * TILE, jump: true, holdF: 14, end: 'grounded' },
]
/** Step 3: up beside the ledge, off to the left, and up again over it. */
const UP_TO_THE_LEDGE: readonly RouteWaypoint[] = [walkTo(49), LEAVE_ECHO, rideTo(LEFT_LEDGE - 0.5), leftUntil(onFloor(LEFT_LEDGE))]
const UP_FROM_THE_LEDGE: readonly RouteWaypoint[] = [walkTo(45.6, 'left'), LEAVE_ECHO]
/** Off to the right, onto the tower, and down its steps to the lip. */
const OFF_THE_TOWER: readonly RouteWaypoint[] = [until(onFloor(RIGHT_LEDGE)), until((sim) => onFloor(HANG.lip.row)(sim) && sim.player.x >= HANG.lip.col * TILE - 4 * TILE)]
/** Step 3b: off the lip, and the Echo late: he is on his way down and at the wind. */
const INTO_THE_WIND: readonly RouteWaypoint[] = [
  { dir: 'right', x: (HANG.lip.col + 0.4) * TILE, jump: true, end: 'when', when: (sim) => sim.player.vy > 0 && sim.player.x >= (HANG.wind.fromCol - 0.6) * TILE },
  { dir: 'none', echoHold: true, end: 'when', when: (sim) => sim.field.airCharges === 0 },
]
/** Off it onto the bank, and down behind it to the hall. */
const OFF_THE_WIND: readonly RouteWaypoint[] = [until(onFloor(HANG.bank.row)), until(onFloor(GROUND))]
/** Step 4: up as the air stops, and stand while the fan takes him across; then lean on the far wall until its top. */
const ACROSS_THE_HALL: readonly RouteWaypoint[] = [walkTo(98.6), { ...LEAVE_ECHO, ready: fanStops }, rideTo(HALL_AIR - 1)]
const ONTO_THE_BANK: readonly RouteWaypoint[] = [until(onFloor(HALL_BANK)), until(onFloor(FAN_GROUND))]
/** Step 5: out over the pit, up, and stand until the fan brings him back over the ledge. */
const OUT_AND_BACK: readonly RouteWaypoint[] = [
  walkTo(118.6),
  { dir: 'right', ready: fanBlows, jump: true, echo: true, end: 'standing' },
  { dir: 'none', end: 'when', when: (sim) => feet(sim) <= (LOOP.ledge + 0.5) * TILE && (echoLeft(sim) < (LOOP.edge + 2.2) * TILE || (fanDone(sim) && echoLeft(sim) < (LOOP.edge + 4) * TILE)) },
  { dir: 'left', x: 0, end: 'when', when: (sim) => sim.player.x <= echoLeft(sim) - 4 || onFloor(LOOP.ledge)(sim) },
  { dir: 'left', jump: true, holdF: 12, landX: (LOOP.edge - 2) * TILE, end: 'grounded' },
]
/** From the ledge onto the block at its end, and onto the roof. */
const OUT_ON_THE_ROOF: readonly RouteWaypoint[] = [
  walkTo(116, 'left'),
  { dir: 'left', jump: true, holdF: 30, landX: 113.8 * TILE, end: 'grounded' },
  { dir: 'right', jump: true, holdF: 30, end: 'grounded' },
]
/** Step 6: over the block behind the wing's back, and down to the last flag. */
const PAST_THE_WING: readonly RouteWaypoint[] = [
  walkTo(135),
  { dir: 'right', ready: wingGone, jump: true, holdF: 20, end: 'grounded' },
  until(onFloor(SHAFT_FOOT)),
]
/** Step 7: the Echo below the opening, and all the way up. */
const UP_THE_SHAFT: readonly RouteWaypoint[] = [walkTo(157.6), LEAVE_ECHO]
const TO_THE_GOAL: readonly RouteWaypoint[] = [rideTo(SHAFT_TOP - 0.5), until(onFloor(SHAFT_TOP)), { dir: 'right', x: GOAL_COL * TILE, end: 'goal' }]

/** The careful route: never the run key, and every ride to its end. */
export const LEVEL_4_1_ROUTE: readonly RouteWaypoint[] = [
  ...FIRST_RIDE,
  OVER_THE_STAIRS,
  ...PAST_THE_GOOMBA,
  ...UP_TO_THE_LEDGE,
  ...UP_FROM_THE_LEDGE,
  rideTo(RIGHT_LEDGE - 0.5),
  ...OFF_THE_TOWER,
  ...INTO_THE_WIND,
  rideTo(HANG.bank.row - 0.5),
  ...OFF_THE_WIND,
  ...ACROSS_THE_HALL,
  ...ONTO_THE_BANK,
  ...OUT_AND_BACK,
  ...OUT_ON_THE_ROOF,
  ...PAST_THE_WING,
  ...UP_THE_SHAFT,
  ...TO_THE_GOAL,
]

/** All three Relic Coins in one run: on the slab, over the end of the tower's wind, and in the window of the shaft. */
export const LEVEL_4_1_COIN_ROUTE: readonly RouteWaypoint[] = [
  ...FIRST_RIDE,
  OVER_THE_STAIRS,
  ...PAST_THE_GOOMBA,
  ...UP_TO_THE_LEDGE,
  ...UP_FROM_THE_LEDGE,
  // On to the end of the wind, a hop to the coin, and down on the Echo again.
  rideTo(RIGHT_LEDGE - 1.6),
  { dir: 'left', jump: true, holdF: 30, landX: 44.8 * TILE, end: 'platform' },
  ...OFF_THE_TOWER,
  ...INTO_THE_WIND,
  rideTo(HANG.bank.row - 0.5),
  ...OFF_THE_WIND,
  ...ACROSS_THE_HALL,
  ...ONTO_THE_BANK,
  ...OUT_AND_BACK,
  ...OUT_ON_THE_ROOF,
  ...PAST_THE_WING,
  ...UP_THE_SHAFT,
  // Into the window as it goes by, to its back, and down again for the last ride.
  rideTo(WINDOW_SILL + 0.5),
  leftUntil(onFloor(WINDOW_SILL)),
  walkTo(153.6, 'left'),
  until(onFloor(SHAFT_FOOT)),
  ...UP_THE_SHAFT,
  ...TO_THE_GOAL,
]

/** Holds the run key through every move of a route. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

/**
 * The expert's line: the run key held, under the slab instead of over it, and off the Echoes in the tower, the hall
 * and the shaft with a jump as soon as it reaches the ledge.
 */
export const LEVEL_4_1_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  OVER_THE_STAIRS,
  ...PAST_THE_GOOMBA,
  walkTo(49),
  LEAVE_ECHO,
  rideTo(LEFT_LEDGE + 1.5),
  { dir: 'left', jump: true, holdF: 20, landX: 45.6 * TILE, end: 'grounded' },
  ...UP_FROM_THE_LEDGE,
  rideTo(RIGHT_LEDGE + 1.5),
  { dir: 'right', jump: true, holdF: 20, end: 'grounded' },
  until((sim) => onFloor(HANG.lip.row)(sim) && sim.player.x >= HANG.lip.col * TILE - 4 * TILE),
  ...INTO_THE_WIND,
  rideTo(HANG.bank.row + 2),
  { dir: 'right', jump: true, holdF: 30, end: 'grounded' },
  until(onFloor(GROUND)),
  ...ACROSS_THE_HALL,
  until((sim) => feet(sim) <= (HALL_BANK + 2) * TILE),
  { dir: 'right', jump: true, holdF: 30, landX: 106 * TILE, end: 'grounded' },
  until(onFloor(FAN_GROUND)),
  ...OUT_AND_BACK,
  ...OUT_ON_THE_ROOF,
  ...PAST_THE_WING,
  ...UP_THE_SHAFT,
  rideTo(SHAFT_TOP + 1.5),
  { dir: 'right', jump: true, holdF: 20, end: 'grounded' },
  { dir: 'right', x: GOAL_COL * TILE, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_4_1_FAST_FRAMES = 2603

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_4_1_PROFILE: LevelToolkitProfile = {
  id: '4-1',
  rows: LEVEL_4_1_ROWS,
  // The level's first Echo is the one of the first ride.
  echoAtX: 11.5 * TILE,
  sectionBounds: LEVEL_4_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel41RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_4_1_ROUTE)
}

/** Play 4-1 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel41Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_1_ROUTE, { rows: LEVEL_4_1_ROWS, rules: LEVEL_4_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 4-1 along the expert's line. */
export function runLevel41FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_4_1_FAST_ROUTE, { rows: LEVEL_4_1_ROWS, rules: LEVEL_4_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level41RouteInputs(rows: readonly string[] = LEVEL_4_1_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_4_1_ROUTE, rows, LEVEL_4_1_PROFILE.rules)
}
