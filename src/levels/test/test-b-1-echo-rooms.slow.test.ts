// B-1's echo-room gate, rooms 1b to 6, with the full state budget. The designer's run at the default
// budget passed room 0 (step 1a) and ran out on 1b, 2 and 3; 4, 5 and 6 were not asked. This runs on
// the slow tier: every room from 1b to 6 must decide and pass — a fail is a real way without the Echo,
// an inconclusive means the budget still ran out and the room is unproven.

import { describe, expect, it } from 'vitest'
import { checkEchoRooms } from '../../toolkit/echo-room-check.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'

const FULL = 4_000_000

describe('B-1 echo-room gate, rooms 1b to 6 (full budget)', () => {
  it('every room 1b to 6 decides within the full budget and passes', () => {
    const report = checkEchoRooms(
      { rows: LEVEL_ROWS, rules: flagRules(LEVEL_META as never) },
      {
        rooms: [1, 2, 3, 4, 5, 6],
        retryCaps: { maxStates: 60_000, maxFrames: 900 },
        roomStateBudgets: { 1: FULL, 2: FULL, 3: FULL, 4: FULL, 5: FULL, 6: FULL },
      },
    )
    // eslint-disable-next-line no-console
    console.log(
      `B-1 echo-room gate (rooms 1b-6):\n${report.rooms.map((r) => `room ${r.room}: ${r.verdict}${r.reason !== null ? ` — ${r.reason}` : ''}`).join('\n')}`,
    )
    for (const room of report.rooms) {
      expect(room.verdict, `room ${room.room}: ${room.reason ?? ''}`).toBe('pass')
    }
  }, 3_600_000)
})
