// Test room "BORROWED TIME" (level 5-1's plain room, layout A "Four lamps"): its shape, its four rooms
// and their signs and won places, the switches and the doors they hold, and the sky over every standing
// place. The scripted clear and the proofs live in `test-5-1.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { Camera, CAMERA_REST_LINE_Y, logicalViewWidth } from '../../render/camera.ts'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim } from '../../game/sim.ts'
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
  it('loads as a test room with four rooms of one Echo each, a sign and a won place', () => {
    const room = findTestRoom('test-5-1')
    expect(room).toBeDefined()
    expect(room?.name).toBe('BORROWED TIME')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-5-1')).toEqual({ echoRooms: LEVEL_META.echoRooms })
    expect(LEVEL_META.echoRooms).toHaveLength(4)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.echoes).toBe(1)
      expect(r.won.length).toBeGreaterThan(0)
    }
  })

  it('is a 139 x 22 map with closed edges, one spawn, one goal, three checkpoints and three coins', () => {
    expect(LEVEL_ROWS).toHaveLength(22)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(139)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(3)
    expect(count('c')).toBe(3)
    expect(count('y')).toBe(2)
    expect(count('f')).toBe(0)
  })

  it('keeps at least nine free rows above every standing place', () => {
    expect(highestStandingRow()).toBeGreaterThanOrEqual(CAMERA_REST_LINE_Y / TILE)
    // The highest standing place is the ledge and the gallery top at row 12: twelve free rows above it.
    expect(highestStandingRow()).toBe(12)
    expect(CAMERA_REST_LINE_Y / TILE).toBe(9)
  })

  it('shows the sign of each room before the room begins: the first beside the spawn, the others two tiles before the flag that opens the room', () => {
    const signs = [
      { col: ROOM_5_1_COLS.spawn + 3, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint0 - 2, row: 11 },
      { col: ROOM_5_1_COLS.checkpoint1 - 2, row: 17 },
      { col: ROOM_5_1_COLS.checkpoint2 - 2, row: 17 },
    ]
    LEVEL_META.echoRooms.forEach((rule, i) => {
      expect(rule.sign).toEqual(signs[i])
      expect(tileAt(map, rule.sign.col, rule.sign.row)).toBe('.')
    })
    // The flags are where they say: three checkpoints and the goal, in play order.
    const checkpoints = findCheckpoints(map)
    expect(checkpoints.map((c) => c.x / TILE)).toEqual([ROOM_5_1_COLS.checkpoint0, ROOM_5_1_COLS.checkpoint1, ROOM_5_1_COLS.checkpoint2])
    expect(tileAt(map, ROOM_5_1_COLS.goal, 17)).toBe('F')
    expect(tileAt(map, ROOM_5_1_COLS.checkpoint0, 11)).toBe('C')
  })

  it('holds each door with its own room’s switch: the four steps do not reach into each other', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const switchAtCol = (col: number) => sim.switches.switches.find((sw) => sw.x === col * TILE)!
    // Step 2's gate, step 3's gate, and the three hatch doors of step 4.
    expect(sim.switches.doors).toHaveLength(5)
    expect(switchOf(sim.switches, sim.switches.doors.find((d) => d.x === ROOM_5_1_COLS.gate2 * TILE)!)).toBe(switchAtCol(ROOM_5_1_COLS.switch2))
    expect(switchOf(sim.switches, sim.switches.doors.find((d) => d.x === ROOM_5_1_COLS.gate3 * TILE)!)).toBe(switchAtCol(ROOM_5_1_COLS.switch3))
    for (let c = ROOM_5_1_COLS.hatchFirst; c <= ROOM_5_1_COLS.hatchLast; c++) {
      const door = sim.switches.doors.find((d) => d.x === c * TILE)!
      expect(switchOf(sim.switches, door)).toBe(switchAtCol(ROOM_5_1_COLS.switch4.col))
    }
    // All three switches are 16 x 16; step 4's is a normal switch, its tolerance the whole ghost's.
    expect(switchAtCol(ROOM_5_1_COLS.switch4.col)).toMatchObject({ y: ROOM_5_1_COLS.switch4.row * TILE, w: 16, h: 16 })
    expect(switchAtCol(ROOM_5_1_COLS.switch2)).toMatchObject({ w: 16, h: 16 })
    expect(switchAtCol(ROOM_5_1_COLS.switch3)).toMatchObject({ w: 16, h: 16 })
    expect(sim.switches.switches).toHaveLength(3)
  })

  it('spawns two Royal Beetles: one caged in step 1 and one in step 3’s tunnel', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const beetles = sim.enemies.enemies.filter((e) => e.kind === 'royal-beetle')
    expect(beetles).toHaveLength(2)
    expect(beetles[0]).toMatchObject({ x: ROOM_5_1_COLS.beetle1.col * TILE, y: 17 * TILE - 16 })
    expect(beetles[1]).toMatchObject({ x: ROOM_5_1_COLS.beetle3.col * TILE, y: 17 * TILE - 16 })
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

  it('makes the flag past the middle (C1, ending step 2) the midpoint flag that grows Pip', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    expect(sim.superCheckpoint?.x).toBe(ROOM_5_1_COLS.checkpoint1 * TILE)
    expect(sim.checkpoints.map((c) => c.x)).toEqual([
      ROOM_5_1_COLS.checkpoint0 * TILE,
      ROOM_5_1_COLS.checkpoint1 * TILE,
      ROOM_5_1_COLS.checkpoint2 * TILE,
    ])
  })
})
