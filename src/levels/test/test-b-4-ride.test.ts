// B-4 step 3 "Ride": the paper's own probe of the wind shaft (work2/ride.ts). Seven heights of the
// Echo press, 90 beat positions each, both sizes: either the Echo rides through the teeth (98 to 100
// frames of 180, the whole ride) or the teeth cut it and he lands back on the floor; from the middle
// of the shaft a cut never hurts. Every frame of the jump places the Echo at beat 60. The place
// window is 12 to 26 px from the shaft's left wall (nearer or further: NO ROOM). A warp from below
// takes the Echo away and never reaches the ledge (0 of 1562 small, 0 of 456 Super).

import { describe, expect, it } from 'vitest'
import { Pilot, cast, mk, trial, warp } from './test-b-4-route.ts'

/** The accepted beat windows of the paper (beat frames, step 2): [from, to] per height of the jump. */
const OK_RANGES: Record<number, [number, number][]> = {
  2: [[0, 80], [164, 178]],
  8: [[8, 106]],
  14: [[28, 124]],
  20: [[38, 136]],
  26: [[44, 142]],
  32: [[40, 136]],
  38: [[22, 120]],
}

function ranges(phases: number[], step = 2): string {
  const out: string[] = []
  for (let i = 0; i < phases.length; i++) {
    if (phases[i - 1] === phases[i]! - step) continue
    let j = i
    while (phases[j + 1] === phases[j]! + step) j++
    out.push(`${phases[i]}-${phases[j]}`)
  }
  return out.join(' ')
}

describe('B-4 step 3 ride and cut, small and Super', () => {
  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('$size: seven heights of C over 90 beat positions each ride 98-100 f of 180 or are cut back to the floor; every jump frame places at beat 60; the place window is 12..26 px', ({ big }) => {
    const z = new Pilot(mk(85 + 1.2, big, 0), big)
    z.cam = false
    for (const rise of [2, 8, 14, 20, 26, 32, 38]) {
      const ok: number[] = []
      let cut = 0
      for (let ph = 0; ph < 180; ph += 2) {
        const [r, , life] = trial(z, 18, rise, ph)
        if (r === 'ok') {
          ok.push(ph)
          expect(life, `rise ${rise} beat ${ph}: life left at the top`).toBeGreaterThanOrEqual(117)
          expect(life, `rise ${rise} beat ${ph}: life left at the top`).toBeLessThanOrEqual(178)
        } else {
          expect(r, `rise ${rise} beat ${ph}: a failed ride is a cut, not a miss`).toBe('cut')
          cut++
        }
      }
      // The accepted windows are the paper's; their total is 98..100 frames of the 180 beat.
      const want = OK_RANGES[rise]!
      expect(ranges(ok), `rise ${rise}: accepted beats`).toBe(want.map(([a, b]) => `${a}-${b}`).join(' '))
      const frames = want.reduce((sum, [a, b]) => sum + (b - a) + 2, 0)
      expect(frames, `rise ${rise}: the accepted window in beat frames`).toBeGreaterThanOrEqual(98)
      expect(frames).toBeLessThanOrEqual(100)
      expect(cut, `rise ${rise}: the rest are cuts`).toBe(90 - ok.length)
    }
    // Every frame of the jump places the Echo at beat 60 (45 frames: 1..45).
    let placed = 0
    for (let rise = 1; rise <= 45; rise++) if (trial(z, 18, rise, 60)[0] === 'ok') placed++
    expect(placed, 'every frame of the jump at beat 60 rides').toBe(45)
    // The place window: 12 to 26 px from the shaft's left wall; nearer or further is refused (NO ROOM).
    for (let dx = 4; dx <= 32; dx += 2) {
      const [r] = trial(z, dx, 20, 60)
      if (dx >= 12 && dx <= 26) expect(r, `place dx ${dx}: accepted and rides`).toBe('ok')
      else expect(r, `place dx ${dx}: refused (NO ROOM)`).toBe('refused')
    }
  })

  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('$size: a cut in the middle of the shaft (dx 16, 18, 20) never hurts; nearer a side the teeth touch him once', ({ big }) => {
    const z = new Pilot(mk(85 + 1.2, big, 0), big)
    z.cam = false
    for (const dx of [12, 14, 16, 18, 20, 22, 24, 26]) {
      const outcomes = new Set<string>()
      for (let ph = 0; ph < 180; ph += 10) {
        for (const rise of [20, 26]) outcomes.add(trial(z, dx, rise, ph)[0])
      }
      const cuts = [...outcomes].filter((o) => o.startsWith('cut'))
      expect(cuts.length, `dx ${dx}: some beat cuts the Echo`).toBeGreaterThan(0)
      if (dx >= 16 && dx <= 20) {
        expect(cuts.every((o) => o === 'cut'), `dx ${dx}: a cut in the middle never hurts (${[...outcomes].join(',')})`).toBe(true)
      } else {
        // A side cut touches him: small dies, Super takes one hit and lives.
        expect(cuts.every((o) => o === (big ? 'cut+hit' : 'cut+dead')), `dx ${dx}: a side cut touches him (${[...outcomes].join(',')})`).toBe(true)
      }
    }
  })

  it.each([
    { big: false, size: 'small', from: 0, to: 90, waits: 1368 },
    { big: false, size: 'small', from: 90, to: 180, waits: 194 },
    { big: true, size: 'Super', from: 0, to: 90, waits: 380 },
    { big: true, size: 'Super', from: 90, to: 180, waits: 76 },
  ])('$size, beats $from..$to: waiting below and warping takes the Echo away and never reaches the ledge ($waits warps, 0 on the ledge)', ({ big, from, to, waits }) => {
    const z = new Pilot(mk(85 + 1.2, big, 0), big)
    z.cam = false
    const base = z.copy()
    base.to(91 * 16 + 18)
    let n = 0
    let on = 0
    for (let ph = from; ph < to; ph += 5) {
      for (let w = 0; w < 200; w += 5) {
        for (const dir of [1, 0]) {
          const q = base.copy()
          q.s.frames = 720 + ph
          try {
            cast(q, 18, 6)
            q.until('off', () => q.p.grounded && !q.p.onPlatform, { left: true }, 160)
            q.wait(w)
            if (!q.e) continue
            // Hold C to warp: the same warp the route uses (throws when refused).
            warp(q)
            n++
            q.until('land', () => q.p.grounded && !q.p.onPlatform, { right: dir > 0 }, 250)
            if (q.feet <= 5 * 16 + 1) on++
          } catch {
            /* not a warp at this wait */
          }
        }
      }
    }
    expect(n, 'accepted warps from below').toBe(waits)
    expect(on, 'warping from below reaches the ledge').toBe(0)
  }, 30_000)
})
