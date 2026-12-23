import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { WELL_FIXTURE, fuzzLevel, mulberry32, randomInput } from './fuzz.ts'

describe('the fuzz check', () => {
  it('finds no soft-lock, no overlap with a solid, and no crash on the old 1-1 sample', () => {
    const findings = fuzzLevel(OLD_LEVEL_1_1_ROWS, { rulesFor: () => ({}) })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('has a fuzz check that actually fires: a capped well is reported as a freeze', () => {
    // The known positive. Without it, a clean run on a real level could come from a detector that
    // never fires.
    const findings = fuzzLevel(WELL_FIXTURE, { runs: 1, frames: 800, rulesFor: () => ({}) })
    expect(findings.length).toBeGreaterThan(0)
    expect(findings[0].kind).toBe('frozen')
  })

  it('resolves an input holding left and right together deterministically', () => {
    // Independent draws can produce `left` and `right` on the same frame. The engine's direction is
    // `right - left`, so the two cancel and Pip does not accelerate sideways — two identical runs
    // must agree, or the fuzz would be exploring a non-deterministic input.
    const input = { ...randomInput(() => 0), left: true, right: true }
    const first = createSim(parseLevel(OLD_LEVEL_1_1_ROWS))
    const second = createSim(parseLevel(OLD_LEVEL_1_1_ROWS))
    for (let frame = 0; frame < 60; frame++) {
      stepSim(first, input)
      stepSim(second, input)
    }

    expect(first.player.x).toBe(second.player.x)
    expect(first.player.y).toBe(second.player.y)
    expect(first.player.vx).toBe(0)
  })

  it('keeps the random stream of a map without a net, and draws Up and Down only on one with a net', () => {
    const played = (rows: readonly string[]): [number, number][] => {
      const seen: [number, number][] = []
      fuzzLevel(rows, { runs: 1, frames: 900, rulesFor: () => ({}), watch: ({ player: p }) => seen.push([p.x, p.y]) })
      return seen
    }
    // The stream as it was before nets: six draws an input, and one more a frame for how long to hold it.
    const rand = mulberry32(0x13)
    const sim = createSim(parseLevel(OLD_LEVEL_1_1_ROWS), undefined, {})
    let input = randomInput(rand)
    let held = 0
    const before: [number, number][] = []
    for (let frame = 0; frame < 900; frame++) {
      if (held >= 8 + Math.floor(rand() * 12)) {
        input = randomInput(rand)
        held = 0
      }
      held += 1
      stepSim(sim, input)
      before.push([sim.player.x, sim.player.y])
    }
    expect(played(OLD_LEVEL_1_1_ROWS)).toEqual(before)

    const rows = ['............', '....R.......', '....R.......', '....R.......', '....R.......', 'S...R......F', '############']
    let climbed = 0
    fuzzLevel(rows, { runs: 4, frames: 600, rulesFor: () => ({}), watch: ({ player: p }) => { if (p.climb) climbed += 1 } })
    expect(climbed).toBeGreaterThan(0)
  })
})
