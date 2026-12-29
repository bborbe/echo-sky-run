/**
 * What the level rater (`src/toolkit/rate.ts`) reads for each level — one adapter row per level, so the
 * scorer stays generic while every level keeps exporting its own names.
 *
 * A field left out is a measurement the level does not have yet; the scorer turns it into `n/r` with
 * the reason, never a guessed score ([[Platformer Level Rating Guide]] § Scoring Rules). Adding a field
 * here — a golden replay, a segment table, a fast route — is how a level gains a rated criterion.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile, ScriptedDriver } from '../toolkit/level.ts'
import type { SprintMode } from '../toolkit/jitter.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { GroundRun, LabelledSegment } from '../toolkit/variety.ts'
import type { SimInput } from '../game/sim.ts'
import { decodeInputs } from './replay-format.ts'
import { enemyFreeRows } from './record.ts'
import type { LevelRole } from './catalogue.ts'

import { LEVEL_META as META_1_1 } from './level1-1.level.ts'
import { createLevel11RouteDriver, LEVEL_1_1_PROFILE, runLevel11FastRoute, runLevel11Route } from './level1-1.route.ts'
import { LEVEL_1_1_MEDAL_TIMES } from './level1-1.times.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { LEVEL_1_1_SPEC } from './level1-1.spec.ts'

import { LEVEL_META as META_1_2 } from './level1-2.level.ts'
import { createLevel12RouteDriver, LEVEL_1_2_PROFILE, runLevel12FastRoute, runLevel12Route } from './level1-2.route.ts'
import { LEVEL_1_2_REPLAY } from './level1-2.replay.ts'
import { LEVEL_1_2_SPEC } from './level1-2.spec.ts'

import { LEVEL_META as META_1_3 } from './level1-3.level.ts'
import { createLevel13RouteDriver, LEVEL_1_3_PROFILE, runLevel13FastRoute, runLevel13Route } from './level1-3.route.ts'
import { LEVEL_1_3_REPLAY } from './level1-3.replay.ts'
import { LEVEL_1_3_SPEC } from './level1-3.spec.ts'

import { LEVEL_META as META_1_4 } from './level1-4.level.ts'
import { createLevel14RouteDriver, LEVEL_1_4_PROFILE, runLevel14FastRoute, runLevel14Route } from './level1-4.route.ts'
import { LEVEL_1_4_REPLAY } from './level1-4.replay.ts'
import { LEVEL_1_4_SPEC } from './level1-4.spec.ts'
import { LEVEL_META as META_2_1 } from './level2-1.level.ts'
import { createLevel21RouteDriver, LEVEL_2_1_PROFILE, runLevel21FastRoute, runLevel21Route } from './level2-1.route.ts'
import { LEVEL_2_1_REPLAY } from './level2-1.replay.ts'
import { LEVEL_2_1_SPEC } from './level2-1.spec.ts'
import { LEVEL_META as META_2_2 } from './level2-2.level.ts'
import { createLevel22RouteDriver, LEVEL_2_2_PROFILE, runLevel22FastRoute, runLevel22Route } from './level2-2.route.ts'
import { LEVEL_2_2_REPLAY } from './level2-2.replay.ts'
import { LEVEL_2_2_SPEC } from './level2-2.spec.ts'
import { LEVEL_META as META_2_3 } from './level2-3.level.ts'
import { createLevel23RouteDriver, LEVEL_2_3_PROFILE, runLevel23FastRoute, runLevel23Route } from './level2-3.route.ts'
import { LEVEL_2_3_REPLAY } from './level2-3.replay.ts'
import { LEVEL_2_3_SPEC } from './level2-3.spec.ts'
import { LEVEL_META as META_2_4 } from './level2-4.level.ts'
import { createLevel24RouteDriver, LEVEL_2_4_PROFILE, runLevel24FastRoute, runLevel24Route } from './level2-4.route.ts'
import { LEVEL_2_4_REPLAY } from './level2-4.replay.ts'
import { LEVEL_2_4_SPEC } from './level2-4.spec.ts'
import { LEVEL_META as META_3_1 } from './level3-1.level.ts'
import { createLevel31RouteDriver, LEVEL_3_1_PROFILE, runLevel31FastRoute, runLevel31Route } from './level3-1.route.ts'
import { LEVEL_3_1_REPLAY } from './level3-1.replay.ts'
import { LEVEL_3_1_SPEC } from './level3-1.spec.ts'
import { LEVEL_META as META_3_2 } from './level3-2.level.ts'
import { createLevel32RouteDriver, LEVEL_3_2_PROFILE, runLevel32FastRoute, runLevel32Route } from './level3-2.route.ts'
import { LEVEL_3_2_REPLAY } from './level3-2.replay.ts'
import { LEVEL_3_2_SPEC } from './level3-2.spec.ts'
import { LEVEL_META as META_3_3, LEVEL_3_3_ROWS } from './level3-3.level.ts'
import { createLevel33RouteDriver, LEVEL_3_3_PROFILE, runLevel33FastRoute, runLevel33Route } from './level3-3.route.ts'
import { LEVEL_3_3_REPLAY } from './level3-3.replay.ts'
import { LEVEL_3_3_SPEC } from './level3-3.spec.ts'
import { LEVEL_META as META_3_4, LEVEL_3_4_ROWS } from './level3-4.level.ts'
import { createLevel34RouteDriver, LEVEL_3_4_PROFILE, runLevel34FastRoute, runLevel34Route } from './level3-4.route.ts'
import { LEVEL_3_4_REPLAY } from './level3-4.replay.ts'
import { LEVEL_3_4_SPEC } from './level3-4.spec.ts'

import { LEVEL_META as META_1_S } from './level1-S.level.ts'
import { LEVEL_1_S_PROFILE, runLevel1SCasual, runLevel1SFastRoute } from './level1-S.route.ts'
import { LEVEL_1_S_SPEC } from './level1-S.spec.ts'

import { LEVEL_META as META_4_1 } from './level4-1.level.ts'
import { createLevel41RouteDriver, LEVEL_4_1_PROFILE, runLevel41FastRoute, runLevel41Route } from './level4-1.route.ts'
import { LEVEL_4_1_SPEC } from './level4-1.spec.ts'
import { LEVEL_4_1_REPLAY } from './level4-1.replay.ts'
import { LEVEL_META as META_4_2 } from './level4-2.level.ts'
import { createLevel42RouteDriver, LEVEL_4_2_PROFILE, runLevel42FastRoute, runLevel42Route } from './level4-2.route.ts'
import { LEVEL_4_2_SPEC } from './level4-2.spec.ts'
import { LEVEL_4_2_REPLAY } from './level4-2.replay.ts'
import { LEVEL_META as META_4_3 } from './level4-3.level.ts'
import { createLevel43RouteDriver, LEVEL_4_3_PROFILE, runLevel43FastRoute, runLevel43Route } from './level4-3.route.ts'
import { LEVEL_4_3_SPEC } from './level4-3.spec.ts'
import { LEVEL_4_3_REPLAY } from './level4-3.replay.ts'
import { LEVEL_META as META_4_4 } from './level4-4.level.ts'
import { createLevel44RouteDriver, LEVEL_4_4_PROFILE, runLevel44FastRoute, runLevel44Route } from './level4-4.route.ts'
import { LEVEL_4_4_SPEC } from './level4-4.spec.ts'
import { LEVEL_4_4_REPLAY } from './level4-4.replay.ts'
import { LEVEL_META as META_5_1 } from './level5-1.level.ts'
import { createLevel51RouteDriver, LEVEL_5_1_PROFILE, runLevel51Route } from './level5-1.route.ts'
import { LEVEL_5_1_SPEC } from './level5-1.spec.ts'
import { LEVEL_5_1_REPLAY } from './level5-1.replay.ts'
import { LEVEL_META as META_5_2 } from './level5-2.level.ts'
import { createLevel52RouteDriver, LEVEL_5_2_PROFILE, runLevel52FastRoute, runLevel52Route } from './level5-2.route.ts'
import { LEVEL_5_2_SPEC } from './level5-2.spec.ts'
import { LEVEL_5_2_REPLAY } from './level5-2.replay.ts'
import { LEVEL_META as META_5_3 } from './level5-3.level.ts'
import { createLevel53RouteDriver, LEVEL_5_3_PROFILE, runLevel53Route } from './level5-3.route.ts'
import { LEVEL_5_3_SPEC } from './level5-3.spec.ts'
import { LEVEL_5_3_REPLAY } from './level5-3.replay.ts'
import { LEVEL_META as META_5_4 } from './level5-4.level.ts'
import { createLevel54RouteDriver, LEVEL_5_4_PROFILE, runLevel54Route } from './level5-4.route.ts'
import { LEVEL_5_4_SPEC } from './level5-4.spec.ts'
import { LEVEL_5_4_REPLAY } from './level5-4.replay.ts'
import { LEVEL_META as META_TEST_B_1 } from './test/test-b-1.level.ts'
import { createTestB1RouteDriver, runTestB1FastRoute, runTestB1Route, TEST_B_1_PROFILE } from './test/test-b-1.route.ts'
import { TEST_B_1_REPLAY } from './test/test-b-1.replay.ts'
import { TEST_B_1_SPEC } from './test/test-b-1.spec.ts'
import { LEVEL_META as META_TEST_B_2 } from './test/test-b-2.level.ts'
import { createTestB2RouteDriver, runTestB2FastRoute, runTestB2Route, TEST_B_2_PROFILE } from './test/test-b-2.route.ts'
import { TEST_B_2_REPLAY } from './test/test-b-2.replay.ts'
import { TEST_B_2_SPEC } from './test/test-b-2.spec.ts'
import { LEVEL_META as META_TEST_B_3 } from './test/test-b-3.level.ts'
import { createTestB3RouteDriver, runTestB3FastRoute, runTestB3Route, TEST_B_3_PROFILE } from './test/test-b-3.route.ts'
import { TEST_B_3_REPLAY } from './test/test-b-3.replay.ts'
import { TEST_B_3_SPEC } from './test/test-b-3.spec.ts'
import { LEVEL_META as META_TEST_B_4 } from './test/test-b-4.level.ts'
import { createTestB4RouteDriver, runTestB4FastRoute, runTestB4Route, TEST_B_4_PROFILE } from './test/test-b-4.route.ts'
import { TEST_B_4_REPLAY } from './test/test-b-4.replay.ts'
import { TEST_B_4_SPEC } from './test/test-b-4.spec.ts'

/** A scripted no-Echo probe: one instrument's answer to "does this Echo beat need the Echo". */
export interface EchoProbe {
  /** What the probe is and where it lives — printed as criterion 1's evidence. */
  readonly source: string
  /** Runs the probe: does the beat clear with the Echo, and does it clear without it. */
  readonly run: () => { readonly withEcho: boolean; readonly withoutEcho: boolean }
}

