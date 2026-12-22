/**
 * The per-section artifact plan: the timeline a build writes has to be derived from the run the fun
 * rubric measured, not restated. The perturbation test is the discriminating one — a timeline built
 * from a copied `noDecision` constant cannot move when the run changes, and every other assertion
 * here passes for such a constant.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_4_PROFILE } from '../levels/fixtures/old-level1-4.route.ts'
import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { casualRunInputs, measureFun, type FunInput } from './fun.ts'

/** The level the perturbation is applied to, and the frame the idle stretch is inserted at. */
const PERTURBED = '1-1'
/** Frames of no input inserted at spawn — 3 s of standing still. */
const IDLE_FRAMES = 180

function plan(id: string) {
  const input = FUN_LEVELS.find((level) => level.profile.id === id)
  if (input === undefined) throw new Error(`no fun level ${id}`)
  return planOf(input)
}

function planOf(input: FunInput) {
  const inputs = casualRunInputs(input.profile)
  return { input, inputs, result: measureFun({ ...input, inputs }) }
}

describe('section artifacts', () => {
  it('gives every section a timeline whose longest row is its noDecision', () => {
    for (const input of FUN_LEVELS) {
      const result = measureFun(input)
      for (const [i, section] of result.sections.entries()) {
        if (section.f1 <= section.f0) {
          expect(section.decisionFrames, `${result.id} S${i} unreached has no decision frames`).toHaveLength(2)
          continue
        }
        const rows = section.decisionFrames.slice(1).map((f, k) => (f - section.decisionFrames[k]!) / 60)
        expect(rows.length, `${result.id} S${i} has at least one row`).toBeGreaterThanOrEqual(1)
        expect(Math.max(...rows), `${result.id} S${i} longest row is noDecision`).toBeCloseTo(section.sig.noDecision.value, 10)
      }
    }
  })

  it('plots no rows for a section the casual run never entered', () => {
    // The old 1-4's casual run dies at frame 222, so every section past col 32 has no frames. A zero-length
    // row would read as a measured stretch; the plan must carry none.
    const { result } = planOf({ id: '1-4', profile: OLD_LEVEL_1_4_PROFILE })
    const unreached = result.sections.filter((s) => s.f1 <= s.f0)
    expect(unreached.length, 'the old 1-4 has sections the run never reached').toBeGreaterThan(0)
    for (const section of unreached) expect(section.decisionFrames).toHaveLength(2)
  })

  it('moves the longest stretch when the run idles longer', () => {
    const { input, inputs, result } = plan(PERTURBED)
    const before = result.sections[0]!
    expect(before.f0, 'the perturbed section is the one the run starts in').toBe(0)
    expect(before.f1, 'the run starts inside S0').toBeGreaterThan(0)

    // Standing still, not running: every key up for the inserted stretch.
    const idle = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    const perturbed = measureFun({ ...input, inputs: [...Array.from({ length: IDLE_FRAMES }, () => idle), ...inputs] })
    const after = perturbed.sections[0]!
    const longest = (section: typeof before): number =>
      Math.max(...section.decisionFrames.slice(1).map((f, k) => (f - section.decisionFrames[k]!) / 60))

    const growth = longest(after) - longest(before)
    // A copied `noDecision` grows by exactly 0 here; a timeline read off the run grows by the idle.
    expect(growth, `S0 longest stretch grew by ${growth.toFixed(2)}s`).toBeGreaterThan(IDLE_FRAMES / 60 - 1.0)
    expect(longest(after)).toBeCloseTo(after.sig.noDecision.value, 10)
  })
})
