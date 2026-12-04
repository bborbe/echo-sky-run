/**
 * The no-fail decoy intro's own gate: the room clears with no hazard, and the caged Chaser-Bot never
 * reads as a tail — `chaserBehind` false on every frame of the autopilot's run.
 *
 * This is 1-4's SC3 in the only form the engine can hold it: a bot walled into its own cell on the
 * shelf, which the player may study but can never be caught by. The check ships with its known
 * positive — the same room with the cage's right wall removed, where the bot walks out and does read
 * as behind — so a predicate that had simply stopped firing could not pass it.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS } from './test-decoy-intro.level.ts'
import { LEVEL_1_4_CAGE_WALLS, LEVEL_1_4_SHELF } from '../level1-4.level.ts'
import { autopilotDecision, chaserBehind, runAutopilot } from '../../toolkit/autopilot.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'

const PROFILE: LevelToolkitProfile = { id: 'test-decoy-intro', rows: LEVEL_ROWS, echoAtX: null }
const MAX_FRAMES = 4000

/** Frames the run had `chaserBehind` true, with the run's own verdict. */
interface BehindTrace {
  readonly won: boolean
  readonly deaths: number
  readonly frames: number
  readonly behindFrames: readonly number[]
}

/** Play the room through the real `stepSim`, recording every frame the tail test fired. */
function traceBehind(rows: readonly string[]): BehindTrace {
  const sim = createSim(parseLevel(rows))
  let echoUsed = false
  const behindFrames: number[] = []
  for (let frame = 0; frame < MAX_FRAMES; frame++) {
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
    if (chaserBehind(sim)) behindFrames.push(frame)
    if (sim.goalReached) return { won: true, deaths: sim.deaths, frames: frame + 1, behindFrames }
    if (sim.deaths > 0) return { won: false, deaths: sim.deaths, frames: frame + 1, behindFrames }
  }
  return { won: false, deaths: sim.deaths, frames: MAX_FRAMES, behindFrames }
}

/**
 * The room with its cage opened: the right wall is removed, so the bot can walk out along the shelf.
 * This is the positive control for the per-frame assertion.
 */
function openCage(rows: readonly string[]): readonly string[] {
  const row = LEVEL_1_4_SHELF.row - 1
  const rightWall = Math.max(...LEVEL_1_4_CAGE_WALLS)
  return rows.map((line, index) => {
    if (index !== row) return line
    return line.slice(0, rightWall) + '.' + line.slice(rightWall + 1)
  })
}

/**
 * Pip standing on the shelf at `col`, so the predicate can be read without a run. Static on purpose:
 * a dynamic control is confounded by the freed bot catching Pip from the front, which never puts it
 * behind him and so never exercises the tail test at all.
 */
function standOnShelf(rows: readonly string[], col: number) {
  const sim = createSim(parseLevel(rows))
  sim.player.x = col * TILE
  sim.player.y = LEVEL_1_4_SHELF.row * TILE - sim.player.h
  return sim
}

describe('the 1-4 no-fail decoy intro', () => {
  it('clears with no hazard and no deaths', () => {
    const run = runAutopilot(PROFILE)
    console.log('decoy-intro', JSON.stringify({ won: run.won, deaths: run.deaths, frames: run.frames }))
    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
  })

  it('never reads the caged bot as a tail — chaserBehind is false on every frame', () => {
    const trace = traceBehind(LEVEL_ROWS)
    console.log('decoy-intro behind', JSON.stringify({ frames: trace.frames, behind: trace.behindFrames }))
    expect(trace.won).toBe(true)
    expect(trace.deaths).toBe(0)
    expect(trace.behindFrames).toEqual([])
  })

  it('reads the same bot as behind once the cage is opened — the positive control', () => {
    // Pip on the shelf, right of the cage. The wall at col 3 is the only difference between the two
    // reads, so a predicate that had stopped firing could not pass this pair.
    expect(chaserBehind(standOnShelf(LEVEL_ROWS, 4))).toBe(false)
    expect(chaserBehind(standOnShelf(openCage(LEVEL_ROWS), 4))).toBe(true)
  })
})