/** A recorded run frozen as data: the golden replay behind criterion 2. */
export interface GoldenReplay {
  /** The map the run was recorded on — 1-1's replay is recorded on the enemy-free map. */
  readonly rows: readonly string[]
  readonly inputs: readonly SimInput[]
  readonly frames: number
  readonly finishX: number
  readonly finishY: number
  readonly finishVx: number
  readonly finishVy: number
  /** The run's score and death tally at the finish — a replay that clears differently is not the run. */
  readonly score: number
  readonly deaths: number
}

export interface RatingInputs {
  readonly id: string
  readonly name: string
  readonly role: LevelRole
  readonly profile: LevelToolkitProfile
  /**
   * The level's own scripted clear, when the general rightward autopilot cannot play it (1-1
   * to 1-4 turn round). Everything the rater measures on "the automatic clear" then runs on it: `run` is the clear,
   * `driver` plays it step by step for the checkpoint, jitter and safe-spot checks.
   */
  readonly route?: {
    readonly run: () => AutopilotRun
    readonly driver: () => ScriptedDriver
    /**
     * Whether the jitter and safe-spot checks hold the run key on the route: `'route'` lets a route that
     * presses the key itself (2-2's slow Echoes) play as it is written. Absent holds it, as before.
     */
    readonly sprint?: SprintMode
  }
  /** The reachability spec `make level-check` reads (criteria 1 and 5). */
  readonly spec?: LevelSpec
  /** Scripted no-Echo probes, read when the solver cannot decide (criterion 1). */
  readonly echoProbes?: readonly EchoProbe[]
  readonly replay?: GoldenReplay
  /** The designed fast route, played through the real `stepSim` (criterion 10). */
  readonly fastRoute?: () => AutopilotRun
  /**
   * The casual route the band and check E are measured against, when the level's casual clear is not
   * the autopilot's no-sprint run (1-S's is a plan of its own).
   */
  readonly casualRoute?: () => AutopilotRun
  /** The operator's recorded casual designer run, in frames (criteria 10 and 11). */
  readonly designerFrames?: number
  /** The stored gold medal threshold, in frames (criterion 11's medal clause). */
  readonly goldFrames?: number
  /** Criterion 1 (Echo necessity) is not rated for this level; the note is its evidence. */
  readonly echoNecessityNote?: string
  /** The authored beat table and ground table (criterion 13). */
  readonly ideas?: {
    readonly segments: readonly LabelledSegment[]
    readonly ground: readonly GroundRun[]
    readonly firstThirdEndCol: number
    readonly openerLabel: string
  }
}

