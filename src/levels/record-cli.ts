/**
 * `make record LEVEL=<id>` — re-record a level's golden replay.
 *
 *   node --experimental-strip-types src/levels/record-cli.ts 1-2
 *
 * The autopilot, or the level's own scripted route where it has one (1-1 to 1-4, 2-1 to 2-4, 3-1 to 3-4, 4-1 to 4-4 and 5-1), clears the level's
 * enemy-free map (3-3 and 5-1 their own maps, which cannot be cleared without their slimes, beetles and turtle), its per-frame input stream is captured, and the run is re-derived through `recordRun` (frames and finish come out of the physics, not out of the
 * bot). The fixture `src/levels/level<id>.replay.ts` is rewritten in place.
 *
 * Re-record after an intended physics or geometry change, and review the fixture diff — a fixture
 * updated without a look is a test that no longer guards anything (`AGENTS.md`).
 *
 * Exit codes: 0 written; 2 usage error; 3 the autopilot does not clear the map.
 */

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { LEVEL_1_1_PROFILE } from './level1-1.route.ts'
import { LEVEL_1_2_PROFILE } from './level1-2.route.ts'
import { LEVEL_1_3_PROFILE } from './level1-3.route.ts'
import { LEVEL_1_4_PROFILE } from './level1-4.route.ts'
import { LEVEL_2_1_PROFILE } from './level2-1.route.ts'
import { LEVEL_2_2_PROFILE } from './level2-2.route.ts'
import { LEVEL_2_3_PROFILE } from './level2-3.route.ts'
import { LEVEL_2_4_PROFILE } from './level2-4.route.ts'
import { LEVEL_3_1_PROFILE } from './level3-1.route.ts'
import { LEVEL_3_2_PROFILE } from './level3-2.route.ts'
import { LEVEL_3_3_PROFILE } from './level3-3.route.ts'
import { LEVEL_3_3_ROWS } from './level3-3.level.ts'
import { LEVEL_3_4_PROFILE } from './level3-4.route.ts'
import { levelRouteFor } from './autopilot-routes.ts'
import { LEVEL_4_1_PROFILE } from './level4-1.route.ts'
import { LEVEL_4_2_PROFILE } from './level4-2.route.ts'
import { LEVEL_4_3_PROFILE } from './level4-3.route.ts'
import { LEVEL_4_4_PROFILE } from './level4-4.route.ts'
import { LEVEL_5_1_PROFILE } from './level5-1.route.ts'
import { LEVEL_5_1_ROWS } from './level5-1.level.ts'
import { LEVEL_5_2_PROFILE } from './level5-2.route.ts'
import { LEVEL_5_2_ROWS } from './level5-2.level.ts'
import { LEVEL_5_3_PROFILE } from './level5-3.route.ts'
import { LEVEL_5_3_ROWS } from './level5-3.level.ts'
import { LEVEL_5_4_PROFILE } from './level5-4.route.ts'
import { LEVEL_5_4_ROWS } from './level5-4.level.ts'
import { TEST_B_1_PROFILE } from './test/test-b-1.route.ts'
import { LEVEL_ROWS as TEST_B_1_ROWS } from './test/test-b-1.level.ts'
import { TEST_B_2_PROFILE } from './test/test-b-2.route.ts'
import { LEVEL_ROWS as TEST_B_2_ROWS } from './test/test-b-2.level.ts'
import { TEST_B_3_PROFILE } from './test/test-b-3.route.ts'
import { LEVEL_ROWS as TEST_B_3_ROWS } from './test/test-b-3.level.ts'
import { TEST_B_4_PROFILE } from './test/test-b-4.route.ts'
import { LEVEL_ROWS as TEST_B_4_ROWS } from './test/test-b-4.level.ts'
import { recordLevelRun } from './record.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'

/**
 * The levels with a golden replay the recorder produces. 1-1's fixture carries no section frames: its
 * route crosses the bounds twice, out and back.
 */
