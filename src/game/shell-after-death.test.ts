import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** A lane between two walls with the spawn in it: a shell in motion crosses the spawn for ever. */
const LANE = parseLevel([
  '.............F',
  '..............',
  '..............',
  '#..S.......t.#',
  '##############',
])

/** The lane with the turtle's shell already sliding toward Pip, who stands at the spawn. */
function shellComing(): SimState {
  const sim = createSim(LANE, undefined, {})
  const turtle = sim.enemies.enemies[0]!
  turtle.mode = 'sliding'
  turtle.vx = -4
  return sim
}

describe('a shell in motion when Pip dies', () => {
  it('takes one life, not one after the other at the place he comes back to', () => {
    const sim = shellComing()
    for (let f = 0; f < 600; f++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(1)
  })

  it('is gone, but a shell at rest and a walking turtle stay', () => {
    for (const [mode, gone] of [['sliding', true], ['shell', false], ['walk', false]] as const) {
      const sim = createSim(LANE, undefined, {})
      const turtle = sim.enemies.enemies[0]!
      turtle.mode = mode
      turtle.vx = mode === 'sliding' ? 4 : 0
      sim.player.y = LANE.rows * TILE + 200
      for (let f = 0; f < 120 && sim.deaths === 0; f++) stepSim(sim, STILL)
      expect(sim.deaths, `${mode}: he fell out of the level`).toBe(1)
      expect(sim.enemies.enemies.every((e) => e.dead), mode).toBe(gone)
    }
  })

  it('stays in his hands when he carries it and keeps holding on', () => {
    const sim = createSim(LANE, undefined, {})
    const turtle = sim.enemies.enemies[0]!
    turtle.mode = 'carried'
    sim.enemies.carried = turtle
    sim.player.y = LANE.rows * TILE + 200
    const holding: SimInput = { ...STILL, sprint: true }
    for (let f = 0; f < 120 && sim.deaths === 0; f++) stepSim(sim, holding)
    expect(sim.deaths, 'he fell out of the level').toBe(1)
    for (let f = 0; f < 60; f++) stepSim(sim, holding)
    expect(sim.enemies.carried).toBe(turtle)
    expect(turtle.mode).toBe('carried')
    expect(turtle.dead).toBe(false)
    expect(sim.deaths, 'and it does him no harm').toBe(1)
  })
})
