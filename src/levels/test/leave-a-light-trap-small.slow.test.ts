// 3-1 Leave a Light, no place is a trap: every place a Small Pip can stand on the shipped map, with the
// beetles at five moments of their patrol and the wells' gates and lights in the states they can be in.
// From each, one of the three ways out is found: the scripted player, random keys, or a death and the
// scripted player from the flag he comes back to. A place where none is found is reported, not hidden.
import { describe, expect, it } from 'vitest'
import { SMALL_H } from '../../physics/constants.ts'
import { LEVEL_ROWS } from '../level3-1.level.ts'
import { sweep31 } from './leave-a-light-trap.ts'
import { respawnPoints } from './world3-trap-sweep.ts'

describe('3-1 Leave a Light: no place is a trap for a Small Pip', () => {
  it('has a way out of every standing place, with the beetles and the light in every state', () => {
    const sweep = sweep31({ heights: [SMALL_H] })
    expect(sweep.trapped, JSON.stringify(sweep.trapped.slice(0, 12), null, 1)).toEqual([])
    // The sweep is not vacuous: a real number of places and starts, and every one of them had a way out.
    expect(sweep.spots).toBeGreaterThan(250)
    expect(sweep.starts).toBeGreaterThan(1500)
    expect(Object.values(sweep.byVia).reduce((a, b) => a + b, 0)).toBe(sweep.starts)
    // A death comes back at a flag of the level (or the spawn before the first flag), never elsewhere.
    const flags = respawnPoints(LEVEL_ROWS)
    for (const r of sweep.respawns) expect(flags.has(r), `respawn ${r}`).toBe(true)
  }, 120_000)
})
