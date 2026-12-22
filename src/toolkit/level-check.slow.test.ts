/**
 * Check M's regression guard: measure to the Echo-dependent sequence's end, not to the goal flag, on
 * the completion that carries that sequence.
 *
 * The defect this pins: `levelCheck` used to read the first completion that placed an Echo, and the goal
 * completion is pushed first. Once 1-2's goal route became replayable, that completion placed an Echo at
 * frame 221 and finished at 1809, so check M read 0% — the Echo had expired long before the flag — even
 * though the Echo-dependent beat holds it to the sequence's end. The fix prefers the completion the spec
 * declares Echo-dependent: the goal route when `goalNeedsEcho`, otherwise a beat (whose inputs stop on
 * its target's frame), with per-burst measurement inside it. Both halves are pinned, because each alone
 * fixed one level and broke the other: goal-first alone fails 1-2, beat-first alone fails 1-3.
 *
 * Deliberately slow: `levelCheck` runs a level's space to its caps, so it lives in the slow tier
 * with `reachability.slow.test.ts` — `npm run test:slow`, `make test-all`, the nightly and release jobs.
 */
import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_1_SPEC } from '../levels/fixtures/old-level1-1.ts'
import { OLD_LEVEL_1_2_SPEC } from '../levels/fixtures/old-level1-2.ts'
import { OLD_LEVEL_1_3_SPEC } from '../levels/fixtures/old-level1-3.spec.ts'
import { LEVEL_1_1_SPEC } from '../levels/level1-1.spec.ts'
import { LEVEL_1_2_SPEC } from '../levels/level1-2.spec.ts'
import { LEVEL_1_3_SPEC } from '../levels/level1-3.spec.ts'
import { LEVEL_1_4_SPEC } from '../levels/level1-4.spec.ts'
import { levelCheck } from './level-check.ts'

function checkMOf(spec: Parameters<typeof levelCheck>[0]) {
  return levelCheck(spec).lines.find((line) => line.check === 'Echo timing margin (check M)')
}

describe('check M measures the Echo-dependent sequence’s end', () => {
  it('reads the old 1-2’s beat completion at 71%, not the goal completion’s 0%', () => {
    const checkM = checkMOf(OLD_LEVEL_1_2_SPEC)
    expect(checkM).toBeDefined()
    expect(checkM?.status).toBe('pass')
    expect(checkM?.detail).toContain('71%')
    expect(checkM?.detail).toContain('beat door-alcove')
    expect(checkM?.detail).toContain('f65→f135 71%')
  })

  it('keeps the old 1-3’s per-burst goal reading, not a beat that ends before the climb', () => {
    const checkM = checkMOf(OLD_LEVEL_1_3_SPEC)
    expect(checkM).toBeDefined()
    expect(checkM?.status).toBe('pass')
    expect(checkM?.detail).toContain('69%')
    expect(checkM?.detail).toContain('goal, 12 Echoes')
  })

  it('keeps the old 1-1 on its goal completion, not a beat placed mid-run', () => {
    const checkM = checkMOf(OLD_LEVEL_1_1_SPEC)
    expect(checkM).toBeDefined()
    expect(checkM?.status).toBe('pass')
    expect(checkM?.detail).toContain('54%')
    expect(checkM?.detail).toContain('goal, placed at frame 316, finish at frame 427')
  })
})

describe('level-check 1-1, the shipped First Flight', () => {
  it('passes, records the no-Echo expert route as listed, and claims no margin it did not measure', () => {
    const report = levelCheck(LEVEL_1_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: reachable)': 'pass',
      'forbidden "expert-roof-without-echo" (expect found)': 'pass',
      // The search finds no clear with an Echo inside its cap. The margins of the level's own route are
      // read in `level1-1.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.ok).toBe(true)
  })
})

describe('level-check 1-2, the shipped Millrace', () => {
  it('passes: finished by its own route, sealed without the Echo, and one listed way round the first gate', () => {
    const report = levelCheck(LEVEL_1_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'pass',
      // The search finds no way to either with an Echo inside its cap. The route above goes through both.
      'beat "cellar-gate" with Echo': 'unverified',
      'beat "cellar-gate" without Echo': 'pass',
      'beat "big-sluice" with Echo': 'unverified',
      'beat "big-sluice" without Echo': 'pass',
      'forbidden "sprint-over-the-first-gate" (expect found)': 'pass',
      // The margins at each gate are read in `level1-2.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  })
})

describe('level-check 1-3, the shipped Rooftop Ruse', () => {
  it('passes: finished by its own route, and open without the Echo once the bots are gone, as the spec says', () => {
    const report = levelCheck(LEVEL_1_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: reachable)': 'pass',
      'forbidden "sprint-onto-the-glasshouse" (expect found)': 'pass',
      // The search has no clear with an Echo to measure. The margins of the level's own route are read in
      // `level1-3.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.ok).toBe(true)
  })
})

describe('level-check 1-4, the shipped Red Mill', () => {
  it('passes: finished by its own route, and sealed without the Echo', () => {
    const report = levelCheck(LEVEL_1_4_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'pass',
      // The search finds no way with an Echo inside its cap. The route above goes through the gate, and the
      // time left on its Echoes is read in `level1-4.toolkit.test.ts`.
      'beat "mill-gate" with Echo': 'unverified',
      'beat "mill-gate" without Echo': 'pass',
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  })
})
