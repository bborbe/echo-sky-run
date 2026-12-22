import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { LEVEL_ROWS as PISTON_GYM_ROWS } from '../levels/test/test-piston-gym.level.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

const MAP = parseLevel(OLD_LEVEL_1_1_ROWS)

const RUN: SimInput = {
  left: false,
  right: true,
  jump: true,
  jumpPressed: true,
  sprint: true,
  echoPressed: false,
}

const FRAMES = 6000

/**
 * The simulation's share of the frame budget. The design guide's bar is a p99 frame time under
 * 18 ms; this measures the fixed step on its own and leaves generous headroom for the renderer,
 * which the browser check measures with it (`frame-budget.ts`). A regression here means the physics loop itself got
 * expensive — the kind of thing that hides until the art and parallax arrive.
 */
/** The step's p99 and mean over `FRAMES` steps on `map`. */
function measure(map: TileMap): { p99: number; mean: number } {
  const sim = createSim(map)

  const times = new Float64Array(FRAMES)
  for (let i = 0; i < FRAMES; i++) {
    const start = performance.now()
    stepSim(sim, RUN)
    times[i] = performance.now() - start
  }

  const sorted = Array.from(times).sort((a, b) => a - b)
  return {
    p99: sorted[Math.floor(FRAMES * 0.99)],
    mean: sorted.reduce((sum, ms) => sum + ms, 0) / FRAMES,
  }
}

describe('frame time budget', () => {
  it('keeps the fixed step far inside an 18 ms frame', () => {
    const { p99, mean } = measure(MAP)

    // The step is a few hundred microseconds at worst; 5 ms is a guard against an order-of-magnitude
    // regression, not a tight fit.
    expect(p99, `p99 ${p99.toFixed(3)} ms`).toBeLessThan(5)
    expect(mean, `mean ${mean.toFixed(3)} ms`).toBeLessThan(1)
  })

  it('holds the same budget on the piston-dense gym, the densest intended setup (G6)', () => {
    // 1-1 holds no piston, so the budget above never measured a rod. The gym carries every piston
    // interaction side by side — the worst case the game can ask the step to run.
    const { p99, mean } = measure(parseLevel(PISTON_GYM_ROWS))
    expect(p99, `p99 ${p99.toFixed(3)} ms`).toBeLessThan(5)
    expect(mean, `mean ${mean.toFixed(3)} ms`).toBeLessThan(1)
  })
})
