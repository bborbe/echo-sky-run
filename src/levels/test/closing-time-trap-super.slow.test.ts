// 3-2 Closing Time, no place is a trap: the same sweep as the Small Pip's, for a Super Pip (26 px tall,
// two rows of headroom, a hit drops him to Small). See `closing-time-trap-small.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { SUPER_H } from '../../physics/constants.ts'
import { LEVEL_ROWS } from '../level3-2.level.ts'
import { sweep32 } from './closing-time-trap.ts'
import { respawnPoints } from './world3-trap-sweep.ts'

describe('3-2 Closing Time: no place is a trap for a Super Pip', () => {
  it('has a way out of every standing place, with the wall, the bats and the doors in every state', () => {
    const sweep = sweep32({ heights: [SUPER_H] })
    expect(sweep.trapped, JSON.stringify(sweep.trapped.slice(0, 12), null, 1)).toEqual([])
    expect(sweep.spots).toBeGreaterThan(150)
    expect(sweep.starts).toBeGreaterThan(800)
    expect(Object.values(sweep.byVia).reduce((a, b) => a + b, 0)).toBe(sweep.starts)
    const flags = respawnPoints(LEVEL_ROWS)
    for (const r of sweep.respawns) expect(flags.has(r), `respawn ${r}`).toBe(true)
  }, 120_000)
})
