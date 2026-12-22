import { describe, expect, it } from 'vitest'
import { runAutopilot } from './autopilot.ts'
import { hashInputs, runImperfect, traceInputs } from './imperfect.ts'
import { OLD_LEVEL_1_1_ECHO_AT_X, OLD_LEVEL_1_1_ROWS, OLD_LEVEL_1_1_SECTION_BOUNDS } from '../levels/fixtures/old-level1-1.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import type { SimInput } from '../game/sim.ts'
import type { LevelToolkitProfile } from './level.ts'

const LEVEL: LevelToolkitProfile = {
  id: '1-1',
  rows: OLD_LEVEL_1_1_ROWS,
  echoAtX: OLD_LEVEL_1_1_ECHO_AT_X,
  rules: {},
}
const BEATS = OLD_LEVEL_1_1_SECTION_BOUNDS
/** The fixed seed set the fast tier runs — small enough to stay inside the `make test` budget. */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8] as const

describe('imperfect runner determinism', () => {
  it('gives the identical input stream for one seed', () => {
    const a = runImperfect(LEVEL, { seed: 42, beatsPx: BEATS, sprint: false })
    const b = runImperfect(LEVEL, { seed: 42, beatsPx: BEATS, sprint: false })

    expect(a.inputHash).toBe(b.inputHash)
    expect(a.frames).toBe(b.frames)
    expect(a.deaths.length).toBe(b.deaths.length)
  })

  it('hashes up and down into the input hash, leaving the climbing-free hash unchanged', () => {
    const plain: SimInput = { left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    const base = hashInputs([plain])
    expect(hashInputs([{ ...plain, up: false, down: false }])).toBe(base)
    expect(hashInputs([{ ...plain, up: true }])).not.toBe(base)
    expect(hashInputs([{ ...plain, down: true }])).not.toBe(base)
    expect(hashInputs([{ ...plain, up: true, down: true }])).not.toBe(hashInputs([{ ...plain, up: true }]))
  })

  it('gives a different stream for a different seed', () => {
    const a = runImperfect(LEVEL, { seed: 42, beatsPx: BEATS, sprint: false })
    const b = runImperfect(LEVEL, { seed: 43, beatsPx: BEATS, sprint: false })

    expect(a.inputHash).not.toBe(b.inputHash)
  })

  it('perturbs the perfect autopilot stream, so a clear is not the scripted one', () => {
    const recorded: SimInput[] = []
    runAutopilot(LEVEL, { sprint: false, record: recorded })
    const perfectHash = hashInputs(recorded)
    const imperfect = runImperfect(LEVEL, { seed: 42, beatsPx: BEATS, sprint: false })

    expect(imperfect.inputHash).not.toBe(perfectHash)
  })
})

describe('imperfect runner report', () => {
  it('reports clears / attempts, per-section times, deaths and retries on 1-1', () => {
    const run = runImperfect(LEVEL, { seed: 2, beatsPx: BEATS, sprint: false })

    // Seed 2 clears 1-1 after one death at the Echo gap, so every report field is populated.
    expect(run.won).toBe(true)
    expect(run.clears).toBe(1)
    expect(run.attempts).toBeGreaterThanOrEqual(2)
    expect(run.beats).toHaveLength(BEATS.length + 1)
    // Every section the run cleared has a time; the goal completes the last section.
    expect(run.beats.at(-1)?.frame).not.toBeNull()
    // A death carries a location and a cause, and the retries sum to the deaths.
    expect(run.deaths.length).toBeGreaterThan(0)
    for (const death of run.deaths) {
      expect(Number.isFinite(death.x)).toBe(true)
      expect(['pit', 'hazard']).toContain(death.cause)
    }
    expect(run.beats.reduce((sum, beat) => sum + beat.retries, 0)).toBe(run.deaths.length)
  })

  it('keeps the fixed seed set inside the fast-tier time budget', () => {
    const started = Date.now()
    for (const seed of SEEDS) runImperfect(LEVEL, { seed, beatsPx: BEATS, sprint: false })
    const elapsedMs = Date.now() - started

    // A guard against a regression that makes the fast tier slow; the measured time is quoted in the
    // task's Progress. Generous so a cold CI machine does not flake it.
    expect(elapsedMs).toBeLessThan(5000)
  })
})

describe('imperfect runner calibration against the operator', () => {
  it('medians a fixed seed set onto the operator pace without padding', () => {
    // The perfect autopilot's own per-section times, and the operator's pace from MEDAL_FACTOR.
    const recorded: SimInput[] = []
    const perfect = runAutopilot(LEVEL, { sprint: false, record: recorded })
    const traced = traceInputs(LEVEL, recorded, BEATS)
    expect(traced.won).toBe(true)
    expect(perfect.frames).toBe(540)
    const expectedHumanFrames = perfect.frames * MEDAL_FACTOR

    const clearFrames: number[] = []
    for (const seed of SEEDS) {
      const run = runImperfect(LEVEL, { seed, beatsPx: BEATS, sprint: false })
      if (run.won) clearFrames.push(run.frames)
    }
    clearFrames.sort((a, b) => a - b)
    expect(clearFrames.length).toBeGreaterThan(0)
    const median =
      clearFrames.length % 2 === 1
        ? clearFrames[(clearFrames.length - 1) / 2]!
        : (clearFrames[clearFrames.length / 2 - 1]! + clearFrames[clearFrames.length / 2]!) / 2

    // The runner's median clear is within a quarter of the operator's casual pace. The point is that
    // its pace comes from perturbation, not from added idle frames — the per-section gap is the
    // evidence of *where* it loses time, which is what the report exists to show.
    expect(Math.abs(median - expectedHumanFrames) / expectedHumanFrames).toBeLessThan(0.25)
  })
})
