/**
 * The by-hand fine no-Echo search for B-4 "The Thirteenth Hour": one step and size per run, inputs
 * of 1, 2 and 6 frames with the sprint meter kept full (more than the game allows, so it can only
 * find more ways). Run it one at a time and store the printed line in
 * src/levels/test/test-b-4-no-echo-fine.ts (the fast test test-b-4-no-echo-fine.test.ts compares the
 * level's checksum with the stored one):
 *
 *   npm run no-echo-fine-b4 -- 2 small
 *   npm run no-echo-fine-b4 -- 2 super
 *   npm run no-echo-fine-b4 -- 3 super      (steps 2, 3, 4, 5: the steps that need the Echo; step 3
 *                                           has one search — flag 85 makes Pip Super on frame 1)
 */

import { TILE } from '../../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import { FINE_SEARCH, fineChecksum, fineOptions } from './test-b-4-no-echo-fine.ts'
import { flagRules } from '../level-rules.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag } from '../../toolkit/no-echo-ways.ts'

const args = process.argv.slice(2)
const mode = args[0]
const isSize = (s: string | undefined): s is 'small' | 'super' => s === 'small' || s === 'super'
if (!/^[2-5]$/.test(mode ?? '') || !isSize(args[1])) {
  console.error('usage: npm run no-echo-fine-b4 -- <2..5> <small|super>')
  process.exit(2)
}
if (mode === '3' && args[1] === 'small') {
  console.error('step 3 has one search: use super (flag 85 makes Pip Super on frame 1)')
  process.exit(2)
}
const holdsArg = process.env.FINE_HOLDS === '6' ? [6] : FINE_SEARCH.holds
const room = Number(mode)
const big = args[1] === 'super'
const w = noEchoWorld(LEVEL_ROWS, flagRules(LEVEL_META as never), [])
const next = w.starts[room + 1]
const target = next === undefined ? (s: any) => s.goalReached : (s: any) => s.respawn.x >= next * TILE
const r = searchNoEcho({ starts: startsAtFlag(w, room, big), target, ...fineOptions(holdsArg) })
const verdict = r.found ? 'found a way' : r.exhausted && r.unfinished === null ? 'frontier empty, nothing found' : `unfinished ${r.unfinished}`
console.log(
  JSON.stringify({
    key: `step ${room} ${big ? 'Super' : 'small'}`,
    states: r.states,
    found: r.found,
    exhausted: r.exhausted,
    unfinished: r.unfinished,
    verdict,
    holds: holdsArg.join(', '),
    seconds: Number(r.seconds.toFixed(1)),
    checksum: fineChecksum(LEVEL_ROWS, LEVEL_META),
  }),
)
