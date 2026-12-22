/**
 * Level 1-3's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-3 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2218 f — `old-level1-3.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (2218 × 1.889 = 4190 f). The route is a *route*, not "hold the
 * sprint key": it sprints the climb up to the summit — the lift, the bridge and the mill — and walks
 * the summit and the run-out at `RUN_MAX`. That plan clears in 2125 f, 49.3 % below the
 * designer-equivalent — inside the band.
 *
 * Measured for context, not as the target: a bot that holds sprint from the first frame clears in
 * 2023 f (51.7 % below). The held-sprint clear sits below the band's lower edge; the band is the
 * route's design target, not a claim about the engine's fastest possible clear.
 */

import type { AutopilotDecision, AutopilotRun } from '../../toolkit/autopilot.ts'
import { autopilotDecision, runAutopilot } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import type { SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { OLD_LEVEL_1_3_ECHO_PLACEMENTS, OLD_LEVEL_1_3_ECHO_X, OLD_LEVEL_1_3_SECTION_BOUNDS, OLD_LEVEL_1_3_ROWS } from './old-level1-3.ts'

/**
 * The tile the route stops sprinting at, on the summit. Measured by a sweep of windows ending at tiles
 * 8-236 in steps of four, with the running placements: windows ending at 168-196 all clear inside the
 * band (2096-2157 f); shorter ones either reach the windmill for an earlier tread and clear faster
 * than the band (1852-2077 f) or reach the first lift sprinting and fail (60-100), and a window
 * ending at 24 is a lone in-band point between two out-of-band neighbours. 180 is the middle of the
 * 168-196 plateau.
 */
export const OLD_LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE = 180

/** The route's sprint plan: sprint the climb up to the summit, walk the rest at `RUN_MAX`. */
export function oldLevel13FastRouteSprintAt(x: number): boolean {
  return x < OLD_LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/** The toolkit profile the route and its test run. */
export const OLD_LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3-old-sample',
  rows: OLD_LEVEL_1_3_ROWS,
  // The main path needs three Echoes — the first lift, the bridge, the mill — placed per
  // speed.
  echoAtX: OLD_LEVEL_1_3_ECHO_X,
  echoPlacements: OLD_LEVEL_1_3_ECHO_PLACEMENTS,
  sectionBounds: OLD_LEVEL_1_3_SECTION_BOUNDS,
  rules: {},
}

/**
 * The autopilot's decision for a hand-rolled loop, walking the level's Echo placements in order
 * exactly as `runAutopilot` does: each placement is offered until it is used, then the next.
 */
export function oldLevel13EchoCursor(placements: readonly number[]) {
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
 * route sprints the climb up to the summit and runs the rest at `RUN_MAX`.
 */
export function runOldLevel13FastRoute(): AutopilotRun {
  // The running placements serve this plan: the lift and bridge windows overlap at both speeds,
  // and the mill's Echo is placed at the dismount's apex, not by x.
  return runAutopilot(OLD_LEVEL_1_3_PROFILE, { sprint: false, sprintPlan: oldLevel13FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const OLD_LEVEL_1_3_FAST_FRAMES = 2125
