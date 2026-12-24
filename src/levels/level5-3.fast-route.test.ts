/**
 * Level 5-3's fast route: the expert's line, measured through the real `stepSim`.
 *
 * It takes 3b part 2 the thrown way (room4ThrowPlan, 452 f against the intended 501 f). Room 6's swing wait absorbs
 * the 49 f of phase, so the whole run's total equals the careful route's; the target is the normal clear (silver,
 * 6341 f until the operator has played the finished level), never the careful autopilot.
 *
 * For now there is no faster line than the careful one: the fast route is 3357 f, the careful route 3357 f. One more
 * pass retimes rooms 0-2 to catch the previous swing in room 6 (~54 f earlier entry); if it fails it goes on the
 * fine-tuning list.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { LEVEL_5_3_PROFILE, LEVEL_5_3_FAST_FRAMES, runLevel53FastRoute, runLevel53Route } from './level5-3.route.ts'
import { LEVEL_5_3_AUTOPILOT_FRAMES, LEVEL_5_3_MEDAL_TIMES } from './level5-3.times.ts'

const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 5-3 fast route', () => {
  it('clears on the populated level with no death, on eight Echoes, in the stored time', () => {
    const run = runLevel53FastRoute()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 8, LEVEL_5_3_FAST_FRAMES])
  })

  it('beats the normal clear (silver) by a wide margin and earns the author medal', () => {
    const fast = runLevel53FastRoute()
    expect(fast.frames / LEVEL_5_3_MEDAL_TIMES.silver).toBeLessThanOrEqual(0.9)
    expect(fast.frames).toBeLessThanOrEqual(LEVEL_5_3_MEDAL_TIMES.author)
    expect(runLevel53Route().frames).toBe(LEVEL_5_3_AUTOPILOT_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel53FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('keeps the profile', () => {
    expect(LEVEL_5_3_PROFILE.id).toBe('5-3')
  })
})
