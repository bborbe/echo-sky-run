// 3-1 Leave a Light, no place is a trap: the same sweep as the Small Pip's, for a Super Pip (26 px tall,
// two rows of headroom, a hit drops him to Small). See `leave-a-light-trap-small.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { SUPER_H } from '../../physics/constants.ts'
import { LEVEL_ROWS } from '../level3-1.level.ts'
import { sweep31 } from './leave-a-light-trap.ts'
import { respawnPoints } from './world3-trap-sweep.ts'

describe('3-1 Leave a Light: no place is a trap for a Super Pip', () => {
  it('has a way out of every standing place, with the beetles and the light in every state', () => {
    const sweep = sweep31({ heights: [SUPER_H] })
    expect(sweep.trapped, JSON.stringify(sweep.trapped.slice(0, 12), null, 1)).toEqual([])
    expect(sweep.spots).toBeGreaterThan(250)
    expect(sweep.starts).toBeGreaterThan(1500)
    expect(Object.values(sweep.byVia).reduce((a, b) => a + b, 0)).toBe(sweep.starts)
    const flags = respawnPoints(LEVEL_ROWS)
    for (const r of sweep.respawns) expect(flags.has(r), `respawn ${r}`).toBe(true)
  }, 120_000)
})
