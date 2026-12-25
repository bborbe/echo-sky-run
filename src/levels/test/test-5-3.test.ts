// Test room "THE PENDULUM" (level 5-3's plain room, its seven steps joined as the 5-3 page says, with
// 3b inserted after col 71 and 4b after col 86): its shape, its eight echo rooms (3b is two, its
// left-chamber flag at (77,51) claimed only at height), the signs, lamps and won places, the five
// pendulums, the two updraft areas, the glow well and the gate, and the looks that keep every landing
// in the picture at view widths 398 and 358 px.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { Camera, lookRight, lookTop, lookTopDown, VIEW_H } from '../../render/camera.ts'
import { findCheckpoints, findPendulumSpawns, findTiles, isSolid, isOneWay, parseLevel, PLANK, tileAt } from '../../physics/tilemap.ts'
import { createSim } from '../../game/sim.ts'
import { flagRules } from '../level-rules.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_3_COLS as C } from './test-5-3.level.ts'

const map = parseLevel(LEVEL_ROWS)
const meta = LEVEL_META as never

describe('test room test-5-3 "THE PENDULUM"', () => {
  it('loads as a test room with eight echo rooms, each with its sign, lamp and won place', () => {
    const room = findTestRoom('test-5-3')
    expect(room).toBeDefined()
    expect(room?.name).toBe('THE PENDULUM')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    const rules = simRulesFor('test-5-3')
    expect(rules.warp).toBe(true)
    expect(rules.echoRooms).toHaveLength(8)
    expect(rules.updrafts).toEqual(LEVEL_META.updrafts)
    expect(rules.smoothPendulums).toEqual([{ col: 56, row: 38 }])
    expect(rules.wells).toEqual(LEVEL_META.wells)
    // The two throw pictures: step 3's strip cols 54-57 with its lip at col 65 and lights at rows 40, 43, 46;
    // 4b's strip cols 139-141 with its lip at col 145 and lights at rows 37, 40, 43.
    expect(LEVEL_META.throwStrips).toEqual([
      { pivot: { col: 56, row: 38 }, firstCol: 54, lastCol: 57, floorRow: 48, lip: { col: 65, row: 37 }, lights: { col: 65, rows: [40, 43, 46] } },
      { pivot: { col: 140, row: 34 }, firstCol: 139, lastCol: 141, floorRow: 44, lip: { col: 145, row: 34 }, lights: { col: 145, rows: [37, 40, 43] } },
    ])
    expect(LEVEL_META.echoRooms[2]!.picture).toBe('throws')
    // 4b's sign keeps only the second half (ball, one arrow, Chaser): the lure is shown in the room.
    expect(LEVEL_META.echoRooms[6]!.picture).toBe('lures')
    expect(LEVEL_META.openings).toEqual([{ fromCol: 82, toCol: 82, fromRow: 37, toRow: 40 }])
    expect(LEVEL_META.echoRooms.map((r) => r.echoes)).toEqual([1, 1, 1, 1, 1, 1, 1, 2])
    expect(LEVEL_META.echoRooms[7]!.lamps).toEqual([C.lamp5a, C.lamp5b])
    for (const r of LEVEL_META.echoRooms) {
      expect(r.won.length).toBeGreaterThan(0)
      expect(r.sign).toBeDefined()
    }
  })

  it('is a 212 x 59 map with closed edges, one spawn, one goal, seven checkpoints, three coins, two Chasers, four bats and the switch and gate', () => {
    expect(LEVEL_ROWS).toHaveLength(59)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(212)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(6)
    expect(count('f')).toBe(1)
    expect(count('c')).toBe(3)
    expect(count('u')).toBe(2)
    expect(count('G')).toBe(4)
    expect(count('s')).toBe(1)
    expect(count('K')).toBe(1)
    expect(count('o')).toBe(3)
    expect(count('O')).toBe(2)
    expect(findPendulumSpawns(map)).toEqual([
      { col: 14, row: 36, x: 232, y: 584 },
      { col: 56, row: 38, x: 904, y: 616 },
      { col: 85, row: 40, x: 1368, y: 648 },
      { col: 140, row: 34, x: 2248, y: 552 },
      { col: 180, row: 23, x: 2888, y: 376 },
    ])
  })

  it('places the flags in play order and the signs, lamps and won places where the page says', () => {
    expect(findCheckpoints(map).map((c) => [c.x / TILE, c.y / TILE])).toEqual([
      [27, 47],
      [46, 47],
      [71, 35],
      [77, 51],
      [110, 49],
      [125, 37],
      [161, 33],
    ])
    expect(tileAt(map, 77, 51)).toBe('f')
    for (const lamp of [C.lamp0, C.lamp1, C.lamp2, C.lamp3b, C.lamp4, C.lamp4b, C.lamp5a, C.lamp5b]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    expect(LEVEL_META.echoRooms[0]!.lamp).toEqual({ col: 5, row: 48 })
    expect(LEVEL_META.echoRooms[1]!.lamp).toEqual({ col: 30, row: 48 })
    expect(LEVEL_META.echoRooms[2]!.lamp).toEqual({ col: 49, row: 48 })
    expect(LEVEL_META.echoRooms[3]!.lamp).toEqual({ col: 78, row: 52 })
    expect(LEVEL_META.echoRooms[4]!.lamp).toEqual({ col: 78, row: 52 })
    expect(LEVEL_META.echoRooms[5]!.lamp).toEqual({ col: 112, row: 50 })
    expect(LEVEL_META.echoRooms[6]!.lamp).toEqual({ col: 126, row: 38 })
    expect(LEVEL_META.echoRooms[7]!.lamps).toEqual([
      { col: 166, row: 34 },
      { col: 169, row: 34 },
    ])
    expect(LEVEL_META.echoRooms[0]!.won[0]).toEqual({ col: 15, row: 0, cols: 12, rows: 59 })
    expect(LEVEL_META.echoRooms[1]!.won[0]).toEqual({ col: 44, row: 0, cols: 2, rows: 59 })
    expect(LEVEL_META.echoRooms[2]!.won[0]).toEqual({ col: 65, row: 0, cols: 6, rows: 59 })
    expect(LEVEL_META.echoRooms[5]!.won[0]).toEqual({ col: 117, row: 22, cols: 8, rows: 17 })
    expect(LEVEL_META.echoRooms[6]!.won[0]).toEqual({ col: 145, row: 18, cols: 17, rows: 26 })
    expect(LEVEL_META.echoRooms[7]!.won[0]).toEqual({ col: 193, row: 0, cols: 18, rows: 59 })
  })

  it('declares the updraft areas beside the tiles, the glow seed and its gate, and the switch and gate K', () => {
    const sim = createSim(map, undefined, flagRules(meta))
    const ups = sim.forceZones.filter((z) => z.kind === 'updraft')
    expect(ups.length).toBeGreaterThan(50)
    // The rule's two areas hold the plank cell (row 38) and the coin cell (row 34), where the tiles are not `^`.
    expect(ups.some((z) => z.x <= 117 * TILE && z.x + z.w >= 121 * TILE && z.y <= 38 * TILE && z.y + z.h > 38 * TILE)).toBe(true)
    expect(ups.some((z) => z.x <= 189 * TILE && z.x + z.w >= 190 * TILE && z.y <= 34 * TILE && z.y + z.h > 34 * TILE)).toBe(true)
    expect(sim.wells).toHaveLength(1)
    expect(sim.wells[0]).toMatchObject({ seed: true, coin: { x: 74 * TILE, y: 51 * TILE, collected: false } })
    expect(sim.wells[0]!.gate).toMatchObject({ x: 98 * TILE, y: 752, w: 16, h: 48 })
    expect(sim.switches.switches).toHaveLength(1)
    expect(sim.switches.switches[0]).toMatchObject({ x: 32 * TILE, y: 53 * TILE, w: 16, h: 16 })
    expect(sim.switches.doors).toHaveLength(0)
    expect(sim.timedDoors).toHaveLength(1)
    expect(sim.timedDoors[0]).toMatchObject({ switched: true, x: 43 * TILE, y: 45 * TILE, w: 16, h: 48 })
    // The plank cells are one-way, the pivot in the wall is solid, the pivot in the air is not.
    for (let col = 117; col <= 120; col++) expect(isOneWay(tileAt(map, col, 38))).toBe(true)
    expect(isSolid(tileAt(map, 14, 36))).toBe(true)
    expect(isSolid(tileAt(map, 56, 38))).toBe(false)
    expect(isSolid(PLANK)).toBe(false)
    expect(findTiles(map, 'G').map((t) => [t.x / TILE, t.y / TILE])).toEqual([
      [117, 39],
      [118, 39],
      [119, 39],
      [120, 39],
    ])
  })

  it('keeps 4b’s landing lip in view while Pip waits on the strip for the bob, small and grown, at 398 and 358 px', () => {
    for (const viewW of [398, 358]) {
      for (const h of [14, 26]) {
        for (const col of [C.strip4bFirst, C.strip4bLast]) {
          const x = col * TILE + 8
          const y = C.hall4bFloorRow * TILE - h
          const cam = new Camera()
          cam.setViewWidth(viewW)
          for (let f = 0; f < 180; f++) {
            cam.update(x, y, h, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x), lookTop(LEVEL_META.looks, x), undefined, lookTopDown(LEVEL_META.looks, x))
          }
          // The landing lip: the ledge's top row (34) at col 145 is in the picture, its top edge below the view top.
          expect(cam.y, `width ${viewW} h ${h} col ${col}: view top`).toBeLessThanOrEqual(C.ledge4bRow * TILE)
          expect(C.ledge4bRow * TILE, `width ${viewW} h ${h} col ${col}: lip in view`).toBeLessThan(cam.y + VIEW_H)
        }
      }
    }
  })

  it('keeps every landing in the picture at view widths 398 and 358 px, from where Pip decides', () => {
    // [view width, Pip's column at the decision, floor row, column that must be in view, its landing row]
    // Where the landing itself is above the 14-tile view (steps 3, 4b, 5), the landing's edge (a solid part
    // of its column) or the window's fence stands in the picture instead — the mark on the way (§ 10 point 2).
    const cases = [
      [398, 10, 48, 23, 48], // step 1: where the ghost hangs behind the fence
      [398, 55, 48, 65, 37], // step 3: the ledge
      [398, 83, 50, 82, 41], // 3b: the window's fence
      [398, 83, 50, 94, 50], // 3b: the place the ghost is brought back to
      [398, 140, 44, 145, 34], // 4b: the ledge
      [398, 174, 34, 193, 23], // step 5: the wind and the ledge from the lip
      [358, 10, 48, 23, 48],
      [358, 55, 48, 65, 37],
      [358, 83, 50, 94, 50],
      [358, 140, 44, 145, 34],
      [358, 174, 34, 193, 23],
    ] as const
    for (const [width, col, floorRow, far, landRow] of cases) {
      const x = col * TILE
      const cam = new Camera()
      cam.setViewWidth(width)
      for (let f = 0; f < 120; f++) cam.update(x, floorRow * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x))
      expect(cam.x + width, `width ${width}, col ${col}: col ${far} in view`).toBeGreaterThanOrEqual(far * TILE + 8)
      expect(x - cam.x, `width ${width}, Pip at col ${col}`).toBeGreaterThanOrEqual(32)
      // A solid part of the landing's column is in the vertical picture: its top, or its edge below it.
      let seen = false
      for (let r = landRow; r < map.rows && r * TILE < cam.y + VIEW_H; r++) {
        if (isSolid(tileAt(map, far, r)) && (r + 1) * TILE > cam.y) seen = true
      }
      expect(seen, `width ${width}, landing row ${landRow} or its edge at col ${far} in view`).toBe(true)
    }
    // Step 5: the bob's release point over the wind is in view already before the lip (col 172), at both widths.
    for (const width of [398, 358]) {
      const x = 172 * TILE
      const cam = new Camera()
      cam.setViewWidth(width)
      for (let f = 0; f < 120; f++) cam.update(x, 34 * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x))
      expect(cam.x + width, `width ${width}, col 172: release point col 190 in view`).toBeGreaterThanOrEqual(190 * TILE + 8)
      expect(x - cam.x, `width ${width}, Pip at col 172`).toBeGreaterThanOrEqual(32)
    }
  })
})
