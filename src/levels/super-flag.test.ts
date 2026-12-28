import { describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { TEST_ROOMS } from './test-rooms.ts'

describe('the flag that grants Super', () => {
  const levels = [...LEVEL_CATALOGUE, ...TEST_ROOMS].map((level) => ({ id: level.id, rows: level.rows, named: simRulesFor(level.id).superFlagCol }))

  it('is the first one at or past the middle in every level that names none', () => {
    const unnamed = levels.filter((level) => level.named === undefined)
    expect(unnamed.length).toBeGreaterThan(30)
    for (const { id, rows } of unnamed) {
      const rules = simRulesFor(id)
      if (rules.superSpawn === true) continue
      const sim = createSim(parseLevel(rows), undefined, rules)
      const first = sim.checkpoints.find((flag) => flag.x >= (sim.map.cols * TILE) / 2)
      const { x, y } = sim.superCheckpoint ?? {}
      expect({ x, y }, id).toEqual({ x: first?.x, y: first?.y })
    }
  })

  it('is named by 1-3 alone, and is the one it names', () => {
    expect(levels.filter((level) => level.named !== undefined).map((level) => level.id)).toEqual(['1-3'])
    const { rows, named } = levels.find((level) => level.id === '1-3')!
    const sim = createSim(parseLevel(rows), undefined, simRulesFor('1-3'))
    expect(sim.superCheckpoint!.x).toBe(named! * TILE)
    // Without the name it would be the flag before it.
    expect(createSim(parseLevel(rows)).superCheckpoint!.x).toBeLessThan(named! * TILE)
  })

  it('cannot be a column without a flag', () => {
    const rows = ['..........', 'S....C..F.', '##########']
    expect(createSim(parseLevel(rows), undefined, { superFlagCol: 5 }).superCheckpoint!.x).toBe(5 * TILE)
    expect(() => createSim(parseLevel(rows), undefined, { superFlagCol: 6 })).toThrow('names a Super flag at column 6, but no flag stands there')
  })
})
