// Test room "MINUTE HAND" (level 5-2's plain room, all seven rooms: step 1, step 1b, step 2, step 2b,
// step 3 and step 4's two rooms, the ride and the throw): its shape, its seven rooms, their signs,
// lamps and won places, its switches and gate, the Royal Chasers' start, floors and rooms, step 2's
// containers, tunnel, beetle and hanging plate, step 2b's lift and the Chaser it carries, step 3's
// pit, gull and far wall, and step 4's shoulder, pit, post, lane, island, its two lamps (one per room)
// and exit. Columns are the map's own (page columns plus G). The scripted clear and the step proofs
// live in `test-5-2.slow.test.ts`.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { Camera, lookRight, VIEW_H } from '../../render/camera.ts'
import { findCheckpoints, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim } from '../../game/sim.ts'
import { switchOf } from '../../game/switches.ts'
import { CARGO, LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { flagRules } from '../level-rules.ts'

const map = parseLevel(LEVEL_ROWS)
/** The columns step 2's gate chamber adds: from the stair on, every column of the page's sketches lies this much further right. */
const G = 11

describe('test room test-5-2 "MINUTE HAND"', () => {
  it('shows the far side of every pit to Pip standing at its edge', () => {
    // [the pit's first column, the floor row he stands on, the column that must be in the picture]. Room 6's island
    // lies 25 tiles from the edge, more than one picture; from there he sees the post and the lane before it.
    const edges = [
      [C.pit1First, 18, C.post1 + 3],
      [C.pit3First, 21, C.wall3First + 2],
      [C.pit4First, 15, C.post4],
    ] as const
    for (const [pit, floorRow, far] of edges) {
      const x = pit * TILE - 20
      const cam = new Camera()
      cam.setViewWidth(398)
      for (let f = 0; f < 90; f++) cam.update(x, floorRow * TILE - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, lookRight(LEVEL_META.looks, x))
      expect(cam.x + 398, `pit at col ${pit}`).toBeGreaterThanOrEqual((far + 1) * TILE)
      expect(x - cam.x, `Pip at col ${pit}`).toBeGreaterThanOrEqual(32)
      // The landing place's top lies in the picture as well.
      let top = 0
      while (!isSolid(tileAt(map, far, top))) top++
      expect(top * TILE, `landing row ${top} at col ${far}`).toBeGreaterThan(cam.y)
      expect(top * TILE).toBeLessThan(cam.y + VIEW_H)
    }
  })

  it('loads as a test room with seven rooms of one Echo, each with its sign, lamp and won place, and only the throw keeps the Chaser of the room before', () => {
    const room = findTestRoom('test-5-2')
    expect(room).toBeDefined()
    expect(room?.name).toBe('MINUTE HAND')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-5-2')).toEqual({
      momentumEcho: true,
      echoByRunKey: true,
      gullGuards: true,
      cargo: CARGO,
      plates: LEVEL_META.plates,
      echoRooms: LEVEL_META.echoRooms,
    })
    expect(LEVEL_META.echoRooms).toHaveLength(7)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.lamp).toBeDefined()
      expect(r.echoes).toBe(1)
      expect(r.won.length).toBeGreaterThan(0)
    }
    expect(LEVEL_META.echoRooms.map((r) => 'keepsChaser' in r)).toEqual([false, false, false, false, false, false, true])
  })

  it('is a 279 x 31 map with closed edges, one spawn, one goal, six checkpoints, three coins, one beetle, one gull and four Chasers', () => {
    expect(LEVEL_ROWS).toHaveLength(31)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(279)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(5)
    expect(count('c')).toBe(3)
    expect(count('u')).toBe(4)
    expect(count('y')).toBe(1)
    expect(count('k')).toBe(1)
    expect(count('s')).toBe(1)
    expect(count('D')).toBe(2)
    expect(count('i')).toBe(1)
    expect(count('f')).toBe(1)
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
    // 2b's sign is its sketch (2,13) = (129,16), on the deck, plus G: (140,16). Step 3's old sign
    // (74,17) sat before 2b's start flag once 2b was inserted, so it moves to two tiles before 2b's
    // exit flag (177,16): (175,16), on the exit ledge.
    expect(LEVEL_META.echoRooms[3]!.sign).toEqual({ col: G + 129, row: 16 })
    expect(LEVEL_META.echoRooms[4]!.sign).toEqual({ col: G + 164, row: 16 })
    // Step 4's old sign (107,11) shifts +91 and +3 rows, plus G: (209,14), two tiles before the flag at (211,14).
    expect(LEVEL_META.echoRooms[5]!.sign).toEqual({ col: G + 198, row: 14 })
    for (const s of [C.sign0, C.sign1, C.sign2, C.sign2b, C.sign3, C.sign4]) expect(tileAt(map, s.col, s.row)).toBe('.')
    // The page's lamp feet (5,17), 1b's (5,17) of its sketch (= map 35,17) and step 2's (34,17) of the
    // old map (= map 86,21); the rule's row is the floor row, and the lamp's two cells stand above it.
    expect(LEVEL_META.echoRooms[0]!.lamp).toEqual({ col: 5, row: 18 })
    expect(LEVEL_META.echoRooms[1]!.lamp).toEqual({ col: 35, row: 18 })
    expect(LEVEL_META.echoRooms[2]!.lamp).toEqual({ col: 86, row: 21 })
    // 2b's lamp is its sketch (24,19) = (151,23), in the lane between the shaft and the ledge, plus G:
    // (162,23). Step 3's old lamp (80,17) shifts +91 and +3 rows, plus G: (182,21).
    expect(LEVEL_META.echoRooms[3]!.lamp).toEqual({ col: G + 151, row: 23 })
    expect(LEVEL_META.echoRooms[4]!.lamp).toEqual({ col: G + 171, row: 21 })
    // Step 4's two lamps, one per room: old (112,11) and (153,11) shift +91 and +3 rows, plus G:
    // (214,15) on the shoulder and (255,15) on the island.
    expect(LEVEL_META.echoRooms[5]!.lamp).toEqual({ col: G + 203, row: 15 })
    expect(LEVEL_META.echoRooms[6]!.lamp).toEqual({ col: G + 244, row: 15 })
    for (const lamp of [C.lamp0, C.lamp1, C.lamp2, C.lamp2b, C.lamp3, C.lamp4a, C.lamp4b]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    // The checkpoints: col 31 ends room 0, (82,20) ends 1b, (139,16) ends step 2, (177,16) ends 2b,
    // (211,14) ends step 3, (257,14) ends the ride; the goal F ends the throw.
    expect(findCheckpoints(map).map((c) => [c.x / TILE, c.y / TILE])).toEqual([
      [C.checkpoint0.col, C.checkpoint0.row],
      [C.checkpoint1b.col, C.checkpoint1b.row],
      [C.checkpoint2b.col, C.checkpoint2b.row],
      [C.checkpoint2bEnd.col, C.checkpoint2bEnd.row],
      [C.checkpoint3.col, C.checkpoint3.row],
      [C.checkpoint4.col, C.checkpoint4.row],
    ])
    // The island's flag counts only from the island up: whoever runs under it in the lane has not won the ride.
    expect(tileAt(map, C.checkpoint4.col, C.checkpoint4.row)).toBe('f')
    expect(tileAt(map, C.checkpoint0.col, C.checkpoint0.row)).toBe('C')
    expect(tileAt(map, C.checkpoint1b.col, C.checkpoint1b.row)).toBe('C')
    expect(tileAt(map, C.checkpoint2b.col, C.checkpoint2b.row)).toBe('C')
    expect(tileAt(map, C.checkpoint2bEnd.col, C.checkpoint2bEnd.row)).toBe('C')
    expect(tileAt(map, C.checkpoint3.col, C.checkpoint3.row)).toBe('C')
    expect(tileAt(map, C.goal4.col, C.goal4.row)).toBe('F')
  })

  it('holds the gate with the plate in the trench: its nearest switch is the plate, and step 2’s gate has its own', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    expect(sim.switches.switches).toHaveLength(2)
    expect(sim.switches.doors).toHaveLength(2)
    const hung = sim.switches.switches[1]!
    expect(hung).toMatchObject({ x: C.plate2.col * TILE, y: C.plate2.row * TILE, w: 64, h: 16, plate: true, hangs: true })
    expect(switchOf(sim.switches, sim.switches.doors[1]!)).toBe(hung)
    expect(sim.switches.doors[1]).toMatchObject({ x: C.gate2.col * TILE, y: 18 * TILE, w: 16, h: 48 })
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

  it('spawns four Royal Chasers with their floors found at load: the trench, 1b’s lane, 2b’s lane and step 4’s lane', () => {
    const sim = createSim(map, undefined, flagRules(LEVEL_META as never))
    const chasers = sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser').sort((a, b) => a.x - b.x)
    expect(chasers).toHaveLength(4)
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
    // 2b's Chaser: his floor is the lane cols 142..167, the lift at its home counted as floor.
    expect(chasers[2]).toMatchObject({
      x: C.chaser2b.col * TILE,
      y: C.chaser2b.row * TILE + TILE - 36,
      chaserFloorLeft: C.lane2bFirst * TILE,
      chaserFloorRight: (C.lane2bLast + 1) * TILE,
      chaserRoom: 3,
    })
    // Step 4's Chaser: the lane cols 244..258, up to the one-tile step of the exit at col 259.
    expect(chasers[3]).toMatchObject({
      x: C.chaser4.col * TILE,
      y: C.chaser4.row * TILE + TILE - 36,
      chaserFloorLeft: C.lane4First * TILE,
      chaserFloorRight: (C.lane4Last + 1) * TILE,
      chaserRoom: 5,
      chaserLastRoom: 6,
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
    for (let col = C.dock2First; col <= C.dockLast; col++) expect(tileAt(map, col, 21), `${col}`).toBe('#')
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
    // The gate chamber: floor row 21 all along; the niche with its ceiling at row 15, the corridor under row 18,
    // the gate three tiles tall under a wall to row 0, one tile of open floor behind it.
    for (let col: number = C.chamberFirst; col < C.stairFirst; col++) {
      expect(tileAt(map, col, 21), `${col},21`).toBe('#')
      const ceiling = col <= C.nicheLast ? 15 : col < C.gate2.col ? 18 : col === C.gate2.col ? 17 : -1
      for (let row = 0; row <= ceiling; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = ceiling + 1; row <= 20; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe(col === C.gate2.col && row === 20 ? 'D' : '.')
    }
    // The stair of four tiles up to 2b's deck, tops rows 20, 19, 18, 17.
    for (let i = 0; i < 4; i++) {
      for (let row = 20 - i; row < 31; row++) expect(tileAt(map, C.stairFirst + i, row), `${C.stairFirst + i},${row}`).toBe('#')
      expect(tileAt(map, C.stairFirst + i, 19 - i)).toBe('.')
    }
    expect(tileAt(map, C.checkpoint2b.col, C.checkpoint2b.row)).toBe('C')
    expect(tileAt(map, C.board.col, C.board.row)).toBe('i')
    // Two containers, 4 wide and 2 tall, level with the dock: cols 93 and 111, row 21.
    expect(CARGO.length).toBeGreaterThanOrEqual(2)
    expect(CARGO[0]).toMatchObject({ look: 'container', col: 93, row: 21, cols: 4, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 30 } })
    expect(CARGO[1]).toMatchObject({ look: 'container', col: 111, row: 21, cols: 4, rows: 2, path: { axis: 'x', tiles: -6, speed: 1, holdF: 30 } })
    // Won behind the gate, up to the deck.
    expect(LEVEL_META.echoRooms[2]!.won[0]).toEqual({ col: 134, row: 0, cols: 5, rows: 31 })
  })

  it('joins step 3 as § 3 says: dock row 21, 16-tile deadly pit with the gull over it, far wall top row 15', () => {
    // Dock cols 180..189, floor row 21.
    for (let col = C.exitLedgeLast + 1; col < C.pit3First; col++) {
      expect(tileAt(map, col, 21), `${col}`).toBe('#')
      expect(tileAt(map, col, 20), `${col},20`).toBe('.')
    }
    // Pit cols 190..205 (16 tiles), empty below the gull at (204,11).
    for (let col: number = C.pit3First; col <= C.pit3Last; col++) {
      for (let row = 0; row < 31; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.gull3.col && row === C.gull3.row && ch === 'k'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(C.pit3Last - C.pit3First + 1).toBe(16)
    expect(tileAt(map, C.gull3.col, C.gull3.row)).toBe('k')
    // Far wall cols 206..214: top row 15 (6 tiles up from the dock), solid below to the bottom, open above.
    for (let col: number = C.wall3First; col <= C.wall3Last; col++) {
      expect(tileAt(map, col, C.wall3Top), `${col}`).toBe('#')
      for (let row = C.wall3Top; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = 0; row < C.wall3Top; row++) {
        const above = tileAt(map, col, row)
        expect(above === '.' || (col === C.checkpoint3.col && row === C.checkpoint3.row && above === 'C'), `${col},${row} is ${above}`).toBe(true)
      }
    }
    expect(tileAt(map, C.wall3First, 21 - 6)).toBe('#')
    expect(tileAt(map, C.checkpoint3.col, C.checkpoint3.row)).toBe('C')
    expect(LEVEL_META.echoRooms[4]!.won[0]).toEqual({ col: G + 195, row: 0, cols: 5, rows: 31 })
  })

  it('joins step 2b as § 3 says: deck row 17 with its hole, stair, wall, lane row 23 with the lift, exit ledge row 17', () => {
    // Deck cols 138..161, top row 17, with the hole at cols 143..144 through rows 17..18.
    for (let col: number = C.deckFirst; col <= C.deckLast; col++) {
      for (let row = 17; row <= 18; row++) {
        const inHole = col >= C.holeFirst && col <= C.holeLast
        // Over the shaft the deck is one row thin: five free rows there, four everywhere else.
        const high = row === 18 && col >= C.highFirst && col <= C.highLast
        expect(tileAt(map, col, row), `${col},${row}`).toBe(inHole || high ? '.' : '#')
      }
    }
    for (let col: number = C.holeFirst; col <= C.holeLast; col++) {
      for (let row = 19; row <= 22; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('.')
    }
    // The wall at col 161 reaches row 0; the lane passes under it (rows 19..22 free).
    for (let row = 0; row <= 18; row++) expect(tileAt(map, C.wall2b, row), `${C.wall2b},${row}`).toBe('#')
    for (let row = 19; row <= 22; row++) expect(tileAt(map, C.wall2b, row), `${C.wall2b},${row}`).toBe('.')
    // Lane cols 142..167, floor row 23, with the open shaft cols 154..155 (rows 24..28 open, row 29 solid).
    for (let col: number = C.lane2bFirst; col <= C.lane2bLast; col++) {
      for (let row = 19; row <= 22; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.chaser2b.col && row === C.chaser2b.row && ch === 'u'), `${col},${row} is ${ch}`).toBe(true)
      }
      const shaft = col >= C.shaftFirst && col <= C.shaftLast
      expect(tileAt(map, col, 23), `${col},23`).toBe(shaft ? '.' : '#')
    }
    for (let col: number = C.shaftFirst; col <= C.shaftLast; col++) {
      for (let row = 24; row <= 28; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('.')
      expect(tileAt(map, col, 29)).toBe('#')
    }
    // The lift: a chaser-called pallet 2 wide at cols 154..155, row 23, sinking 6 tiles at 4 px/f.
    expect(CARGO).toHaveLength(3)
    expect(CARGO[2]).toMatchObject({
      look: 'pallet',
      col: G + 143,
      row: 23,
      cols: 2,
      rows: 1,
      path: { axis: 'y', tiles: 6, speed: 4, holdF: 0 },
      calls: { by: 'chaser', standF: 14 },
    })
    // Exit ledge cols 168..179, top row 17, solid below; flags at (139,16) and (177,16); won cols 168..179 rows 3..16.
    for (let col: number = C.exitLedgeFirst; col <= C.exitLedgeLast; col++) {
      for (let row = 17; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = 0; row <= 16; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.checkpoint2bEnd.col && row === C.checkpoint2bEnd.row && ch === 'C'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    expect(tileAt(map, C.checkpoint2b.col, C.checkpoint2b.row)).toBe('C')
    expect(tileAt(map, C.checkpoint2bEnd.col, C.checkpoint2bEnd.row)).toBe('C')
    expect(LEVEL_META.echoRooms[3]!.won[0]).toEqual({ col: G + 157, row: 3, cols: 12, rows: 14 })
  })

  it('joins step 4 as § 3 says: shoulder, 14-tile pit, post, lane, island, wall, two lamps and the goal', () => {
    // Shoulder cols 209..228, top row 15, solid to the bottom.
    for (let col: number = C.shoulderFirst; col <= C.shoulderLast; col++) {
      for (let row = 15; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = 0; row < 15; row++) {
        const ch = tileAt(map, col, row)
        expect(ch === '.' || (col === C.checkpoint3.col && row === C.checkpoint3.row && ch === 'C'), `${col},${row} is ${ch}`).toBe(true)
      }
    }
    // Pit cols 229..242 (14 tiles), empty all the way down.
    for (let col: number = C.pit4First; col <= C.pit4Last; col++) {
      for (let row = 0; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('.')
    }
    expect(C.pit4Last - C.pit4First + 1).toBe(14)
    // Post col 243: solid rows 16..30.
    for (let row = 16; row < 31; row++) expect(tileAt(map, C.post4, row), `${C.post4},${row}`).toBe('#')
    expect(tileAt(map, C.post4, 15)).toBe('.')
    // Lane cols 244..258: free rows 17..19, floor row 20; the island cols 252..258 solid rows 15..16.
    for (let col: number = C.lane4First; col <= C.lane4Last; col++) {
      for (let row = 17; row <= 19; row++) {
        const ch = tileAt(map, col, row)
        const allowed = ch === '.' || (col === C.chaser4.col && row === C.chaser4.row && ch === 'u') || (col === C.coin4.col && row === C.coin4.row && ch === 'c')
        expect(allowed, `${col},${row} is ${ch}`).toBe(true)
      }
      for (let row = 20; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      if (col >= C.islandFirst) for (let row = 15; row <= 16; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    }
    // Wall cols 259..278 solid rows 0..16; rows 17..18 open (col 278 solid); row 19 solid (exit floor); rows 20..30 solid.
    for (let col: number = C.wall4; col <= C.rightWall; col++) {
      for (let row = 0; row <= 16; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
      for (let row = 17; row <= 18; row++) {
        const ch = tileAt(map, col, row)
        const allowed = (col === C.rightWall && ch === '#') || (col === C.goal4.col && row === C.goal4.row && ch === 'F') || ch === '.'
        expect(allowed, `${col},${row} is ${ch}`).toBe(true)
      }
      for (let row = 19; row < 31; row++) expect(tileAt(map, col, row), `${col},${row}`).toBe('#')
    }
    expect(tileAt(map, C.goal4.col, C.goal4.row)).toBe('F')
    // The two lamps stand on the shoulder (col 214) and the island (col 255), floor row 15.
    for (const lamp of [C.lamp4a, C.lamp4b]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    expect(LEVEL_META.echoRooms[5]!.won[0]).toEqual({ col: G + 241, row: 0, cols: 7, rows: 16 })
    expect(LEVEL_META.echoRooms[6]!.won[0]).toEqual({ col: G + 248, row: 0, cols: 20, rows: 31 })
  })
})
