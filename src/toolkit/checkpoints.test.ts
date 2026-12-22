import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_ECHO_AT_X, LEVEL_1_1_ROWS } from '../levels/level1-1.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { LevelToolkitProfile } from './level.ts'
import {
  CHECKPOINT_GAP_MAX_S,
  checkpointReport,
  respawnCols,
  respawnToControlFrames,
} from './checkpoints.ts'

const LEVEL_1_1: LevelToolkitProfile = {
  id: '1-1',
  rows: LEVEL_1_1_ROWS,
  echoAtX: LEVEL_1_1_ECHO_AT_X,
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
    const frames = respawnToControlFrames(parseLevel(LEVEL_1_1_ROWS), undefined, {})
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
