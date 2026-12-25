/**
 * The level toolkit, applied to level 5-3 (The Pendulum). Same checks as every level, driven by the level's own
 * careful route (`level5-3.route.ts`, the room's own scripted player), because the general autopilot cannot wait on a
 * pendulum's swing, carry a ghost through a fence, ride the wind or lure a Royal Chaser.
 *
 *   A. the route clears the populated level, with no deaths
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows the landing
 *   K. random input finds no soft-lock, no solid overlap and no crash (test-5-3.slow.test.ts and the room's own tests)
 *
 * The two-way rooms are named openly: step 4 (room 5) is cleared by the warp or by riding the Echo up the wind
 * (`room5RidePlan`), and 3b part 2 (room 4) by the carried ghost and the warp or by being thrown through the window
 * (`room4ThrowPlan`); both second ways are tested in `test/test-5-3.slow.test.ts`. The ghost-inclusive shortcut sweep
 * is `test/test-5-3-shortcut.slow.test.ts`: rooms 0, 1, 2, 3, 6 and 7 need their idea, room 4's window-crossing and
 * room 5's updraft-ride are the two accepted second ways.
 */

import { describe, expect, it } from 'vitest'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TILE } from '../physics/constants.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { LEVEL_5_3_ROWS } from './level5-3.level.ts'
import { runLevel53CoinRoute, runLevel53Route } from './level5-3.route.ts'
import { LEVEL_5_3_AUTOPILOT_FRAMES } from './level5-3.times.ts'

const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 5-3 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths (A)', () => {
    const run = runLevel53Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 8, LEVEL_5_3_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run (A)', () => {
    const run = runLevel53CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected]).toEqual([true, 0, 3])
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    const run = runLevel53Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_5_3_ROWS.length * TILE)).toEqual([])
  })

  it('is the room’s own 212 x 59 map, never copied', () => {
    expect(LEVEL_5_3_ROWS).toHaveLength(59)
    for (const row of LEVEL_5_3_ROWS) expect(row).toHaveLength(212)
  })
})
