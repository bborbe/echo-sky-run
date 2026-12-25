// The seed's link from its well to the gate it opens, read off a recording context.
import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import type { GlowWell } from '../game/glow-well.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS as ROOM_5_3_ROWS } from '../levels/test/test-5-3.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { drawSeedLink } from './well-draw.ts'

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }

function record(well: GlowWell, sim: SimState): Dab[] {
  const dabs: Dab[] = []
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number): void {
      dabs.push({ x, y, w, h, ink: this.fillStyle, alpha: this.globalAlpha })
    },
  }
  drawSeedLink(ctx as unknown as CanvasRenderingContext2D, well, sim.map, INK)
  return dabs
}

const covers = (dabs: readonly Dab[], x: number, y: number): boolean =>
  dabs.some((d) => x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h)

describe("a glow seed's link to its gate", () => {
  it('runs from the well in 3b along the floor, up the fence and along the right chamber floor to the gate', () => {
    const sim = createSim(parseLevel(ROOM_5_3_ROWS), NO_ASSISTS, simRulesFor('test-5-3'))
    const well = sim.wells![0]
    const dabs = record(well, sim)
    expect(dabs.length).toBeGreaterThan(0)
    // From the seed's own cell, along the left chamber floor to the fence, up its face and over to the gate.
    expect(covers(dabs, well.coin.x + 8, 826), 'seed').toBe(true)
    expect(covers(dabs, 1308, 810), 'fence face').toBe(true)
    expect(covers(dabs, 1400, 794), 'right chamber floor').toBe(true)
    expect(covers(dabs, well.gate.x + well.gate.w / 2, well.gate.y + well.gate.h / 2), 'gate').toBe(true)
  })

  it('runs from the seed pit in 3-3 and 3b in 5-3 to their gates, and draws nothing for a coin well or the deep seed wells up a shaft', () => {
    for (const level of LEVEL_CATALOGUE) {
      const sim = createSim(parseLevel(level.rows), NO_ASSISTS, simRulesFor(level.id))
      for (const well of sim.wells ?? []) {
        const dabs = record(well, sim)
        if (level.id !== '3-3' && level.id !== '5-3') {
          expect(dabs, level.id).toEqual([])
          continue
        }
        expect(dabs.length, level.id).toBeGreaterThan(0)
        if (level.id === '3-3') expect(covers(dabs, well.coin.x + 8, 266), 'seed pit floor').toBe(true)
        else expect(covers(dabs, well.coin.x + 8, 826), '3b seed floor').toBe(true)
        expect(covers(dabs, well.gate.x + well.gate.w / 2, well.gate.y + well.gate.h / 2), 'gate').toBe(true)
      }
    }
  })
})
