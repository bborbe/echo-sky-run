// B-4 "The Thirteenth Hour", the picture: the paper's own framing check (work2/view.ts) replayed on
// the scripted route, each step from its own flag. At 640x480 (299 logical px) and 960x540 (398
// logical px), small and Super, with and without the 30-frame pauses:
//   - before the Echo press and at the press frame, the gear, the belt ("cable") and the gate are
//     whole in the picture (the brief's rule), with the lip in step 2;
//   - the worst cut of each machine part over the paper's stretches is the paper's (result-2.md § 5):
//     step 2 whole in all three; step 3 the teeth and the ledge whole before C and to the ledge (the
//     ledge 1 px once); step 4 gear, belt and both blades whole at the press, gate up to 4 px and
//     landing up to 20 px cut, the hold whole (the Echo 1 px once); step 5 hole, shoulders, belt,
//     gates and landing whole at the press, the bell up to 40 px cut while he walks back to the hole,
//     the hold whole with the bell too.
// And standing at each flag, the next blade is whole everywhere in both views; 4:3 cuts the third
// biting step by 21 px from the bank, gate 122 by 5 px from flag 105 and the bell by 5 px from flag 134.

import { describe, expect, it } from 'vitest'
import { A, D5, EDGE4, G, GATE4, HOLE4, L, LB4, LEDGE, REST, S3, STEP_ORDER, T, mk, Pilot, steps as ROUTE_STEPS, type StepName } from './test-b-4-route.ts'

type Bx = [number, number, number, number]
const cells = (c0: number, c1: number, r0: number, r1: number): Bx => [c0 * T, (c1 + 1) * T, r0 * T, (r1 + 1) * T]

/** The machine parts of each step, as the paper's framing script names them, plus the belt it rides. */
const THINGS: Partial<Record<StepName, Record<string, Bx>>> = {
  '2': {
    gear: cells(A + 4, A + 4, G, G + 1),
    lip: cells(A + 5, A + 6, G - 2, G),
    belt: cells(A + 7, A + 12, G, G),
    gate: cells(A + 10, A + 10, G - 4, G - 1),
    landing: cells(A + 11, A + 13, G - 2, G),
  },
  '3': {
    jaws: cells(S3, S3 + 2, G - 7, G - 5),
    shaftfoot: cells(S3, S3 + 2, G - 2, G),
    ledge: cells(S3 + 3, S3 + 4, LEDGE - 2, LEDGE),
  },
  '4': {
    gear: cells(HOLE4, HOLE4, L, L + 1),
    belt: cells(EDGE4, GATE4 + 1, G, G),
    gate: cells(GATE4, GATE4, G - 4, G - 1),
    upperBlade: cells(GATE4 - 3, GATE4 - 1, G - 3, G - 1),
    lowerBlade: cells(LB4, LB4 + 2, L - 2, L),
    landing: cells(GATE4 + 1, GATE4 + 1, G - 2, G),
  },
  '5': {
    hole: cells(D5 + 4, D5 + 4, G, G + 1),
    shoulders: cells(D5 + 3, D5 + 5, G - 1, G),
    belt: cells(D5 + 7, D5 + 12, G, G),
    gates: cells(D5 + 9, D5 + 11, G - 4, G - 1),
    landing: cells(D5 + 12, D5 + 13, G - 2, G),
    bell: cells(D5 + 17, D5 + 17, G - 6, G - 4),
  },
}

function merge(w: Record<string, number[]>, n: string, v: number[]): void {
  w[n] = w[n] ? w[n]!.map((x, k) => Math.max(x, v[k]!)) : v.slice()
}

