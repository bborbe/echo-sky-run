/**
 * The `?autopilot=1` driver, tested where a browser cannot be reached: the decision path it shares
 * with the toolkit run, its level-agnosticism, and the fact that its input comes from the shared
 * decision rather than from a baked array.
 *
 * The two-fixture clear is the level-agnosticism proof. The second fixture is deliberately not a
 * copy of 1-1: it is narrower, its gap sits elsewhere and its `echoAtX` differs, so a decision that
 * hardcodes 1-1 geometry cannot clear it.
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createAutopilotDriver } from './autopilot-driver.ts'
import { WARP_HOLD_F } from './echo/echo.ts'
import { createSim, stepSim } from './game/sim.ts'
import { parseLevel } from './physics/tilemap.ts'
import { OLD_LEVEL_1_1_ECHO_AT_X, OLD_LEVEL_1_1_ROWS } from './levels/fixtures/old-level1-1.ts'
import { TILE } from './physics/constants.ts'
import { autopilotDecision } from './toolkit/autopilot.ts'
import { profileMap, type LevelToolkitProfile } from './toolkit/level.ts'

// The driver is expected to derive its input from this function, so a test can replace what it
// returns and see the driver follow. The real implementation stays the default for every other test.
vi.mock('./toolkit/autopilot.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./toolkit/autopilot.ts')>()
  return { ...actual, autopilotDecision: vi.fn(actual.autopilotDecision) }
})

const LEVEL_1_1: LevelToolkitProfile = {
  id: '1-1',
  rows: OLD_LEVEL_1_1_ROWS,
  echoAtX: OLD_LEVEL_1_1_ECHO_AT_X,
  rules: {},
}

/**
 * A flat level of its own shape: one enemy, one spawn, one goal, and a gap wider than a sprint jump
 * so the Echo has to be placed. Built rather than hand-drawn so the columns stay countable.
 */
function syntheticRows(cols: number, gapFirst: number, gapLast: number, enemyCol: number): string[] {
  const blank = (): string => '#' + '.'.repeat(cols - 2) + '#'
  const rows: string[] = []
  for (let row = 0; row < 6; row++) rows.push(blank())

  const play = Array.from({ length: cols }, () => '.')
  play[0] = '#'
  play[1] = 'S'
  play[enemyCol] = 'g'
  play[cols - 3] = 'F'
  play[cols - 1] = '#'
  rows.push(play.join(''))

  const ground = Array.from({ length: cols }, () => '#')
  for (let col = gapFirst; col <= gapLast; col++) ground[col] = '.'
  rows.push(ground.join(''))
  rows.push(ground.join(''))
  return rows
}

const SYNTHETIC_GAP = { firstCol: 26, lastCol: 39 } as const
const SYNTHETIC: LevelToolkitProfile = {
  id: 'synthetic',
  rows: syntheticRows(48, SYNTHETIC_GAP.firstCol, SYNTHETIC_GAP.lastCol, 8),
  echoAtX: (SYNTHETIC_GAP.firstCol + 6) * TILE,
  rules: {},
}

/** Drive a level through the driver, the way the frame loop does. */
function drive(profile: LevelToolkitProfile): { won: boolean; frames: number; echoPlaced: boolean } {
  const sim = createSim(profileMap(profile))
  const driver = createAutopilotDriver(profile.echoAtX)
  for (let frame = 0; frame < 3000; frame++) {
    stepSim(sim, driver.input(sim))
    if (sim.goalReached) return { won: true, frames: frame + 1, echoPlaced: driver.echoPlaced }
    if (sim.deaths > 0) return { won: false, frames: frame + 1, echoPlaced: driver.echoPlaced }
  }
  return { won: false, frames: 3000, echoPlaced: driver.echoPlaced }
}

