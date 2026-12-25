import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { CM2_BLOW_BEATS, CM2_FAR_X, CM2_MARK_X, CM2_PASSAGE, CM_BEAT_F, CM_BLOW_AT, CM_CYCLE_F, clockmakerBodyBox } from '../../boss/clockmaker.ts'
import { TILE } from '../../physics/constants.ts'
import { IDLE, key, startClockmakerRoom } from './test-clockmaker-player.ts'

// Room 2's gears, from every place on both banks where Pip can stand beside him, each blow by itself: a jump
// started up to 42 frames before the blow (the whole wind-up), a tap or a held one, in place or moving.
const BANKS = [
  ['near', 18, 8 * TILE - 4],
  ['far', CM2_FAR_X - 6, 32 * TILE + 2],
] as const

function survives(x: number, grown: boolean, blow: number, lead: number, dir: -1 | 0 | 1, hold: number): boolean {
  const sim = startClockmakerRoom(2, grown, (blow - 43 + CM_CYCLE_F) % CM_CYCLE_F)
  sim.player.x = x
  for (let f = 0; f < 43 + 56; f++) {
    const j = f - (43 - lead)
    const on = lead >= 0 && j >= 0 && j < 60
    stepSim(sim, on ? key(dir, j < hold, j === 0) : IDLE)
    if (sim.deaths > 0 || (grown && sim.power !== 'super')) return false
  }
  return true
}

function longestRow(x: number, grown: boolean, blow: number): number {
  let best = 0
  for (const dir of [0, -1, 1] as const) {
    for (const hold of [3, 30]) {
      let row = 0
      for (let lead = 0; lead <= 42 && best < 8; lead++) {
        row = survives(x, grown, blow, lead, dir, hold) ? row + 1 : 0
        best = Math.max(best, row)
      }
    }
  }
  return best
}

describe('room 2: the gears on both banks', () => {
  it('he rides over the pit, under the hanging passage, on every frame, and off both banks', () => {
    for (let f = 0; f < CM_CYCLE_F; f++) {
      const body = clockmakerBodyBox(2, f)
      expect(body.x, `frame ${f}`).toBeGreaterThanOrEqual(CM2_MARK_X)
      expect(body.x + body.w, `frame ${f}`).toBeLessThanOrEqual(CM2_FAR_X)
      expect(body.y).toBeGreaterThanOrEqual(CM2_PASSAGE.y + CM2_PASSAGE.h)
    }
  })

  for (const [bank, from, to] of BANKS) {
    it(`${bank} bank: standing still is hit, and at least 8 jump starts in a row clear every blow`, () => {
      const bad: string[] = []
      for (let x = from; x <= to; x += 6) {
        for (const grown of [false, true]) {
          for (const beat of CM2_BLOW_BEATS) {
            const blow = (beat - 1) * CM_BEAT_F + CM_BLOW_AT
            if (survives(x, grown, blow, -1, 0, 0)) bad.push(`x ${x} beat ${beat} grown ${grown}: standing still is safe`)
            const row = longestRow(x, grown, blow)
            if (row < 8) bad.push(`x ${x} beat ${beat} grown ${grown}: only ${row} starts in a row`)
          }
        }
      }
      expect(bad, bad.join('\n')).toEqual([])
    }, 60_000)
  }
})
