// B-4 "The Thirteenth Hour": the Echo key's window at the beats the scripted clear itself uses
// (the brief's "at least 12 frames for every C"). The full 180-phase sweep is the slow test
// (test-b-4-windows.slow.test.ts); here each step's own C from the paper's route is replayed at its
// beat phase: the Echo key places the Echo in at least 12 frames of the jump (steps 2 and 4 at the
// route's phase: 30 small / 23 Super; step 5: 30 / 23; step 3's ride in all 45 frames of the jump),
// and the warp hold after landing at the route's rise (9) is at least 12 frames (step 2: 183/172,
// step 4: 80, step 5: 51/56).

import { describe, expect, it } from 'vitest'
import { A, C4, D5, EDGE4, GATE4, HOLE4, T, Pilot, clearLevel, drop, mk, over, run4, send, warp } from './test-b-4-route.ts'
import { down, onIsland, trial } from './test-b-4-route.ts'

type Step = 2 | 3 | 4 | 5
const CFG: Record<Exclude<Step, 3>, { start: number; hole: number; edge: number; last: number }> = {
  2: { start: A, hole: A + 4, edge: A + 7, last: A + 10 },
  4: { start: C4, hole: HOLE4, edge: EDGE4, last: GATE4 },
  5: { start: D5, hole: D5 + 4, edge: D5 + 7, last: D5 + 11 },
}

/** The beat phases at which the scripted clear places its four Echoes (steps 2, 3, 4, 5). */
function placementPhases(big: boolean): Record<Step, number> {
  const { q } = clearLevel(big, 0)
  expect(q.placements.length, 'four Echo placements: steps 2, 3, 4, 5').toBe(4)
  return { 2: q.placements[0]!.phase, 3: q.placements[1]!.phase, 4: q.placements[2]!.phase, 5: q.placements[3]!.phase }
}

function basePilot(step: Exclude<Step, 3>, big: boolean): Pilot {
  const cfg = CFG[step]
  const z = new Pilot(mk(cfg.start + (step === 4 && !big ? 1.2 : 0.2), big, 0), big)
  z.cam = false
  if (step === 4) onIsland(z)
  else over(z, cfg.hole)
  z.to(cfg.edge * T - 13)
  return z
}

/** One try at phase ph, rise frames into the jump: the Echo placed, then the warp hold frames that work. */
function play(step: Exclude<Step, 3>, base: Pilot, ph: number, rise: number, countWarp: boolean): number[] {
  const cfg = CFG[step]
  const big = base.big
  const q = base.copy()
  const pw = q.s.power
  q.s.frames = 360 + ph - rise - 1 + (ph - rise - 1 < 0 ? 180 : 0)
  const good: number[] = []
  try {
    send(q, cfg.edge, rise, 40)
    if (!countWarp) return q.s.echoPlacedThisStep ? [1] : []
    if (step === 4) {
      down(q)
      run4(q)
    } else {
      if (step === 5) {
        q.to((D5 + 6) * T - 6)
        q.until('bite over', () => q.ph >= 44 && q.ph < 170, {}, 200)
      }
      drop(q, cfg.hole)
    }
    if (q.s.power !== pw) return []
    for (let w = 0; w < 230; w++) {
      if (!q.e || q.s.power !== pw) break
      const y = q.copy()
      try {
        warp(y)
        y.until('g', () => y.p.grounded, { right: true }, 40)
        if (y.x > cfg.last * T - 11 && y.s.power === pw) good.push(w)
      } catch {
        /* not a warp yet */
      }
      q.step()
    }
    void big
  } catch {
    /* refused at this beat */
  }
  return good
}

describe('B-4 the Echo key\'s window at the beats the scripted clear uses: at least 12 frames for every C', () => {
  it.each([
    { step: 2 as Step, big: false, size: 'small', cFrames: 30, hold: 183 },
    { step: 2 as Step, big: true, size: 'Super', cFrames: 23, hold: 172 },
    { step: 4 as Step, big: false, size: 'small', cFrames: 30, hold: 80 },
    { step: 4 as Step, big: true, size: 'Super', cFrames: 23, hold: 80 },
    { step: 5 as Step, big: false, size: 'small', cFrames: 30, hold: 51 },
    { step: 5 as Step, big: true, size: 'Super', cFrames: 23, hold: 56 },
  ])('step $step $size: C places the Echo in $cFrames frames of the jump and the warp holds $hold frames', ({ step, big, size, cFrames, hold }) => {
    const ph = placementPhases(big)[step as Step]
    const base = basePilot(step as Exclude<Step, 3>, big)
    const placed = Array.from({ length: 45 }, (_, i) => play(step as Exclude<Step, 3>, base, ph, i + 1, false).length > 0).filter(Boolean).length
    expect(placed, `step ${step} ${size}: frames of the jump in which C places the Echo`).toBe(cFrames)
    expect(placed).toBeGreaterThanOrEqual(12)
    const win = play(step as Exclude<Step, 3>, base, ph, 9, true)
    expect(win.length, `step ${step} ${size}: warp hold frames`).toBe(hold)
    expect(win.length).toBeGreaterThanOrEqual(12)
  })

  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('step 3 $size: C places the Echo in every frame of the jump (45) and the ride reaches the ledge', ({ big }) => {
    const ph = placementPhases(big)[3]
    const z = new Pilot(mk(85 + 1.2, big, 0), big)
    z.cam = false
    let placed = 0
    for (let rise = 1; rise <= 45; rise++) {
      const [r] = trial(z, 18, rise, ph)
      if (r === 'ok') placed++
    }
    expect(placed, 'every frame of the jump places the Echo and rides to the ledge').toBe(45)
    expect(placed).toBeGreaterThanOrEqual(12)
  })
})
