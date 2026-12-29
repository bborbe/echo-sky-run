// B-2 step 6: big Pip in the water right of the stone (158, 14-15) gets back to the bank. A search over
// rounded states with the Echo key never pressed and the cast spent (no boat): from the water at cols
// 158.2, 160, 162 and 165, small and Super, the search finds a way back to the bank (grounded on row 14
// at or left of col 152). The stone is the step: he swims to it, stands on it, jumps up through the
// deck (155-160, row 12) and walks the deck to the bank. The search is the one the no-Echo step tests
// use (hold 6 frames a move; the enemies and the sprint meter are simulated, not in the state key).

import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { stepSim } from '../../game/sim.ts'
import { mk } from './test-b-2-route.ts'
import { searchNoEcho } from '../../toolkit/no-echo-ways.ts'
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('B-2 step 6: from the water right of the stone back to the bank', () => {
  it('from the water at cols 158.2, 160, 162 and 165 with the cast spent, small and Super find a way back to the bank, no Echo key', () => {
    for (const big of [false, true]) {
      const starts = [158.2, 160, 162, 165].map((col) => {
        const s = mk(147, big) as any
        s.field.airCharges = 0
        s.player.x = col * TILE
        s.player.y = 224 - s.player.h
        s.player.meter = 112
        for (let i = 0; i < 2; i++) stepSim(s, IDLE)
        return s
      })
      const r = searchNoEcho({
        starts,
        target: (s) => s.player.grounded && Math.abs(s.player.y + s.player.h - 14 * TILE) < 0.1 && s.player.x + PLAYER_W <= 153 * TILE,
        keyEnemies: () => false,
        keyMeter: false,
        holdFrames: 6,
        maxStates: 2_000_000,
        maxMs: 15 * 60_000,
        maxFrames: 400,
      })
      process.stdout.write(`B-2 step 6 water back (${big ? 'Super' : 'small'}): found ${r.found} states ${r.states} moves ${r.frames} | ${r.seconds.toFixed(1)} s\n`)
      expect(r.found, `step 6 water ${big ? 'Super' : 'small'}: a way back to the bank (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
      expect(r.unfinished).toBeNull()
    }
  })
})
