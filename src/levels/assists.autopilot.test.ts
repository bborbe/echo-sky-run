import { describe, expect, it } from 'vitest'
import type { Assists } from '../game/assists.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_1_1_ECHO_AT_X, LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { LEVEL_1_3_PROFILE } from './level1-3.route.ts'

/** Every assist on at once — the state a player who needs help actually plays in. */
const ALL_ASSISTS: Assists = { invincible: true, longEcho: true, recharge: true, skip: true }

const LEVELS: readonly LevelToolkitProfile[] = [
  { id: '1-1', rows: LEVEL_1_1_ROWS, echoAtX: LEVEL_1_1_ECHO_AT_X },
  { id: '1-2', rows: LEVEL_1_2_ROWS, echoAtX: null },
  LEVEL_1_3_PROFILE,
]

describe('assists never block completion', () => {
  for (const level of LEVELS) {
    it(`clears level ${level.id} with every assist on`, () => {
      // The same autopilot, the same route — only the assist value differs from the control below.
      const run = runAutopilot(level, { sprint: false, assists: ALL_ASSISTS })
      expect(run.won).toBe(true)
    })
  }

  it('clears the same levels with the assists off, so the assertion above can distinguish', () => {
    for (const level of LEVELS) {
      expect(runAutopilot(level, { sprint: false }).won).toBe(true)
    }
  })
})
