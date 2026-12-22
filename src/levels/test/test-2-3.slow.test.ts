import { describe, expect, it } from 'vitest'
import type { SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import {
  HATCH_LURE, HOPS, MOMENT_LURE, RULES, Run, Watched, beat1, beat2, beat3, beat4, beat5, beat6, feet, hopTo, mid,
} from './test-2-3-player.ts'
import { searchWayRound, type Search } from './test-2-3-search.ts'
import { BOT_DECK_ROW, GULL_DOCK_ROW, HATCH, HOP, MOMENT, QUAY_ROW } from './test-2-3.level.ts'

// Every frame of every window of level 2-3, every leap of its nets, and a search for ways past its gulls
// without a moving Echo.

const LIMIT_F = 180
/** How far each search goes: coarse and bounded, so "not found" is not a proof. */
const MAX_STATES = 40_000
const span = (at: number): number[] => Array.from({ length: 21 }, (_, i) => at - 10 + i)
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i)

const reached: SimState[] = []
function before(n: number): Run {
  if (reached.length === 0) {
    const run = new Run()
    for (const beat of [beat1, beat2, beat3, beat4, beat5, beat6]) {
      reached.push(cloneSim(run.sim))
      beat(run)
    }
  }
  return new Run(cloneSim(reached[n - 1]))
}

describe('every frame of the windows', () => {
  const overHatch = (r: Run): boolean => feet(r.sim) <= HATCH.gullRow * TILE
  const caught = (r: Run): boolean => r.sim.player.climb
  it.each([
    ['beat 3, the Echo', 3, span(HATCH_LURE.echoAt), (r: Run, v: number) => beat3(r, { ...HATCH_LURE, echoAt: v }), overHatch],
    ['beat 3, a running jump', 3, span(0), (r: Run, v: number) => beat3(r, { ...HATCH_LURE, running: v }), overHatch],
    ['beat 6, the Echo', 6, span(MOMENT_LURE.echoAt), (r: Run, v: number) => beat6(r, { ...MOMENT_LURE, echoAt: v }), caught],
    ['beat 6, the leap', 6, range(45, 87), (r: Run, v: number) => beat6(r, { ...MOMENT_LURE, leaveAt: v }), caught],
    ['beat 6, a running jump', 6, range(-10, 9), (r: Run, v: number) => beat6(r, { ...MOMENT_LURE, running: v }), caught],
  ] as const)('%s', (_name, n, values, beat, past) => {
    const bad: string[] = []
    let worst = 0
    for (const value of values) {
      const run = before(n)
      const deaths = run.sim.deaths
      const watched = new Watched(run, past)
      try {
        beat(run, value)
      } catch (error) {
        bad.push(`${value}: ${(error as Error).message}`)
        continue
      }
      if (run.hurtF > 0 || run.sim.deaths > deaths) bad.push(`${value}: hit`)
      worst = Math.max(worst, watched.pastF)
    }
    expect(bad).toEqual([])
    expect(worst).toBeLessThanOrEqual(LIMIT_F)
  })

  // Every press length from the top of each net, and from as far below it as the fast test names.
  it.each([
    [1, 6, 0],
    [2, 1, 1],
    [3, 14, 2],
  ])('beat 5, leap %i: every press of %i frames and more, down to %i rows below the top', (n, shortest, deepest) => {
    const holding = before(5)
    holding.must('the first net', () => holding.sim.player.climb, { right: true, up: true }, 300)
    for (let k = 1; k < n; k++) hopTo(holding, k, HOPS[k - 1])
    const missed: string[] = []
    for (const down of range(0, deepest)) {
      for (const hold of range(shortest, 40)) {
        const run = new Run(cloneSim(holding.sim))
        if (!hopTo(run, n, { hold, at: HOP.nets[n - 1].top + down })) missed.push(`${hold}/${down}`)
      }
    }
    expect(missed).toEqual([])
  })
})

describe('no way round without a moving Echo', () => {
  const BEATS: readonly (readonly [string, Pick<Search, 'x' | 'row' | 'cols' | 'past'>])[] = [
    ['beat 3, the hatch', {
      x: mid(50), row: GULL_DOCK_ROW, cols: [38, HATCH.toCol],
      // On the deck above, or in the hatch over the gull.
      past: (s) => (s.player.grounded && feet(s) <= BOT_DECK_ROW * TILE) || (Math.abs(s.player.x - mid(HATCH.col)) < TILE && feet(s) <= HATCH.gullRow * TILE),
    }],
    ['beat 6, the moment', { x: mid(128), row: QUAY_ROW, cols: [119, 158], past: (s) => s.player.climb && s.player.x > MOMENT.rigging.from * TILE - PLAYER_W }],
  ]
  for (const [name, beat] of BEATS) {
    for (const standing of [false, true]) {
      for (const tall of [false, true]) {
        // With a standing Echo the moment can be passed: see the known gap in `test-2-3.test.ts`.
        if (standing && name.includes('moment')) continue
        it(`${name}: ${standing ? 'with a standing Echo' : 'with no Echo'}, ${tall ? 'big' : 'small'}`, () => {
          const result = searchWayRound({ ...beat, standing, tall, rules: RULES, maxStates: MAX_STATES })
          process.stdout.write(`${name} standing ${standing} tall ${tall}: found ${result.found} states ${result.states} exhausted ${result.exhausted}\n`)
          expect(result.found).toBe(false)
        })
      }
    }
  }

  // The known positive: without the rule that the hovering gull guards its place, the same search climbs past it.
  it.each(BEATS.filter(([name]) => name.includes('hatch')))('%s: the search finds the way when the gull does not guard', (_name, beat) => {
    const rules = { ...RULES, gullGuards: false }
    expect(searchWayRound({ ...beat, standing: false, tall: false, rules, maxStates: MAX_STATES }).found).toBe(true)
  })

  // The water's known positive: with the rigging reachable from the quay, the same search gets there.
  it('beat 6: the search finds a net that is within a jump', () => {
    const [, beat] = BEATS[1]
    const near: Search['past'] = (s) => s.player.x > (MOMENT.quayEnd + 4) * TILE && feet(s) <= QUAY_ROW * TILE
    expect(searchWayRound({ ...beat, past: near, standing: false, tall: false, rules: RULES, maxStates: MAX_STATES }).found).toBe(true)
  })
})
