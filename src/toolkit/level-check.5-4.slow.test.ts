/** The full level check of 5-4. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_5_4_PROFILE, level54RouteInputs } from '../levels/level5-4.route.ts'
import { LEVEL_5_4_SPEC } from '../levels/level5-4.spec.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_MARGIN_FLOOR, levelCheck } from './level-check.ts'

describe('level-check 5-4, The Eleventh Hour', () => {
  // Unverified, all but the structure. The check plays the map without its enemies, and here they are the mechanism:
  // the Mirror-Slime presses the plate that opens step 3's gate, so on the check's map not even the level's own route
  // gets to the goal, and every search stops at its cap. Check M cannot be read there either, for the same reason
  // (as in 5-2); its evidence is measured on the populated level below. That the goal can be reached is proven by the
  // route in `levels/level5-4.test.ts`; that no room can be left without its ghost is searched in
  // `levels/test/test-5-4-shortcut.slow.test.ts` and `levels/test/test-5-4.slow.test.ts`.
  it('finds nothing wrong, and claims only the structure', () => {
    const report = levelCheck(LEVEL_5_4_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    const { 'Echo timing margin (check M)': _margin, ...rest } = status
    expect(rest, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'unverified',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_5_4_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
    })
    // A limit of the map without enemies, not a verdict on the level. The margin is read below.
    expect(report.lines.find((line) => line.check === 'Echo timing margin (check M)')!.detail).toBe(
      "the level's own route does not reach the goal, so its margins say nothing",
    )
  })

  it('leaves every Echo time to spare, on the level with its enemies in (check M)', () => {
    // The same keys with a shorter Echo life: the shortest life the route still clears with is the time its longest
    // Echo is needed (3b's, kept in hand on the deck and warped to).
    const map = parseLevel(LEVEL_5_4_PROFILE.rows)
    const play = (echoLifeF: number) => {
      const sim = createSim(map, undefined, { ...LEVEL_5_4_PROFILE.rules, echoLifeF })
      for (const input of level54RouteInputs()) stepSim(sim, input)
      return [sim.goalReached, sim.deaths, sim.roomRestarts, sim.frames]
    }
    const needed = 162
    expect(play(needed)).toEqual([true, 0, 0, 2799])
    expect(play(needed - 1)[0], 'one frame less and it fails').toBe(false)
    expect(1 - needed / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(needed, 'done before the expiry blink, the last 60 f').toBeLessThanOrEqual(ECHO_LIFE_F - 60)
  })
})
