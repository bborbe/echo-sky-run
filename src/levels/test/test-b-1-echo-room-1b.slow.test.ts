// B-1's echo-room gate: room 1b (room index 1 of 7, rooms 0 to 6), with the full state budget.
// One room per file so the nightly's 12 slow parts can spread the rooms over their runners. The search
// carries a wall-clock limit (ROOM_TIME_LIMIT_MS): a room that cannot decide inside it is reported
// inconclusive with the time cap in its reason and the test fails with the room's name — never a pass,
// never a hang. The test's own timeout (20 min) is the backstop.
//
// The designer's run at the default budget passed room 0 (step 1a) and ran out on 1b, 2 and 3; 4, 5
// and 6 were not asked. Every room 1b to 6 must decide and pass: a fail is a real way without the Echo,
// an inconclusive means the budget or the time ran out and the room is unproven.

import { describe, expect, it } from 'vitest'
import { checkEchoRooms } from '../../toolkit/echo-room-check.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const ROOM = 1
const LABEL = '1b'
const FULL = 4_000_000
const ROOM_TIME_LIMIT_MS = 15 * 60_000

describe('B-1 echo-room gate: room 1b', () => {
  it(`room 1b (index ${ROOM}) decides within the full budget and passes`, () => {
    const started = Date.now()
    const report = checkEchoRooms(
      { rows: LEVEL_ROWS, rules: flagRules(LEVEL_META as never) },
      {
        rooms: [ROOM],
        retryCaps: { maxStates: 60_000, maxFrames: 900 },
        roomStateBudgets: { [ROOM]: FULL },
        roomTimeLimitMs: ROOM_TIME_LIMIT_MS,
      },
    )
    const r = report.rooms[0]!
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    // process.stdout, not console: vitest's default reporter drops a passing test's console lines.
    process.stdout.write(`B-1 echo-room ${LABEL} (room ${ROOM}): ${r.verdict}${r.reason !== null ? ` — ${r.reason}` : ''} | states ${r.states} | ${seconds} s\n`)
    expect(r.verdict, `room ${LABEL} (index ${ROOM}): ${r.reason ?? 'no reason'} | states ${r.states} | ${seconds} s`).toBe('pass')
  }, 20 * 60_000)
})
