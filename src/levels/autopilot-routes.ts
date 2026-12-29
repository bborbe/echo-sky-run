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

import type { AutopilotDriver, EchoPlan } from '../autopilot-driver.ts'
import { createFistsPreviewDriver } from '../boss/fists.autopilot.ts'
import type { PreviewBossFight } from '../game/preview-run.ts'
import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { createLevel11RouteDriver, level11RouteInputs, runLevel11Route } from './level1-1.route.ts'
import { createLevel12RouteDriver, level12RouteInputs, runLevel12Route } from './level1-2.route.ts'
import { createLevel13RouteDriver, level13RouteInputs, runLevel13Route } from './level1-3.route.ts'
import { createLevel14RouteDriver, level14RouteInputs, runLevel14Route } from './level1-4.route.ts'
import { createLevel21RouteDriver, level21RouteInputs, runLevel21Route } from './level2-1.route.ts'
import { createLevel22RouteDriver, level22RouteInputs, runLevel22Route } from './level2-2.route.ts'
import { createLevel23RouteDriver, level23RouteInputs, runLevel23Route } from './level2-3.route.ts'
import { createLevel24RouteDriver, level24RouteInputs, runLevel24Route } from './level2-4.route.ts'
import { createLevel31RouteDriver, level31RouteInputs, runLevel31Route } from './level3-1.route.ts'
import { createLevel32RouteDriver, level32RouteInputs, runLevel32Route } from './level3-2.route.ts'
import { createLevel33RouteDriver, level33RouteInputs, runLevel33Route } from './level3-3.route.ts'
import { createLevel34RouteDriver, level34RouteInputs, runLevel34Route } from './level3-4.route.ts'
import { LEVEL_1_S_ECHO_PLACEMENTS } from './level1-S.level.ts'
import type { ScriptedRunOptions } from './scripted-route.ts'
import { createLevel41RouteDriver, level41RouteInputs, runLevel41Route } from './level4-1.route.ts'
import { createLevel42RouteDriver, level42RouteInputs, runLevel42Route } from './level4-2.route.ts'
import { createLevel43RouteDriver, level43RouteInputs, runLevel43Route } from './level4-3.route.ts'
import { createLevel44RouteDriver, level44RouteInputs, runLevel44Route } from './level4-4.route.ts'
import { createLevel51RouteDriver, level51RouteInputs, runLevel51Route } from './level5-1.route.ts'
import { createLevel52RouteDriver, level52RouteInputs, runLevel52Route } from './level5-2.route.ts'
import { createLevel53RouteDriver, level53RouteInputs, runLevel53Route } from './level5-3.route.ts'
import { createLevel54RouteDriver, level54RouteInputs, runLevel54Route } from './level5-4.route.ts'
import { createTestB1RouteDriver, runTestB1Route, testB1RouteInputs } from './test/test-b-1.route.ts'
import { createTestB2RouteDriver, runTestB2Route, testB2RouteInputs } from './test/test-b-2.route.ts'
import { createTestB3RouteDriver, runTestB3Route, testB3RouteInputs } from './test/test-b-3.route.ts'
import { createTestB4RouteDriver, runTestB4Route, testB4RouteInputs } from './test/test-b-4.route.ts'

/** The Echo plan the live preview runs for `levelId`. Unknown levels place no Echo. */
export function autopilotPlanFor(levelId: string): EchoPlan {
  switch (levelId) {
    // The vault places one Echo per gap; the driver holds sprint, so the sprint list is the route.
    case '1-S':
      return LEVEL_1_S_ECHO_PLACEMENTS.sprint
    default:
      return null
  }
}

/** A level's own scripted clear: a fresh driver for a live run, the whole run, and its input stream. */
export interface LevelRoute {
  readonly driver: () => AutopilotDriver
  readonly run: (options?: Partial<ScriptedRunOptions>) => AutopilotRun
  readonly inputs: () => readonly SimInput[]
}

