import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_1_S_PATH_PX } from './level1-S.level.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { jitterClear } from '../toolkit/jitter.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'
import { simRulesFor } from './sim-rules.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { TILE, WALK_MAX } from '../physics/constants.ts'

/** Level 1-S Relic Vault against the level toolkit, the same checks its siblings run. */
const VIEW_W = logicalViewWidth(960, 540)
const VIEW_H = 224
const LEVEL_BOTTOM = LEVEL_ROWS.length * TILE

describe('level 1-S passes the level toolkit', () => {
  it('is cleared by the autopilot on the populated level, with no deaths', () => {
    const run = runAutopilot(LEVEL_1_S_PROFILE)
    console.log('1-S', JSON.stringify({ won: run.won, deaths: run.deaths, frames: run.frames, echoes: run.echoesPlaced }))
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.frames).toBe(1823)
    expect(run.echoesPlaced).toBe(2)
    // One placement per gap, both declared in the profile.
    expect(run.echoPlacementsX).toHaveLength(2)
  })

  it('cannot be cleared without the Echo — a gap swallows the run', () => {
    const run = runAutopilot(LEVEL_1_S_PROFILE, { echoAtX: null })
    expect(run.won).toBe(false)
    expect(run.echoesPlaced).toBe(0)
  })

  it('has no blind jump and no unseen long fall', () => {
    const run = runAutopilot(LEVEL_1_S_PROFILE)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_BOTTOM)).toEqual([])
  })

  it('fuzz finds no soft-locks, overlaps or throws', () => {
    expect(fuzzLevel(LEVEL_ROWS, { rulesFor: () => simRulesFor('1-S') })).toEqual([])
  })

  it('has checkpoint gaps under 45 s and a fast respawn', () => {
    const report = checkpointReport(LEVEL_1_S_PROFILE)
    console.log('1-S checkpoints', JSON.stringify(report))
    expect(report.applicable).toBe(true)
    expect(report.gaps.every((g) => g.seconds <= 45)).toBe(true)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('still clears with every jump up to 3 frames late', () => {
    const report = jitterClear(LEVEL_1_S_PROFILE)
    console.log('1-S jitter', JSON.stringify(report))
    expect(report.passes).toBe(true)
    expect(report.perturbationReal).toBe(true)
  })

  it('walks a path that estimates inside the 60-120 s band', () => {
    const est = LEVEL_1_S_PATH_PX / (WALK_MAX * 60)
    console.log('1-S est seconds', est.toFixed(1))
    expect(est).toBeGreaterThanOrEqual(60)
    expect(est).toBeLessThanOrEqual(120)
  })
})