/** Worst cut of every thing over each phase of every measured step, one whole route per size/pause run. */
function measureAll(big: boolean, pause: number): Partial<Record<StepName, Record<string, Record<string, number[]>>>> {
  const pilot = new Pilot(mk(undefined, big), big)
  const out: Partial<Record<StepName, Record<string, Record<string, number[]>>>> = {}
  const trackers: Partial<Record<StepName, (k: unknown, press: boolean) => void>> = {}
  for (const stepName of Object.keys(THINGS) as StepName[]) {
    const things = THINGS[stepName]!
    let cdone = false
    let warpAt = -1
    let after = 0
    let phase = 'flag to C'
    const worst: Record<string, Record<string, number[]>> = {}
    const recent: Record<string, number[]>[] = []
    const track = (_: unknown, press: boolean): void => {
      const now: Record<string, number[]> = {}
      const bx: Record<string, Bx> = { ...things }
      if (pilot.e) bx.Echo = [pilot.e.x, pilot.e.x + 32, pilot.e.y - pilot.p.h, pilot.e.y + 4]
      bx.Pip = [pilot.x, pilot.x + 12, pilot.p.y, pilot.feet]
      for (const [n, b] of Object.entries(bx)) {
        now[n] = pilot.cams.map((c) => Math.max(0, c.x - b[0], b[1] - c.x - c.width, c.y - b[2], b[3] - c.y - 224))
      }
      if (press && !cdone) {
        cdone = true
        // The 30 frames before the press, and the press frame itself.
        worst['last 30 f before C'] = {}
        for (const r of recent.slice(-30)) for (const [n, v] of Object.entries(r)) merge(worst['last 30 f before C']!, n, v)
        worst['at the press'] = {}
        for (const [n, v] of Object.entries(now)) merge(worst['at the press']!, n, v)
        phase = stepName === '3' ? 'C to the ledge' : 'C to the warp'
      } else if (press && cdone) warpAt = 0
      if (warpAt >= 0 && warpAt < 11) {
        warpAt++
        phase = 'the hold'
      } else if (warpAt >= 11 && after < 20) {
        after++
        phase = 'landing + 20 f'
      } else if (warpAt >= 11) phase = 'later'
      if (stepName === '3' && cdone && pilot.e && pilot.e.y + 4 <= REST * T + 0.01) phase = 'later'
      recent.push(now)
      if (cdone && phase !== 'later') {
        worst[phase] ??= {}
        for (const [n, v] of Object.entries(now)) merge(worst[phase]!, n, v)
      }
    }
    out[stepName] = worst
    trackers[stepName] = track
  }
  // The paper's view script runs the whole route from the spawn in one go; the measured step's
  // tracker is attached only while that step plays.
  for (const name of STEP_ORDER) {
    pilot.onStep = trackers[name] ?? null
    ROUTE_STEPS[name](pilot, pause)
  }
  return out
}

const ALL_RUNS = [false, true].flatMap((big) => [0, 30].map((pause) => measureAll(big, pause)))

/** Worst cut across both views (299 and 398) and the four size/pause runs of one step. */
function worstAcross(stepName: StepName): Record<string, Record<string, number>> {
  const res: Record<string, Record<string, number>> = {}
  for (const m of ALL_RUNS) {
    for (const [phase, things] of Object.entries(m[stepName]!)) {
      res[phase] ??= {}
      for (const [n, v] of Object.entries(things)) res[phase]![n] = Math.max(res[phase]![n] ?? 0, ...v)
    }
  }
  return res
}

