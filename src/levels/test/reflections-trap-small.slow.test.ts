// 3-3 Reflections, no place is a trap: every place a Small Pip can stand on the shipped map, with the
// glow seed taken or not and the Mirror-Slime of his step at home, flat or strayed where a warp can leave
// it (and, in step 4, the Chaser-Bot at its home or at either end of its lane). From each, one of the
// three ways out is found: the scripted player, random keys, or a death and the scripted player from the
// flag he comes back to. This widens the five places of `reflections-proofs.test.ts` "nobody is stuck" to
// the whole map.
import { describe, expect, it } from 'vitest'
import { SMALL_H } from '../../physics/constants.ts'
import { LEVEL_ROWS } from '../level3-3.level.ts'
import { sweep33 } from './reflections-trap.ts'
import { respawnPoints } from './world3-trap-sweep.ts'

describe('3-3 Reflections: no place is a trap for a Small Pip', () => {
  it('has a way out of every standing place, with the seed, the slimes and the guard in every state', () => {
    const sweep = sweep33({ heights: [SMALL_H] })
    expect(sweep.trapped, JSON.stringify(sweep.trapped.slice(0, 12), null, 1)).toEqual([])
    expect(sweep.spots).toBeGreaterThan(180)
    expect(sweep.starts).toBeGreaterThan(1000)
    expect(Object.values(sweep.byVia).reduce((a, b) => a + b, 0)).toBe(sweep.starts)
    const flags = respawnPoints(LEVEL_ROWS)
    for (const r of sweep.respawns) expect(flags.has(r), `respawn ${r}`).toBe(true)
  }, 120_000)
})
