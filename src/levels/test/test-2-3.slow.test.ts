import { describe, expect, it } from 'vitest'
import type { SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import {
  HATCH_LURE, MOMENT_LURE, RIDE_KEYS, Run, Watched, beat1, beat2, beat3, beat4, beat5, beat6, RULES, feet, mid,
} from './test-2-3-player.ts'
import { searchWayRound, type Search } from './test-2-3-search.ts'
import { BOOM_ROW, BOT_DECK_ROW, GULL_DOCK_ROW, HATCH, MOMENT, QUAY_ROW, RIDE, RIDE_DECK_ROW } from './test-2-3.level.ts'

// Every frame of every window of level 2-3, and a search for ways past its gulls and water without a moving Echo.

const LIMIT_F = 180
/** How far each search goes: coarse and bounded, so "not found" is not a proof. */
const MAX_STATES = 40_000
const span = (at: number): number[] => Array.from({ length: 21 }, (_, i) => at - 10 + i)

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
  it.each([
    ['beat 3, the Echo', 3, span(HATCH_LURE.echoAt), (r: Run, v: number) => beat3(r, { ...HATCH_LURE, echoAt: v }), (r: Run) => feet(r.sim) <= HATCH.gullRow * TILE],
    ['beat 3, a running jump', 3, span(0), (r: Run, v: number) => beat3(r, { ...HATCH_LURE, running: v }), (r: Run) => feet(r.sim) <= HATCH.gullRow * TILE],
    ['beat 5, the Echo', 5, span(RIDE_KEYS.echoAt), (r: Run, v: number) => beat5(r, { ...RIDE_KEYS, echoAt: v }), (r: Run) => r.sim.player.climb],
    ['beat 5, the jump off', 5, span(50), (r: Run, v: number) => beat5(r, { ...RIDE_KEYS, leaveAt: v }), (r: Run) => r.sim.player.climb],
    ['beat 6, the Echo', 6, span(MOMENT_LURE.echoAt), (r: Run, v: number) => beat6(r, { ...MOMENT_LURE, echoAt: v }), (r: Run) => feet(r.sim) <= MOMENT.gullRow * TILE],
    ['beat 6, a running jump', 6, span(0), (r: Run, v: number) => beat6(r, { ...MOMENT_LURE, running: v }), (r: Run) => feet(r.sim) <= MOMENT.gullRow * TILE],
  ] as const)('%s, 10 frames early and late', (_name, n, values, beat, past) => {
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
})

describe('no way round without a moving Echo', () => {
  const BEATS: readonly (readonly [string, Pick<Search, 'x' | 'row' | 'cols' | 'past'>])[] = [
    ['beat 3, the hatch', {
      x: mid(50), row: GULL_DOCK_ROW, cols: [38, HATCH.toCol],
      // On the deck above, or in the hatch over the gull.
      past: (s) => (s.player.grounded && feet(s) <= BOT_DECK_ROW * TILE) || (Math.abs(s.player.x - mid(HATCH.col)) < TILE && feet(s) <= HATCH.gullRow * TILE),
    }],
    ['beat 5, the water', {
      x: mid(97), row: RIDE_DECK_ROW, cols: [91, 132],
      past: (s) => s.player.x + PLAYER_W > RIDE.netCol * TILE && feet(s) <= (RIDE_DECK_ROW + 1) * TILE && (s.player.climb || s.player.grounded),
    }],
    ['beat 6, the moment', { x: mid(128), row: QUAY_ROW, cols: [119, 145], past: (s) => (s.player.grounded && feet(s) <= BOOM_ROW * TILE) || (Math.abs(s.player.x - mid(MOMENT.netCol)) < TILE && feet(s) <= MOMENT.gullRow * TILE) }],
  ]
  for (const [name, beat] of BEATS) {
    for (const standing of [false, true]) {
      for (const tall of [false, true]) {
        it(`${name}: ${standing ? 'with a standing Echo' : 'with no Echo'}, ${tall ? 'big' : 'small'}`, () => {
          const result = searchWayRound({ ...beat, standing, tall, rules: RULES, maxStates: MAX_STATES })
          process.stdout.write(`${name} standing ${standing} tall ${tall}: found ${result.found} states ${result.states} exhausted ${result.exhausted}\n`)
          expect(result.found).toBe(false)
        })
      }
    }
  }

  // The known positive: without the rule that the hovering gull guards its place, the same search climbs past it.
  it.each(BEATS.filter(([name]) => !name.includes('water')))('%s: the search finds the way when the gull does not guard', (_name, beat) => {
    const rules = { ...RULES, gullGuards: false }
    expect(searchWayRound({ ...beat, standing: false, tall: false, rules, maxStates: MAX_STATES }).found).toBe(true)
  })
})
