import { describe, expect, it } from 'vitest'
import { createEchoField, ECHO_LIFE_F, tickEchoes } from '../echo/echo.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { createDoor, createSwitch, createSwitchField, echoHoldsSwitch, stepSwitches, switchNudged, switchPressed } from './switches.ts'
import { createEnemy } from './enemies.ts'

const FLOOR_Y = 32

function playerAt(x: number) {
  return { x, y: FLOOR_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
}

/** An Echo box resting on the switch at (24, 32). */
function echoOnSwitch() {
  return { x: 22, y: 32, w: 32, h: 4, life: ECHO_LIFE_F }
}

describe('Echo switch and door', () => {
  it('opens the door while Pip presses the switch', () => {
    const field = createSwitchField()
    field.switches.push(createSwitch(32, FLOOR_Y - 16))
    field.doors.push(createDoor(200, 0))

    stepSwitches(field, playerAt(32), [])

    expect(field.doors[0].open).toBe(true)
  })

  it('opens the door while an Echo rests on the switch', () => {
    const echoes = createEchoField()
    echoes.echoes.push(echoOnSwitch())
    const field = createSwitchField()
    field.switches.push(createSwitch(24, 32))
    field.doors.push(createDoor(200, 0))

    stepSwitches(field, playerAt(400), echoes.echoes)

    expect(field.doors[0].open).toBe(true)
  })

  it('keeps the door closed with nothing pressing', () => {
    const field = createSwitchField()
    field.switches.push(createSwitch(32, FLOOR_Y - 16))
    field.doors.push(createDoor(200, 0))

    stepSwitches(field, playerAt(400), [])

    expect(field.doors[0].open).toBe(false)
  })

  it('opens only the door nearest the plate that is pressed', () => {
    // One global press made the response arbitrary: the plate in front of a door could not be told
    // from a plate ninety tiles away. Each door now answers the switch it stands beside.
    const field = createSwitchField()
    field.switches.push(createSwitch(32, FLOOR_Y - 16))
    field.switches.push(createSwitch(400, FLOOR_Y - 16))
    field.doors.push(createDoor(64, 0))
    field.doors.push(createDoor(432, 0))

    stepSwitches(field, playerAt(32), [])
    expect(field.doors[0].open).toBe(true)
    expect(field.doors[1].open).toBe(false)

    stepSwitches(field, playerAt(400), [])
    expect(field.doors[0].open).toBe(false)
    expect(field.doors[1].open).toBe(true)
  })

  it('closes the door on the frame the Echo expires', () => {
    const echoes = createEchoField()
    const echo = echoOnSwitch()
    echo.life = 1 // one frame of life left
    echoes.echoes.push(echo)
    const field = createSwitchField()
    field.switches.push(createSwitch(24, 32))
    field.doors.push(createDoor(200, 0))

    stepSwitches(field, playerAt(400), echoes.echoes)
    expect(field.doors[0].open).toBe(true)

    tickEchoes(echoes)
    expect(echoes.echoes).toHaveLength(0)

    stepSwitches(field, playerAt(400), echoes.echoes)
    expect(field.doors[0].open).toBe(false)
  })

  it('holds a gate of several doors open as one while Pip is inside it, and shuts it once he is out', () => {
    const field = createSwitchField()
    field.switches.push(createSwitch(400, FLOOR_Y - 16))
    for (const x of [100, 116, 132]) field.doors.push(createDoor(x, FLOOR_Y - 48))
    field.doors.push(createDoor(180, FLOOR_Y - 48))

    // Wholly inside the middle door, touching neither neighbour.
    stepSwitches(field, playerAt(118), [])
    expect(field.doors.map((d) => d.open)).toEqual([true, true, true, false])

    stepSwitches(field, playerAt(100 - PLAYER_W), [])
    expect(field.doors.map((d) => d.open)).toEqual([false, false, false, false])
  })

  it('reports only an Echo as holding the switch, not Pip standing on it', () => {
    const echoField = createSwitchField()
    echoField.switches.push(createSwitch(24, 32))

    expect(echoHoldsSwitch(echoField, [])).toBe(false)
    expect(echoHoldsSwitch(echoField, [echoOnSwitch()])).toBe(true)

    // Pip alone presses the plate, so the door opens — but he holds nothing for check M, which is
    // why `level-check` asks the Echo-only question.
    const pipField = createSwitchField()
    pipField.switches.push(createSwitch(24, FLOOR_Y - 16))
    expect(switchPressed(pipField.switches[0], playerAt(24), [])).toBe(true)
    expect(echoHoldsSwitch(pipField, [])).toBe(false)
  })
})

describe('a Royal Chaser rolling over a plate nudges it without pressing it (5-2 rule 9)', () => {
  it('nudges while he moves over the plate and not while he stands still on it', () => {
    const sw = createSwitch(32, FLOOR_Y - 16)
    const chaser = createEnemy('royal-chaser', 32, FLOOR_Y - 36)
    chaser.chaserWay = 3
    expect(switchNudged(sw, [chaser])).toBe(true)
    expect(switchPressed(sw, playerAt(400), [], [chaser])).toBe(false)
    chaser.chaserWay = 0
    expect(switchNudged(sw, [chaser])).toBe(false)
    expect(switchPressed(sw, playerAt(400), [], [chaser])).toBe(true)
  })

  it('does not nudge for a Chaser away from the plate or for no Chaser at all', () => {
    const sw = createSwitch(32, FLOOR_Y - 16)
    const chaser = createEnemy('royal-chaser', 400, FLOOR_Y - 36)
    chaser.chaserWay = 3
    expect(switchNudged(sw, [chaser])).toBe(false)
    expect(switchNudged(sw, [])).toBe(false)
  })
})
