// B-2 step 6: big Pip in the water right of the stone (158, 14-15) gets back to the bank. A search over
// sampled inputs and rounded states (inputs of 6 frames, the Echo key never pressed, the cast spent — no
// boat, the sprint meter kept full, the enemies simulated but not in the state key): from each water
// start on its own (cols 157.2 beside the stone, 160, 162 and 165), small and Super, the search finds a
// way back to the bank (grounded on row 14 at or left of col 152) with zero deaths, and Super stays
// Super throughout the replayed way. The stone is the step: he swims to it, stands on it, jumps up
// through the deck (155-160, row 12) and walks the deck to the bank.
//
// A way back is counted only with zero deaths (the bank target in test-b-2-step6-back.ts asks
// `deaths === 0` and `roomRestarts === 0`): the search asks its target before it rejects a dead state,
// so without that a move that dies, respawns at the flag and lands within the same move counted as a
// way back. The stream right of the stone (cols 159-166) ends in the open pit (cols 167-171): where no
// way back is found, the test proves he is not shut in — holding right carries him to the pit within a
// few seconds, and he starts again at the flag.
//
// The finer numbers (inputs of 1, 2 and 6 frames, zero deaths: 7,217, 6,173, 20,256 and 67,762 states
// small, 48,678, 627,869, 342,148 and 143,678 Super) are stored in test-b-2-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { cloneSim } from '../../toolkit/reachability.ts'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { BACK_STARTS, backSearch, backStart, backTarget, fallsToPit } from './test-b-2-step6-back.ts'

const HOLDS = [6] as const
const PIT_LIMIT_F = 360

describe('B-2 step 6: from the water right of the stone back to the bank, zero deaths', () => {
  it('each water start on its own: small and Super find a way back with zero deaths and Super stays Super; where none is found, he reaches the pit within a few seconds', () => {
    for (const big of [false, true]) {
      for (const col of BACK_STARTS) {
        const r = backSearch(col, big, HOLDS, true)
        process.stdout.write(`B-2 step 6 water back (${big ? 'Super' : 'small'}, col ${col}): found ${r.found} states ${r.states} moves ${r.frames} | ${r.seconds.toFixed(1)} s\n`)
        expect(r.unfinished, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: unfinished (${r.unfinished}) after ${r.states} states`).toBeNull()
        if (r.found) {
          // The replay: zero deaths on every frame, and Super stays Super throughout.
          const s = cloneSim(backStart(col, big)) as any
          let deaths = 0
          let lostSuper = false
          for (const m of r.path ?? []) {
            for (let h = 0; h < m.hold; h++) {
              stepSim(s, h === 0 ? m.input : { ...m.input, jumpPressed: false })
              if (s.deaths > deaths) deaths = s.deaths
              if (big && s.power !== 'super') lostSuper = true
            }
          }
          expect(deaths, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: the way back dies`).toBe(0)
          expect(lostSuper, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: Super stays Super throughout the way back`).toBe(false)
          expect(backTarget(big)(s), `step 6 water ${big ? 'Super' : 'small'} from col ${col}: the replay reaches the bank on row 14 at or left of col 152`).toBe(true)
        } else {
          // No way back: the frontier emptied, and he is not shut in — holding right carries him over
          // the stream's end into the open pit within a few seconds.
          expect(r.exhausted, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: the frontier did not empty`).toBe(true)
          const f = fallsToPit(col, big, PIT_LIMIT_F)
          expect(f, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: holding right reaches the pit within ${PIT_LIMIT_F} frames (${(PIT_LIMIT_F / 60).toFixed(0)} s)`).toBeGreaterThanOrEqual(0)
          process.stdout.write(`B-2 step 6 water back (${big ? 'Super' : 'small'}, col ${col}): no way back; the pit at frame ${f} holding right\n`)
        }
      }
    }
  })
  it('the pit is real: from the water right of the stone, holding right dies in the pit, and the start is in the water at row 14', () => {
    for (const big of [false, true]) {
      for (const col of [160, 162, 165]) {
        const f = fallsToPit(col, big, PIT_LIMIT_F)
        expect(f, `col ${col} ${big ? 'Super' : 'small'}: holding right reaches the pit`).toBeGreaterThanOrEqual(0)
      }
      const s = backStart(157.2, big) as any
      expect(Math.floor(s.player.x / TILE), 'the start is in the water beside the stone (col 157)').toBe(157)
      expect(Math.abs(s.player.y + s.player.h - 14 * TILE), 'the feet are at row 14, in the water').toBeLessThan(2)
    }
  })
})
