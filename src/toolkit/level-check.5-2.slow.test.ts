/** The full level check of 5-2. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_5_2_SPEC } from '../levels/level5-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 5-2, Minute Hand', () => {
  // Unverified, all but the structure. The check plays the map without its enemies, and here they are the mechanism:
  // the Royal Chaser holds room 0's plate and its gate, the Royal Beetle presses the far bank's switch, the containers
  // are the crossing and the lift is 2b's. On the check's map the route stops at room 0's gate, and every search stops
  // at its cap. Check M therefore reads fail: for a momentum-Echo level the check replays the level's own route on the
  // enemy-stripped map, and there the gate never opens. The Echo margins themselves are measured on the real map in
  // `levels/level5-2.toolkit.test.ts` (seven Echoes, each within three seconds and with a fifth of its life left);
  // that the goal can be reached is proven by the route in `levels/level5-2.test.ts`; that no room can be left without
  // its ghost is searched in `levels/test/test-5-2.slow.test.ts`.
  it('finds nothing wrong, and claims only the structure', () => {
    const report = levelCheck(LEVEL_5_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'unverified',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_5_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'fail',
    })
  })
})
