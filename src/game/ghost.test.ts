import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_1_ROWS } from '../levels/level1-1.level.ts'
import { LEVEL_1_1_REPLAY } from '../levels/level1-1.replay.ts'
import { decodeInputs } from '../levels/replay-format.ts'
import { buildGhostTrace, ghostFrameAt } from './ghost.ts'

/** The same enemy-free map the recorded run was made on. */
const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

describe('a ghost trace', () => {
  it('is the recorded run, frame for frame', () => {
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {})

    expect(trace.frames).toHaveLength(LEVEL_1_1_REPLAY.frames)
    const finish = trace.frames[trace.frames.length - 1]
    expect(finish.x).toBe(LEVEL_1_1_REPLAY.finish.x)
    expect(finish.y).toBe(LEVEL_1_1_REPLAY.finish.y)
  })

  it('follows the input stream, not a stored position table', () => {
    const inputs = decodeInputs(LEVEL_1_1_REPLAY.inputs)
    const recorded = buildGhostTrace(MAP, inputs, {})
    // A stub decoder returning a different stream: if the ghost were a baked table, this would
    // come back identical and the provenance claim would be unfalsifiable.
    const substituted = buildGhostTrace(
      MAP,
      inputs.map((input) => ({ ...input, right: false, sprint: false })),
      {},
    )

    expect(substituted.frames).not.toEqual(recorded.frames)
  })

  it('draws the spawn even before any frame exists, and ticks from the spawn', () => {
    const spawn = { x: 32, y: 304, facing: 1 as const }
    expect(ghostFrameAt({ frames: [], spawn }, 0)).toEqual(spawn)
    expect(ghostFrameAt({ frames: [] }, 0)).toBeNull()
    const trace = buildGhostTrace(MAP, decodeInputs(LEVEL_1_1_REPLAY.inputs), {}, { spawn: true })
    expect(ghostFrameAt(trace, 0)).toEqual(trace.spawn)
    expect(ghostFrameAt(trace, 1)).toEqual(trace.frames[0])
    expect(ghostFrameAt(trace, 2)).toEqual(trace.frames[1])
  })
})
