// The wire from a switch-started door to its switch, read off a recording context.
import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, stepSim, type SimState } from '../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, type TimedDoor } from '../game/timed-door.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-closing-time.level.ts'
import { LEVEL_ROWS as ROOM_5_3_ROWS } from '../levels/test/test-5-3.level.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { drawDoorWires, WIRE_DIM_ALPHA } from './door-wire.ts'

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly ink: string; readonly alpha: number }

function record(sim: SimState, doors: readonly TimedDoor[] = sim.timedDoors, map?: TileMap): Dab[] {
  const dabs: Dab[] = []
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number): void {
      dabs.push({ x, y, w, h, ink: this.fillStyle, alpha: this.globalAlpha })
    },
  }
  drawDoorWires(ctx as unknown as CanvasRenderingContext2D, doors, sim.switches, sim.frames, INK, undefined, map)
  return dabs
}

const covers = (dabs: readonly Dab[], x: number, y: number): boolean =>
  dabs.some((d) => x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h)

const room = (): SimState => createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, simRulesFor('test-closing-time'))
const STILL = { ...NO_INPUT, echoPressed: false }

/** Put Pip on a switch for one step, and say which doors that started. */
function touch(sw: { x: number; y: number }): { sim: SimState; started: number[] } {
  const sim = room()
  Object.assign(sim.player, { x: sw.x + 2, y: sw.y + 16 - sim.player.h, grounded: true })
  stepSim(sim, STILL)
  return { sim, started: sim.timedDoors.flatMap((d, i) => (d.openUntil > sim.frames ? [i] : [])) }
}

describe("a switch door's wire", () => {
  it('runs from each door to the switch that really starts it in the sim', () => {
    const sim = room()
    expect(sim.timedDoors).toHaveLength(3)
    sim.timedDoors.forEach((door, i) => {
      const dabs = record(sim, [door])
      expect(covers(dabs, door.x + door.w / 2, door.y + door.h - 6), `door ${i} foot`).toBe(true)
      const reached = sim.switches.switches.filter((sw) => covers(dabs, sw.x + sw.w / 2, sw.y + sw.h / 2))
      expect(reached, `door ${i}`).toHaveLength(1)
      expect(touch(reached[0]).started, `door ${i}`).toEqual([i])
    })
  })

  it('is dim while the door is shut and bright only while its clock runs', () => {
    const { sim } = touch(room().switches.switches[0])
    const door = sim.timedDoors.find((d) => d.openUntil > sim.frames)!
    const lit = record(sim, [door])
    expect(lit.map((d) => d.alpha)).toEqual([1, 1, 1, 1])
    expect(lit[2].ink).toBe(INK.white)
    Object.assign(sim.player, { x: sim.respawn.x, y: sim.respawn.y })
    for (let f = 0; f < SWITCH_TIMED_DOOR_OPEN_F; f++) stepSim(sim, STILL)
    const shut = record(sim, [door])
    expect(shut.map((d) => d.alpha)).toEqual([WIRE_DIM_ALPHA, WIRE_DIM_ALPHA, WIRE_DIM_ALPHA, WIRE_DIM_ALPHA])
    expect(shut[2].ink).toBe(INK.brass)
  })

  it('goes down through the hole to the plate in test-5-3, not across the gap', () => {
    const sim = createSim(parseLevel(ROOM_5_3_ROWS), NO_ASSISTS, simRulesFor('test-5-3'))
    const dabs = record(sim, sim.timedDoors, sim.map)
    const door = sim.timedDoors[0]
    const plate = sim.switches.switches[0]
    // From the door's foot, down through the hole in the deck (cols 35..36) and along the hall floor to the plate.
    expect(covers(dabs, door.x + door.w / 2, door.y + door.h - 6), 'door foot').toBe(true)
    expect(covers(dabs, 588, 800), 'through the hole').toBe(true)
    expect(covers(dabs, 550, 858), 'along the hall floor').toBe(true)
    expect(covers(dabs, plate.x + plate.w / 2, plate.y + plate.h / 2), 'plate').toBe(true)
    // The straight run's old places: over the hole's far side and down the wall into the hall.
    expect(covers(dabs, 566, 762), 'over the hole').toBe(false)
    expect(covers(dabs, 520, 820), 'through the deck').toBe(false)
  })

  it('keeps the straight L when the floor under it has no gap', () => {
    const sim = room()
    expect(record(sim, sim.timedDoors, sim.map)).toEqual(record(sim))
  })

  it('draws its wires on 3-2, 3-4, 5-1 and 5-3, the shipped levels with switch doors, and nothing on any level without one, nor for a cycling door', () => {
    for (const level of LEVEL_CATALOGUE) {
      const sim = createSim(parseLevel(level.rows), NO_ASSISTS, simRulesFor(level.id))
      if (level.id === '3-2' || level.id === '3-4' || level.id === '5-1' || level.id === '5-3') {
        expect(record(sim).length, level.id).toBeGreaterThan(0)
        continue
      }
      expect(record(sim), level.id).toEqual([])
    }
    const cycling = createSim(parseLevel(['..........', '.S..T.s.F.', '##########']), NO_ASSISTS)
    expect(cycling.timedDoors).toHaveLength(1)
    expect(record(cycling)).toEqual([])
  })
})