describe('B-4 picture: the machine parts are whole in the picture before and at the press, 640x480 and 960x540', () => {
  it('step 2: gear, lip, belt, gate and landing whole 30 f before C and at the press; whole from C to the warp and during the hold', () => {
    const w = worstAcross('2')
    for (const phase of ['last 30 f before C', 'at the press']) {
      for (const n of ['gear', 'lip', 'belt', 'gate', 'landing']) expect(w[phase]![n], `step 2 ${phase}: ${n} whole`).toBe(0)
    }
    for (const phase of ['C to the warp', 'the hold']) {
      for (const n of ['gear', 'lip', 'belt', 'gate', 'landing', 'Echo']) expect(w[phase]![n], `step 2 ${phase}: ${n} whole`).toBe(0)
    }
  })

  it('step 3: the teeth and the ledge are whole before C and from C to the ledge (the ledge 1 px once)', () => {
    const w = worstAcross('3')
    for (const phase of ['last 30 f before C', 'at the press', 'C to the ledge']) {
      expect(w[phase]!.jaws, `step 3 ${phase}: teeth whole`).toBe(0)
      expect(w[phase]!.ledge, `step 3 ${phase}: ledge`).toBeLessThanOrEqual(1)
    }
  })

  it('step 4: gear, belt, gate, both blades and landing whole before C and at the press; blades and gear whole to the warp, gate up to 4 px, landing up to 20 px; hold whole (Echo 1 px)', () => {
    const w = worstAcross('4')
    for (const phase of ['last 30 f before C', 'at the press']) {
      for (const n of ['gear', 'belt', 'gate', 'upperBlade', 'lowerBlade', 'landing']) expect(w[phase]![n], `step 4 ${phase}: ${n} whole`).toBe(0)
    }
    const toWarp = w['C to the warp']!
    for (const n of ['gear', 'upperBlade', 'lowerBlade']) expect(toWarp[n], `step 4 C to the warp: ${n} whole`).toBe(0)
    expect(toWarp.gate, 'gate up to 4 px').toBeLessThanOrEqual(4)
    expect(toWarp.landing, 'landing up to 20 px').toBeLessThanOrEqual(20)
    const hold = w['the hold']!
    for (const n of ['gear', 'gate', 'upperBlade', 'lowerBlade', 'landing']) expect(hold[n], `step 4 hold: ${n} whole`).toBe(0)
    expect(hold.Echo, 'Echo 1 px').toBeLessThanOrEqual(2)
  })

  it('step 5: hole, shoulders, belt, gates and landing whole before C and at the press (bell up to 40 px cut to the warp); hold whole, bell too', () => {
    const w = worstAcross('5')
    for (const n of ['hole', 'shoulders', 'belt', 'gates', 'landing', 'bell']) expect(w['last 30 f before C']![n], `step 5 before C: ${n} whole`).toBe(0)
    for (const n of ['hole', 'shoulders', 'belt', 'gates', 'landing']) expect(w['at the press']![n], `step 5 at the press: ${n} whole`).toBe(0)
    expect(w['at the press']!.bell, 'step 5 at the press: bell up to 40 px').toBeLessThanOrEqual(41)
    const toWarp = w['C to the warp']!
    for (const n of ['hole', 'shoulders', 'belt', 'gates', 'landing']) expect(toWarp[n], `step 5 C to the warp: ${n} whole`).toBe(0)
    expect(toWarp.bell, 'bell up to 40 px cut while he walks back to the hole').toBeLessThanOrEqual(41)
    const hold = w['the hold']!
    for (const n of ['hole', 'shoulders', 'belt', 'gates', 'landing', 'bell']) expect(hold[n], `step 5 hold: ${n} whole`).toBe(0)
  })

  it('standing at each flag: the next blade is whole in both views; 4:3 cuts the third biting step 21 px from the bank, gate 122 5 px from flag 105 and the bell 5 px from flag 134', () => {
    const flags: [string, number, Record<string, Bx>][] = [
      ['spawn', 3, { blade: cells(9, 11, G - 2, G - 1) }],
      ['bank before the steps', 15, { step1: cells(20, 21, G - 2, G - 1), step2: cells(26, 27, G - 4, G - 3), step3: cells(32, 33, G - 6, G - 5) }],
      ['flag 43', 43, { blade1: cells(48, 50, G - 3, G - 1), blade2: cells(54, 56, G - 3, G - 1) }],
      ['flag 68', A, { gear: cells(A + 4, A + 4, G, G + 1), lip: cells(A + 5, A + 6, G - 2, G), gate: cells(A + 10, A + 10, G - 4, G - 1), landing: cells(A + 11, A + 13, G - 2, G) }],
      ['flag 85', 85, { jaws: cells(S3, S3 + 2, G - 7, G - 5), shaftfoot: cells(S3, S3 + 2, G - 2, G), ledge: cells(S3 + 3, S3 + 4, LEDGE - 2, LEDGE) }],
      ['flag 105', 105, { gear: cells(HOLE4, HOLE4, L, L + 1), gate: cells(GATE4, GATE4, G - 4, G - 1), upperBlade: cells(GATE4 - 3, GATE4 - 1, G - 3, G - 1), lowerBlade: cells(LB4, LB4 + 2, L - 2, L), landing: cells(GATE4 + 1, GATE4 + 1, G - 2, G) }],
      ['flag 134', D5, { hole: cells(D5 + 4, D5 + 4, G, G + 1), shoulders: cells(D5 + 3, D5 + 5, G - 1, G), gates: cells(D5 + 9, D5 + 11, G - 4, G - 1), landing: cells(D5 + 12, D5 + 13, G - 2, G), bell: cells(D5 + 17, D5 + 17, G - 6, G - 4) }],
    ]
    const got: Record<string, Record<string, string>> = {}
    for (const [name, col, bx] of flags) {
      const q = new Pilot(mk(col, true, 0), true)
      q.wait(120)
      got[name] = {}
      for (const [m, b] of Object.entries(bx)) {
        got[name]![m] = q.cams.map((c) => Math.max(0, c.x - b[0], b[1] - c.x - c.width, c.y - b[2], b[3] - c.y - 224).toFixed(0)).join('/')
      }
    }
    expect(got['spawn']).toEqual({ blade: '0/0' })
    expect(got['bank before the steps']).toEqual({ step1: '0/0', step2: '0/0', step3: '21/0' })
    expect(got['flag 43']).toEqual({ blade1: '0/0', blade2: '0/0' })
    expect(got['flag 68']).toEqual({ gear: '0/0', lip: '0/0', gate: '0/0', landing: '0/0' })
    expect(got['flag 85']).toEqual({ jaws: '0/0', shaftfoot: '0/0', ledge: '0/0' })
    expect(got['flag 105']).toEqual({ gear: '0/0', gate: '5/0', upperBlade: '0/0', lowerBlade: '0/0', landing: '21/0' })
    expect(got['flag 134']).toEqual({ hole: '0/0', shoulders: '0/0', gates: '0/0', landing: '0/0', bell: '5/0' })
  })
})
