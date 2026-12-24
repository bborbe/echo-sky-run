// 3-2 Closing Time, no place is a trap: every place a Small Pip can stand on the shipped map, with the
// moving wall at four moments of its sweep, the Glow-Bats at home and away, and the switch-started doors
// in the state they can be in (shut, or open in the doorway that holds him). From each, one of the three
// ways out is found: the scripted player, random keys, or a death and the scripted player from the flag
// he comes back to. A place where none is found is reported, not hidden.
import { describe, expect, it } from 'vitest'
import { SMALL_H } from '../../physics/constants.ts'
import { LEVEL_ROWS } from '../level3-2.level.ts'
import { sweep32 } from './closing-time-trap.ts'
import { respawnPoints } from './world3-trap-sweep.ts'

describe('3-2 Closing Time: no place is a trap for a Small Pip', () => {
  it('has a way out of every standing place, with the wall, the bats and the doors in every state', () => {
    const sweep = sweep32({ heights: [SMALL_H] })
    expect(sweep.trapped, JSON.stringify(sweep.trapped.slice(0, 12), null, 1)).toEqual([])
    // The sealed bat cave is left out: the reachable places are fewer than every place on the map.
    expect(sweep.spots).toBeGreaterThan(150)
    expect(sweep.starts).toBeGreaterThan(800)
    expect(Object.values(sweep.byVia).reduce((a, b) => a + b, 0)).toBe(sweep.starts)
    const flags = respawnPoints(LEVEL_ROWS)
    for (const r of sweep.respawns) expect(flags.has(r), `respawn ${r}`).toBe(true)
  }, 120_000)
})
