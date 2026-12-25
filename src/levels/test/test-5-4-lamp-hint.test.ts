// The lamp hint (5-4's own): after a wasted ghost, a player who waits is shown the way back to the
// lamp. It is opt-in: shipped 5-1 and 5-2 and test-5-1, test-5-2, test-5-3 never show it. And a death
// resets it with the lamps: standing at the flag after a death must not prompt Pip to walk back to the
// lamp from the previous attempt.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, LAMP_HINT_F, respawnPlayer, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META as META51, LEVEL_ROWS as ROWS51, ROOM_5_1_COLS as C51 } from './test-5-1.level.ts'
import { LEVEL_META as META52, LEVEL_ROWS as ROWS52, ROOM_5_2_COLS as C52 } from './test-5-2.level.ts'
import { LEVEL_META as META53, LEVEL_ROWS as ROWS53, ROOM_5_3_COLS as C53 } from './test-5-3.level.ts'
import { LEVEL_META as META_5_1, LEVEL_ROWS as ROWS_5_1 } from '../level5-1.level.ts'
import { LEVEL_META as META_5_2, LEVEL_ROWS as ROWS_5_2 } from '../level5-2.level.ts'
import { LEVEL_META as META54, LEVEL_ROWS as ROWS54, ROOM_5_4_COLS as C54 } from './test-5-4.level.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const key = (dir: -1 | 0 | 1, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: echo,
})

/**
 * Walk to the room's first lamp, take its ghost, leave it in the air and let it fade; then wait
 * `LAMP_HINT_F + 40` frames standing still. Returns the sim.
 */
function wasteTheGhost(rows: readonly string[], meta: unknown, lampCol: number): SimState {
  const rules = flagRules(meta as never)
  const sim = createSim(parseLevel(rows), NO_ASSISTS, rules)
  // Walk to the lamp until its ghost is in hand (the lamp's box is touched by walking into it).
  for (let f = 0; f < 900 && sim.lampGhost !== 'carried'; f++) stepSim(sim, key(1))
  expect(sim.lampGhost, 'the lamp gave its ghost').toBe('carried')
  expect(sim.player.x).toBeGreaterThan(lampCol * 16 - 16)
  // Walk clear of the lamp, jump and leave the ghost in the air (an Echo placed on the ground would
  // stick in the floor), then stand still until it has faded (its whole life) and the lamp is home.
  for (let f = 0; f < 120 && sim.player.x < (lampCol + 2) * 16; f++) stepSim(sim, key(1))
  stepSim(sim, { ...key(0), jump: true, jumpPressed: true })
  for (let f = 0; f < 30 && sim.field.echoes.length === 0; f++) stepSim(sim, { ...key(0, f === 8), jump: true })
  expect(sim.field.echoes.length, 'the ghost is out').toBe(1)
  for (let f = 0; f < ECHO_LIFE_F + 40 && sim.field.echoes.length > 0; f++) stepSim(sim, STILL)
  expect(sim.field.echoes.length, 'the ghost faded').toBe(0)
  for (let f = 0; f < LAMP_HINT_F + 40; f++) stepSim(sim, STILL)
  return sim
}

describe('the lamp hint is 5-4 only', () => {
  it('never shows in test-5-1, test-5-2, test-5-3 or the shipped 5-1 and 5-2', () => {
    const rooms: [string, readonly string[], unknown, number][] = [
      ['test-5-1', ROWS51, META51, C51.lamp0.col],
      ['test-5-2', ROWS52, META52, C52.lamp0.col],
      ['test-5-3', ROWS53, META53, C53.lamp0.col],
      ['5-1', ROWS_5_1, META_5_1, META_5_1.echoRooms[0]!.lamp!.col],
      ['5-2', ROWS_5_2, META_5_2, META_5_2.echoRooms[0]!.lamp!.col],
    ]
    for (const [name, rows, meta, lampCol] of rooms) {
      const sim = wasteTheGhost(rows, meta, lampCol)
      expect(sim.lampHint, `${name}: no lamp hint`).toBe(false)
    }
  })
})

describe('the lamp hint in test-5-4', () => {
  it('shows after a wasted ghost, and a death resets it so waiting at the flag does not prompt it', () => {
    const sim = wasteTheGhost(ROWS54, META54, C54.lamp0.col)
    expect(sim.lampHint, 'the hint shows after the wasted ghost').toBe(true)
    // A death: the lamps go home, and so does the hint's own state.
    respawnPlayer(sim)
    expect(sim.lampHint, 'cleared on the death').toBe(false)
    expect(sim.lampUsed, 'the wasted ghost is forgotten').toBe(false)
    expect(sim.lampHintF, 'the clock starts over').toBe(0)
    // Standing at the flag after the death, without using the lamp: no hint.
    for (let f = 0; f < LAMP_HINT_F + 60; f++) stepSim(sim, STILL)
    expect(sim.lampHint, 'no hint from the previous attempt').toBe(false)
  })
})
