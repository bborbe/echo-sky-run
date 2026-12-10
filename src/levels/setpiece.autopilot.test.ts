import { describe, expect, it } from 'vitest'
import { runSetpieceAutopilot } from './setpiece.autopilot.ts'
import { SETPIECE_BEATS, findSetpieceBeat } from './setpiece.ts'
import { LEVEL_2_S_GAP_COLS } from './level2-setpiece.level.ts'

// SC1 and SC2 of the set piece: every beat is implemented under its own id AND its Echo actually
// carries Pip across. An id-presence check alone is not implementation, so each beat is asserted
// through the real step function — a `case 'beat-N': break;` stub would leave its gap uncrossed and
// fail here.

describe('the Drift Relay beat table', () => {
  it('declares four beats, each with its own gap in the room', () => {
    expect(SETPIECE_BEATS.map((beat) => beat.id)).toEqual([
      'beat-ferry',
      'beat-relay',
      'beat-launch',
      'beat-slow-ferry',
    ])
    for (const beat of SETPIECE_BEATS) {
      expect(findSetpieceBeat(beat.id)).toBe(beat)
      expect(LEVEL_2_S_GAP_COLS.length).toBe(SETPIECE_BEATS.length)
    }
  })

  it('makes every gap wider than a sprint jump can clear', () => {
    // The measured sprint reach is 128–192 px (`toolkit/level.ts`), so 256 px is the narrowest gap
    // that is genuinely an Echo beat rather than a jump.
    for (const beat of SETPIECE_BEATS) {
      expect(beat.gapTo - beat.gapFrom).toBeGreaterThan(192)
    }
  })
})

describe('the Drift Relay autopilot', () => {
  const run = runSetpieceAutopilot()

  it('crosses every beat, in order, on a moving Echo', () => {
    expect(run.crossed).toEqual(['beat-ferry', 'beat-relay', 'beat-launch', 'beat-slow-ferry'])
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
  })

  it('is deterministic: the same run twice gives the same frame count', () => {
    expect(runSetpieceAutopilot().frames).toBe(run.frames)
  })

  it('cannot cross a single beat with world 1’s static Echo', () => {
    // SC2's failing variant, through the same player and the same room: with the momentum rule off
    // the Echo stays where it was placed, so every gap is uncrossable.
    const staticRun = runSetpieceAutopilot(12000, false)
    expect(staticRun.crossed).toEqual([])
    expect(staticRun.won).toBe(false)
  })
})
