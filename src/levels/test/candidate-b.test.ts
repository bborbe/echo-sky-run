import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_DECOY_SAWTOOTH_PATH_PX } from './test-decoy-sawtooth.level.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { checkpointReport } from '../../toolkit/checkpoints.ts'
import { jitterClear } from '../../toolkit/jitter.ts'
import { encounterList, firstLethalBeforeSafe } from '../../toolkit/encounters.ts'
import { profileMap, type LevelToolkitProfile } from '../../toolkit/level.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TILE, WALK_MAX } from '../../physics/constants.ts'

/** The second full candidate (sawtooth) against the same agent-side checks as the first. */
const PROFILE: LevelToolkitProfile = { id: 'test-decoy-sawtooth', rows: LEVEL_ROWS, echoAtX: null, rules: {} }
const VIEW_W = logicalViewWidth(960, 540)
const VIEW_H = 224
const LEVEL_BOTTOM = LEVEL_ROWS.length * TILE

describe('1-4 candidate B (sawtooth): agent-side checks', () => {
  it('clears with the decoy, and the decoy is required', () => {
    const run = runAutopilot(PROFILE)
    console.log('candidate-b', JSON.stringify({ won: run.won, deaths: run.deaths, frames: run.frames, echoes: run.echoesPlaced }))
    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBeGreaterThanOrEqual(1)

    const noDecoy = runAutopilot(PROFILE, { decoy: false })
    expect(noDecoy.won).toBe(false)
  })

  it('has no blind jumps and no unseen long falls', () => {
    const run = runAutopilot(PROFILE)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_BOTTOM)).toEqual([])
  })

  it('fuzz finds no soft-locks, overlaps or throws', () => {
    expect(fuzzLevel(LEVEL_ROWS, { rulesFor: () => ({}) })).toEqual([])
  })

  it('checkpoint gaps under 45 s, fast respawn', () => {
    const report = checkpointReport(PROFILE)
    console.log('candidate-b checkpoints', JSON.stringify(report))
    expect(report.applicable).toBe(true)
    expect(report.passes).toBe(true)
  })

  it('clears with every jump up to 3 frames late', () => {
    const report = jitterClear(PROFILE)
    console.log('candidate-b jitter', JSON.stringify(report))
    expect(report.passes).toBe(true)
    expect(report.perturbationReal).toBe(true)
  })

  it('has no lethal encounter before a safe one', () => {
    expect(firstLethalBeforeSafe(encounterList(profileMap(PROFILE)))).toEqual([])
  })

  it('walks a path that estimates inside the 60-120 s band', () => {
    const est = LEVEL_DECOY_SAWTOOTH_PATH_PX / (WALK_MAX * 60)
    console.log('candidate-b est seconds', est.toFixed(1))
    expect(est).toBeGreaterThanOrEqual(60)
    expect(est).toBeLessThanOrEqual(120)
  })
})
