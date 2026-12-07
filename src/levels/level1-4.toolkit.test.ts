import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_1_4_PATH_PX, LEVEL_1_4_SHELF } from './level1-4.level.ts'
import { autopilotDecision, chaserBehind, runAutopilot } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { jitterClear } from '../toolkit/jitter.ts'
import { type LevelToolkitProfile } from '../toolkit/level.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { TILE, WALK_MAX } from '../physics/constants.ts'

/** Level 1-4 Piston Works against the level toolkit, the same checks its siblings run. */
const PROFILE: LevelToolkitProfile = { id: '1-4', rows: LEVEL_ROWS, echoAtX: null }
const VIEW_W = logicalViewWidth(960, 540)
const VIEW_H = 224
const LEVEL_BOTTOM = LEVEL_ROWS.length * TILE

describe('level 1-4 passes the level toolkit', () => {
  it('is cleared by the autopilot on the populated level, with no deaths', () => {
    const run = runAutopilot(PROFILE)
    console.log('1-4', JSON.stringify({ won: run.won, deaths: run.deaths, frames: run.frames, echoes: run.echoesPlaced }))
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.frames).toBe(1588)
    expect(run.echoesPlaced).toBeGreaterThanOrEqual(1)
  })

  it('cannot be cleared without the decoy — the bot catches Pip', () => {
    const run = runAutopilot(PROFILE, { decoy: false })
    expect(run.won).toBe(false)
    expect(run.echoesPlaced).toBe(0)
  })

  it('has no blind jump and no unseen long fall', () => {
    const run = runAutopilot(PROFILE)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_BOTTOM)).toEqual([])
  })

  it('fuzz finds no soft-locks, overlaps or throws', () => {
    expect(fuzzLevel(LEVEL_ROWS)).toEqual([])
  })

  it('has checkpoint gaps under 45 s and a fast respawn', () => {
    const report = checkpointReport(PROFILE)
    console.log('1-4 checkpoints', JSON.stringify(report))
    expect(report.applicable).toBe(true)
    expect(report.gaps.every((g) => g.seconds <= 45)).toBe(true)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('still clears with every jump up to 3 frames late', () => {
    const report = jitterClear(PROFILE)
    console.log('1-4 jitter', JSON.stringify(report))
    expect(report.passes).toBe(true)
    expect(report.perturbationReal).toBe(true)
  })

  it('never reads a shelf-lane bot as a tail', () => {
    // On every frame the tail test fires, remove the shelf-lane bots (the back half's drop-shelf bot)
    // and re-read: if it still fires, a floor bot is the trigger. A shelf bot that leaked into the
    // read would spend the Echo where it never goes and show up here.
    const sim = createSim(parseLevel(LEVEL_ROWS))
    let echoUsed = false
    let fired = 0
    let shelfTriggered = 0
    for (let frame = 0; frame < 3000; frame++) {
      const decision = autopilotDecision(sim, null, echoUsed)
      echoUsed = decision.echoUsed
      stepSim(sim, {
        left: false,
        right: decision.right,
        jump: true,
        jumpPressed: decision.jumpPressed,
        sprint: true,
        echoPressed: decision.echoPressed,
      })
      if (chaserBehind(sim)) {
        fired += 1
        const all = sim.enemies.enemies
        sim.enemies.enemies = all.filter(
          (enemy) => !(enemy.kind === 'chaser-bot' && enemy.y < LEVEL_1_4_SHELF.row * TILE),
        )
        const stillBehind = chaserBehind(sim)
        sim.enemies.enemies = all
        if (!stillBehind) shelfTriggered += 1
      }
      if (sim.goalReached || sim.deaths > 0) break
    }
    console.log('1-4 shelf-bot reads', JSON.stringify({ fired, shelfTriggered }))
    expect(fired).toBeGreaterThan(0)
    expect(shelfTriggered).toBe(0)
  })

  it('walks a path that estimates inside the 60-120 s band', () => {
    const est = LEVEL_1_4_PATH_PX / (WALK_MAX * 60)
    console.log('1-4 est seconds', est.toFixed(1))
    expect(est).toBeGreaterThanOrEqual(60)
    expect(est).toBeLessThanOrEqual(120)
  })

})
