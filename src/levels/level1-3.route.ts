/**
 * Level 1-3's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-3 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2224 f — `level1-3.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (2224 × 1.889 = 4201 f). The route is a *route*, not "hold the
 * sprint key": it sprints the base and the wind lesson, where nothing asks for care, and climbs the
 * rest at `RUN_MAX`, so it meets the three Echo beats at a runner's speed. That plan clears in 2067 f,
 * 50.8 % below the designer-equivalent — 0.8 points past the band's upper edge (the deviation the
 * fast-route test documents: every route waits for a windmill tread, so clear times move in steps of
 * a tread and none lands inside the band).
 *
 * Measured for context, not as the target: a bot that holds sprint from the first frame clears in
 * 1816 f (56.8 % below). The held-sprint clear sits below the band's lower edge; the band is the
 * route's design target, not a claim about the engine's fastest possible clear.
 */

import type { AutopilotDecision, AutopilotRun } from '../toolkit/autopilot.ts'
import { autopilotDecision, runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import type { SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_3_ECHO_PLACEMENTS, LEVEL_1_3_ECHO_X, LEVEL_ROWS } from './level1-3.level.ts'

/**
 * The tile the route stops sprinting at, inside the wind lesson. Measured by a sweep of windows ending
 * at tiles 8-236 in steps of four, with the running placements: windows ending at 8-24 clear in
 * 2224-2233 f — no faster than not sprinting, since they reach the windmill for the same tread —
 * windows ending at 28-56 clear in 2067-2071 f, and windows ending at 60-100 reach the first lift
 * still sprinting with the running placements and fail. 40 is the middle of the 28-56 plateau.
 */
export const LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE = 40

/** The route's sprint plan: sprint the low terraces, climb the rest at `RUN_MAX`. */
export function level13FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/** The toolkit profile the route and its test run. */
export const LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_ROWS,
  // The main path needs three Echoes — the first lift, the bridge, the summit rise — placed per
  // speed.
  echoAtX: LEVEL_1_3_ECHO_X,
  echoPlacements: LEVEL_1_3_ECHO_PLACEMENTS,
}

/**
 * The autopilot's decision for a hand-rolled loop, walking the level's Echo placements in order
 * exactly as `runAutopilot` does: each placement is offered until it is used, then the next.
 */
export function level13EchoCursor(placements: readonly number[]) {
  let index = 0
  let used = false
  return {
    decide(sim: SimState): AutopilotDecision {
      const next = index < placements.length ? placements[index] : null
      const decision = autopilotDecision(sim, next, used)
      if (decision.echoReason === 'spot' && next !== null) {
        index += 1
        used = index >= placements.length
      } else {
        used = decision.echoUsed
      }
      return decision
    },
  }
}

/**
 * Play 1-3 along the fast route through the real `stepSim`, exactly as the autopilot plays it. The
 * route sprints the base and the wind lesson and runs the rest at `RUN_MAX`.
 */
export function runLevel13FastRoute(): AutopilotRun {
  // The plan stops sprinting at the end of the opening basin, so every Echo beat is met at a
  // runner's speed and takes the running placements.
  return runAutopilot(LEVEL_1_3_PROFILE, { sprint: false, sprintPlan: level13FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const LEVEL_1_3_FAST_FRAMES = 2067