describe('the autopilot driver', () => {
  it('clears 1-1 through the shared decision', () => {
    const run = drive(LEVEL_1_1)

    expect(run.won).toBe(true)
    expect(run.echoPlaced).toBe(true)
  })

  it('clears a second, differently shaped level through the same driver', () => {
    expect(SYNTHETIC.echoAtX).not.toBe(LEVEL_1_1.echoAtX)

    const run = drive(SYNTHETIC)

    expect(run.won).toBe(true)
    expect(run.echoPlaced).toBe(true)
  })

  it('takes its input from the shared decision, not from a baked array', () => {
    const sim = createSim(profileMap(LEVEL_1_1))
    const driver = createAutopilotDriver(LEVEL_1_1.echoAtX)

    // On a fresh sim the real decision says "walk right, do not jump". A driver replaying a baked
    // array would keep saying that; one that asks the decision follows the stub.
    vi.mocked(autopilotDecision).mockReturnValueOnce({ right: true, left: false, jump: true, jumpPressed: true, echoPressed: true, echoHeld: true, echoReason: 'spot', echoUsed: true })
    const input = driver.input(sim)

    expect(input.jumpPressed).toBe(true)
    expect(input.echoPressed).toBe(true)
    expect(driver.echoPlaced).toBe(true)
  })

  it('starts a new run with the Echo unplaced', () => {
    const sim = createSim(profileMap(LEVEL_1_1))
    const driver = createAutopilotDriver(LEVEL_1_1.echoAtX)
    vi.mocked(autopilotDecision).mockReturnValueOnce({ right: true, left: false, jump: true, jumpPressed: false, echoPressed: true, echoHeld: true, echoReason: 'spot', echoUsed: true })
    driver.input(sim)
    expect(driver.echoPlaced).toBe(true)

    driver.reset()

    expect(driver.echoPlaced).toBe(false)
  })

  it('carries no per-level data', () => {
    // A copy of the level import would make this fail, which is the drift the shared decision and
    // this module exist to prevent.
    const source = readFileSync(new URL('./autopilot-driver.ts', import.meta.url), 'utf8')

    expect(source).not.toMatch(/LEVEL_1_1/)
  })
})

/** A wall to jump at (the Echo is placed mid-air), a floor, a spawn and a goal. */
const WARP_ROWS: readonly string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#......................#',
  '#.....#................#',
  '#S....#.............F..#',
  '########################',
]

describe('the autopilot driver holds the Echo key on a warp level', () => {
  it('warps back to the Echo it left at the place spot when the run reaches the hold spot', () => {
    const sim = createSim(parseLevel(WARP_ROWS), undefined, { warp: true })
    const driver = createAutopilotDriver({ place: 4 * TILE, holdAtX: [10 * TILE] })
    let warps = 0
    let heldMax = 0
    for (let frame = 0; frame < 600 && !sim.goalReached && sim.deaths === 0; frame++) {
      const before = sim.field.echoes.length
      const input = driver.input(sim)
      heldMax = Math.max(heldMax, input.echoHeldF ?? 0)
      stepSim(sim, input)
      if (sim.field.echoes.length < before) warps += 1
    }
    expect(sim.goalReached).toBe(true)
    expect(warps).toBe(1)
    expect(heldMax).toBe(WARP_HOLD_F)
    // A warp level carries the count on every frame, zero while the key is up.
    expect(driver.input(sim).echoHeldF).toBe(0)
  })

  it('releases a placing press before the hold when the hold spot is already reached', () => {
    const sim = createSim(parseLevel(WARP_ROWS), undefined, { warp: true })
    const driver = createAutopilotDriver({ place: 64, holdAtX: [64] })
    const presses: number[] = []
    const held: number[] = []
    let warps = 0
    for (let frame = 0; frame < 600 && !sim.goalReached && sim.deaths === 0; frame++) {
      const before = sim.field.echoes.length
      const input = driver.input(sim)
      if (input.echoPressed) presses.push(frame)
      held.push(input.echoHeldF ?? 0)
      stepSim(sim, input)
      if (sim.field.echoes.length < before) warps += 1
    }
    expect(sim.goalReached).toBe(true)
    expect(warps).toBe(1)
    // Two presses: the placement and the hold, with a release frame between them.
    expect(presses.length).toBe(2)
    expect(held.slice(presses[0]!, presses[1]!).some((h) => h === 0)).toBe(true)
    expect(held.slice(presses[1]!, presses[1]! + WARP_HOLD_F)).toEqual(Array.from({ length: WARP_HOLD_F }, (_, i) => i + 1))
  })

  it('carries no echoHeldF on a level without the warp', () => {
    const sim = createSim(parseLevel(LEVEL_1_1.rows), undefined, {})
    const driver = createAutopilotDriver(LEVEL_1_1.echoAtX)
    for (let frame = 0; frame < 60 && !sim.goalReached && sim.deaths === 0; frame++) {
      const input = driver.input(sim)
      expect('echoHeldF' in input).toBe(false)
      stepSim(sim, input)
    }
  })
})
