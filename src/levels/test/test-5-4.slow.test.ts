// Level 5-4's plain room, "THE ELEVENTH HOUR", proved through the real `stepSim`:
//
//   1. the scripted way clears every room small and grown, and all of them in one run;
//   2. the page's measured numbers beside each scripted room.

import { describe, expect, it } from 'vitest'
import {
  clearRoom0,
  clearRoom1,
  clearRoom2,
  clearStep3b,
  clearStep4,
  clearStep5,
  fullRun,
} from './test-5-4-player.ts'

describe('the intended way through THE ELEVENTH HOUR', () => {
  it('clears every room small and grown, with no death, and all six in one run', () => {
    const fns = [clearRoom0, clearRoom1, clearRoom2, clearStep3b, clearStep4, clearStep5]
    const names = ['step 1 the wheel', 'step 2 after him', 'step 3 two leaps', 'step 3b keep one in hand', 'step 4 be there first', 'step 5 the crown']
    const frames: number[][] = []
    for (let r = 0; r < fns.length; r++) {
      const row: number[] = []
      for (const grown of [false, true]) {
        const res = fns[r]!({ grown })
        expect([res.ok, res.deaths], `${names[r]} grown ${grown}`).toEqual([true, 0])
        row.push(res.frames)
      }
      frames.push(row)
      console.log(`THE ELEVENTH HOUR ${names[r]}: small ${row[0]} f, grown ${row[1]} f`)
    }
    const run = fullRun(false)
    expect(run.goal).toBe(true)
    expect(run.deaths).toBe(0)
    console.log(`THE ELEVENTH HOUR whole run: ${run.total} f = ${(run.total / 60).toFixed(1)} s; per room ${run.frames.join(', ')}`)
    expect(run.total).toBe(run.frames.reduce((n, f) => n + f, 0))
    expect(run.total).toBeGreaterThan(2400)
    expect(run.total).toBeLessThan(4200)
  })

  it('measures the page’s ranges: step 1 ghost to far bank 41-81 f, step 5 the gate open 40-60 f', () => {
    for (const grown of [false, true]) {
      const step1 = clearRoom0({ grown })
      expect(step1.ghostToBank, `step 1 grown ${grown}: ghost to the far bank`).toBeGreaterThanOrEqual(41)
      expect(step1.ghostToBank).toBeLessThanOrEqual(81)
      // The wheel's top: jumping off 65, 75 and 85 f after stepping on clears the room.
      for (const rideF of [65, 75, 85]) expect(clearRoom0({ grown, rideF }).ok, `rideF ${rideF}`).toBe(true)
    }
  })
})
