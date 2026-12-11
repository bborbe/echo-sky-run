import { describe, expect, it } from 'vitest'
import { baronHitThisStep } from '../render/juice.ts'
import { applyBaronHit, createBaronState } from './baron.ts'

describe('a Baron hit reaches the juice', () => {
  it('moves the hit count the shell watches when the phase’s own Echo use lands', () => {
    const state = createBaronState()
    const before = state.hitsLanded
    expect(applyBaronHit(state, 'echo-jump')).toBe(true)
    expect(baronHitThisStep(before, state.hitsLanded)).toBe(true)
    expect(state.hitsLanded).toBe(before + 1)
    expect(state.invulnFrames).toBeGreaterThan(0)
  })

  it('leaves the count alone for a ground hit, so the juice cannot fire on a refusal', () => {
    const state = createBaronState()
    const before = state.hitsLanded
    expect(applyBaronHit(state, 'ground')).toBe(false)
    expect(baronHitThisStep(before, state.hitsLanded)).toBe(false)
  })

  it('leaves the count alone on a second hit while the invulnerability runs', () => {
    const state = createBaronState()
    applyBaronHit(state, 'echo-jump')
    const afterFirst = state.hitsLanded
    expect(applyBaronHit(state, 'echo-jump')).toBe(false)
    expect(baronHitThisStep(afterFirst, state.hitsLanded)).toBe(false)
  })
})
