/**
 * The level toolkit, applied to 2-4 — the exam that combines the world's three ideas.
 *
 * Each `cannot …` test is one of SC4's three skip tests: the level must fail when the Echo is static,
 * when no Echo is placed at all, and when the decoy is never used. A combination a solution can skip
 * is not a combination, so each of the three is removed in turn and the level has to break.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_2_4_ECHO_AT_X, LEVEL_2_4_ECHO_AT_Y, LEVEL_2_4_ROWS } from './level2-4.level.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'

const LEVEL: LevelToolkitProfile = {
  id: '2-4',
  rows: LEVEL_2_4_ROWS,
  echoAtX: LEVEL_2_4_ECHO_AT_X,
  echoAtY: LEVEL_2_4_ECHO_AT_Y,
  echoPlacements: {
    sprint: [LEVEL_2_4_ECHO_AT_X, LEVEL_2_4_ECHO_AT_X],
    noSprint: [LEVEL_2_4_ECHO_AT_X, LEVEL_2_4_ECHO_AT_X],
  },
}

describe('level 2-4 passes the level toolkit', () => {
  it('is cleared by the autopilot, with no deaths', () => {
    const run = runAutopilot(LEVEL)
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
  }, 60_000)

  it('cannot be finished with static Echoes', () => {
    const run = runAutopilot(LEVEL, { rules: {} })
    expect(run.won).toBe(false)
  }, 60_000)

  it('cannot be finished when no Echo is placed at all', () => {
    const run = runAutopilot({ ...LEVEL, echoAtX: null }, { echoAtX: null })
    expect(run.won).toBe(false)
  }, 60_000)

  it('cannot be finished when the decoy is never used', () => {
    const run = runAutopilot(LEVEL, { decoy: false })
    expect(run.won).toBe(false)
  }, 60_000)
})
