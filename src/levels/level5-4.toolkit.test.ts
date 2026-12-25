/**
 * The level toolkit, applied to level 5-4 (The Eleventh Hour). Same checks as every level, driven by the level's own
 * careful route (`level5-4.route.ts`, the room's own scripted player), because the general autopilot cannot wait on
 * the windmill, the Royal Chasers, the Mirror-Slime, the Spark-Eel or the crown's pendulum.
 *
 *   A. the route clears the populated level, with no deaths
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows the landing
 *   K. random input finds no soft-lock, no solid overlap and no crash (test-5-4.slow.test.ts and the room's own tests)
 *
 * 3b's two correct ways (the warp and the lure) are named openly and tested in `test/test-5-4.slow.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TILE } from '../physics/constants.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { LEVEL_5_4_ROWS } from './level5-4.level.ts'
import { runLevel54CoinRoute, runLevel54Route } from './level5-4.route.ts'
import { LEVEL_5_4_AUTOPILOT_FRAMES } from './level5-4.times.ts'

const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 5-4 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths (A)', () => {
    const run = runLevel54Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 7, LEVEL_5_4_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run (A)', () => {
    const run = runLevel54CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected]).toEqual([true, 0, 3])
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    const run = runLevel54Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(7)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, LEVEL_5_4_ROWS.length * TILE)).toEqual([])
  })

  it('is the room’s own 199 x 52 map, never copied', () => {
    expect(LEVEL_5_4_ROWS).toHaveLength(52)
    for (const row of LEVEL_5_4_ROWS) expect(row).toHaveLength(199)
  })
})
