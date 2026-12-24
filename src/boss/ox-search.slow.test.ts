// The Stormwright's wind fight, round 1, in the real room: the scripted player's numbers, the bad
// side and the late cast, and the random-key searches. The random runs are a search, not a proof.

import { describe, expect, it } from 'vitest'
import { OX_SPAWN_X, playOx, randomOx, seeded } from './ox-player.ts'

const PLACES = [40, 100, 240, 344] as const
const MOMENTS = [0, 40, 80, 120, 160, 200, 240, 280] as const
const AIRS = [14, 22] as const

describe('the scripted player in the real room', () => {
  it('wins round 1 in 64 of 64 runs at each height and reaction: four places, eight clock moments, two cast heights, small and big', () => {
    // Recorded 2026-12-24 with the generator's body-overlap landing, 64 runs per row:
    //   h14 react 36 f (0.6 s): won 64, first try 64, frames min 710 med 812 max 891, tries 2..2, waits 24..237
    //   h14 react 60 f (1.0 s): won 64, first try 44, frames min 779 med 907 max 3248, tries 2..8, waits 50..342
    //   h26 react 36 f:          won 64, first try 64, frames min 710 med 812 max 892, tries 2..2, waits 24..237
    //   h26 react 60 f:          won 64, first try 45, frames min 779 med 907 max 3248, tries 2..8, waits 50..339
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        for (const x of PLACES) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, rnd: seeded(4242 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(64)
        expect(stuck, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 120000)

  it('takes the bad side — far from the grate, casting into the wrong wind — and still wins, never stuck', () => {
    // Recorded 2026-12-24, 16 runs per row (eight clock moments, two cast heights):
    //   far left (x 40) aiming right, h14 react 36: won 16/16, slowest 1218 f; react 60: won 16/16, slowest 2227 f
    //   far left aiming right, h26: 16/16, slowest 1218 f / 2077 f
    //   far right (x 344) aiming left, h14: 16/16, slowest 1250 f / 3432 f; h26: 16/16, slowest 1249 f / 2830 f
    for (const [x, target] of [[40, 1], [344, 0]] as const) {
      for (const h of [14, 26]) {
        for (const react of [36, 60]) {
          let won = 0
          let n = 0
          let stuck = 0
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, mode: 'bad-side', target, rnd: seeded(9000 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
            }
          }
          expect(n).toBe(16)
          expect(won, `x${x} h${h} react ${react}`).toBe(16)
          expect(stuck, `x${x} h${h} react ${react}`).toBe(0)
        }
      }
    }
  }, 120000)

  it('casts at the late moment — the last frames the lid can still be reached — and still wins, never stuck', () => {
    // Recorded 2026-12-24, 64 runs per row: won 64/64 at every height and reaction, slowest 1108 f
    // (react 36) and 1218 f (react 60), stuck 0.
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        for (const x of PLACES) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, mode: 'late', rnd: seeded(7000 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(64)
        expect(stuck, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 120000)
})

describe('round 3: the duel, start with the wrong wind', () => {
  it('wins round 3 in 64 of 64 runs at each height and reaction: four places, eight clock moments, two cast heights, small and big', () => {
    // Recorded 2026-12-24, 64 runs per row (the winning hit's frame):
    //   h14 react 36 f (0.6 s): won 64, first try 64, hit frames min 581 med 620 max 655, tries 2..2, waits 24..183
    //   h14 react 60 f (1.0 s): won 64, first try 53, hit frames min 663 med 694 max 1375, tries 2..4, waits 49..188
    //   h26 react 36 f:          won 64, first try 64, hit frames min 581 med 620 max 655, tries 2..2, waits 24..183
    //   h26 react 60 f:          won 64, first try 53, hit frames min 663 med 693 max 1067, tries 2..3, waits 49..188
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        for (const x of PLACES) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, round: 3, rnd: seeded(4242 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(64)
        expect(stuck, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 120000)
})

describe('round 2: the floor, he turns the belts round', () => {
  it('wins round 2 in 64 of 64 runs at each height and reaction, never dying to a blade', () => {
    // Start places off the blades' boxes (x 16-48, 336-368): 64, 100, 240, 300. Recorded 2026-12-24,
    // 64 runs per row (the winning hit's frame):
    //   h14 react 36 f (0.6 s): won 64, first try 64, deaths 0, hit frames min 628 med 728 max 823, tries 2..2, waits 36..240
    //   h14 react 60 f (1.0 s): won 64, first try 64, deaths 0, hit frames min 673 med 777 max 873, tries 2..2, waits 51..245
    //   h26 react 36 f:          won 64, first try 64, deaths 0, hit frames min 628 med 728 max 823, tries 2..2, waits 36..240
    //   h26 react 60 f:          won 64, first try 64, deaths 0, hit frames min 674 med 777 max 872, tries 2..2, waits 51..245
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        let dead = 0
        for (const x of [64, 100, 240, 300]) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, round: 2, rnd: seeded(4242 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
              if (r.deaths > 0) dead += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(64)
        expect(stuck, `h${h} react ${react}`).toBe(0)
        expect(dead, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 120000)
})

describe('the whole fight in one go', () => {
  it('wins rounds 1, 2 and 3 in 64 of 64 runs at each height and reaction, without a death', () => {
    // Recorded 2026-12-24, 64 runs per row (the sixth hit's frame; limit 8000 f):
    //   h14 react 36 f (0.6 s): won 64, stuck 0, deaths 0, winFrame min 2150 med 2248 max 2331, tries 6..6
    //   h14 react 60 f (1.0 s): won 64, stuck 0, deaths 0, winFrame min 2314 med 2448 max 4811, tries 6..12
    //   h26 react 36 f:          won 64, stuck 0, deaths 0, winFrame min 2151 med 2249 max 2334, tries 6..6
    //   h26 react 60 f:          won 64, stuck 0, deaths 0, winFrame min 2314 med 2452 max 4806, tries 6..12
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        let dead = 0
        for (const x of PLACES) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, fight: true, rnd: seeded(4242 + n), limit: 8000 })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
              if (r.deaths > 0) dead += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(64)
        expect(stuck, `h${h} react ${react}`).toBe(0)
        expect(dead, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 300000)

  it('wins the whole fight from the room’s own spawn, and from the bad side and the late cast on purpose, without a hit', () => {
    // Recorded 2026-12-24 with round 1's 2 px/f Echo lift: from the spawn (h14/h26, react 36): sixth
    // hit at 2275 f (37.9 s), 6 casts; react 60: 2423 f (40.4 s), 6 casts. Bad side (far from the
    // grate, first cast into the wrong wind): 2259-2561 f at react 36, 2404-2721 f at react 60, no
    // death. Late cast: 2274-2283 f.
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        const spawn = playOx({ x: OX_SPAWN_X, h, clock: 0, air: 14, react, keepSpawn: true, fight: true, rnd: seeded(1), limit: 8000 })
        expect(spawn.won, `spawn h${h} react ${react}`).toBe(true)
        expect(spawn.tries, `spawn h${h} react ${react}`).toBe(6)
        expect(spawn.deaths, `spawn h${h} react ${react}`).toBe(0)
        expect(spawn.winFrame, `spawn h${h} react ${react}`).toBe(react === 36 ? 2275 : 2423)
        for (const [x, target] of [[40, 1], [344, 0]] as const) {
          const bad = playOx({ x, h, clock: 0, air: 14, react, mode: 'bad-side', target, fight: true, rnd: seeded(7), limit: 8000 })
          expect(bad.won, `bad side x${x} h${h} react ${react}`).toBe(true)
          expect(bad.deaths, `bad side x${x} h${h} react ${react}`).toBe(0)
          expect(bad.stuck, `bad side x${x} h${h} react ${react}`).toBe(false)
        }
        const late = playOx({ x: 100, h, clock: 160, air: 22, react, mode: 'late', fight: true, rnd: seeded(7), limit: 8000 })
        expect(late.won, `late h${h} react ${react}`).toBe(true)
        expect(late.deaths, `late h${h} react ${react}`).toBe(0)
        expect(late.stuck, `late h${h} react ${react}`).toBe(false)
      }
    }
  }, 300000)
})

describe('random keys: a search, not a proof', () => {
  it('without an Echo: 1,500 runs of 15 s in each round, no hit in any round, never above 93 px', () => {
    // Recorded 2026-12-24, seed 4242: rounds 1, 2 and 3 each one hit 0, round won 0, highest feet 93 px.
    for (const round of [1, 2, 3] as const) {
      const r = randomOx({ runs: 1500, echo: false, seed: 4242, round })
      expect(r.runs, `round ${round}`).toBe(1500)
      expect(r.oneHit, `round ${round}`).toBe(0)
      expect(r.won, `round ${round}`).toBe(0)
      expect(r.highestFeetPx, `round ${round}`).toBeLessThanOrEqual(93)
    }
  }, 120000)

  it('with Echoes: 500 runs of 15 s in each round, the hits are counted — a sample, not a proof', () => {
    // Recorded 2026-12-24, seed 4242, with Echoes: round 1 one hit 114, round won 0; round 2 one hit
    // 50, round won 0; round 3 one hit 136, round won 9 (both hits in the round); highest feet 194 px.
    for (const round of [1, 2, 3] as const) {
      const r = randomOx({ runs: 500, echo: true, seed: 4242, round })
      expect(r.runs, `round ${round}`).toBe(500)
      expect(r.oneHit, `round ${round}`).toBeGreaterThan(0)
      expect(r.highestFeetPx, `round ${round}`).toBeLessThanOrEqual(194)
    }
  }, 120000)
})
