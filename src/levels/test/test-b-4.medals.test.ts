/**
 * B-4 "The Thirteenth Hour"'s medal thresholds and the runs that earn them, through the real `stepSim`.
 *
 * The four thresholds derive from the recorded designer run (2376 f) by `medalTimes`, like every level
 * the general autopilot cannot play. The designer run itself earns the author medal, the fast line earns
 * it too, and a run that waits at the spawn first still clears — the beat is 180 frames, so a wait of a
 * whole number of beats keeps the phase: one beat still earns author, then gold, silver, bronze, and a
 * long enough wait misses bronze.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../../game/sim.ts'
import { medalFor, type Medal } from '../../game/medals.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { createTestB4RouteDriver, runTestB4FastRoute, runTestB4Route, TEST_B_4_PROFILE } from './test-b-4.route.ts'
import { TEST_B_4_AUTOPILOT_FRAMES, TEST_B_4_MEDAL_TIMES } from './test-b-4.times.ts'

const MAP = parseLevel(TEST_B_4_PROFILE.rows)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** One run from the spawn to the bell; `rest` frames he stands at the spawn first, as a slower player does. */
function play(rest: number): { readonly won: boolean; readonly deaths: number; readonly frames: number } {
  const sim = createSim(MAP, undefined, TEST_B_4_PROFILE.rules)
  const driver = createTestB4RouteDriver()
  for (let f = 0; f < 9000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, f < rest ? IDLE : driver.input(sim))
  return { won: sim.goalReached, deaths: sim.deaths, frames: sim.frames }
}

describe('B-4 medal thresholds', () => {
  it('stores the four thresholds derived from the designer run base and the measured factor', () => {
    // 2376 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2692.8, 3590.4, 4488.0, 5385.6} → rounded.
    expect(TEST_B_4_MEDAL_TIMES).toEqual({ author: 2693, gold: 3590, silver: 4488, bronze: 5386 })
    expect(TEST_B_4_AUTOPILOT_FRAMES).toBe(2376)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = TEST_B_4_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the recorded designer run earns the author medal, and so clears gold', () => {
    const run = runTestB4Route()
    expect(run.won).toBe(true)
    expect(run.frames).toBe(TEST_B_4_AUTOPILOT_FRAMES)
    expect(medalFor(run.frames, TEST_B_4_MEDAL_TIMES)).toBe('author')
    expect(run.frames).toBeLessThanOrEqual(TEST_B_4_MEDAL_TIMES.gold)
  })

  it('the fast route earns the author medal', () => {
    const run = runTestB4FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(TEST_B_4_MEDAL_TIMES.author)
    expect(medalFor(run.frames, TEST_B_4_MEDAL_TIMES)).toBe('author')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(TEST_B_4_MEDAL_TIMES.author, TEST_B_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(TEST_B_4_MEDAL_TIMES.gold, TEST_B_4_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(TEST_B_4_MEDAL_TIMES.silver, TEST_B_4_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(TEST_B_4_MEDAL_TIMES.bronze, TEST_B_4_MEDAL_TIMES)).toBe('bronze')
  })

  it('a slower clear earns gold, silver and bronze, and a long wait misses bronze', () => {
    // The room runs on a 180-frame beat: a wait of whole beats keeps the beat phase and the route clears.
    const cases: readonly (readonly [number, Medal | null])[] = [
      [180, 'author'],
      [360, 'gold'],
      [1260, 'silver'],
      [2160, 'bronze'],
      [3240, null],
    ]
    for (const [rest, expected] of cases) {
      const run = play(rest)
      expect([run.won, run.deaths], `rest ${rest}: reaches the bell, no life lost`).toEqual([true, 0])
      expect(medalFor(run.frames, TEST_B_4_MEDAL_TIMES), `rest ${rest}: ${run.frames} f`).toBe(expected)
    }
  })
})
