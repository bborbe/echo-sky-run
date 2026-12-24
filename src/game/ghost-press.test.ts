// The whole ghost presses a switch in a level that declares `echoRooms`: the plank plus the body
// standing on it, as wide as Pip and as tall as Pip was when he left it. Every other level keeps the
// plank alone. Driven through the real `stepSim` and the shared `switchPressed` the lit look reads.

import { describe, expect, it } from 'vitest'
import { placeEcho, createEchoField } from '../echo/echo.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { switchPressed } from './switches.ts'
import type { EchoRoomRule } from './echo-rooms.ts'

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 20 x 12: floor row 8, spawn col 1, a switch at (4, 4) (y 64..80), a door at (12, 7) (y 80..128), goal col 17. */
const ROWS = (() => {
  const g = Array.from({ length: 12 }, () => Array.from({ length: 20 }, () => '.'))
  for (let r = 0; r < 12; r++) {
    g[r][0] = '#'
    g[r][19] = '#'
  }
  for (let c = 0; c < 20; c++) {
    g[8][c] = '#'
    g[9][c] = '#'
  }
  g[7][1] = 'S'
  g[7][12] = 'D'
  g[7][17] = 'F'
  g[4][4] = 's'
  return g.map((r) => r.join(''))
})()
const MAP = parseLevel(ROWS)
const ALL_WON: EchoRoomRule['won'] = [{ col: 0, row: 0, cols: 20, rows: 12 }]
const ROOM = { echoes: 1, picture: 'stands' as const, sign: { col: 1, row: 1 }, won: ALL_WON }

/** A sim with one hand-placed Echo whose plank top is at `plankY` and whose ghost body is `ghostH` tall. */
function withEcho(echoRooms: boolean, plankY: number, ghostH: number): ReturnType<typeof createSim> {
  const sim = createSim(MAP, undefined, echoRooms ? { echoRooms: [ROOM] } : {})
  // A player box standing in the air at the switch column, whose feet are the plank's top.
  const placed = placeEcho(createEchoField(), { x: 4 * TILE + 8 - 6, y: plankY - ghostH, w: 12, h: ghostH }, MAP)
  expect(placed, 'the Echo placed').toBe(true)
  sim.field.echoes.push({ x: 4 * TILE + 8 - 16, y: plankY, w: 32, h: 4, ghostH, life: 240 })
  return sim
}

describe('the whole ghost presses a switch in an echoRooms level', () => {
  it('a plank just below the switch with the body on it presses in a room level, not in an ordinary one', () => {
    // The plank's top is at y 80, the switch's bottom edge: the plank itself does not overlap it; the
    // body above the plank (80 - 14 = 66 .. 80) covers the switch (64 .. 80).
    const room = withEcho(true, 80, 14)
    stepSim(room, STILL)
    expect(room.switches.doors[0]!.open, 'the door opens in an echoRooms level').toBe(true)
    const sw = room.switches.switches[0]!
    expect(switchPressed(sw, { x: 0, y: 0, w: 12, h: 14 }, room.field.echoes, [], true), 'the lit look reads pressed').toBe(true)
    expect(switchPressed(sw, { x: 0, y: 0, w: 12, h: 14 }, room.field.echoes, [], false), 'the plank alone does not').toBe(false)

    const ordinary = withEcho(false, 80, 14)
    stepSim(ordinary, STILL)
    expect(ordinary.switches.doors[0]!.open, 'an ordinary level stays as it was').toBe(false)
    expect(switchPressed(ordinary.switches.switches[0]!, { x: 0, y: 0, w: 12, h: 14 }, ordinary.field.echoes), 'and its lit look does not').toBe(false)
  })

  it('the body is as tall as Pip was when he left it: a grown ghost reaches the switch from higher', () => {
    // Plank top at 100: the small body (86..100) misses the switch (64..80); the grown body (74..100) covers it.
    const small = withEcho(true, 100, 14)
    stepSim(small, STILL)
    expect(small.switches.doors[0]!.open, 'a small ghost that low does not press').toBe(false)
    const grown = withEcho(true, 100, 26)
    stepSim(grown, STILL)
    expect(grown.switches.doors[0]!.open, 'a grown ghost does press').toBe(true)
  })

  it('a ghost clearly below the switch does not press in either kind of level', () => {
    for (const echoRooms of [true, false]) {
      const sim = withEcho(echoRooms, 104, 14) // body 90..104, clear of the switch 64..80
      stepSim(sim, STILL)
      expect(sim.switches.doors[0]!.open, `echoRooms ${echoRooms}`).toBe(false)
    }
  })

  it('the body adds nothing sideways: it is as wide as Pip, centred on the plank', () => {
    const sim = createSim(MAP, undefined, { echoRooms: [ROOM] })
    // Plank to the right of the switch: x 88..120, body 98..110 — clear of the switch (64..80).
    sim.field.echoes.push({ x: 88, y: 80, w: 32, h: 4, ghostH: 26, life: 240 })
    stepSim(sim, STILL)
    expect(sim.switches.doors[0]!.open, 'beside the switch, not on it').toBe(false)
  })
})
