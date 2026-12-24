// The Stormwright's wind fight in the real room: the scripted player's numbers in rounds 1, 2 and 3,
// the bad side and the late cast, the whole fight, and the random-key searches. Round 3 plays the new
// move — he waits for the wrong wind and rides up into it — and the old move, round 1's sign, wins
// none of it. The random runs are a search, not a proof.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput } from '../game/sim.ts'
import { OX_SPAWN_X, oxField, oxSim, playOx, randomOx, seeded } from './ox-player.ts'

const PLACES = [40, 100, 240, 344] as const
const MOMENTS = [0, 40, 80, 120, 160, 200, 240, 280] as const
const AIRS = [14, 22] as const

describe('the scripted player in the real room', () => {
  it('wins round 1 in 64 of 64 runs at each height and reaction: four places, eight clock moments, two cast heights, small and big', () => {
    // Recorded 2026-12-24 (repair 3, the room's 2 px/f lift in every round), 64 runs per row:
    //   h14 react 36 f (0.6 s): won 64, hit frames min 608 med 708 max 778, tries 2..2
    //   h14 react 60 f (1.0 s): won 64, hit frames min 666 med 764 max 846, tries 2..2
    //   h26 react 36 f:          won 64, hit frames min 609 med 708 max 778, tries 2..2
    //   h26 react 60 f:          won 64, hit frames min 665 med 764 max 846, tries 2..2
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

describe('round 3: the duel, ride up into the wrong wind', () => {
  it('wins round 3 in 64 of 64 runs at each height and reaction: four places, eight clock moments, two cast heights, small and big', () => {
    // Recorded 2026-12-24 (he answers the ride: a 20 f look at the Echo up in the fan wind, then the
    // lever is hauled and the wind turns to the other way), 64 runs per row (the winning hit's frame):
    //   h14 react 36 f (0.6 s): won 64, hit frames min 668 med 775 max 930, tries 2..2
    //   h14 react 60 f (1.0 s): won 64, hit frames min 743 med 877 max 1034, tries 2..2
    //   h26 react 36 f:          won 64, hit frames min 668 med 775 max 930, tries 2..2
    //   h26 react 60 f:          won 64, hit frames min 743 med 877 max 1035, tries 2..2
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

  it('round 1’s move does not win round 3: round 1’s player, with round 1’s sign in round 3, wins 0 of the grid', () => {
    // Recorded 2026-12-24 (he answers the ride, not the cast): the old move casts late in the wrong
    // wind, so the Echo rises into the next wind and the ox turns it away from the side aimed at.
    // 64 runs per row: won 0 at every height and reaction, never stuck.
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        let won = 0
        let n = 0
        let stuck = 0
        for (const x of PLACES) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOx({ x, h, clock, air, react, round: 3, round1Sign: true, rnd: seeded(4242 + n) })
              if (r.won) won += 1
              if (r.stuck) stuck += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `h${h} react ${react}`).toBe(0)
        expect(stuck, `h${h} react ${react}`).toBe(0)
      }
    }
  }, 120000)

  it('the keys of a won round 1, replayed blind in round 3, do not win it', () => {
    // Recorded 2026-12-24: 200 runs (five cast heights, twenty seeds, two reactions), all won in
    // round 1 from the room's own spawn; replayed in round 3: at least one hit in 13, round won 0.
    let runs = 0
    let won = 0
    for (const air of [10, 14, 18, 22, 27]) {
      for (let seed = 1; seed <= 20; seed++) {
        for (const react of [36, 60]) {
          const rec: SimInput[] = []
          const r1 = playOx({ x: OX_SPAWN_X, keepSpawn: true, air, react, round: 1, rnd: seeded(seed), record: rec })
          expect(r1.won).toBe(true)
          const sim = oxSim({ keepSpawn: true, round: 3 })
          const state = oxField(sim).state
          for (const input of rec) stepSim(sim, input)
          runs += 1
          if (state.roundsWon >= 3) won += 1
        }
      }
    }
    expect(runs).toBe(200)
    expect(won).toBe(0)
  }, 120000)
})

describe('round 2: the floor, he turns the belts round', () => {
  it('wins round 2 in 64 of 64 runs at each height and reaction, never dying to a blade', () => {
    // Start places off the blades' boxes (x 16-48, 336-368): 64, 100, 240, 300. Recorded 2026-12-24
    // (repair 3: 2 px/f lift in round 2 and the outward belt at 0.5 px/f for Pip), 64 runs per row (the winning hit's frame):
    //   h14 react 36 f (0.6 s): won 64, deaths 0, hit frames min 612 med 693 max 773, tries 2..2
    //   h14 react 60 f (1.0 s): won 64, deaths 0, hit frames min 640 med 754 max 1147, tries 2..3
    //   h26 react 36 f:          won 64, deaths 0, hit frames min 609 med 693 max 773, tries 2..2
    //   h26 react 60 f:          won 64, deaths 0, hit frames min 645 med 753 max 1145, tries 2..3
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
    // Recorded 2026-12-24 (he answers the ride in round 3), 64 runs per row (the sixth hit's frame; limit 8000 f):
    //   h14 react 36 f (0.6 s): won 64, stuck 0, deaths 0, winFrame min 2029 med 2152 max 2340, tries 6..6
    //   h14 react 60 f (1.0 s): won 64, stuck 0, deaths 0, winFrame min 2317 med 2434 max 2935, tries 6..7
    //   h26 react 36 f:          won 64, stuck 0, deaths 0, winFrame min 2029 med 2152 max 2340, tries 6..6
    //   h26 react 60 f:          won 64, stuck 0, deaths 0, winFrame min 2315 med 2432 max 2928, tries 6..7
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
    // Recorded 2026-12-24 (he answers the ride in round 3; the wind clock moved 2 f to the round's
    // frame; in round 3 he watches only an Echo cast in the running round, so a round 2 Echo left over
    // through the pause no longer turns the wind for the first cast): from the spawn (h14/h26,
    // react 36): sixth hit at 2709 f (45.2 s, x1.88 = 84.9 s), 7 casts; react 60: 2432 f (40.5 s,
    // x1.88 = 76.2 s), 6 casts. Bad side (far from the grate, first cast into the wrong wind):
    // 2700-3000 f at react 36, 2437-2758 f at react 60, no death. Late cast: 2169 f at react 36,
    // 2736-2737 f at react 60.
    for (const h of [14, 26]) {
      for (const react of [36, 60]) {
        const spawn = playOx({ x: OX_SPAWN_X, h, clock: 0, air: 14, react, keepSpawn: true, fight: true, rnd: seeded(1), limit: 8000 })
        expect(spawn.won, `spawn h${h} react ${react}`).toBe(true)
        expect(spawn.tries, `spawn h${h} react ${react}`).toBe(react === 36 ? 7 : 6)
        expect(spawn.deaths, `spawn h${h} react ${react}`).toBe(0)
        expect(spawn.winFrame, `spawn h${h} react ${react}`).toBe(react === 36 ? 2709 : 2432)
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
    // Recorded 2026-12-24 (repair 3), seed 4242: rounds 1, 2 and 3 each one hit 0, round won 0, highest feet 93 px.
    for (const round of [1, 2, 3] as const) {
      const r = randomOx({ runs: 1500, echo: false, seed: 4242, round })
      expect(r.runs, `round ${round}`).toBe(1500)
      expect(r.oneHit, `round ${round}`).toBe(0)
      expect(r.won, `round ${round}`).toBe(0)
      expect(r.highestFeetPx, `round ${round}`).toBeLessThanOrEqual(93)
    }
  }, 120000)

  it('with Echoes: 500 runs of 15 s in each round, the hits are counted — a sample, not a proof', () => {
    // Recorded 2026-12-24 (he answers the ride in round 3), seed 4242, with Echoes: round 1 one hit 172,
    // round won 0; round 2 one hit 85, round won 0; round 3 one hit 160, round won 13 (both hits in the
    // round); highest feet 194 px.
    for (const round of [1, 2, 3] as const) {
      const r = randomOx({ runs: 500, echo: true, seed: 4242, round })
      expect(r.runs, `round ${round}`).toBe(500)
      expect(r.oneHit, `round ${round}`).toBeGreaterThan(0)
      expect(r.highestFeetPx, `round ${round}`).toBeLessThanOrEqual(194)
    }
  }, 120000)
})
