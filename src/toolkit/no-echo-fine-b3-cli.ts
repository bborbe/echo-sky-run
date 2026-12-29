/**
 * The by-hand fine no-Echo search for B-3 "The Clockmaker's Yard": one step and size per run, inputs
 * of 1, 2 and 6 frames with the sprint meter kept full, on the rows with every saw removed
 * (BLADE_FREE_ROWS). Run it one at a time and store the printed line in
 * src/levels/test/test-b-3-no-echo-fine.ts:
 *
 *   npm run no-echo-fine-b3 -- 4 super
 */

import { TILE } from '../physics/constants.ts'
import { FINE_HOLDS, FINE_VERDICT, BLADE_FREE_ROWS, fineChecksum, fineOptions } from '../levels/test/test-b-3-no-echo-fine.ts'
import { LEVEL_META, LEVEL_ROWS } from '../levels/test/test-b-3.level.ts'
import { flagRules } from '../levels/level-rules.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag } from './no-echo-ways.ts'

const args = process.argv.slice(2)
const room = Number(args[0])
const size = args[1]
if (!/^[1-6]$/.test(args[0] ?? '') || (size !== 'small' && size !== 'super')) {
  console.error('usage: npm run no-echo-fine-b3 -- <1..6> <small|super>')
  process.exit(2)
}
const big = size === 'super'
const holds = process.env.FINE_HOLDS === '6' ? [6] : FINE_HOLDS
const w = noEchoWorld(BLADE_FREE_ROWS, flagRules(LEVEL_META as never), [])
const next = w.starts[room] // room is 1-based here; the next flag of step `room` is starts[room]
const target = next === undefined ? (s: any) => s.goalReached : (s: any) => s.respawn.x >= next * TILE
const r = searchNoEcho({ starts: startsAtFlag(w, room - 1, big, true), target, ...fineOptions(holds) })
const verdict = r.found ? 'found a way' : r.exhausted && r.unfinished === null ? FINE_VERDICT : `unfinished ${r.unfinished}`
console.log(
  JSON.stringify({
    key: `step ${room} ${big ? 'Super' : 'small'}`,
    states: r.states,
    found: r.found,
    exhausted: r.exhausted,
    unfinished: r.unfinished,
    verdict,
    holds: holds.join(', '),
    seconds: Number(r.seconds.toFixed(1)),
    checksum: fineChecksum(LEVEL_ROWS, LEVEL_META),
  }),
)
