/**
 * The mechanic 2-4's design rests on: a momentum Echo that has run out of travel does not vanish at
 * the wall — it parks there, and a parked Echo holds an Echo switch exactly as a placed one does.
 *
 * This is what lets one level combine the ride with the switch without a second placement model. The
 * toolkit profile carries a single `echoAtY` and X-only placements, so a level cannot both ride (which
 * needs the apex/ride block) and place an Echo at a switch's height; letting the ride carry the Echo
 * onto a plate at the far wall needs no new field at all — if the park really overlaps the plate.
 *
 * Driven on 2-2's geometry, which is the level that already parks an Echo against a wall, so the
 * measurement is of the shipped behaviour rather than of a fixture invented for the test.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_2_2_ECHO_AT_X, LEVEL_2_2_ECHO_AT_Y, LEVEL_2_2_ROWS } from '../levels/level2-2.level.ts'
import { echoPlatforms } from '../echo/echo.ts'
import { createSim, stepSim } from './sim.ts'
import { createDoor, createSwitch, createSwitchField, stepSwitches, switchPressed } from './switches.ts'
import { autopilotDecision } from '../toolkit/autopilot.ts'
import { profileMap } from '../toolkit/level.ts'
import { PLAYER_W } from '../physics/constants.ts'

describe('a parked momentum Echo holds a switch', () => {
  it('parks at the wall, presses a plate there, and opens the door beside it', () => {
    const map = profileMap({
      id: '2-2',
      rows: LEVEL_2_2_ROWS,
      echoAtX: LEVEL_2_2_ECHO_AT_X,
      echoAtY: LEVEL_2_2_ECHO_AT_Y,
    })
    const sim = createSim(map, undefined, { momentumEcho: true })

    let parked = false
    let lifeLeft = 0
    for (let frame = 0; frame < 800; frame++) {
      const d = autopilotDecision(sim, LEVEL_2_2_ECHO_AT_X, false, {}, LEVEL_2_2_ECHO_AT_Y)
      stepSim(sim, {
        left: d.left,
        right: d.right,
        jump: d.jump,
        jumpPressed: d.jumpPressed,
        echoPressed: d.echoPressed,
        sprint: true,
      })
      const echo = sim.field.echoes[0]
      if (echo !== undefined && (echo.vx ?? 0) === 0) {
        parked = true
        lifeLeft = echo.life
      }
    }

    const echo = sim.field.echoes[0]
    expect(echo, 'the Echo is still alive and parked').toBeDefined()
    expect(parked, 'the Echo stopped against the wall instead of running on').toBe(true)
    // The window a level would have to walk Pip through the door it opened.
    expect(lifeLeft).toBeGreaterThan(0)

    const player = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
    const plate = createSwitch(echo!.x, echo!.y)
    expect(switchPressed(plate, player, echoPlatforms(sim.field)), 'the parked Echo overlaps the plate').toBe(true)

    const door = createDoor(echo!.x + 40, echo!.y)
    const field = createSwitchField()
    field.switches.push(plate)
    field.doors.push(door)
    stepSwitches(field, player, echoPlatforms(sim.field))
    expect(door.open, 'the door beside the plate opens').toBe(true)
  }, 120_000)
})
