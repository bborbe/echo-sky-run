// B-2 "The Sleeping Fountain": no step is passable without a ghost, on the map with its enemies — the
// Dream-Eater on step 6's deck and the Hook-Gull over step 7's pit. An exhaustive breadth-first search
// over the real simulation: from every state, every input (walk, jump held or tapped, sprint), the
// enemy state in the key, up to 120 000 states and 400 frames. Slow by nature (the search runs to the
// cap on any step it cannot exhaust), so it lives in the slow tier.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { TILE } from '../../physics/constants.ts'
import { mk } from './test-b-2-route.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const MAX_STATES = 120_000
const MAX_FRAMES = 400

/** The search's state key: Pip's position, speeds, ground and jump facts, size, meter class and the enemies. */
function keyOf(s: SimState): string {
  const p = s.player
  let es = ''
  for (const e of s.enemies.enemies as any[]) {
    if (e.kind === 'dream-eater') {
      es += `|e${Math.round(e.x / 4)},${Math.round(e.y / 4)},${e.eaterDir},${e.eaterRing ?? 0},${Math.round((e.eaterTimer ?? 0) / 4)},${e.dead ? 1 : 0}`
    } else if (e.kind === 'hook-gull') {
      es += `|g${Math.round(e.x / 4)},${Math.round(e.y / 4)},${e.lock ?? 0},${e.dive ?? 0},${e.gullHome ?? ''}`
    } else {
      es += `|${e.kind}${Math.round(e.x / 4)},${Math.round(e.y / 4)}`
    }
  }
  return `${Math.round(p.x / 2)},${Math.round(p.y / 2)},${Math.round(p.vx)},${Math.round(p.vy)},${p.grounded ? 1 : 0}${(p as any).coyote > 0 ? 1 : 0}${(p as any).jumpBuffer > 0 ? 1 : 0},${p.h},${Math.floor(p.meter / 16)},${s.invuln > 0 ? 1 : 0}${es}`
}

const STEPS: [number, number, number][] = [
  [1, 3, 29],
  [2, 29, 56],
  [3, 56, 85],
  [4, 85, 117],
  [5, 117, 147],
  [6, 147, 178],
  [7, 178, 209],
]

describe('B-2 no step without a ghost, on the map with its enemies', () => {
  it('all seven steps are impassable without an Echo, small and Super, each search exhausted', () => {
    const report: string[] = []
    for (const [k, start, target] of STEPS) {
      for (const big of [false, true]) {
        const s0 = mk(start, big)
        const seen = new Set<string>([keyOf(s0)])
        let layer: SimState[] = [s0]
        let found = false
        let capped = false
        let frames = 0
        while (layer.length > 0 && frames < MAX_FRAMES && !found && !capped) {
          const next: SimState[] = []
          frames++
          for (const sim of layer) {
            const p = sim.player
            const can = p.grounded || (p as any).coyote > 0
            const jumps: [boolean, boolean][] = can
              ? [
                  [false, false],
                  [true, true],
                ]
              : [
                  [false, false],
                  [true, false],
                ]
            for (const dir of [1, 0, -1] as const) {
              for (const [jh, jp] of jumps) {
                for (const sprint of [false, true]) {
                  const c = cloneSim(sim)
                  stepSim(c, { ...IDLE, left: dir < 0, right: dir > 0, jump: jh, jumpPressed: jp, sprint })
                  if (c.deaths > 0) continue
                  if (k === 7 ? c.goalReached || c.player.x >= 209 * TILE : c.player.x >= target * TILE) {
                    found = true
                    break
                  }
                  const id = keyOf(c)
                  if (seen.has(id)) continue
                  seen.add(id)
                  next.push(c)
                }
              }
            }
            if (found) break
            if (seen.size > MAX_STATES) {
              capped = true
              break
            }
          }
          layer = next
        }
        report.push(`step ${k} ${big ? 'Super' : 'small'}: passable=${found} capped=${capped} states=${seen.size} frames=${frames}`)
        expect(found, `step ${k} ${big ? 'Super' : 'small'} must not be passable without a ghost (${report.at(-1)})`).toBe(false)
        expect(capped, `step ${k} ${big ? 'Super' : 'small'}: the search must be exhausted, not capped`).toBe(false)
      }
    }
    // A readable record of the run in the test's output on failure.
    expect(report).toHaveLength(14)
  }, 3_600_000)
})
