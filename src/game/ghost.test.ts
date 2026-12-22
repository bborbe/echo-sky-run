import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_1_ROWS } from '../levels/level1-1.level.ts'
import { LEVEL_1_1_REPLAY } from '../levels/level1-1.replay.ts'
import { decodeInputs } from '../levels/replay-format.ts'
import { buildGhostTrace } from './ghost.ts'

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
})
