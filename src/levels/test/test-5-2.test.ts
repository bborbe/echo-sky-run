// Test room "MINUTE HAND" (level 5-2's plain room, the first four rooms: step 1, step 1b, step 2 and
// step 3): its shape, its four rooms, their signs, lamps and won places, its switches and gate, the
// Royal Chasers' start, floors and rooms, step 2's containers, tunnel and beetle, and step 3's pit,
// gull and far wall. The scripted clear and the step proofs live in `test-5-2.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { CARGO, LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { flagRules } from '../level-rules.ts'

const map = parseLevel(LEVEL_ROWS)

describe('test room test-5-2 "MINUTE HAND"', () => {
  it('loads as a test room with four rooms of one Echo each, a sign, a lamp and a won place', () => {
    const room = findTestRoom('test-5-2')
    expect(room).toBeDefined()
    expect(room?.name).toBe('MINUTE HAND')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-5-2')).toEqual({
      momentumEcho: true,
      echoByRunKey: true,
      gullGuards: true,
      cargo: CARGO,
      echoRooms: LEVEL_META.echoRooms,
    })
    expect(LEVEL_META.echoRooms).toHaveLength(4)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.echoes).toBe(1)
      expect(r.won.length).toBeGreaterThan(0)
      expect(r.lamp).toBeDefined()
    }
  })

  it('is a 166 x 31 map with closed edges, one spawn, one goal, three checkpoints, two coins, one beetle, one gull and two Chasers', () => {
    expect(LEVEL_ROWS).toHaveLength(31)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(166)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(3)
    expect(count('c')).toBe(2)
    expect(count('u')).toBe(2)
    expect(count('y')).toBe(1)
    expect(count('k')).toBe(1)
    expect(count('s')).toBe(1)
    expect(count('D')).toBe(1)
    expect(count('i')).toBe(1)
    expect(count('f')).toBe(0)
  })

  it('keeps at least nine free rows above every standing place: step 3’s far wall top is row 15', () => {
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
    expect(highest).toBe(15)
    expect(highest).toBeGreaterThanOrEqual(9)
  })

  it('places the signs and lamps where the page says, and the flags in play order', () => {
    expect(LEVEL_META.echoRooms[0]!.sign).toEqual({ col: 2, row: 17 })
    expect(LEVEL_META.echoRooms[1]!.sign).toEqual({ col: 33, row: 17 })
    // Step 2's old sign (29,17) would sit before 1b's flag; the rule is two tiles before the flag that
    // begins the room: the 1b flag at (82,20), so the sign stands at (80,20).
    expect(LEVEL_META.echoRooms[2]!.sign).toEqual({ col: 80, row: 20 })
    // Step 3's old sign (74,17) shifts +52 to (126,20), two tiles before the flag at (128,20).
    expect(LEVEL_META.echoRooms[3]!.sign).toEqual({ col: 126, row: 20 })
    for (const s of [C.sign0, C.sign1, C.sign2, C.sign3]) expect(tileAt(map, s.col, s.row)).toBe('.')
    // The page's lamp feet (5,17), 1b's (5,17) of its sketch (= map 35,17) and step 2's (34,17) of the
    // old map (= map 86,21); the rule's row is the floor row, and the lamp's two cells stand above it.
    expect(LEVEL_META.echoRooms[0]!.lamp).toEqual({ col: 5, row: 18 })
    expect(LEVEL_META.echoRooms[1]!.lamp).toEqual({ col: 35, row: 18 })
    expect(LEVEL_META.echoRooms[2]!.lamp).toEqual({ col: 86, row: 21 })
    // Step 3's old lamp (80,17) shifts +52 and +3 rows: (132,21).
    expect(LEVEL_META.echoRooms[3]!.lamp).toEqual({ col: 132, row: 21 })
    for (const lamp of [C.lamp0, C.lamp1, C.lamp2, C.lamp3]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    // The checkpoint at col 31 ends room 0, (82,20) ends 1b, (128,20) ends step 2; the goal F ends step 3.
    expect(findCheckpoints(map).map((c) => [c.x / TILE, c.y / TILE])).toEqual([
      [C.checkpoint0.col, C.checkpoint0.row],
      [C.checkpoint1b.col, C.checkpoint1b.row],
      [C.checkpoint2.col, C.checkpoint2.row],
    ])
    expect(tileAt(map, C.checkpoint0.col, C.checkpoint0.row)).toBe('C')
    expect(tileAt(map, C.checkpoint1b.col, C.checkpoint1b.row)).toBe('C')
    expect(tileAt(map, C.checkpoint2.col, C.checkpoint2.row)).toBe('C')
    expect(tileAt(map, C.goal3.col, C.goal3.row)).toBe('F')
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
    for (let col = C.pit1First; col <= C.pit1Last; col++) {
      for (let row = 0; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('.')
    }
    expect(C.pit1Last - C.pit1First + 1).toBe(14)
    // Post col 56: solid from row 19 down.
    for (let row = 19; row < 31; row++) expect(tileAt(map, C.post1, row)).toBe('#')
    // Lane cols 57..66: free rows 19..21, floor row 22.
    for (let col = C.laneFirst; col <= C.laneLast; col++) {
      for (let row = 19; row <= 21; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.chaser2.col && row === C.chaser2.row && ch === 'u'), `${col},${row} is ${ch}`).toBe(true)
      }
      expect(tileAt(map, col, 22)).toBe('#')
    }
    // Exit step col 67: floor row 21, corridor rows 19..20, wall rows 0..18.
    for (let col: number = C.exitStep; col <= C.wall1bLast; col++) {
      expect(tileAt(map, col, 21)).toBe('#')
      const c20 = tileAt(map, col, 20)
      expect(c20 === '.' || (col === C.checkpoint1b.col && c20 === 'C'), `${col},20 is ${c20}`).toBe(true)
      expect(tileAt(map, col, 19)).toBe('.')
      // The corridor's roof runs to row 0 up to col 83; col 84 is step 2's first dock column, open to
      // the sky above the corridor's end (two free tiles to jump over the lamp at col 86).
      for (let row = 0; row <= 18; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe(col === C.wall1bLast ? '.' : '#')
    }
    expect(LEVEL_META.echoRooms[0]!.won[0]).toEqual({ col: 24, row: 0, cols: 7, rows: 31 })
    expect(LEVEL_META.echoRooms[1]!.won[0]).toEqual({ col: 67, row: 0, cols: 18, rows: 31 })
  })

  it('joins step 2 as § 3 says: dock row 21, 26-tile pit, two containers, tunnel floor row 20 with its beetle', () => {
    // Dock cols 85..90 and 117..129, floor row 21.
    for (let col = C.dockFirst; col <= C.dockLast; col++) expect(tileAt(map, col, 21), `${col}`).toBe('#')
    for (let col = C.dock2First; col < C.pit3First; col++) expect(tileAt(map, col, 21), `${col}`).toBe('#')
    // Pit cols 91..116 (26 tiles), empty all the way down.
    for (let col: number = C.pit2First; col <= C.pit2Last; col++) {
      for (let row = 0; row < 31; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === 103 && row === 16 && ch === 'c'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(C.pit2Last - C.pit2First + 1).toBe(26)
    // Tunnel: raised floor row 20 on cols 120..123, free rows 17..19, solid above to row 0.
    for (let col: number = C.tunnelFirst; col <= C.tunnelLast; col++) {
      expect(tileAt(map, col, 20)).toBe('#')
      for (let row = 17; row <= 19; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.beetle2.col && row === C.beetle2.row && ch === 'y'), `${col},${row} is ${ch}`).toBe(true)
      }
      for (let row = 0; row <= 16; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    }
    expect(tileAt(map, C.beetle2.col, C.beetle2.row)).toBe('y')
    // The quiet stretch after the tunnel: cols 124..127 on the dock floor row 21 (the stair of four
    // tiles up to step 2b comes with that room's join).
    for (let col = C.won2First; col <= C.won2Last; col++) {
      expect(tileAt(map, col, 21)).toBe('#')
      expect(tileAt(map, col, 20)).toBe('.')
    }
    expect(tileAt(map, C.checkpoint2.col, C.checkpoint2.row)).toBe('C')
    expect(tileAt(map, C.board.col, C.board.row)).toBe('i')
    // Two containers, 4 wide and 2 tall, level with the dock: cols 93 and 111, row 21.
    expect(CARGO).toHaveLength(2)
    expect(CARGO[0]).toMatchObject({ look: 'container', col: 93, row: 21, cols: 4, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 30 } })
    expect(CARGO[1]).toMatchObject({ look: 'container', col: 111, row: 21, cols: 4, rows: 2, path: { axis: 'x', tiles: -6, speed: 1, holdF: 30 } })
    // The won box of step 2 is the quiet stretch past the tunnel (cols 124..127).
    expect(LEVEL_META.echoRooms[2]!.won[0]).toEqual({ col: 124, row: 0, cols: 4, rows: 31 })
  })

  it('joins step 3 as § 3 says: dock row 21, 16-tile deadly pit with the gull over it, far wall top row 15', () => {
    // Dock cols 128..139, floor row 21.
    for (let col = C.checkpoint2.col; col < C.pit3First; col++) {
      expect(tileAt(map, col, 21), `${col}`).toBe('#')
      const above = tileAt(map, col, 20)
      expect(above === '.' || (col === C.checkpoint2.col && above === 'C'), `${col},20 is ${above}`).toBe(true)
    }
    // Pit cols 140..155 (16 tiles), empty below the gull at (154,11).
    for (let col: number = C.pit3First; col <= C.pit3Last; col++) {
      for (let row = 0; row < 31; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.gull3.col && row === C.gull3.row && ch === 'k'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(C.pit3Last - C.pit3First + 1).toBe(16)
    expect(tileAt(map, C.gull3.col, C.gull3.row)).toBe('k')
    // Far wall cols 156..164: top row 15 (6 tiles up from the dock), solid below to the bottom, open above.
    for (let col: number = C.wall3First; col <= C.wall3Last; col++) {
      expect(tileAt(map, col, C.wall3Top), `${col}`).toBe('#')
      for (let row = C.wall3Top; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = 0; row < C.wall3Top; row++) {
        const above = tileAt(map, col, row)
        expect(above === '.' || (col === C.goal3.col && row === C.goal3.row && above === 'F'), `${col},${row} is ${above}`).toBe(true)
      }
    }
    expect(tileAt(map, C.wall3First, 21 - 6)).toBe('#')
    expect(tileAt(map, C.goal3.col, C.goal3.row)).toBe('F')
    expect(LEVEL_META.echoRooms[3]!.won[0]).toEqual({ col: 156, row: 0, cols: 5, rows: 31 })
  })
})
