/** The full level check of the shipped 3-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_3_1_SPEC } from '../levels/level3-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 3-1, the shipped Leave a Light', () => {
  it('passes its structure and its own route, with any beat the search cannot exhaust recorded as unverified, never as a pass', () => {
    const report = levelCheck(LEVEL_3_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status.structure).toBe('pass')
    expect(status['reachable (goal, Echo)']).toBe('pass')
    // A beat the search does not exhaust is 'unverified' (inconclusive), never 'pass' and never 'fail'.
    for (const line of report.lines) expect(['pass', 'unverified'], `${line.check}: ${line.detail}`).toContain(line.status)
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  }, 300_000)
})
