/** The full level check of the shipped 2-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { DOCK_ROW, ROLL } from '../levels/level2-1.level.ts'
import { LEVEL_2_1_SPEC } from '../levels/level2-1.spec.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { levelCheck } from './level-check.ts'
import { replay, solve, stripEnemiesAndItems } from './reachability.ts'

describe('level-check 2-1, the shipped Running the Pier', () => {
  it('passes: finds the way to the ship, the first two rides with the Echo, and each ride leaves time on it', () => {
    const report = levelCheck(LEVEL_2_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Without the Echo the search runs into its cap. `level2-1.test.ts` and `level2-1.toolkit.test.ts` measure
      // that no jump crosses any of the three.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "dry-dock" with Echo': 'pass',
      'beat "dry-dock" without Echo': 'unverified',
      'beat "first-water" with Echo': 'pass',
      'beat "first-water" without Echo': 'unverified',
      // The search does not leave a rolling Echo and wait for it, so from the start it gets no further than the gate. The two
      // tests below take its place.
      'beat "rolling-switch" with Echo': 'unverified',
      'beat "rolling-switch" without Echo': 'unverified',
      'beat "the-moment" with Echo': 'unverified',
      'beat "the-moment" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.ok).toBe(true)
  })

  const beat = (id: string) => LEVEL_2_1_SPEC.beats.find((b) => b.id === id)!.target
  const rows = stripEnemiesAndItems(LEVEL_2_1_SPEC.rows)

  it('gets through the gate on the level’s own route, and not on the same keys without the Echo', () => {
    const inputs = LEVEL_2_1_SPEC.route!()
    expect(replay(parseLevel(rows), inputs, beat('rolling-switch'), LEVEL_2_1_SPEC.rules).won).toBe(true)
    expect(replay(parseLevel(rows), inputs.map((i) => ({ ...i, echoPressed: false })), beat('rolling-switch'), LEVEL_2_1_SPEC.rules).won).toBe(false)
  })

  it('finds the ship from behind the gate with the Echo', () => {
    const start = createSim(parseLevel(rows), undefined, LEVEL_2_1_SPEC.rules)
    start.player.x = (ROLL.wallCol + 1) * TILE
    start.player.y = DOCK_ROW * TILE - start.player.h
    start.player.grounded = true
    const found = solve({ rows: LEVEL_2_1_SPEC.rows, target: beat('the-moment'), echo: true, strip: true, start, rules: LEVEL_2_1_SPEC.rules })
    expect(found.verdict).toBe('reachable')
  })
})
