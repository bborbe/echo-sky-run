/**
 * Where each level's autopilot places its Echo — the plan a live preview hands its driver.
 *
 * It mirrors the level's own toolkit profile: a level with one Echo beat names one X, a climb that
 * needs a placement on each arc names the ordered list. The registry lives here rather than on
 * `LevelMeta` so the catalogue stays a pure description of the level's content, and a level that
 * gains a beat adds one line here instead of a field on every entry.
 *
 * A level with no entry runs its preview with the Echo unplaced, which is correct for every level
 * whose toolkit profile also declares `echoAtX: null`.
 */

import type { EchoPlan } from '../autopilot-driver.ts'
import { LEVEL_1_3_ECHO_PLACEMENTS } from './level1-3.level.ts'
import { LEVEL_1_S_ECHO_PLACEMENTS } from './level1-S.level.ts'
import { LEVEL_4_1_ECHO_PLACEMENTS } from './level4-1.level.ts'

/** The Echo plan the live preview runs for `levelId`. Unknown levels place no Echo. */
export function autopilotPlanFor(levelId: string): EchoPlan {
  switch (levelId) {
    // 1-1 turns round and rides the mill; its preview runs the level's own scripted route.
    case '1-1':
      return null
    // The climb places one Echo per arc; the driver holds sprint, so the sprint list is the route.
    case '1-3':
      return LEVEL_1_3_ECHO_PLACEMENTS.sprint
    // The vault places one Echo per gap; the driver holds sprint, so the sprint list is the route.
    case '1-S':
      return LEVEL_1_S_ECHO_PLACEMENTS.sprint
    case '4-1':
      return LEVEL_4_1_ECHO_PLACEMENTS.sprint
    default:
      return null
  }
}
