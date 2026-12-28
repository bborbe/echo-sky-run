/** The full level check of the shipped 2-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { DOCK_ROW, ROLL } from '../levels/level2-1.level.ts'
import { LEVEL_2_1_SPEC } from '../levels/level2-1.spec.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { levelCheck } from './level-check.ts'
import { replay, solve, stripEnemiesAndItems } from './reachability.ts'

/** The search ran into its cap, or found an answer after all: a search that gets better must not turn this red. */
const NOT_FAILED: unknown = expect.stringMatching(/^(unverified|pass)$/)

describe('level-check 2-1, the shipped Running the Pier', () => {
  it('passes: finds the way to the ship, the first two rides with the Echo, and each ride leaves time on it', () => {
    const report = levelCheck(LEVEL_2_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Without the Echo the search comes to its end before the gate. Over the two crossings before it it runs into its cap:
      // `level2-1.test.ts` and `level2-1.toolkit.test.ts` measure that no jump crosses them.
      'no-Echo goal (spec: unreachable)': 'pass',
      'beat "dry-dock" with Echo': 'pass',
      'beat "dry-dock" without Echo': NOT_FAILED,
      'beat "first-water" with Echo': 'pass',
      'beat "first-water" without Echo': NOT_FAILED,
      // The search does not leave a rolling Echo and wait for it, so from the start it gets no further than the gate. The two
      // tests below take its place.
      'beat "rolling-switch" with Echo': NOT_FAILED,
      'beat "rolling-switch" without Echo': 'pass',
      'beat "the-moment" with Echo': NOT_FAILED,
      'beat "the-moment" without Echo': 'pass',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.ok).toBe(true)
  })

  const beat = (id: string) => LEVEL_2_1_SPEC.beats.find((b) => b.id === id)!.target
  const rows = stripEnemiesAndItems(LEVEL_2_1_SPEC.rows)

  it('gets through the gate on the level’s own route, and not on the same keys without the one Echo at the switch', () => {
    const inputs = LEVEL_2_1_SPEC.route!()
    const { rules } = LEVEL_2_1_SPEC
    // The presses in the room: every Echo before it stays, so he comes as far as the gate either way.
    const sim = createSim(parseLevel(rows), undefined, rules)
    const atSwitch: number[] = []
    inputs.forEach((input, i) => {
      if (input.echoPressed && sim.player.x > ROLL.crate.fromCol * TILE && sim.player.x < ROLL.wallCol * TILE) atSwitch.push(i)
      stepSim(sim, input)
    })
    expect(atSwitch).toHaveLength(1)
    const without = inputs.map((input, i) => (i === atSwitch[0] ? { ...input, echoPressed: false } : input))
    const wins = (map: readonly string[], keys: typeof inputs): boolean => replay(parseLevel(map), keys, beat('rolling-switch'), rules).won
    expect(wins(rows, inputs)).toBe(true)
    expect(wins(rows, without)).toBe(false)
    // It is the gate that stops him: with the gate taken out the same keys go through.
    expect(wins(rows.map((row) => row.replaceAll('D', '.')), without)).toBe(true)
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
