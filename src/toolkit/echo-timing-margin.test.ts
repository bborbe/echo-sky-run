import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import type { CargoSpec } from '../game/cargo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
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

describe('check M ends an Echo over water on a ship, not on a container', () => {
  // Land, then a container that stays and a ship in her berth, deck beside deck, and water under both.
  const WATER = [
    '............................',
    '............................',
    '............................',
    '.S........................F.',
    '#####....................###',
  ]
  const CARGO: readonly CargoSpec[] = [
    { look: 'container', col: 5, row: 4, cols: 8, rows: 1, path: { axis: 'x', tiles: 0, speed: 1, holdF: 60 } },
    { look: 'ship', col: 13, row: 4, cols: 10, rows: 1, voyage: { tiles: 1, speed: 1, markCol: 27 } },
  ]
  const SHIP_X = 13 * TILE

  /** An Echo above the container, `wait` frames on the container's deck, a walk on to the ship, and a second Echo there. */
  function crossing(wait: number): { inputs: SimInput[]; aboard: number } {
    const inputs: SimInput[] = []
    const sim = createSim(parseLevel(WATER), undefined, { cargo: CARGO })
    const press = (overrides: Partial<SimInput> = {}): void => {
      inputs.push(at(overrides))
      stepSim(sim, inputs[inputs.length - 1]!)
    }
    const hop = (): void => {
      press({ jump: true, jumpPressed: true })
      for (let f = 0; f < 3; f++) press({ jump: true })
      press({ jump: true, echoPressed: true })
    }
    for (let f = 0; f < 200 && sim.player.x < 8 * TILE; f++) press({ right: true })
    hop()
    // Down off the Echo at once, on to the container.
    for (let f = 0; f < 60; f++) press({ down: true, right: f < 20 })
    for (let f = 0; f < wait; f++) press()
    let aboard = -1
    for (let f = 0; f < 200 && sim.player.x < SHIP_X + 2 * TILE; f++) {
      press({ right: true })
      if (aboard < 0 && sim.cargoRiding === 1) aboard = inputs.length
    }
    hop()
    for (let f = 0; f < 40; f++) press()
    expect(sim.deaths).toBe(0)
    return { inputs, aboard }
  }
  const first = (inputs: readonly SimInput[]) => {
    const placements = echoTimingMargin(parseLevel(WATER), inputs, true, { cargo: CARGO })
    expect(placements).toHaveLength(2)
    return placements[0]!
  }

  it('measures to the step aboard, past the frames on the container', () => {
    const { inputs, aboard } = crossing(0)
    expect(aboard).toBeGreaterThan(0)
    expect(first(inputs).endFrame).toBe(aboard)
    expect(first(inputs).margin).toBeGreaterThan(0.2)
  })

  it('reads none when he comes aboard after the Echo has gone, however long he stood on the container', () => {
    const { inputs, aboard } = crossing(ECHO_LIFE_F)
    expect(first(inputs).endFrame).toBe(aboard)
    expect(first(inputs).margin).toBe(0)
  })
})