const PROFILES: ReadonlyMap<string, LevelToolkitProfile> = new Map([
  ['1-1', { ...LEVEL_1_1_PROFILE, sectionBounds: undefined }],
  ['1-2', LEVEL_1_2_PROFILE],
  ['1-3', LEVEL_1_3_PROFILE],
  ['1-4', LEVEL_1_4_PROFILE],
  ['2-1', LEVEL_2_1_PROFILE],
  ['2-2', LEVEL_2_2_PROFILE],
  ['2-3', LEVEL_2_3_PROFILE],
  ['2-4', LEVEL_2_4_PROFILE],
  ['3-1', LEVEL_3_1_PROFILE],
  ['3-2', LEVEL_3_2_PROFILE],
  ['3-3', LEVEL_3_3_PROFILE],
  ['3-4', LEVEL_3_4_PROFILE],
  ['4-1', LEVEL_4_1_PROFILE],
  ['4-2', LEVEL_4_2_PROFILE],
  ['4-3', LEVEL_4_3_PROFILE],
  ['4-4', LEVEL_4_4_PROFILE],
  ['5-1', LEVEL_5_1_PROFILE],
  ['5-2', LEVEL_5_2_PROFILE],
  ['5-3', LEVEL_5_3_PROFILE],
  ['5-4', LEVEL_5_4_PROFILE],
  ['test-b-1', TEST_B_1_PROFILE],
  ['test-b-2', TEST_B_2_PROFILE],
  ['test-b-3', TEST_B_3_PROFILE],
  ['test-b-4', TEST_B_4_PROFILE],
])

function usage(message: string): never {
  process.stderr.write(`${message}\nusage: record <level-id>   known: ${[...PROFILES.keys()].join(', ')}\n`)
  process.exit(2)
}

const id = process.argv[2]
if (id === undefined || id.startsWith('--')) usage('missing level id')
const profile = PROFILES.get(id)
if (profile === undefined) usage(`no recorder profile for level ${id}`)

let recorded
try {
  const route = levelRouteFor(id)
  // 3-3's Mirror-Slimes, 5-1's Royal Beetles and turtle, and 5-2's Royal Chasers, Royal Beetle and containers
  // are the levels' mechanisms, so their runs are recorded on their own populated rows.
  const mapRows = id === '3-3' ? LEVEL_3_3_ROWS : id === '5-1' ? LEVEL_5_1_ROWS : id === '5-2' ? LEVEL_5_2_ROWS : id === '5-3' ? LEVEL_5_3_ROWS : id === '5-4' ? LEVEL_5_4_ROWS : id === 'test-b-1' ? TEST_B_1_ROWS : id === 'test-b-2' ? TEST_B_2_ROWS : id === 'test-b-3' ? TEST_B_3_ROWS : id === 'test-b-4' ? TEST_B_4_ROWS : undefined
  recorded = route === undefined ? recordLevelRun(profile, undefined, mapRows) : recordLevelRun(profile, (rows, record) => route.run({ rows, record }), mapRows)
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(3)
}

const testRoom = id.startsWith('test-')
const name = testRoom ? `TEST_${id.slice(5).toUpperCase().replaceAll('-', '_')}_REPLAY` : `LEVEL_${id.replace('-', '_')}_REPLAY`
const sections =
  recorded.sections === undefined
    ? ''
    : `  /** The frame each declared section bound was crossed at — the per-section checkpoints. */
  sections: [
${recorded.sections
  .map((section) => `    { index: ${section.index}, bound: ${section.bound}, frame: ${section.frame === null ? 'null' : section.frame} },`)
  .join('\n')}
  ],
`
const testFile = testRoom ? `test/${id}.replay.test.ts` : `level${id}.replay.test.ts`
const body = `// AUTO-GENERATED by src/levels/record-cli.ts — a recorded level ${id} run, replayed frame-exactly by
// ${testFile}. Do not hand-edit: re-record instead (\`make record LEVEL=${id}\`).
//
// The input is run-length encoded, one 6-bit code per frame: 1 right, 2 jump, 4 jumpPressed,
// 8 sprint, 16 echoPressed, 32 left. \`replay-format.ts\` owns the format.

export const ${name} = {
  /** Per-frame input, RLE-encoded as \`<count>x<code>\` runs. */
  inputs: '${recorded.inputs}',
  /** Frames the recorded run took to touch the flag. */
  frames: ${recorded.frames},
  /** The exact state on the frame the flag was touched — a physics change must move all of it. */
  finish: {
    x: ${recorded.finish.x},
    y: ${recorded.finish.y},
    vx: ${recorded.finish.vx},
    vy: ${recorded.finish.vy},
    score: ${recorded.finish.score},
    deaths: ${recorded.finish.deaths},
  },
${sections}} as const
`

const here = dirname(fileURLToPath(import.meta.url))
const path = testRoom ? join(here, 'test', `${id}.replay.ts`) : join(here, `level${id}.replay.ts`)
writeFileSync(path, body)
process.stdout.write(`wrote ${path} — ${recorded.frames} frames, finish (${recorded.finish.x}, ${recorded.finish.y})\n`)
