import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import type { SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { echoTimingMargin } from './level-check.ts'

/**
 * Check M's regression guard: the margin is measured per Echo burst, not from the first placement to
 * the end of the run.
 *
 * The defect this pins: `echoTimingMargin` measured every placement to the last frame of the
 * completion, so a level that places several Echoes across a long run reported 0 % on its first
 * placement — the one that is long expired by the end — and failed a level that clears. 1-3 placed
 * twelve Echoes across 1703 frames and read 0 % for it.
 *
 * Deliberately synthetic and fast: a flat floor, a jump, a mid-air placement, a landing, then a
 * second placement far beyond the first Echo's 240-frame life. It exercises the replay itself rather
 * than the reachability search, so it runs in the fast tier.
 */
const FLOOR = [
  '........................',
  '........................',
  '.S....................F.',
  '########################',
]

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const at = (overrides: Partial<SimInput> = {}): SimInput => ({ ...IDLE, ...overrides })

/**
 * Jump, place an Echo mid-air, land back on it, jump off it onto the floor — then jump again and place
 * a second Echo more than one Echo lifetime later.
 */
function twoPlacementsFarApart(): readonly SimInput[] {
  const inputs: SimInput[] = []
  const push = (count: number, overrides: Partial<SimInput> = {}): void => {
    for (let i = 0; i < count; i++) inputs.push(at(overrides))
  }
  push(5)
  push(1, { jump: true, jumpPressed: true })
  push(3, { jump: true })
  push(1, { jump: true, echoPressed: true })
  push(20)
  push(1, { jump: true, jumpPressed: true, right: true })
  push(20, { jump: true, right: true })
  push(60)
  push(230)
  push(1, { jump: true, jumpPressed: true })
  push(3, { jump: true })
  push(1, { jump: true, echoPressed: true })
  push(60)
  return inputs
}

describe('check M measures each Echo burst on its own', () => {
  it('does not read 0 % on a placement whose sequence ended long before a later placement', () => {
    const placements = echoTimingMargin(parseLevel(FLOOR), twoPlacementsFarApart(), true, {})

    expect(placements).toHaveLength(2)
    const [first, second] = placements
    // The two placements are more than one Echo lifetime apart: measured to the run's end the first
    // would be 0 %, which is exactly the reading the defect produced.
    expect(second.placeFrame - first.placeFrame).toBeGreaterThan(ECHO_LIFE_F)
    expect(first.margin).toBeGreaterThan(0.2)
    expect(first.endFrame).toBeLessThan(second.placeFrame)
    expect(first.endFrame).toBeGreaterThan(first.placeFrame)
  })

  it('keeps a single placement measured to the finish, where the run itself is the sequence', () => {
    const inputs = twoPlacementsFarApart().slice(0, 110)
    const placements = echoTimingMargin(parseLevel(FLOOR), inputs, true, {})

    expect(placements).toHaveLength(1)
    expect(placements[0].endFrame).toBe(inputs.length)
  })
})