/** The levels the rightward autopilot cannot play: their way turns round, rides a moving Echo, climbs nets, rides Echoes onto ships, (World 3) warps back to a ghost, or (World 4) waits for a fan, an eel, a saw and a lift, or a timed door, or (World 5) turns round with one borrowed ghost per room. */
const ROUTES: Readonly<Record<string, LevelRoute>> = {
  '1-1': { driver: createLevel11RouteDriver, run: runLevel11Route, inputs: () => level11RouteInputs() },
  '1-2': { driver: createLevel12RouteDriver, run: runLevel12Route, inputs: () => level12RouteInputs() },
  '1-3': { driver: createLevel13RouteDriver, run: runLevel13Route, inputs: () => level13RouteInputs() },
  '1-4': { driver: createLevel14RouteDriver, run: runLevel14Route, inputs: () => level14RouteInputs() },
  '2-1': { driver: createLevel21RouteDriver, run: runLevel21Route, inputs: () => level21RouteInputs() },
  '2-2': { driver: createLevel22RouteDriver, run: runLevel22Route, inputs: () => level22RouteInputs() },
  '2-3': { driver: createLevel23RouteDriver, run: runLevel23Route, inputs: () => level23RouteInputs() },
  '2-4': { driver: createLevel24RouteDriver, run: runLevel24Route, inputs: () => level24RouteInputs() },
  '3-1': { driver: createLevel31RouteDriver, run: runLevel31Route, inputs: () => level31RouteInputs() },
  '3-2': { driver: createLevel32RouteDriver, run: runLevel32Route, inputs: () => level32RouteInputs() },
  '3-3': { driver: createLevel33RouteDriver, run: runLevel33Route, inputs: () => level33RouteInputs() },
  '3-4': { driver: createLevel34RouteDriver, run: runLevel34Route, inputs: () => level34RouteInputs() },
  '4-1': { driver: createLevel41RouteDriver, run: runLevel41Route, inputs: () => level41RouteInputs() },
  '4-2': { driver: createLevel42RouteDriver, run: runLevel42Route, inputs: () => level42RouteInputs() },
  '4-3': { driver: createLevel43RouteDriver, run: runLevel43Route, inputs: () => level43RouteInputs() },
  '4-4': { driver: createLevel44RouteDriver, run: runLevel44Route, inputs: () => level44RouteInputs() },
  '5-1': { driver: createLevel51RouteDriver, run: runLevel51Route, inputs: () => level51RouteInputs() },
  '5-2': { driver: createLevel52RouteDriver, run: runLevel52Route, inputs: () => level52RouteInputs() },
  '5-3': { driver: createLevel53RouteDriver, run: runLevel53Route, inputs: () => level53RouteInputs() },
  '5-4': { driver: createLevel54RouteDriver, run: runLevel54Route, inputs: () => level54RouteInputs() },
  // The bonus world's first room, B-1 The Bell Stair, as a test room: its designer route.
  'test-b-1': { driver: createTestB1RouteDriver, run: runTestB1Route, inputs: () => testB1RouteInputs() },
  // The bonus world's second room, B-2 The Sleeping Fountain, as a test room: its designer route.
  'test-b-2': { driver: createTestB2RouteDriver, run: runTestB2Route, inputs: () => testB2RouteInputs() },
  // The bonus world's third room, B-3 The Clockmaker's Yard, as a test room: its designer route.
  'test-b-3': { driver: createTestB3RouteDriver, run: runTestB3Route, inputs: () => testB3RouteInputs() },
  // The bonus world's fourth room, B-4 The Thirteenth Hour, as a test room: its designer route.
  'test-b-4': { driver: createTestB4RouteDriver, run: runTestB4Route, inputs: () => testB4RouteInputs() },
  // The bonus world's finished levels B-1 to B-4 are the same maps and the same routes as their
  // accepted rooms: the tile view's live preview and the scripted clear play them with these.
  'B-1': { driver: createTestB1RouteDriver, run: runTestB1Route, inputs: () => testB1RouteInputs() },
  'B-2': { driver: createTestB2RouteDriver, run: runTestB2Route, inputs: () => testB2RouteInputs() },
  'B-3': { driver: createTestB3RouteDriver, run: runTestB3Route, inputs: () => testB3RouteInputs() },
  'B-4': { driver: createTestB4RouteDriver, run: runTestB4Route, inputs: () => testB4RouteInputs() },
}

/** The scripted route `levelId` is played by, or undefined when the autopilot plays it. */
export function levelRouteFor(levelId: string): LevelRoute | undefined {
  return ROUTES[levelId]
}

/**
 * The scripted fight the live preview plays for a boss level, or undefined for every other level.
 * Only 1-B's Baron is fought in the preview: the scripted player clears his three rounds through the
 * real step, so the tile view shows the fight instead of an empty arena.
 */
export function previewBossFightFor(levelId: string): PreviewBossFight | undefined {
  return levelId === '1-B' ? createFistsPreviewDriver : undefined
}