export const RATING_INPUTS: readonly RatingInputs[] = [
  {
    id: '1-1',
    name: META_1_1.name,
    role: META_1_1.role,
    profile: LEVEL_1_1_PROFILE,
    route: { run: runLevel11Route, driver: createLevel11RouteDriver },
    spec: LEVEL_1_1_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_1_1_PROFILE.rows),
      inputs: decodeInputs(LEVEL_1_1_REPLAY.inputs),
      frames: LEVEL_1_1_REPLAY.frames,
      finishX: LEVEL_1_1_REPLAY.finish.x,
      finishY: LEVEL_1_1_REPLAY.finish.y,
      finishVx: LEVEL_1_1_REPLAY.finish.vx,
      finishVy: LEVEL_1_1_REPLAY.finish.vy,
      score: LEVEL_1_1_REPLAY.finish.score,
      deaths: LEVEL_1_1_REPLAY.finish.deaths,
    },
    fastRoute: runLevel11FastRoute,
    goldFrames: LEVEL_1_1_MEDAL_TIMES.gold,
  },
  {
    id: '1-2',
    name: META_1_2.name,
    role: META_1_2.role,
    profile: LEVEL_1_2_PROFILE,
    route: { run: runLevel12Route, driver: createLevel12RouteDriver },
    spec: LEVEL_1_2_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_1_2_PROFILE.rows),
      inputs: decodeInputs(LEVEL_1_2_REPLAY.inputs),
      frames: LEVEL_1_2_REPLAY.frames,
      finishX: LEVEL_1_2_REPLAY.finish.x,
      finishY: LEVEL_1_2_REPLAY.finish.y,
      finishVx: LEVEL_1_2_REPLAY.finish.vx,
      finishVy: LEVEL_1_2_REPLAY.finish.vy,
      score: LEVEL_1_2_REPLAY.finish.score,
      deaths: LEVEL_1_2_REPLAY.finish.deaths,
    },
    fastRoute: runLevel12FastRoute,
  },
  {
    id: '1-3',
    name: META_1_3.name,
    role: META_1_3.role,
    profile: LEVEL_1_3_PROFILE,
    route: { run: runLevel13Route, driver: createLevel13RouteDriver },
    spec: LEVEL_1_3_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_1_3_PROFILE.rows),
      inputs: decodeInputs(LEVEL_1_3_REPLAY.inputs),
      frames: LEVEL_1_3_REPLAY.frames,
      finishX: LEVEL_1_3_REPLAY.finish.x,
      finishY: LEVEL_1_3_REPLAY.finish.y,
      finishVx: LEVEL_1_3_REPLAY.finish.vx,
      finishVy: LEVEL_1_3_REPLAY.finish.vy,
      score: LEVEL_1_3_REPLAY.finish.score,
      deaths: LEVEL_1_3_REPLAY.finish.deaths,
    },
    fastRoute: runLevel13FastRoute,
  },
  {
    id: '1-4',
    name: META_1_4.name,
    role: META_1_4.role,
    profile: LEVEL_1_4_PROFILE,
    route: { run: runLevel14Route, driver: createLevel14RouteDriver },
    spec: LEVEL_1_4_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_1_4_PROFILE.rows),
      inputs: decodeInputs(LEVEL_1_4_REPLAY.inputs),
      frames: LEVEL_1_4_REPLAY.frames,
      finishX: LEVEL_1_4_REPLAY.finish.x,
      finishY: LEVEL_1_4_REPLAY.finish.y,
      finishVx: LEVEL_1_4_REPLAY.finish.vx,
      finishVy: LEVEL_1_4_REPLAY.finish.vy,
      score: LEVEL_1_4_REPLAY.finish.score,
      deaths: LEVEL_1_4_REPLAY.finish.deaths,
    },
    fastRoute: runLevel14FastRoute,
  },
  {
    id: '1-S',
    name: META_1_S.name,
    role: META_1_S.role,
    profile: LEVEL_1_S_PROFILE,
    spec: LEVEL_1_S_SPEC,
    echoProbes: [
      {
        source: 'no-Echo autopilot on the populated level — both gaps swallow the run',
        run: () => ({
          withEcho: runAutopilot(LEVEL_1_S_PROFILE).won,
          withoutEcho: runAutopilot(LEVEL_1_S_PROFILE, { echoAtX: null }).won,
        }),
      },
    ],
    fastRoute: runLevel1SFastRoute,
    casualRoute: runLevel1SCasual,
  },
  {
    id: '2-1',
    name: META_2_1.name,
    role: META_2_1.role,
    profile: LEVEL_2_1_PROFILE,
    route: { run: runLevel21Route, driver: createLevel21RouteDriver, sprint: 'route' },
    spec: LEVEL_2_1_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_2_1_PROFILE.rows),
      inputs: decodeInputs(LEVEL_2_1_REPLAY.inputs),
      frames: LEVEL_2_1_REPLAY.frames,
      finishX: LEVEL_2_1_REPLAY.finish.x,
      finishY: LEVEL_2_1_REPLAY.finish.y,
      finishVx: LEVEL_2_1_REPLAY.finish.vx,
      finishVy: LEVEL_2_1_REPLAY.finish.vy,
      score: LEVEL_2_1_REPLAY.finish.score,
      deaths: LEVEL_2_1_REPLAY.finish.deaths,
    },
    fastRoute: runLevel21FastRoute,
  },
  {
    id: '2-2',
    name: META_2_2.name,
    role: META_2_2.role,
    profile: LEVEL_2_2_PROFILE,
    route: { run: runLevel22Route, driver: createLevel22RouteDriver, sprint: 'route' },
    spec: LEVEL_2_2_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_2_2_PROFILE.rows),
      inputs: decodeInputs(LEVEL_2_2_REPLAY.inputs),
      frames: LEVEL_2_2_REPLAY.frames,
      finishX: LEVEL_2_2_REPLAY.finish.x,
      finishY: LEVEL_2_2_REPLAY.finish.y,
      finishVx: LEVEL_2_2_REPLAY.finish.vx,
      finishVy: LEVEL_2_2_REPLAY.finish.vy,
      score: LEVEL_2_2_REPLAY.finish.score,
      deaths: LEVEL_2_2_REPLAY.finish.deaths,
    },
    fastRoute: runLevel22FastRoute,
  },
  {
    id: '2-3',
    name: META_2_3.name,
    role: META_2_3.role,
    profile: LEVEL_2_3_PROFILE,
    route: { run: runLevel23Route, driver: createLevel23RouteDriver, sprint: 'route' },
    spec: LEVEL_2_3_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_2_3_PROFILE.rows),
      inputs: decodeInputs(LEVEL_2_3_REPLAY.inputs),
      frames: LEVEL_2_3_REPLAY.frames,
      finishX: LEVEL_2_3_REPLAY.finish.x,
      finishY: LEVEL_2_3_REPLAY.finish.y,
      finishVx: LEVEL_2_3_REPLAY.finish.vx,
      finishVy: LEVEL_2_3_REPLAY.finish.vy,
      score: LEVEL_2_3_REPLAY.finish.score,
      deaths: LEVEL_2_3_REPLAY.finish.deaths,
    },
    fastRoute: runLevel23FastRoute,
  },
  {
    id: '2-4',
    name: META_2_4.name,
    role: META_2_4.role,
    profile: LEVEL_2_4_PROFILE,
    route: { run: runLevel24Route, driver: createLevel24RouteDriver, sprint: 'route' },
    spec: LEVEL_2_4_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_2_4_PROFILE.rows),
      inputs: decodeInputs(LEVEL_2_4_REPLAY.inputs),
      frames: LEVEL_2_4_REPLAY.frames,
      finishX: LEVEL_2_4_REPLAY.finish.x,
      finishY: LEVEL_2_4_REPLAY.finish.y,
      finishVx: LEVEL_2_4_REPLAY.finish.vx,
      finishVy: LEVEL_2_4_REPLAY.finish.vy,
      score: LEVEL_2_4_REPLAY.finish.score,
      deaths: LEVEL_2_4_REPLAY.finish.deaths,
    },
    fastRoute: runLevel24FastRoute,
  },
  {
    id: '3-1',
    name: META_3_1.name,
    role: META_3_1.role,
    profile: LEVEL_3_1_PROFILE,
    route: { run: runLevel31Route, driver: createLevel31RouteDriver, sprint: 'route' },
    spec: LEVEL_3_1_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_3_1_PROFILE.rows),
      inputs: decodeInputs(LEVEL_3_1_REPLAY.inputs),
      frames: LEVEL_3_1_REPLAY.frames,
      finishX: LEVEL_3_1_REPLAY.finish.x,
      finishY: LEVEL_3_1_REPLAY.finish.y,
      finishVx: LEVEL_3_1_REPLAY.finish.vx,
      finishVy: LEVEL_3_1_REPLAY.finish.vy,
      score: LEVEL_3_1_REPLAY.finish.score,
      deaths: LEVEL_3_1_REPLAY.finish.deaths,
    },
    fastRoute: runLevel31FastRoute,
  },
  {
    id: '3-2',
    name: META_3_2.name,
    role: META_3_2.role,
    profile: LEVEL_3_2_PROFILE,
    route: { run: runLevel32Route, driver: createLevel32RouteDriver, sprint: 'route' },
    spec: LEVEL_3_2_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_3_2_PROFILE.rows),
      inputs: decodeInputs(LEVEL_3_2_REPLAY.inputs),
      frames: LEVEL_3_2_REPLAY.frames,
      finishX: LEVEL_3_2_REPLAY.finish.x,
      finishY: LEVEL_3_2_REPLAY.finish.y,
      finishVx: LEVEL_3_2_REPLAY.finish.vx,
      finishVy: LEVEL_3_2_REPLAY.finish.vy,
      score: LEVEL_3_2_REPLAY.finish.score,
      deaths: LEVEL_3_2_REPLAY.finish.deaths,
    },
    fastRoute: runLevel32FastRoute,
  },
  {
    id: '3-3',
    name: META_3_3.name,
    role: META_3_3.role,
    profile: LEVEL_3_3_PROFILE,
    route: { run: runLevel33Route, driver: createLevel33RouteDriver, sprint: 'route' },
    spec: LEVEL_3_3_SPEC,
    replay: {
      // 3-3's Mirror-Slimes are the level's mechanism: its replay is recorded on its own populated rows.
      rows: LEVEL_3_3_ROWS,
      inputs: decodeInputs(LEVEL_3_3_REPLAY.inputs),
      frames: LEVEL_3_3_REPLAY.frames,
      finishX: LEVEL_3_3_REPLAY.finish.x,
      finishY: LEVEL_3_3_REPLAY.finish.y,
      finishVx: LEVEL_3_3_REPLAY.finish.vx,
      finishVy: LEVEL_3_3_REPLAY.finish.vy,
      score: LEVEL_3_3_REPLAY.finish.score,
      deaths: LEVEL_3_3_REPLAY.finish.deaths,
    },
    fastRoute: runLevel33FastRoute,
  },
  {
    id: '3-4',
    name: META_3_4.name,
    role: META_3_4.role,
    profile: LEVEL_3_4_PROFILE,
    route: { run: runLevel34Route, driver: createLevel34RouteDriver, sprint: 'route' },
    spec: LEVEL_3_4_SPEC,
    replay: {
      // 3-4's route clears the enemy-free map the recorder uses by default, so its replay is recorded there.
      rows: enemyFreeRows(LEVEL_3_4_ROWS),
      inputs: decodeInputs(LEVEL_3_4_REPLAY.inputs),
      frames: LEVEL_3_4_REPLAY.frames,
      finishX: LEVEL_3_4_REPLAY.finish.x,
      finishY: LEVEL_3_4_REPLAY.finish.y,
      finishVx: LEVEL_3_4_REPLAY.finish.vx,
      finishVy: LEVEL_3_4_REPLAY.finish.vy,
      score: LEVEL_3_4_REPLAY.finish.score,
      deaths: LEVEL_3_4_REPLAY.finish.deaths,
    },
    fastRoute: runLevel34FastRoute,
  },
  {
    id: '4-1',
    name: META_4_1.name,
    role: META_4_1.role,
    profile: LEVEL_4_1_PROFILE,
    route: { run: runLevel41Route, driver: createLevel41RouteDriver, sprint: 'route' },
    spec: LEVEL_4_1_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_4_1_PROFILE.rows),
      inputs: decodeInputs(LEVEL_4_1_REPLAY.inputs),
      frames: LEVEL_4_1_REPLAY.frames,
      finishX: LEVEL_4_1_REPLAY.finish.x,
      finishY: LEVEL_4_1_REPLAY.finish.y,
      finishVx: LEVEL_4_1_REPLAY.finish.vx,
      finishVy: LEVEL_4_1_REPLAY.finish.vy,
      score: LEVEL_4_1_REPLAY.finish.score,
      deaths: LEVEL_4_1_REPLAY.finish.deaths,
    },
    fastRoute: runLevel41FastRoute,
  },
  {
    id: '4-2',
    name: META_4_2.name,
    role: META_4_2.role,
    profile: LEVEL_4_2_PROFILE,
    route: { run: runLevel42Route, driver: createLevel42RouteDriver, sprint: 'route' },
    spec: LEVEL_4_2_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_4_2_PROFILE.rows),
      inputs: decodeInputs(LEVEL_4_2_REPLAY.inputs),
      frames: LEVEL_4_2_REPLAY.frames,
      finishX: LEVEL_4_2_REPLAY.finish.x,
      finishY: LEVEL_4_2_REPLAY.finish.y,
      finishVx: LEVEL_4_2_REPLAY.finish.vx,
      finishVy: LEVEL_4_2_REPLAY.finish.vy,
      score: LEVEL_4_2_REPLAY.finish.score,
      deaths: LEVEL_4_2_REPLAY.finish.deaths,
    },
    fastRoute: runLevel42FastRoute,
  },
  {
    id: '4-3',
    name: META_4_3.name,
    role: META_4_3.role,
    profile: LEVEL_4_3_PROFILE,
    route: { run: runLevel43Route, driver: createLevel43RouteDriver, sprint: 'route' },
    spec: LEVEL_4_3_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_4_3_PROFILE.rows),
      inputs: decodeInputs(LEVEL_4_3_REPLAY.inputs),
      frames: LEVEL_4_3_REPLAY.frames,
      finishX: LEVEL_4_3_REPLAY.finish.x,
      finishY: LEVEL_4_3_REPLAY.finish.y,
      finishVx: LEVEL_4_3_REPLAY.finish.vx,
      finishVy: LEVEL_4_3_REPLAY.finish.vy,
      score: LEVEL_4_3_REPLAY.finish.score,
      deaths: LEVEL_4_3_REPLAY.finish.deaths,
    },
    fastRoute: runLevel43FastRoute,
  },
  {
    id: '4-4',
    name: META_4_4.name,
    role: META_4_4.role,
    profile: LEVEL_4_4_PROFILE,
    route: { run: runLevel44Route, driver: createLevel44RouteDriver, sprint: 'route' },
    spec: LEVEL_4_4_SPEC,
    replay: {
      rows: enemyFreeRows(LEVEL_4_4_PROFILE.rows),
      inputs: decodeInputs(LEVEL_4_4_REPLAY.inputs),
      frames: LEVEL_4_4_REPLAY.frames,
      finishX: LEVEL_4_4_REPLAY.finish.x,
      finishY: LEVEL_4_4_REPLAY.finish.y,
      finishVx: LEVEL_4_4_REPLAY.finish.vx,
      finishVy: LEVEL_4_4_REPLAY.finish.vy,
      score: LEVEL_4_4_REPLAY.finish.score,
      deaths: LEVEL_4_4_REPLAY.finish.deaths,
    },
    fastRoute: runLevel44FastRoute,
  },
  {
    id: '5-1',
    name: META_5_1.name,
    role: META_5_1.role,
    profile: LEVEL_5_1_PROFILE,
    route: { run: runLevel51Route, driver: createLevel51RouteDriver, sprint: 'route' },
    spec: LEVEL_5_1_SPEC,
    replay: {
      // The Royal Beetles and the turtle are the level's mechanism: its replay is recorded on its own populated rows.
      rows: LEVEL_5_1_PROFILE.rows,
      inputs: decodeInputs(LEVEL_5_1_REPLAY.inputs),
      frames: LEVEL_5_1_REPLAY.frames,
      finishX: LEVEL_5_1_REPLAY.finish.x,
      finishY: LEVEL_5_1_REPLAY.finish.y,
      finishVx: LEVEL_5_1_REPLAY.finish.vx,
      finishVy: LEVEL_5_1_REPLAY.finish.vy,
      score: LEVEL_5_1_REPLAY.finish.score,
      deaths: LEVEL_5_1_REPLAY.finish.deaths,
    },
  },
  {
    id: '5-2',
    name: META_5_2.name,
    role: META_5_2.role,
    profile: LEVEL_5_2_PROFILE,
    route: { run: runLevel52Route, driver: createLevel52RouteDriver, sprint: 'route' },
    spec: LEVEL_5_2_SPEC,
    replay: {
      // The Royal Chasers, the Royal Beetle and the moving containers are the level's mechanism: its replay is recorded
      // on its own populated rows.
      rows: LEVEL_5_2_PROFILE.rows,
      inputs: decodeInputs(LEVEL_5_2_REPLAY.inputs),
      frames: LEVEL_5_2_REPLAY.frames,
      finishX: LEVEL_5_2_REPLAY.finish.x,
      finishY: LEVEL_5_2_REPLAY.finish.y,
      finishVx: LEVEL_5_2_REPLAY.finish.vx,
      finishVy: LEVEL_5_2_REPLAY.finish.vy,
      score: LEVEL_5_2_REPLAY.finish.score,
      deaths: LEVEL_5_2_REPLAY.finish.deaths,
    },
    fastRoute: runLevel52FastRoute,
  },
  {
    id: '5-3',
    name: META_5_3.name,
    role: META_5_3.role,
    profile: LEVEL_5_3_PROFILE,
    route: { run: runLevel53Route, driver: createLevel53RouteDriver, sprint: 'route' },
    spec: LEVEL_5_3_SPEC,
    replay: {
      // The pendulums, the Royal Chasers, the glow-bats and the glow seed are the level's mechanism: its replay is
      // recorded on its own populated rows.
      rows: LEVEL_5_3_PROFILE.rows,
      inputs: decodeInputs(LEVEL_5_3_REPLAY.inputs),
      frames: LEVEL_5_3_REPLAY.frames,
      finishX: LEVEL_5_3_REPLAY.finish.x,
      finishY: LEVEL_5_3_REPLAY.finish.y,
      finishVx: LEVEL_5_3_REPLAY.finish.vx,
      finishVy: LEVEL_5_3_REPLAY.finish.vy,
      score: LEVEL_5_3_REPLAY.finish.score,
      deaths: LEVEL_5_3_REPLAY.finish.deaths,
    },
  },
  {
    id: '5-4',
    name: META_5_4.name,
    role: META_5_4.role,
    profile: LEVEL_5_4_PROFILE,
    route: { run: runLevel54Route, driver: createLevel54RouteDriver, sprint: 'route' },
    spec: LEVEL_5_4_SPEC,
    replay: {
      // The windmill, the Royal Chasers, the Royal Beetles, the Mirror-Slime, the Spark-Eel and the pendulum are the
      // level's mechanism: its replay is recorded on its own populated rows.
      rows: LEVEL_5_4_PROFILE.rows,
      inputs: decodeInputs(LEVEL_5_4_REPLAY.inputs),
      frames: LEVEL_5_4_REPLAY.frames,
      finishX: LEVEL_5_4_REPLAY.finish.x,
      finishY: LEVEL_5_4_REPLAY.finish.y,
      finishVx: LEVEL_5_4_REPLAY.finish.vx,
      finishVy: LEVEL_5_4_REPLAY.finish.vy,
      score: LEVEL_5_4_REPLAY.finish.score,
      deaths: LEVEL_5_4_REPLAY.finish.deaths,
    },
  },
  {
    id: 'test-b-1',
    name: META_TEST_B_1.name,
    role: META_TEST_B_1.role,
    profile: TEST_B_1_PROFILE,
    route: { run: runTestB1Route, driver: createTestB1RouteDriver, sprint: 'route' },
    spec: TEST_B_1_SPEC,
    replay: {
      // The Royal Beetles, Royal Chasers and Dream-Eaters are the room's mechanism: its replay is recorded on its own populated rows.
      rows: TEST_B_1_PROFILE.rows,
      inputs: decodeInputs(TEST_B_1_REPLAY.inputs),
      frames: TEST_B_1_REPLAY.frames,
      finishX: TEST_B_1_REPLAY.finish.x,
      finishY: TEST_B_1_REPLAY.finish.y,
      finishVx: TEST_B_1_REPLAY.finish.vx,
      finishVy: TEST_B_1_REPLAY.finish.vy,
      score: TEST_B_1_REPLAY.finish.score,
      deaths: TEST_B_1_REPLAY.finish.deaths,
    },
    fastRoute: runTestB1FastRoute,
    // The rater's role rule for an intro reads the first sign, not a no-Echo proof: B-1's necessity is
    // proven by the populated-room slow tests instead, so criterion 1 is not rated here.
    echoNecessityNote:
      'not rated here: the no-Echo proofs are the populated-room slow tests (test-b-1-no-echo-step-{1a,1b,3,4,6}.slow.test.ts, test-b-1-chaser.slow.test.ts, test-b-1-never-stuck.slow.test.ts)',
  },
  {
    id: 'test-b-2',
    name: META_TEST_B_2.name,
    role: META_TEST_B_2.role,
    profile: TEST_B_2_PROFILE,
    route: { run: runTestB2Route, driver: createTestB2RouteDriver, sprint: 'route' },
    spec: TEST_B_2_SPEC,
    replay: {
      // The Dream-Eater on the deck is the room's mechanism: its replay is recorded on its own populated rows.
      rows: TEST_B_2_PROFILE.rows,
      inputs: decodeInputs(TEST_B_2_REPLAY.inputs),
      frames: TEST_B_2_REPLAY.frames,
      finishX: TEST_B_2_REPLAY.finish.x,
      finishY: TEST_B_2_REPLAY.finish.y,
      finishVx: TEST_B_2_REPLAY.finish.vx,
      finishVy: TEST_B_2_REPLAY.finish.vy,
      score: TEST_B_2_REPLAY.finish.score,
      deaths: TEST_B_2_REPLAY.finish.deaths,
    },
    fastRoute: runTestB2FastRoute,
    // The rater's role rule for an intro reads the first sign, not a no-Echo proof: B-2's necessity is
    // proven by the populated-room slow tests instead, so criterion 1 is not rated here.
    echoNecessityNote:
      'not rated here: the no-Echo proofs are the populated-room slow tests (test-b-2-no-echo-step-{1..7}.slow.test.ts, test-b-2-no-echo.slow.test.ts, test-b-2-step6-back.slow.test.ts)',
  },
  {
    id: 'test-b-3',
    name: META_TEST_B_3.name,
    role: META_TEST_B_3.role,
    profile: TEST_B_3_PROFILE,
    route: { run: runTestB3Route, driver: createTestB3RouteDriver, sprint: 'route' },
    spec: TEST_B_3_SPEC,
    replay: {
      // The room's belts, saws and Dream-Eater are its mechanism: its replay is recorded on its own rows.
      rows: TEST_B_3_PROFILE.rows,
      inputs: decodeInputs(TEST_B_3_REPLAY.inputs),
      frames: TEST_B_3_REPLAY.frames,
      finishX: TEST_B_3_REPLAY.finish.x,
      finishY: TEST_B_3_REPLAY.finish.y,
      finishVx: TEST_B_3_REPLAY.finish.vx,
      finishVy: TEST_B_3_REPLAY.finish.vy,
      score: TEST_B_3_REPLAY.finish.score,
      deaths: TEST_B_3_REPLAY.finish.deaths,
    },
    fastRoute: runTestB3FastRoute,
    // The rater's role rule reads a no-Echo proof: B-3's necessity is proven by the populated-room slow
    // tests instead, so criterion 1 is not rated here.
    echoNecessityNote:
      'not rated here: the no-Echo proofs are the populated-room slow tests (test-b-3-no-echo-step-{2,5,6}-*.slow.test.ts, test-b-3-no-echo.slow.test.ts, test-b-3-no-echo-fine.ts)',
  },
  {
    id: 'test-b-4',
    name: META_TEST_B_4.name,
    role: META_TEST_B_4.role,
    profile: TEST_B_4_PROFILE,
    route: { run: runTestB4Route, driver: createTestB4RouteDriver, sprint: 'route' },
    spec: TEST_B_4_SPEC,
    replay: {
      // The room's blades, belts and shaft are its mechanism: its replay is recorded on its own rows.
      rows: TEST_B_4_PROFILE.rows,
      inputs: decodeInputs(TEST_B_4_REPLAY.inputs),
      frames: TEST_B_4_REPLAY.frames,
      finishX: TEST_B_4_REPLAY.finish.x,
      finishY: TEST_B_4_REPLAY.finish.y,
      finishVx: TEST_B_4_REPLAY.finish.vx,
      finishVy: TEST_B_4_REPLAY.finish.vy,
      score: TEST_B_4_REPLAY.finish.score,
      deaths: TEST_B_4_REPLAY.finish.deaths,
    },
    fastRoute: runTestB4FastRoute,
    // The rater's role rule reads a no-Echo proof: B-4's necessity is proven by the populated-room slow
    // tests instead, so criterion 1 is not rated here.
    echoNecessityNote:
      'not rated here: the no-Echo proofs are the populated-room slow tests (test-b-4-no-echo-step-{2,3,4,5}.slow.test.ts, test-b-4-no-echo.slow.test.ts, test-b-4-windows.slow.test.ts)',
  },
]

export function findRatingInputs(id: string): RatingInputs | undefined {
  return RATING_INPUTS.find((inputs) => inputs.id === id)
}
