// A tall Echo switch: two `s` tiles directly above each other are one switch, 16 x 32 px, holding the
// door beside it like any other. Driven through the real `stepSim`.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 20 x 12: floor row 8, spawn col 2, a switch at `switchCol` on rows `top` and `top + 1`, a door at col 14. */
function mapWith(switchCol: number, top: number, tall: boolean): ReturnType<typeof parseLevel> {
  const g = Array.from({ length: 12 }, () => Array.from({ length: 20 }, () => '.'))
  for (let r = 0; r < 12; r++) {
    g[r][0] = '#'
    g[r][19] = '#'
  }
  for (let c = 0; c < 20; c++) {
    g[8][c] = '#'
    g[9][c] = '#'
  }
  g[7][2] = 'S'
  g[7][14] = 'D'
  g[7][17] = 'F'
  g[top][switchCol] = 's'
  if (tall) g[top + 1][switchCol] = 's'
  return parseLevel(g.map((r) => r.join('')))
}

/** Walk under the switch, jump and leave an Echo when its box overlaps the switch's upper half. */
function placeEchoOnUpperHalf(sim: SimState): void {
  for (let i = 0; i < 120; i++) stepSim(sim, { ...STILL, right: sim.player.x < 6 * TILE - 40 })
  // Walk clear to the switch column, then jump and place the Echo near the top of the jump.
  let f = 0
  let placed = false
  while (f < 200 && !placed) {
    const p = sim.player
    const jump = f < 24
    const press = f === 10 && p.y < 80
    stepSim(sim, { ...STILL, jump, jumpPressed: f === 0, echoPressed: press })
    if (press) placed = true
    f++
  }
  expect(placed, 'the Echo was placed').toBe(true)
}

describe('a tall Echo switch', () => {
  it('two `s` tiles stacked are one switch, 16 x 32 px', () => {
    const sim = createSim(mapWith(6, 3, true))
    expect(sim.switches.switches).toHaveLength(1)
    const sw = sim.switches.switches[0]!
    expect(sw.x).toBe(6 * TILE)
    expect(sw.y).toBe(3 * TILE)
    expect(sw.w).toBe(16)
    expect(sw.h).toBe(32)
    // The door beside it answers that one switch and stands open while the Echo touches its upper half.
    expect(sim.switches.doors).toHaveLength(1)
    expect(sim.switches.doors[0]!.open).toBe(false)
    placeEchoOnUpperHalf(sim)
    stepSim(sim, STILL)
    expect(sim.switches.doors[0]!.open, 'an Echo touching the upper half holds the door').toBe(true)
  })

  it('a single `s` is still one 16 x 16 switch', () => {
    const sim = createSim(mapWith(6, 4, false))
    expect(sim.switches.switches).toHaveLength(1)
    const sw = sim.switches.switches[0]!
    expect(sw.w).toBe(16)
    expect(sw.h).toBe(16)
    expect(sw.y).toBe(4 * TILE)
  })

  it('a tall switch reads the same as a switch four tiles over the floor when its bottom tile is there', () => {
    // Rows 3 and 4 put the box 64..96 px from the map top: 32 px above the floor at 128.
    const sim = createSim(mapWith(6, 3, true))
    const sw = sim.switches.switches[0]!
    expect(sw.y + sw.h).toBe(5 * TILE)
  })
})
