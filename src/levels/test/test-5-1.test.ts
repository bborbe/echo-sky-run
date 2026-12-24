// Test room "BORROWED TIME" (level 5-1's plain room, layout A "Four lamps" with the three new rooms
// 3b, 3c and 3d built in): its shape, its seven rooms and their signs and won places, the switches
// and the doors they hold, and the sky over every standing place. The scripted ways and the proofs
// live in `test-5-1-long.test.ts` and `test-5-1-long.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { Camera, CAMERA_REST_LINE_Y, logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { startRoom, STILL } from './test-5-1-long.runs.ts'
import { switchOf } from '../../game/switches.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS } from './test-5-1.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { flagRules } from '../level-rules.ts'

const map = parseLevel(LEVEL_ROWS)

/** The row of the highest place Pip can stand on (a solid or one-way top with a free cell above it). */
function highestStandingRow(): number {
  let highest = map.rows
  for (let col = 0; col < map.cols; col++) {
    for (let row = 1; row < highest; row++) {
      const ch = tileAt(map, col, row)
      if (!(isSolid(ch) || isOneWay(ch))) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      highest = row
    }
  }
  return highest
}

describe('test room test-5-1 "BORROWED TIME"', () => {
  it('loads as a test room with seven rooms of one Echo each, a lamp, a sign and a won place', () => {
    const room = findTestRoom('test-5-1')
    expect(room).toBeDefined()
    expect(room?.name).toBe('BORROWED TIME')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-5-1')).toEqual({ echoRooms: LEVEL_META.echoRooms })
    expect(LEVEL_META.echoRooms).toHaveLength(7)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.echoes).toBe(1)
      expect(r.won.length).toBeGreaterThan(0)
      expect(r.lamp).toBeDefined()
    }
  })

  it('is a 216 x 22 map with closed edges, one spawn, one goal, six checkpoints, three coins, four beetles and one turtle', () => {
    expect(LEVEL_ROWS).toHaveLength(22)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(216)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(6)
    expect(count('c')).toBe(3)
    expect(count('y')).toBe(4)
    expect(count('t')).toBe(1)
    expect(count('f')).toBe(0)
  })

  it('keeps at least nine free rows above every standing place', () => {
    expect(highestStandingRow()).toBeGreaterThanOrEqual(CAMERA_REST_LINE_Y / TILE)
    // The highest standing place is the stone over 3d's switch, row 11 (3c's ledge with the flag C4 is row 12):
    // eleven free rows above it. The 3b gate wall,
    // the pillar over K and the 3d gate wall run to the map's top, so nothing stands on them.
    expect(highestStandingRow()).toBe(11)
    expect(CAMERA_REST_LINE_Y / TILE).toBe(9)
  })

  it('shows the sign of each room before the room begins: the first beside the spawn, the others two tiles before the flag that opens the room', () => {
    const signs = [
      { col: ROOM_5_1_COLS.spawn + 3, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint0 - 2, row: 11 },
      { col: ROOM_5_1_COLS.checkpoint1 - 2, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint2 - 2, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint3 - 2, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint4 - 2, row: 11 },
      { col: ROOM_5_1_COLS.checkpoint5 - 2, row: 17 },
    ]
    LEVEL_META.echoRooms.forEach((rule, i) => {
      expect(rule.sign).toEqual(signs[i])
      expect(tileAt(map, rule.sign.col, rule.sign.row)).toBe('.')
    })
    // The flags are where they say: six checkpoints and the goal, in play order.
    const checkpoints = findCheckpoints(map)
    expect(checkpoints.map((c) => c.x / TILE)).toEqual([
      ROOM_5_1_COLS.checkpoint0,
      ROOM_5_1_COLS.checkpoint1,
      ROOM_5_1_COLS.checkpoint2,
      ROOM_5_1_COLS.checkpoint3,
      ROOM_5_1_COLS.checkpoint4,
      ROOM_5_1_COLS.checkpoint5,
    ])
    expect(tileAt(map, ROOM_5_1_COLS.goal, 17)).toBe('F')
    expect(tileAt(map, ROOM_5_1_COLS.checkpoint0, 11)).toBe('C')
    expect(tileAt(map, ROOM_5_1_COLS.checkpoint4, 11)).toBe('C')
  })

  it('holds each door with its own room’s switch: the seven steps do not reach into each other', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const switchAtCol = (col: number) => sim.switches.switches.find((sw) => sw.x === col * TILE)!
    // Eight Echo doors (the hatch's three, step 2, step 3, step 3b, step 3d's two) and one switch-timed door K.
    expect(sim.switches.doors).toHaveLength(8)
    expect(sim.timedDoors).toHaveLength(1)
    const doorAt = (col: number) => sim.switches.doors.find((d) => d.x === col * TILE)!
    expect(switchOf(sim.switches, doorAt(ROOM_5_1_COLS.gate2))).toBe(switchAtCol(ROOM_5_1_COLS.switch2))
    expect(switchOf(sim.switches, doorAt(ROOM_5_1_COLS.gate3))).toBe(switchAtCol(ROOM_5_1_COLS.switch3))
    expect(switchOf(sim.switches, doorAt(ROOM_5_1_COLS.gate3b))).toBe(switchAtCol(ROOM_5_1_COLS.switch3b.col))
    expect(switchOf(sim.switches, doorAt(ROOM_5_1_COLS.gateD3d))).toBe(switchAtCol(ROOM_5_1_COLS.switch3d.col))
    expect(switchOf(sim.switches, doorAt(ROOM_5_1_COLS.gateDD3d))).toBe(switchAtCol(ROOM_5_1_COLS.switch3d.col))
    for (let c = ROOM_5_1_COLS.hatchFirst; c <= ROOM_5_1_COLS.hatchLast; c++) {
      expect(switchOf(sim.switches, doorAt(c))).toBe(switchAtCol(ROOM_5_1_COLS.switch4.col))
    }
    // K answers the nearest switch: 3c's.
    const timed = sim.timedDoors[0]!
    expect(timed.x).toBe(ROOM_5_1_COLS.doorK * TILE)
    expect(timed.switched).toBe(true)
    // Every switch is 16 x 16; step 4's is a normal switch, its tolerance the whole ghost's.
    expect(switchAtCol(ROOM_5_1_COLS.switch4.col)).toMatchObject({ y: ROOM_5_1_COLS.switch4.row * TILE, w: 16, h: 16 })
    expect(sim.switches.switches).toHaveLength(6)
  })

  it('spawns four Royal Beetles and one Steam-Turtle: the caged one in step 1, the tunnel one in step 3, 3b’s in its cage and 3d’s between the notches', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const beetles = sim.enemies.enemies.filter((e) => e.kind === 'royal-beetle')
    expect(beetles).toHaveLength(4)
    const at = (col: number) => beetles.find((b) => Math.floor(b.x / TILE) === col)!
    expect(at(ROOM_5_1_COLS.beetle1.col)).toMatchObject({ x: ROOM_5_1_COLS.beetle1.col * TILE, y: 17 * TILE - 16 })
    expect(at(ROOM_5_1_COLS.beetle3.col)).toMatchObject({ x: ROOM_5_1_COLS.beetle3.col * TILE, y: 17 * TILE - 16 })
    expect(at(ROOM_5_1_COLS.beetle3b.col)).toMatchObject({ x: ROOM_5_1_COLS.beetle3b.col * TILE, y: 19 * TILE - 16 })
    expect(at(ROOM_5_1_COLS.beetle3d.col)).toMatchObject({ x: ROOM_5_1_COLS.beetle3d.col * TILE, y: 18 * TILE - 16 })
    const turtles = sim.enemies.enemies.filter((e) => e.kind === 'steam-turtle')
    expect(turtles).toHaveLength(1)
    expect(turtles[0]).toMatchObject({ x: ROOM_5_1_COLS.turtle3d.col * TILE, y: ROOM_5_1_COLS.penFloorRow * TILE - 24 })
    // The cage in step 1 is sealed: a 3-tile-high pocket (rows 14..16), so the raised beetle fits.
    for (let row = 14; row <= 16; row++) {
      expect(tileAt(map, 21, row)).toBe('.')
      expect(tileAt(map, 24, row)).toBe('.')
      expect(isSolid(tileAt(map, 20, row))).toBe(true)
      expect(tileAt(map, 25, row)).toBe('#')
    }
  })

  it('shows all three leaves of the shut hatch, with a tile to spare, while Pip rests under step 4’s switch at 960 x 540', () => {
    const viewW = logicalViewWidth(960, 540)
    expect(viewW).toBe(398)
    const worldW = map.cols * TILE
    const worldH = map.rows * TILE
    const camera = new Camera()
    camera.setViewWidth(viewW)
    // Pip stands under the switch (centred on it), having walked right to it, and stops: the camera rests.
    const switchX = ROOM_5_1_COLS.switch4.col * TILE
    const pipX = switchX + TILE / 2 - 6
    const floorY = 18 * TILE
    for (let i = 0; i < 120; i++) camera.update(pipX, floorY - 14, 14, worldW, worldH, 1.25, true)
    for (let i = 0; i < 240; i++) camera.update(pipX, floorY - 14, 14, worldW, worldH, 0, true)
    const left = camera.x
    const right = camera.x + viewW
    // All three hatch leaves are inside the picture, at least one tile from its right edge.
    expect(ROOM_5_1_COLS.hatchFirst * TILE).toBeGreaterThanOrEqual(left)
    expect((ROOM_5_1_COLS.hatchLast + 1) * TILE).toBeLessThanOrEqual(right - TILE)
    // And the gallery's wall still starts four tiles right of the switch.
    expect(ROOM_5_1_COLS.galleryFirst - ROOM_5_1_COLS.switch4.col).toBe(4)
  })

  it('3d: the turtle is fully in the picture from the ledge’s edge (col 149) with the game’s camera and view size', () => {
    const viewW = logicalViewWidth(960, 540)
    expect(viewW).toBe(398)
    const sim = startRoom(5, false)
    // Pip stands at the ledge's edge, the flag C4 at col 149 under his feet.
    expect(sim.player.x).toBe(ROOM_5_1_COLS.checkpoint4 * TILE + 2)
    const camera = new Camera()
    camera.setViewWidth(viewW)
    let frames = 0
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      camera.update(sim.player.x, sim.player.y, sim.player.h, map.cols * TILE, map.rows * TILE, 0, viewSettles(sim.player, sim.field.echoes, sim.cargo.cargo))
      frames++
    }
    // The camera rests on the ledge; through a full patrol of the turtle, its whole box is in the view.
    let checked = 0
    for (let i = 0; i < 600; i++) {
      stepSim(sim, STILL)
      camera.update(sim.player.x, sim.player.y, sim.player.h, map.cols * TILE, map.rows * TILE, 0, viewSettles(sim.player, sim.field.echoes, sim.cargo.cargo))
      const turtle = sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')!
      const at = `frame ${frames + i}, turtle ${turtle.x.toFixed(0)},${turtle.y.toFixed(0)}`
      expect(turtle.x, `left of the picture, ${at}`).toBeGreaterThanOrEqual(camera.x)
      expect(turtle.x + turtle.w, `right of the picture, ${at}`).toBeLessThanOrEqual(camera.x + viewW)
      expect(turtle.y, `above the picture, ${at}`).toBeGreaterThanOrEqual(camera.y)
      expect(turtle.y + turtle.h, `below the picture, ${at}`).toBeLessThanOrEqual(camera.y + VIEW_H)
      checked++
    }
    expect(checked).toBe(600)
  })

  it('makes the first flag past the middle the midpoint flag that grows Pip: with seven rooms it is C3, ending 3b', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    // The level is 216 tiles wide, its middle col 108: C3 at col 129 is the first flag at or past it.
    expect(sim.superCheckpoint?.x).toBe(ROOM_5_1_COLS.checkpoint3 * TILE)
    expect(ROOM_5_1_COLS.checkpoint3).toBeGreaterThanOrEqual(108)
    expect(ROOM_5_1_COLS.checkpoint2).toBeLessThan(108)
    expect(sim.checkpoints.map((c) => c.x)).toEqual([
      ROOM_5_1_COLS.checkpoint0 * TILE,
      ROOM_5_1_COLS.checkpoint1 * TILE,
      ROOM_5_1_COLS.checkpoint2 * TILE,
      ROOM_5_1_COLS.checkpoint3 * TILE,
      ROOM_5_1_COLS.checkpoint4 * TILE,
      ROOM_5_1_COLS.checkpoint5 * TILE,
    ])
  })
})
