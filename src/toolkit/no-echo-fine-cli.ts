/**
 * The by-hand fine no-Echo search for B-2 "The Sleeping Fountain": one step and size per run, inputs
 * of 1, 2 and 6 frames with the sprint meter kept full (more than the game allows, so it can only
 * find more ways). Run it one at a time and store the printed line in
 * src/levels/test/test-b-2-no-echo-fine.ts (the fast test test-b-2-no-echo-fine.test.ts compares the
 * level's checksum with the stored one):
 *
 *   npm run no-echo-fine -- 3 small
 *   npm run no-echo-fine -- 3 super
 *   npm run no-echo-fine -- back 157.2 super     (step 6 from the water back to the bank)
 *
 * Step 6 Super alone takes about 17 minutes on the laptop (1.9M states); the nightly runs the
 * coarser 6-frame search instead (`holds=6`).
 */

import { TILE } from '../physics/constants.ts'
import { BACK_VERDICT, FINE_HOLDS, FINE_VERDICT, fineChecksum } from '../levels/test/test-b-2-no-echo-fine.ts'
import { backSearch } from '../levels/test/test-b-2-step6-back.ts'
import { LEVEL_META, LEVEL_ROWS } from '../levels/test/test-b-2.level.ts'
import { flagRules } from '../levels/level-rules.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag } from './no-echo-ways.ts'

const args = process.argv.slice(2)
const mode = args[0]
const isSize = (s: string | undefined): s is 'small' | 'super' => s === 'small' || s === 'super'
const ok = mode === 'back' ? isSize(args[2]) && Number.isFinite(Number(args[1])) : /^[1-7]$/.test(mode ?? '') && isSize(args[1])
if (!ok) {
  console.error('usage: npm run no-echo-fine -- <1..7> <small|super>   or   npm run no-echo-fine -- back <col> <small|super>')
  process.exit(2)
}
const holdsArg = process.env.FINE_HOLDS === '6' ? [6] : FINE_HOLDS

/** The verdict words stored in test-b-2-no-echo-fine.ts: the same words in the tool and the file. */
function report(key: string, r: ReturnType<typeof searchNoEcho>, foundVerdict: string): void {
  const verdict = r.found ? foundVerdict : r.exhausted && r.unfinished === null ? FINE_VERDICT : `unfinished ${r.unfinished}`
  console.log(
    JSON.stringify({
      key,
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
}

if (mode === 'back') {
  const col = Number(args[1])
  const sizeArg = args[2] as 'small' | 'super'
  const r = backSearch(col, sizeArg === 'super', holdsArg, false, 25 * 60_000)
  report(`back col ${col} ${sizeArg}`, r, BACK_VERDICT)
} else {
  const room = Number(mode) - 1
  const big = args[1] === 'super'
  const w = noEchoWorld(LEVEL_ROWS, flagRules(LEVEL_META as never), [])
  const next = w.starts[room + 1]
  const target = next === undefined ? (s: any) => s.goalReached : (s: any) => s.respawn.x >= next * TILE
  const r = searchNoEcho({
    starts: startsAtFlag(w, room, big),
    target,
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: holdsArg,
    maxStates: 2_000_000,
    maxMs: 25 * 60_000,
    maxFrames: 400,
  })
  report(`step ${room + 1} ${big ? 'Super' : 'small'}`, r, FINE_VERDICT)
}
