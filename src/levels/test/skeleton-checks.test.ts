import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_DECOY_GUARD_PATH_PX } from './test-decoy-guard.level.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TILE, WALK_MAX } from '../../physics/constants.ts'

/**
 * The agent-side checks that do not depend on the decoy or piston strategy: blind jumps (E), the
 * long-fall half of E, fuzz (K), and the walked-path length estimate. Run on the validated skeleton
 * so the parts of the scorecard that are already buildable carry real numbers.
 */
const PROFILE: LevelToolkitProfile = { id: 'test-decoy-guard', rows: LEVEL_ROWS, echoAtX: null }
const VIEW_W = logicalViewWidth(960, 540)
const VIEW_H = 224
const LEVEL_BOTTOM = LEVEL_ROWS.length * TILE

describe('1-4 skeleton: agent-side checks', () => {
  it('has zero blind jumps on the autopilot route', () => {
    const run = runAutopilot(PROFILE)
    expect(run.won).toBe(true)
    const blind = blindJumps(run.takeoffs, VIEW_W)
    console.log('blind jumps', JSON.stringify(blind))
    expect(blind).toEqual([])
  })

  it('has zero unseen long falls', () => {
    const run = runAutopilot(PROFILE)
    const falls = unseenFalls(run.takeoffs, VIEW_H, LEVEL_BOTTOM)
    console.log('unseen falls', JSON.stringify(falls))
    expect(falls).toEqual([])
  })

  it('fuzz finds no soft-locks, overlaps or throws', () => {
    const findings = fuzzLevel(LEVEL_ROWS)
    console.log('fuzz findings', JSON.stringify(findings))
    expect(findings).toEqual([])
  })

  it('walks a path that estimates inside the 60-120 s band', () => {
    const est = LEVEL_DECOY_GUARD_PATH_PX / (WALK_MAX * 60)
    console.log('est seconds', est.toFixed(1))
    expect(est).toBeGreaterThanOrEqual(60)
    expect(est).toBeLessThanOrEqual(120)
  })
})
