/** The full level check of 4-2. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { runLevel42Route, level42RouteInputs, LEVEL_4_2_PROFILE } from '../levels/level4-2.route.ts'
import { LEVEL_4_2_SPEC } from '../levels/level4-2.spec.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin, levelCheck } from './level-check.ts'
import { profileMap } from './level.ts'

const MARGIN = 'Echo timing margin (check M)'

describe('level-check 4-2, The Spillway', () => {
  // Unverified, nearly all of it: every search but the one to the first wall stops at its cap. What must not be
  // possible is searched with key presses in `levels/test/test-4-2.slow.test.ts`, on the same map.
  it('finds nothing wrong but one margin it reads off a path nobody plays', () => {
    const report = levelCheck(LEVEL_4_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_4_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, id === 'first-wall' ? 'pass' : 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      // Wrong about flowing water: the stream carries the search's plain Echo on, so its path stays on it until it is
      // gone, and that Echo then counts as one that ran out. For a momentum Echo the check knows this and measures the
      // level's own route instead (`echoMarginLine`); for an Echo a force moves it does not yet.
      [MARGIN]: 'fail',
    })
    expect(report.lines.find((line) => line.check === MARGIN)?.detail).toContain('beat first-wall, 2 Echoes')
  })

  it('has the margin on its own route: a fifth of its life is left on every Echo', () => {
    expect(runLevel42Route().won).toBe(true)
    const own = echoTimingMargin(profileMap(LEVEL_4_2_PROFILE), level42RouteInputs(), true, LEVEL_4_2_PROFILE.rules)
    expect(own).toHaveLength(5)
    for (const step of own) expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })
})
