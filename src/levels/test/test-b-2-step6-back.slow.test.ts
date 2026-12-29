// B-2 step 6: big Pip in the water right of the stone (158, 14-15) gets back to the bank. A search over
// sampled inputs and rounded states (inputs of 6 frames, the Echo key never pressed, the cast spent — no
// boat, the sprint meter kept full, the enemies simulated but not in the state key): from each water
// start on its own (cols 157.2 beside the stone, 160, 162 and 165), small and Super, the search finds a
// way back to the bank (grounded on row 14 at or left of col 152), and Super stays Super. The stone is
// the step: he swims to it, stands on it, jumps up through the deck (155-160, row 12) and walks the deck
// to the bank. The finest numbers (inputs of 1, 2 and 6 frames: 79, 155, 560 and 8,162 states small,
// 48,678, 417,235, 216,106 and 11,319 Super) are stored in test-b-2-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { stepSim } from '../../game/sim.ts'
import { mk } from './test-b-2-route.ts'
import { searchNoEcho } from '../../toolkit/no-echo-ways.ts'

const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
// In the water beside the stone (157.2 is the water left of it; 158.2 would stand on top of the stone at 158).
const STARTS = [157.2, 160, 162, 165] as const

describe('B-2 step 6: from the water right of the stone back to the bank', () => {
  it('each water start on its own: small and Super find a way back to the bank, and Super stays Super, no Echo key', () => {
    for (const big of [false, true]) {
      for (const col of STARTS) {
        const s = mk(147, big) as any
        s.field.airCharges = 0
        s.player.x = col * TILE
        s.player.y = 224 - s.player.h
        s.player.meter = 112
        for (let i = 0; i < 2; i++) stepSim(s, IDLE)
        expect(s.power, `start col ${col} ${big ? 'Super' : 'small'}: the size at the start`).toBe(big ? 'super' : 'small')
        const r = searchNoEcho({
          starts: [s],
          target: (z) => z.player.grounded && Math.abs(z.player.y + z.player.h - 14 * TILE) < 0.1 && z.player.x + PLAYER_W <= 153 * TILE && (!big || z.power === 'super'),
          keyEnemies: () => false,
          keyMeter: false,
          fullMeter: true,
          holdFrames: [6],
          maxStates: 2_000_000,
          maxMs: 18 * 60_000,
          maxFrames: 400,
        })
        process.stdout.write(`B-2 step 6 water back (${big ? 'Super' : 'small'}, col ${col}): found ${r.found} states ${r.states} moves ${r.frames} | ${r.seconds.toFixed(1)} s\n`)
        expect(r.found, `step 6 water ${big ? 'Super' : 'small'} from col ${col}: a way back to the bank (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
        expect(r.unfinished).toBeNull()
      }
    }
  })
})
