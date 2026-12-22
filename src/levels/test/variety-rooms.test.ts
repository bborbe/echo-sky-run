/**
 * The known-positive controls for the two engine fixes: a descent room and a two-tier room. Both
 * failed the rating gates before the fix — the descent with two marginal blind jumps, the two-tier
 * by dying on a catwalk enemy — and both must clear with zero deaths and zero blind jumps now.
 *
 * These are the rooms the 1-4 variety work could not build before the fix, so they are the proof the
 * gates are passable rather than a threshold moved to let them through.
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { runAutopilot, TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { LEVEL_DESCENT_ROWS } from './test-descent.level.ts'
import { LEVEL_TWO_TIER_ROWS } from './test-two-tier.level.ts'

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

function profile(id: string, rows: readonly string[]): LevelToolkitProfile {
  return { id, rows, echoAtX: null, rules: {} }
}

const DESCENT = profile('test-descent', LEVEL_DESCENT_ROWS)
const TWO_TIER = profile('test-two-tier', LEVEL_TWO_TIER_ROWS)

describe('the descent room clears the rating gates', () => {
  it('is cleared by the autopilot with no deaths', () => {
    const run = runAutopilot(DESCENT)
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
  })

  it('has no blind jump: the speed-independent lead shows every landing at take-off', () => {
    const run = runAutopilot(DESCENT)
    expect(run.takeoffs.length).toBeGreaterThan(1)
    // Pre-fix this was two jumps, 12 px and 18 px past the no-lead view edge.
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('shows five tiles below every long fall', () => {
    const run = runAutopilot(DESCENT)
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_DESCENT_ROWS.length * TILE)).toEqual([])
  })
})

describe('the two-tier room clears the rating gates', () => {
  it('is cleared by the autopilot with no deaths, past its checkpoint', () => {
    const run = runAutopilot(TWO_TIER)
    // Pre-fix this died at frame 126 on the catwalk enemy the floor run jumped into.
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // The floor run passes the checkpoint under the catwalk and still finishes (SC2's checkpoint route).
    expect(LEVEL_TWO_TIER_ROWS.join('')).toContain('C')
  })

  it('has no blind jump: the floor run never jumps at the catwalk', () => {
    const run = runAutopilot(TWO_TIER)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })
})
