import { describe, expect, it } from 'vitest'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import {
  createTimedDoor,
  TIMED_DOOR_OPEN_F,
  TIMED_DOOR_PERIOD_F,
  timedDoorOpen,
} from './timed-door.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const RIGHT: SimInput = { ...STILL, right: true }

/** A door at column 4, a spawn at the left edge and a goal at the right. */
const LEVEL = parseLevel(['................', 'S...T..........F', '################'])

/** A run advanced to `frame` with no input, so the door is at that point in its cycle. */
function simAt(frame: number) {
  const sim = createSim(LEVEL)
  for (let i = 0; i < frame; i++) stepSim(sim, STILL)
  return sim
}

describe('the timed door cycle', () => {
  it('is open for the first quarter of its cycle and shut for the rest', () => {
    const door = createTimedDoor(0, 0)
    expect(timedDoorOpen(door, 0)).toBe(true)
    expect(timedDoorOpen(door, TIMED_DOOR_OPEN_F - 1)).toBe(true)
    expect(timedDoorOpen(door, TIMED_DOOR_OPEN_F)).toBe(false)
    expect(timedDoorOpen(door, TIMED_DOOR_PERIOD_F - 1)).toBe(false)
    expect(timedDoorOpen(door, TIMED_DOOR_PERIOD_F)).toBe(true)
  })

  it('honours a per-door phase', () => {
    const staggered = createTimedDoor(0, 0, TIMED_DOOR_OPEN_F)
    expect(timedDoorOpen(staggered, 0)).toBe(false)
    expect(timedDoorOpen(staggered, TIMED_DOOR_PERIOD_F - TIMED_DOOR_OPEN_F)).toBe(true)
  })

  it('reads a staggered door from its phase tile', () => {
    // The phase tiles follow the pistons' convention: each letter starts a quarter cycle later.
    const map = parseLevel(['................', 'S...U..........F', '################'])
    const sim = createSim(map)
    expect(sim.timedDoors[0].phase).toBe(TIMED_DOOR_PERIOD_F / 4)
  })
})

describe('a timed door in the engine', () => {
  it('blocks a moving Pip on a shut frame', () => {
    const sim = simAt(TIMED_DOOR_OPEN_F)
    const door = sim.timedDoors[0]
    expect(timedDoorOpen(door, sim.frames)).toBe(false)

    for (let i = 0; i < 50; i++) stepSim(sim, RIGHT)

    // He is stopped flush against the door's left edge, not inside it.
    expect(sim.player.x + PLAYER_W).toBeLessThanOrEqual(door.x + 0.5)
  })

  it('passes the same Pip one timer later', () => {
    const sim = simAt(TIMED_DOOR_PERIOD_F)
    const door = sim.timedDoors[0]
    expect(timedDoorOpen(door, sim.frames)).toBe(true)

    for (let i = 0; i < 50; i++) stepSim(sim, RIGHT)

    expect(sim.player.x).toBeGreaterThan(door.x + door.w)
  })
})
