/** The full level check of 5-1. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_5_1_SPEC } from '../levels/level5-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 5-1, Borrowed Time', () => {
  it('finds nothing wrong, and proves the route', () => {
    const report = levelCheck(LEVEL_5_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    console.log(JSON.stringify(status, null, 1))
    expect(Object.values(status)).not.toContain('fail')
  })
})
