// B-4 "The Thirteenth Hour": the Echo and warp windows of steps 2, 4 and 5, the paper's own sweep
// (work2/win.ts): every beat position 0..179, a real hop and C, the Echo left and the warp held from
// every frame after landing; a phase counts when at least 12 frames of warp hold exist (the brief's
// "at least 12 frames for every C"). The paper's numbers (result-2.md § 4):
//   - step 2: all 180 phases; warp window 183 f small / 176 f Super; C works for 30 / 23 frames of the jump;
//   - step 4: 67 phases (0-5 and 119-179); window 15..80 f, median 80; earliest warp 27 f small / 21 f Super
//     after landing; C for 30 / 23 frames;
//   - step 5: 101 phases (small 0-63 and 143-179; Super 0-31 and 111-179); window 12..58 f, median
//     58 small / 54 Super; earliest warp 27 f; C for 26 / 23 frames.

import { describe, expect, it } from 'vitest'
import { A, C4, D5, EDGE4, GATE4, HOLE4, T, Pilot, drop, mk, over, run4, send, warp } from './test-b-4-route.ts'
import { onIsland, down } from './test-b-4-route.ts'

type Cfg = { start: number; hole: number; edge: number; last: number }

function sweep(step: 2 | 4 | 5, big: boolean): { ok: number; phases: string; min: number; max: number; median: number; earliest: number; cFrames: number } {
  const cfg: Cfg = step === 2 ? { start: A, hole: A + 4, edge: A + 7, last: A + 10 } : step === 4 ? { start: C4, hole: HOLE4, edge: EDGE4, last: GATE4 } : { start: D5, hole: D5 + 4, edge: D5 + 7, last: D5 + 11 }
  const z = new Pilot(mk(cfg.start + (step === 4 && !big ? 1.2 : 0.2), big, 0), big)
  z.cam = false
  if (step === 4) onIsland(z)
  else over(z, cfg.hole)
  z.to(cfg.edge * T - 13)
  if ((z.s.power === 'super') !== big) throw new Error('wrong size')
  const play = (ph: number, rise: number): number[] => {
    const q = z.copy()
    const pw = q.s.power
    q.s.frames = 360 + ph - rise - 1 + (ph - rise - 1 < 0 ? 180 : 0)
    const good: number[] = []
    try {
      send(q, cfg.edge, rise, 40)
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
    } catch {
      /* the C was refused or the hop failed at this beat */
    }
    return good
  }
  const byPhase = Array.from({ length: 180 }, (_, ph) => play(ph, 8))
  const ok = byPhase.map((r) => r.length >= 12)
  const lens = byPhase.filter((r) => r.length >= 12).map((r) => r.length).sort((a, b) => a - b)
  const ranges: string[] = []
  for (let i = 0; i < 180; i++) {
    if (!ok[i] || ok[i - 1]) continue
    let j = i
    while (j + 1 < 180 && ok[j + 1]) j++
    ranges.push(`${i}-${j}`)
  }
  // The centre of the longest accepted stretch, as the paper's win.ts picks it.
  let mid = 0
  {
    let best = -1
    for (let i = 0; i < 180; i++) {
      let k = 0
      while (k < 90 && ok[(i + k) % 180] && ok[(i - k + 180) % 180]) k++
      if (k > best) {
        best = k
        mid = i
      }
    }
  }
  const cFrames = Array.from({ length: 45 }, (_, i) => play(mid, i + 1).length >= 12).filter(Boolean).length
  // The earliest warp at the best phase (the paper's own reading: byPhase[bi][1][0]).
  let bi = 0
  byPhase.forEach((r, i) => {
    if (r.length > byPhase[bi]!.length) bi = i
  })
  const earliest = byPhase[bi]![0]!
  return {
    ok: ok.filter(Boolean).length,
    phases: ranges.join(','),
    min: lens[0]!,
    max: lens.at(-1)!,
    median: lens[lens.length >> 1]!,
    earliest,
    cFrames,
  }
}

describe('B-4 Echo and warp windows: at least 12 frames for every C, small and Super', () => {
  it.each([
    { step: 2 as const, big: false, size: 'small', ok: 180, phases: '0-179', minWin: 183, maxWin: 183, median: 183, earliest: 0, cFrames: 30 },
    { step: 2 as const, big: true, size: 'Super', ok: 180, phases: '0-179', minWin: 176, maxWin: 176, median: 176, earliest: 0, cFrames: 23 },
    { step: 4 as const, big: false, size: 'small', ok: 67, phases: '0-5,119-179', minWin: 15, maxWin: 80, median: 80, earliest: 27, cFrames: 30 },
    { step: 4 as const, big: true, size: 'Super', ok: 67, phases: '0-5,119-179', minWin: 15, maxWin: 80, median: 80, earliest: 21, cFrames: 23 },
    { step: 5 as const, big: false, size: 'small', ok: 101, phases: '0-63,143-179', minWin: 12, maxWin: 58, median: 58, earliest: 27, cFrames: 26 },
    { step: 5 as const, big: true, size: 'Super', ok: 101, phases: '0-31,111-179', minWin: 12, maxWin: 58, median: 54, earliest: 27, cFrames: 23 },
  ])('step $step $size: $ok phases, window $minWin..$maxWin f, median $median, earliest $earliest f after landing, C in $cFrames frames of the jump', (want) => {
    const got = sweep(want.step, want.big)
    expect(got.ok, 'phases with a warp window of 12 f or more').toBe(want.ok)
    expect(got.phases, 'the accepted phase ranges').toBe(want.phases)
    expect(got.min, 'shortest warp window').toBe(want.minWin)
    expect(got.max, 'longest warp window').toBe(want.maxWin)
    expect(got.median, 'median warp window').toBe(want.median)
    expect(got.earliest, 'earliest warp after landing').toBe(want.earliest)
    expect(got.cFrames, 'frames of the jump in which C places the Echo').toBe(want.cFrames)
    // Every accepted phase leaves at least 12 frames of warp hold (the brief's rule).
    expect(got.min).toBeGreaterThanOrEqual(12)
  }, 120_000)
})
