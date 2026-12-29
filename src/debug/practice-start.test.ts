import { describe, expect, it } from 'vitest'
import { isPracticeStart, type PracticeStart } from './practice-start.ts'

/** The level's own start: nothing asked for beyond `?level=` (or `?ghosts=`, a challenge link). */
const ownStart: PracticeStart = {
  spawn: false,
  echoPose: false,
  freeze: false,
  fixture: false,
  phase: false,
  autopilot: false,
  agent: false,
  imperfect: false,
  bonusPreview: false,
}

describe('a practice start', () => {
  it('is not the level’s own start: that is a normal run', () => {
    expect(isPracticeStart(ownStart)).toBe(false)
  })

  it('is a debug spawn (?x=&y=)', () => {
    expect(isPracticeStart({ ...ownStart, spawn: true })).toBe(true)
  })

  it('is an Echo pose (?echo=)', () => {
    expect(isPracticeStart({ ...ownStart, echoPose: true })).toBe(true)
  })

  it('is a frozen page (?freeze=1)', () => {
    expect(isPracticeStart({ ...ownStart, freeze: true })).toBe(true)
  })

  it('is a fixture scene (?fixture=)', () => {
    expect(isPracticeStart({ ...ownStart, fixture: true })).toBe(true)
  })

  it('is a boss phase jump (?phase=)', () => {
    expect(isPracticeStart({ ...ownStart, phase: true })).toBe(true)
  })

  it('is the autopilot playing the level (?autopilot=1)', () => {
    expect(isPracticeStart({ ...ownStart, autopilot: true })).toBe(true)
  })

  it('is the learned player playing the level (?agent=1)', () => {
    expect(isPracticeStart({ ...ownStart, agent: true })).toBe(true)
  })

  it('is the imperfect runner playing the level (?imperfect=)', () => {
    expect(isPracticeStart({ ...ownStart, imperfect: true })).toBe(true)
  })

  it('is the test-only bonus preview (?bonus=1): its runs write nothing to the save', () => {
    expect(isPracticeStart({ ...ownStart, bonusPreview: true })).toBe(true)
  })
})
