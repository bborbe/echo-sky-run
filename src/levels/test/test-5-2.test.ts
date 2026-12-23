// Test room "MINUTE HAND" (level 5-2's plain room, the first two rooms: step 1 and step 1b joined):
// its shape, its two rooms, their signs, lamps and won places, its switches and gate, and the Royal
// Chasers' start, floors and rooms. The scripted clear and the step proofs live in
// `test-5-2.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { flagRules } from '../level-rules.ts'

const map = parseLevel(LEVEL_ROWS)

describe('test room test-5-2 "MINUTE HAND"', () => {
  it('loads as a test room with two rooms of one Echo each, a sign, a lamp and a won place', () => {
    const room = findTestRoom('test-5-2')
    expect(room).toBeDefined()
    expect(room?.name).toBe('MINUTE HAND')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-5-2')).toEqual({
      momentumEcho: true,
      echoByRunKey: true,
      gullGuards: true,
      echoRooms: LEVEL_META.echoRooms,
    })
    expect(LEVEL_META.echoRooms).toHaveLength(2)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.echoes).toBe(1)
      expect(r.won.length).toBeGreaterThan(0)
      expect(r.lamp).toBeDefined()
    }
  })

  it('is an 86 x 25 map with closed edges, one spawn, one goal, one checkpoint, one coin and two Chasers', () => {
    expect(LEVEL_ROWS).toHaveLength(25)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(86)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(1)
    expect(count('c')).toBe(1)
    expect(count('u')).toBe(2)
    expect(count('y')).toBe(0)
    expect(count('s')).toBe(1)
    expect(count('D')).toBe(1)
    expect(count('f')).toBe(0)
  })

  it('keeps at least nine free rows above every standing place: the bank and the grating top are row 18', () => {
    let highest = map.rows
    for (let col = 0; col < map.cols; col++) {
      for (let row = 1; row < highest; row++) {
        const ch = tileAt(map, col, row)
        if (ch !== '#' && ch !== '=') continue
        const above = tileAt(map, col, row - 1)
        if (isSolid(above) || above === '=') continue
        highest = row
      }
    }
    expect(highest).toBe(18)
    expect(highest).toBeGreaterThanOrEqual(9)
  })

  it('places the signs and lamps where the page says, and the flags in play order', () => {
    expect(LEVEL_META.echoRooms[0]!.sign).toEqual({ col: 2, row: 17 })
    expect(LEVEL_META.echoRooms[1]!.sign).toEqual({ col: 33, row: 17 })
    expect(tileAt(map, 2, 17)).toBe('.')
    expect(tileAt(map, 33, 17)).toBe('.')
    // The page's lamp feet (5,17) and 1b's (5,17) of its sketch (= map 35,17); the rule's row is the
    // floor row 18, and the lamp's two cells stand above it (rows 16..17).
    expect(LEVEL_META.echoRooms[0]!.lamp).toEqual({ col: 5, row: 18 })
    expect(LEVEL_META.echoRooms[1]!.lamp).toEqual({ col: 35, row: 18 })
    for (const lamp of [C.lamp0, C.lamp1]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    // The checkpoint at col 31 ends room 0; the goal F is 1b's flag cell (sketch 52,20 = map 82,20).
    expect(findCheckpoints(map).map((c) => [c.x / TILE, c.y / TILE])).toEqual([[C.checkpoint0.col, C.checkpoint0.row]])
    expect(tileAt(map, C.checkpoint0.col, C.checkpoint0.row)).toBe('C')
    expect(tileAt(map, C.goal.col, C.goal.row)).toBe('F')
  })

  it('holds the gate with the plate in the trench: one switch, one door, its nearest switch is the plate', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    expect(sim.switches.switches).toHaveLength(1)
    expect(sim.switches.doors).toHaveLength(1)
    const plate = sim.switches.switches[0]!
    expect(plate).toMatchObject({ x: C.plate.col * TILE, y: C.plate.row * TILE, w: 16, h: 16 })
    expect(switchOf(sim.switches, sim.switches.doors[0]!)).toBe(plate)
    // The door stands at the gate cell (23,17): 3 tiles tall, its bottom row 17.
    expect(sim.switches.doors[0]).toMatchObject({ x: C.gate.col * TILE, y: 15 * TILE, w: 16, h: 48 })
    // The grating is one-way, the trench under it is three rows high, the wall over the gate reaches row 0.
    for (let col = C.gratingFirst; col <= C.gratingLast; col++) expect(tileAt(map, col, 18)).toBe('=')
    for (let row = 19; row <= 21; row++) {
      for (let col = 8; col <= 25; col++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || ch === 's' || ch === 'u', `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(tileAt(map, C.plate.col, C.plate.row)).toBe('s')
    expect(tileAt(map, C.chaser1.col, C.chaser1.row)).toBe('u')
    for (let row = 0; row <= 14; row++) expect(tileAt(map, C.gate.col, row)).toBe('#')
    expect(tileAt(map, C.gate.col, C.gate.row)).toBe('D')
    // Nothing can hurt Pip from above: the trench floor row 22 is solid.
    for (let col = 0; col <= 41; col++) expect(tileAt(map, col, 22)).toBe('#')
  })

  it('spawns two Royal Chasers with their floors found at load: the trench and 1b’s lane', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const chasers = sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser')
    expect(chasers).toHaveLength(2)
    expect(chasers[0]).toMatchObject({
      x: C.chaser1.col * TILE,
      y: C.chaser1.row * TILE + TILE - 36,
      chaserFloorLeft: C.gratingFirst * TILE,
      chaserFloorRight: (C.gratingLast + 1) * TILE,
      chaserRoom: 0,
    })
    expect(chasers[1]).toMatchObject({
      x: C.chaser2.col * TILE,
      y: C.chaser2.row * TILE + TILE - 36,
      chaserFloorLeft: C.laneFirst * TILE,
      chaserFloorRight: (C.laneLast + 1) * TILE,
      chaserRoom: 1,
    })
  })

  it('joins 1b as § 3 says: bank floor row 18, 14-tile deadly pit, post, lane floor row 22, exit step row 21', () => {
    // Bank cols 31..41, floor row 18.
    for (let col = C.bankFirst; col <= C.bankLast; col++) {
      expect(tileAt(map, col, 18)).toBe('#')
      const ch = tileAt(map, col, 17)
      expect(ch === '.' || (col === C.checkpoint0.col && ch === 'C'), `${col},17 is ${ch}`).toBe(true)
    }
    // Pit cols 42..55 (14 tiles), empty all the way down.
    for (let col = C.pitFirst; col <= C.pitLast; col++) {
      for (let row = 0; row < 25; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('.')
    }
    expect(C.pitLast - C.pitFirst + 1).toBe(14)
    // Post col 56: solid from row 19 down.
    for (let row = 19; row < 25; row++) expect(tileAt(map, C.post, row)).toBe('#')
    // Lane cols 57..66: free rows 19..21, floor row 22.
    for (let col = C.laneFirst; col <= C.laneLast; col++) {
      for (let row = 19; row <= 21; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.chaser2.col && row === C.chaser2.row && ch === 'u'), `${col},${row} is ${ch}`).toBe(true)
      }
      expect(tileAt(map, col, 22)).toBe('#')
    }
    // Exit step col 67: floor row 21, corridor rows 19..20, wall rows 0..18.
    const goalCol: number = C.goal.col
    for (let col = C.exitStep; col <= C.wallLast; col++) {
      expect(tileAt(map, col, 21)).toBe('#')
      const c20 = tileAt(map, col, 20)
      expect(c20 === '.' || (col === goalCol && c20 === 'F'), `${col},20 is ${c20}`).toBe(true)
      expect(tileAt(map, col, 19)).toBe('.')
      for (let row = 0; row <= 18; row++) expect(tileAt(map, col, row)).toBe('#')
    }
    // The won boxes are inside the map.
    expect(LEVEL_META.echoRooms[0]!.won[0]).toEqual({ col: 24, row: 0, cols: 7, rows: 25 })
    expect(LEVEL_META.echoRooms[1]!.won[0]).toEqual({ col: 67, row: 0, cols: 18, rows: 25 })
  })
})
