import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_1_4_PATH_PX, LEVEL_1_4_SHELF, LEVEL_META } from './level1-4.level.ts'
import { profileRules } from './level-rules.ts'
import { autopilotDecision, runAutopilot } from '../toolkit/autopilot.ts'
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
const PROFILE: LevelToolkitProfile = { id: '1-4', rows: LEVEL_ROWS, echoAtX: null, rules: profileRules(LEVEL_META) }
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
    expect(run.frames).toBe(1615)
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
    expect(fuzzLevel(LEVEL_ROWS, { rulesFor: () => profileRules(LEVEL_META) })).toEqual([])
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

  it('spends the Echo on the lead-in bot under the rehearsal deck, never on a bot above it', () => {
    // The decoy is spent on the lead-in Chaser-Bot on the open floor beneath the deck. A bot above
    // the deck would read as overhead, not a tail — the removed cage's shape. Capture the enemies at
    // the decision frame that places the Echo and assert which lane the tail bot is in.
    const sim = createSim(parseLevel(LEVEL_ROWS))
    let echoUsed = false
    let placedAt: readonly { x: number; y: number }[] | null = null
    for (let frame = 0; frame < 3000; frame++) {
      const decision = autopilotDecision(sim, null, echoUsed)
      echoUsed = decision.echoUsed
      if (decision.echoPressed && placedAt === null) {
        placedAt = sim.enemies.enemies
          .filter((enemy) => enemy.kind === 'chaser-bot' && !enemy.dead)
          .map((enemy) => ({ x: enemy.x, y: enemy.y }))
      }
      stepSim(sim, {
        left: false,
        right: decision.right,
        jump: true,
        jumpPressed: decision.jumpPressed,
        sprint: true,
        echoPressed: decision.echoPressed,
      })
      if (sim.goalReached || sim.deaths > 0) break
    }
    expect(placedAt).not.toBeNull()
    // The lead-in bot is the only chaser-bot left of col 25 — the others sit in the back half.
    const tail = (placedAt ?? []).filter((bot) => bot.x < 400)
    console.log('1-4 echo-spend bots', JSON.stringify(placedAt))
    expect(tail.length).toBe(1)
    expect(tail[0].y).toBeGreaterThanOrEqual(LEVEL_1_4_SHELF.row * TILE)
  })

  it('walks a path that estimates inside the 60-120 s band', () => {
    const est = LEVEL_1_4_PATH_PX / (WALK_MAX * 60)
    console.log('1-4 est seconds', est.toFixed(1))
    expect(est).toBeGreaterThanOrEqual(60)
    expect(est).toBeLessThanOrEqual(120)
  })

})
