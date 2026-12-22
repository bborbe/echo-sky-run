import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_1_ECHO_AT_X, OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { createLevel11RouteDriver, LEVEL_1_1_PROFILE } from '../levels/level1-1.route.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { LevelToolkitProfile, ScriptedDriver } from './level.ts'
import {
  CHECKPOINT_GAP_MAX_S,
  checkpointGaps,
  checkpointReport,
  respawnCols,
  respawnToControlFrames,
} from './checkpoints.ts'

const LEVEL_1_1: LevelToolkitProfile = {
  id: '1-1',
  rows: OLD_LEVEL_1_1_ROWS,
  echoAtX: OLD_LEVEL_1_1_ECHO_AT_X,
  rules: {},
}

/** A flat strip: spawn at column 2, the goal at `goalCol`, solid floor all the way. */
function flatStrip(goalCol: number): LevelToolkitProfile {
  const cols = goalCol + 2
  const top = Array.from({ length: cols }, (_, col) =>
    col === 2 ? 'S' : col === goalCol ? 'F' : '.',
  ).join('')
  return { id: 'flat', rows: [top, '#'.repeat(cols)], echoAtX: null, rules: {} }
}

/** The goal behind a wall taller than a sprint jump, so the route can never finish. */
function walledGoal(): LevelToolkitProfile {
  const cols = 30
  const top = Array.from({ length: cols }, (_, col) =>
    col === 0 ? 'S' : col === 25 ? 'F' : '.',
  ).join('')
  const wall = Array.from({ length: cols }, (_, col) => (col === 10 ? '#' : '.')).join('')
  return {
    id: 'walled',
    rows: [top, wall, wall, wall, wall, wall, wall, '#'.repeat(cols)],
    echoAtX: null,
    rules: {},
  }
}

describe('the checkpoint-gap check', () => {
  it('passes 1-1: both respawn gaps are under 45 s', () => {
    const report = checkpointReport(LEVEL_1_1)

    expect(report.applicable).toBe(true)
    expect(report.gaps).toHaveLength(2)
    for (const gap of report.gaps) {
      expect(gap.seconds).toBeGreaterThan(0)
      expect(gap.seconds).toBeLessThanOrEqual(CHECKPOINT_GAP_MAX_S)
    }
    expect(report.passes).toBe(true)
  })

  it('puts the player back in control within 18 frames of a pit death', () => {
    const frames = respawnToControlFrames(parseLevel(OLD_LEVEL_1_1_ROWS), undefined, {})
    expect(frames).toBeLessThanOrEqual(18)
  })

  it('has a gap check that actually fires: a 60 s respawn gap is flagged', () => {
    // A 288-column walk at WALK_MAX is 61.4 s, past the guide's 45 s gate.
    const report = checkpointReport(flatStrip(290))

    expect(report.applicable).toBe(true)
    expect(report.gaps).toHaveLength(1)
    expect(report.gaps[0].seconds).toBeGreaterThan(CHECKPOINT_GAP_MAX_S)
    expect(report.passes).toBe(false)
  })

  it('returns n/r, never a pass, when the route cannot finish', () => {
    const report = checkpointReport(walledGoal())

    expect(report.applicable).toBe(false)
    expect(report.passes).toBe(false)
  })

  it('ends a scripted gap where the engine claims the flag, not where the route passes its column', () => {
    const { gaps, applicable } = checkpointGaps(LEVEL_1_1_PROFILE, createLevel11RouteDriver)
    expect(applicable).toBe(true)
    expect(gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[2, 36], [36, 56], [56, 57], [57, 3]])
    // One column apart, but the way there leads up behind the mill and back through the sails.
    expect(gaps[2].pathPx).toBeGreaterThan(20 * 16)
  })

  it('does not split a scripted gap at a flag the run only passes below', () => {
    const room = (flag: string): LevelToolkitProfile => ({
      id: 'under',
      rows: ['.'.repeat(30), `${'.'.repeat(14)}${flag}${'.'.repeat(15)}`, `${'.'.repeat(13)}###${'.'.repeat(14)}`, '.'.repeat(30), '.'.repeat(30), `.S${'.'.repeat(25)}F..`, '#'.repeat(30)],
      echoAtX: null,
      rules: {},
    })
    const right = (): ScriptedDriver => ({
      input: () => ({ left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }),
      reset: () => {},
    })
    const cols = (flag: string): number[][] => checkpointGaps(room(flag), right).gaps.map((gap) => [gap.fromCol, gap.toCol])
    expect(cols('f')).toEqual([[1, 27]])
    expect(cols('C')).toEqual([[1, 14], [14, 27]])
    // The autopilot's route reads the flags the same way.
    expect(checkpointGaps(room('C')).gaps).toHaveLength(2)
    expect(checkpointGaps(room('f')).gaps[0].pathPx).toBeGreaterThan(checkpointGaps(room('C')).gaps[0].pathPx)
  })

  it('does not count a flag at or behind the spawn column as a respawn point', () => {
    // The engine arms only the next flag, and the run starts to the right of column 0, so a `C` at 0
    // can never be claimed — counting it would split a gap with a point the player never respawns at.
    const cols = 30
    const top = Array.from({ length: cols }, (_, col) => (col === 2 ? 'S' : col === 28 ? 'F' : col === 0 ? 'C' : '.')).join('')
    const map = parseLevel([top, '#'.repeat(cols)])

    expect(respawnCols(map)).toEqual([2, 28])
  })

  it('measures respawn-to-control at each checkpoint, not only at the level start', () => {
    const cols = 40
    const floorRow = Array.from({ length: cols }, () => '.')
    const marks = { 1: 'S', 10: 'C', 30: 'C', 38: 'F' } as Readonly<Record<number, string>>
    for (const [col, ch] of Object.entries(marks)) floorRow[Number(col)] = ch
    const map = parseLevel(['#'.repeat(cols), '.'.repeat(cols), floorRow.join(''), '#'.repeat(cols)])

    for (const col of [10, 30]) {
      expect(respawnToControlFrames(map, { x: col * 16, y: 2 * 16 }, {})).toBeLessThanOrEqual(18)
    }
  })
})
