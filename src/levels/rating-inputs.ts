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
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { GroundRun, LabelledSegment } from '../toolkit/variety.ts'
import type { SimInput } from '../game/sim.ts'
import { decodeInputs } from './replay-format.ts'
import { enemyFreeRows } from './record.ts'
import type { LevelRole } from './catalogue.ts'

import { LEVEL_META as META_1_1 } from './level1-1.level.ts'
import { createLevel11RouteDriver, LEVEL_1_1_PROFILE, runLevel11FastRoute, runLevel11Route } from './level1-1.route.ts'
import { LEVEL_1_1_CASUAL_FRAMES, LEVEL_1_1_MEDAL_TIMES } from './level1-1.times.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { LEVEL_1_1_SPEC } from './level1-1.spec.ts'

import { LEVEL_META as META_1_2, LEVEL_1_2_GROUND, LEVEL_1_2_SEGMENTS } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE, runLevel12FastRoute } from './level1-2.route.ts'
import { LEVEL_1_2_REPLAY } from './level1-2.replay.ts'
import { LEVEL_1_2_SPEC } from './level1-2.spec.ts'

import { LEVEL_META as META_1_3, LEVEL_1_3_GROUND, LEVEL_1_3_SEGMENTS } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE, runLevel13FastRoute } from './level1-3.route.ts'
import { LEVEL_1_3_REPLAY } from './level1-3.replay.ts'
import { LEVEL_1_3_SPEC } from './level1-3.spec.ts'
import { inNiche, reachableNicheColumns } from './level1-3.niche.ts'

import { LEVEL_META as META_1_4, LEVEL_ROWS as ROWS_1_4 } from './level1-4.level.ts'
import { runLevel14Casual, runLevel14FastRoute } from './level1-4.route.ts'
import { LEVEL_1_4_REPLAY } from './level1-4.replay.ts'

import { LEVEL_META as META_1_S } from './level1-S.level.ts'
import { LEVEL_1_S_PROFILE, runLevel1SCasual, runLevel1SFastRoute } from './level1-S.route.ts'
import { LEVEL_1_S_SPEC } from './level1-S.spec.ts'

import { LEVEL_META as META_4_1, LEVEL_4_1_GROUND, LEVEL_4_1_SEGMENTS } from './level4-1.level.ts'
import { LEVEL_4_1_PROFILE, runLevel41Casual, runLevel41FastRoute } from './level4-1.route.ts'
import { LEVEL_4_1_MEDAL_TIMES } from './level4-1.times.ts'
import { LEVEL_4_1_SPEC } from './level4-1.spec.ts'
import { LEVEL_4_1_REPLAY } from './level4-1.replay.ts'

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
   * The level's own scripted clear, when the general rightward autopilot cannot play it (1-1 turns
   * round). Everything the rater measures on "the automatic clear" then runs on it: `run` is the clear,
   * `driver` plays it step by step for the checkpoint, jitter and safe-spot checks.
   */
  readonly route?: { readonly run: () => AutopilotRun; readonly driver: () => ScriptedDriver }
  /** The reachability spec `make level-check` reads (criteria 1 and 5). */
  readonly spec?: LevelSpec
  /** Scripted no-Echo probes, read when the solver cannot decide (criterion 1). */
  readonly echoProbes?: readonly EchoProbe[]
  readonly replay?: GoldenReplay
  /** The designed fast route, played through the real `stepSim` (criterion 10). */
  readonly fastRoute?: () => AutopilotRun
  /**
   * The casual route the band and check E are measured against, when the level's casual clear is not
   * the autopilot's no-sprint run (1-4 has none — a walker dies at an intro piston).
   */
  readonly casualRoute?: () => AutopilotRun
  /** The operator's recorded casual designer run, in frames (criteria 10 and 11). */
  readonly designerFrames?: number
  /** The stored gold medal threshold, in frames (criterion 11's medal clause). */
  readonly goldFrames?: number
  /** The authored beat table and ground table (criterion 13). */
  readonly ideas?: {
    readonly segments: readonly LabelledSegment[]
    readonly ground: readonly GroundRun[]
    readonly firstThirdEndCol: number
    readonly openerLabel: string
  }
}

const PROFILE_1_4: LevelToolkitProfile = { id: '1-4', rows: ROWS_1_4, echoAtX: null }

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
    designerFrames: LEVEL_1_1_CASUAL_FRAMES,
    goldFrames: LEVEL_1_1_MEDAL_TIMES.gold,
  },
  {
    id: '1-2',
    name: META_1_2.name,
    role: META_1_2.role,
    profile: LEVEL_1_2_PROFILE,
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
    ideas: { segments: LEVEL_1_2_SEGMENTS, ground: LEVEL_1_2_GROUND, firstThirdEndCol: 100, openerLabel: 'echo-door' },
  },
  {
    id: '1-3',
    name: META_1_3.name,
    role: META_1_3.role,
    profile: LEVEL_1_3_PROFILE,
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
    echoProbes: [
      {
        source: 'secret-niche R1/R2 sweep (src/levels/level1-3.niche.ts — Small Pip, scripted launch × Echo offset)',
        run: () => ({
          withEcho: inNiche(reachableNicheColumns(true)),
          withoutEcho: inNiche(reachableNicheColumns(false)),
        }),
      },
    ],
    fastRoute: runLevel13FastRoute,
    // The operator's 2026-12-04 sprint clear of 1-3: 49.2 s at 60 Hz = 2952 f (medal GOLD,
    // [[Echo Sky Run World 1 Plays From the Map Through Level 1-4]] § Progress). The time base for
    // criteria 10 and 11 — a layout change needs a re-record.
    designerFrames: 2952,
    ideas: { segments: LEVEL_1_3_SEGMENTS, ground: LEVEL_1_3_GROUND, firstThirdEndCol: 100, openerLabel: 'drop-in' },
  },
  {
    id: '1-4',
    name: META_1_4.name,
    role: META_1_4.role,
    profile: PROFILE_1_4,
    replay: {
      rows: enemyFreeRows(PROFILE_1_4.rows),
      inputs: decodeInputs(LEVEL_1_4_REPLAY.inputs),
      frames: LEVEL_1_4_REPLAY.frames,
      finishX: LEVEL_1_4_REPLAY.finish.x,
      finishY: LEVEL_1_4_REPLAY.finish.y,
      finishVx: LEVEL_1_4_REPLAY.finish.vx,
      finishVy: LEVEL_1_4_REPLAY.finish.vy,
      score: LEVEL_1_4_REPLAY.finish.score,
      deaths: LEVEL_1_4_REPLAY.finish.deaths,
    },
    echoProbes: [
      {
        source: 'chaser decoy — the autopilot with and without its decoy Echo on the populated level (one bot)',
        run: () => ({
          withEcho: runAutopilot(PROFILE_1_4).won,
          withoutEcho: runAutopilot(PROFILE_1_4, { decoy: false }).won,
        }),
      },
    ],
    fastRoute: runLevel14FastRoute,
    casualRoute: runLevel14Casual,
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
    id: '4-1',
    name: META_4_1.name,
    role: META_4_1.role,
    profile: LEVEL_4_1_PROFILE,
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
    casualRoute: runLevel41Casual,
    goldFrames: LEVEL_4_1_MEDAL_TIMES.gold,
    ideas: { segments: LEVEL_4_1_SEGMENTS, ground: LEVEL_4_1_GROUND, firstThirdEndCol: 33, openerLabel: 'approach' },
  },
]

export function findRatingInputs(id: string): RatingInputs | undefined {
  return RATING_INPUTS.find((inputs) => inputs.id === id)
}
