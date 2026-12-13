/**
 * The property 2-2's no-fail claim actually rests on.
 *
 * 2-2 has no upper floor and no pit, so nothing in its geometry can trap a player — but a spent Echo
 * would still be a spent attempt if the air charge never came back. It does come back, because
 * `stepSim` refreshes it on solid ground, and that is the rule this file pins.
 *
 * Deliberately driven through `stepSim`, not through `refreshAirCharges` directly: the rule has its
 * own unit tests in `src/echo/echo.test.ts`, and what those cannot see is the *wiring* — delete the
 * refresh call from the sim and every unit test still passes while a player who parks the Echo wrong
 * is trapped for the rest of the level.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_AIR_CHARGES } from '../echo/echo.ts'
import { createSim, stepSim } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'

const ROWS = ['..........', '..........', '..........', 'S........F', '##########']

const IDLE = { left: false, right: false, jump: false, jumpPressed: false, echoPressed: false, sprint: false }

describe('a spent Echo recharges on solid ground', () => {
  it('comes back after the player is standing on a tile', () => {
    const map = parseLevel(ROWS)
    const sim = createSim(map, undefined, { momentumEcho: true })

    // Let him settle onto the floor first — the spawn frame is not yet grounded.
    for (let frame = 0; frame < 10; frame++) stepSim(sim, IDLE)
    expect(sim.player.grounded).toBe(true)

    // Spend the charge, exactly as placing an Echo does.
    sim.field.airCharges = 0
    stepSim(sim, IDLE)

    expect(sim.field.airCharges).toBe(ECHO_AIR_CHARGES)
  })

  it('stays spent while the player is in the air', () => {
    // The negative half: without it, the assertion above would also pass on a sim that refills every
    // frame regardless of the ground, which is not the rule and would not save a player mid-fall.
    const map = parseLevel(ROWS)
    const sim = createSim(map, undefined, { momentumEcho: true })

    sim.player.y -= 40
    sim.player.grounded = false
    sim.field.airCharges = 0
    stepSim(sim, IDLE)

    expect(sim.player.grounded).toBe(false)
    expect(sim.field.airCharges).toBe(0)
  })
})
