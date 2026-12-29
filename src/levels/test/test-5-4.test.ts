// Test room "THE ELEVENTH HOUR" (level 5-4's plain room, its five steps joined as the 5-4 page says,
// with 3b inserted after col 103): its shape, its seven echo rooms (3b is two: the stair and the deck),
// the signs, lamps and won places, the per-room Echo rules, the pendulum, the Royal Chasers, the
// slime, the eel and the windmill, the doors and switches, and the looks that keep every landing in
// the picture at view widths 398 and 358 px.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, findPendulumSpawns, findTiles, isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { flagRules } from '../level-rules.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findTestRoom } from '../test-rooms.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'
import { toDeck3b, toRoom1, toRoom2, toRoom3, toRoom5, toRoom6 } from './test-5-4-player.ts'

const map = parseLevel(LEVEL_ROWS)
const meta = LEVEL_META as never
const rules = flagRules(meta)

describe('test room test-5-4 "THE ELEVENTH HOUR"', () => {
  it('loads as a test room with seven echo rooms, each with its sign, lamp and won place, and the per-room Echo rules', () => {
    const room = findTestRoom('test-5-4')
    expect(room).toBeDefined()
    expect(room?.name).toBe('THE ELEVENTH HOUR')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    const rules = simRulesFor('test-5-4')
    expect(rules.echoRooms).toHaveLength(7)
    expect(rules.updrafts).toBeUndefined()
    expect(rules.wells).toBeUndefined()
    expect(LEVEL_META.echoRooms.map((r) => r.echoes)).toEqual([1, 1, 1, null, 2, 1, 1])
    // Each picture says what solves its room: step 1's wide sign shows the stomp with the Jump key held and
    // the still Echo with the Echo key and the arrow to the far bank (stompStep), step 2's wide sign shows
    // Pip running in the jump tapping the Echo key and the ghost leading the king away past the net while
    // Pip climbs the net (leads), step 3's three-scene board shows the slime's two leaps into the ring and
    // onto the gear plate (leapStep), then the way up the stair (rises — no ghost solves it), warping back
    // to the ghost left at the exit, drifting, and the crown's still Echo step.
    expect(LEVEL_META.echoRooms.map((r) => r.picture)).toEqual(['stompStep', 'leads', 'leapStep', 'rises', 'warps', 'drifts', 'stands'])
    // The plain pictures of steps 3 and 4: the slime's ring at cols 76..79, its mark on the plate, and
    // the wires from the plate and the switch to their gates.
    expect(LEVEL_META.roomPictures).toEqual([
      { kind: 'slime-ring', col: 76, cols: 4, row: 28 },
      { kind: 'slime-mark', col: 84, row: 27 },
      { kind: 'wire', plate: { col: 84, row: 27 }, gate: { col: 94, row: 27 } },
      { kind: 'wire', plate: { col: 160, row: 23 }, gate: { col: 163, row: 20 } },
    ])
    // Step 2's jump picture: the worn strip on the chamber floor at cols 47..53 and its clear arrow
    // pointing right (the ghost's travel direction), in room 1.
    expect(LEVEL_META.jumpStrips).toEqual([
      { firstCol: 47, lastCol: 53, floorRow: 36, dir: 'right', room: 1 },
    ])
    for (let col = 47; col <= 53; col++) expect(tileAt(map, col, 36)).toBe('#')
    // The ghost's behaviour per room: moving with the run key in step 2, the warp in step 3 and 3b.
    expect(LEVEL_META.echoRooms.map((r) => ('momentumEcho' in r ? r.momentumEcho : false))).toEqual([false, true, false, false, false, false, false])
    expect(LEVEL_META.echoRooms.map((r) => ('echoByRunKey' in r ? r.echoByRunKey : false))).toEqual([false, true, false, false, false, false, false])
    // Step 2's moving ghost is slightly slower than a sprint: 2.25 px/f (three quarters of SPRINT_MAX).
    expect(LEVEL_META.echoRooms.map((r) => ('echoRunSpeed' in r ? r.echoRunSpeed : undefined))).toEqual([
      undefined,
      2.25,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    // Only step 2 shows the miss mark (where the ghost was at the catch or where it faded).
    expect(LEVEL_META.echoRooms.map((r) => ('missMark' in r ? r.missMark : false))).toEqual([false, true, false, false, false, false, false])
    expect(LEVEL_META.echoRooms.map((r) => ('warp' in r ? r.warp : false))).toEqual([false, false, true, true, true, false, false])
    // Only step 5 (the pendulum room, after the rooms that warp) tells a held Echo key that no warp is here.
    expect(LEVEL_META.echoRooms.map((r) => ('warpOffCue' in r ? r.warpOffCue : false))).toEqual([false, false, false, false, false, false, true])
    // Enemies return in the rooms of the beetles and the slime (steps 1, 3 and 3b).
    expect(LEVEL_META.echoRooms.map((r) => ('enemiesReturn' in r ? r.enemiesReturn : false))).toEqual([true, false, true, false, true, false, false])
    expect(LEVEL_META.echoRooms[4]!.lamps).toEqual([C.lamp3bBack, C.lamp3bFront])
    for (const r of LEVEL_META.echoRooms) {
      expect(r.won.length).toBeGreaterThan(0)
      expect(r.sign).toBeDefined()
    }
  })

  it('is a 199 x 52 map with closed edges, one spawn, one goal, six checkpoints, three coins, two Chasers, two beetles, the slime, the eel, the windmill and one pendulum', () => {
    expect(LEVEL_ROWS).toHaveLength(52)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(199)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(5)
    expect(count('f')).toBe(1)
    expect(count('c')).toBe(3)
    expect(count('u')).toBe(2)
    expect(count('y')).toBe(2)
    expect(count('M')).toBe(1)
    expect(count('Z')).toBe(1)
    expect(count('m')).toBe(1)
    expect(count('o')).toBe(1)
    expect(count('R')).toBe(16)
    expect(count('s')).toBe(2)
    expect(count('D')).toBe(2)
    expect(findPendulumSpawns(map)).toEqual([{ col: 188, row: 5, x: 3016, y: 88 }])
  })

  it('places the flags in play order and the signs, lamps and won places where the page says', () => {
    expect(findCheckpoints(map).map((c) => [c.x / TILE, c.y / TILE])).toEqual([
      [44, 35],
      [67, 27],
      [103, 20],
      [106, 17],
      [144, 23],
      [173, 16],
    ])
    // Step 2's flag on the deck is claimed on the deck or the net, never from the hall floor under it.
    expect(tileAt(map, 67, 27)).toBe('f')
    for (const lamp of [C.lamp0, C.lamp1, C.lamp2, C.lamp3bBack, C.lamp3bFront, C.lamp4, C.lamp5]) {
      expect(tileAt(map, lamp.col, lamp.row)).toBe('#')
      expect(tileAt(map, lamp.col, lamp.row - 1)).toBe('.')
      expect(tileAt(map, lamp.col, lamp.row - 2)).toBe('.')
    }
    expect(LEVEL_META.echoRooms[0]!.lamp).toEqual({ col: 5, row: 38 })
    expect(LEVEL_META.echoRooms[1]!.lamp).toEqual({ col: 49, row: 36 })
    expect(LEVEL_META.echoRooms[2]!.lamp).toEqual({ col: 82, row: 28 })
    expect('lamp' in LEVEL_META.echoRooms[3]!).toBe(false)
    expect(LEVEL_META.echoRooms[4]!.lamps).toEqual([
      { col: 105, row: 18 },
      { col: 107, row: 18 },
    ])
    expect(LEVEL_META.echoRooms[5]!.lamp).toEqual({ col: 147, row: 24 })
    expect(LEVEL_META.echoRooms[6]!.lamp).toEqual({ col: 177, row: 17 })
    // Step 1's won box on the far bank: cols 41..43, the first landing tiles behind the lip.
    expect(LEVEL_META.echoRooms[0]!.won[0]).toEqual({ col: 41, row: 0, cols: 3, rows: 52 })
    expect(LEVEL_META.echoRooms[1]!.won[0]).toEqual({ col: 63, row: 0, cols: 4, rows: 34 })
    expect(LEVEL_META.echoRooms[2]!.won[0]).toEqual({ col: 95, row: 0, cols: 8, rows: 52 })
    expect(LEVEL_META.echoRooms[4]!.won[0]).toEqual({ col: 140, row: 6, cols: 8, rows: 26 })
    expect(LEVEL_META.echoRooms[5]!.won[0]).toEqual({ col: 164, row: 0, cols: 9, rows: 52 })
    expect(LEVEL_META.echoRooms[6]!.won[0]).toEqual({ col: 187, row: 8, cols: 3, rows: 3 })
    // The midpoint flag is the one at col 103, grown from step 4 on.
    expect(map.cols * TILE).toBe(199 * TILE)
  })

  it('declares the windmill, the net, the slime, the eel, the two switches and their doors, and the crown plank', () => {
    const sim = createSim(map, undefined, flagRules(meta))
    expect(sim.props.props.filter((p) => p.kind === 'windmill').map((p) => [p.x / TILE, p.y / TILE])).toEqual([[15, 36]])
    expect(sim.switches.switches.map((s) => [s.x / TILE, s.y / TILE])).toEqual([
      [160, 23],
      [84, 27],
    ])
    expect(sim.switches.doors.map((d) => [d.x / TILE, d.y / TILE])).toEqual([
      [163, 18],
      [94, 25],
    ])
    expect(sim.timedDoors).toHaveLength(0)
    expect(findTiles(map, 'M').map((t) => [t.x / TILE, t.y / TILE])).toEqual([[72, 24]])
    expect(findTiles(map, 'Z').map((t) => [t.x / TILE, t.y / TILE])).toEqual([[156, 25]])
    expect(findTiles(map, 'u').map((t) => [t.x / TILE, t.y / TILE])).toEqual([
      [120, 23],
      [61, 36],
    ])
    // Step 2's landing: the chamber floor runs two tiles into the doorway (row 36, cols 59..60), so the
    // Chaser's floor left edge is col 61 (x 976), two tiles further right than the chamber's end.
    expect([tileAt(map, 59, 36), tileAt(map, 60, 36)]).toEqual(['#', '#'])
    expect([tileAt(map, 59, 35), tileAt(map, 60, 35), tileAt(map, 59, 34), tileAt(map, 60, 34)]).toEqual(['.', '.', '.', '.'])
    const chaser2 = sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && e.chaserRoom === 1)
    expect([chaser2?.chaserFloorLeft, chaser2?.chaserFloorRight]).toEqual([61 * TILE, 76 * TILE])
    // The crown plank is one-way, the gate walls stand over the gates, the walls over the gates run to the map's top.
    for (let col = 187; col <= 189; col++) expect(isOneWay(tileAt(map, col, 10))).toBe(true)
    for (let row = 0; row <= 17; row++) expect(isSolid(tileAt(map, 163, row))).toBe(true)
    for (let row = 0; row <= 24; row++) expect(isSolid(tileAt(map, 94, row))).toBe(true)
    // The stream flows right under the walk; the eel's water is cols 154..158.
    for (let col = 151; col <= 163; col++) expect(tileAt(map, col, 24)).toBe('}')
    expect(tileAt(map, 156, 25)).toBe('Z')
    // The lane floor row 24 runs under the boards, and the wall cols 129..139 hangs from the top.
    for (let col = 104; col <= 144; col++) expect(tileAt(map, col, 24)).toBe('#')
    for (let row = 0; row <= 18; row++) expect(isSolid(tileAt(map, 129, row))).toBe(true)
  })
})

describe('check K: random input finds no soft-lock, solid overlap or crash in any room', () => {
  it('fuzzes every one of the seven rooms from its real entry state: 42 runs, 2400 frames, held Echo input, warps tried, no finding', () => {
    // Each room's own entry state, reached through the level's route: its flags claimed, its room rule,
    // lamp, Echo supply and enemies as they stand there (a spot placed by hand inherits the last room's
    // rule and the wrong lamps, and the run never sees a warp: the hold input needs the room's real warp rule).
    const entries: (() => SimState)[] = [
      () => createSim(map, NO_ASSISTS, rules), // step 1, the spawn
      () => toRoom1(false), // step 2
      () => toRoom2(false), // step 3
      () => toRoom3(false), // the stair (small, before the midpoint flag)
      () => toDeck3b(true), // 3b's deck (grown)
      () => toRoom5(true), // step 4
      () => toRoom6(true), // step 5
    ]
    const seen = new WeakSet<SimState>()
    const rooms = new Set<number>()
    let warps = 0
    let lastSim: SimState | null = null
    let prevFired = false
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 42,
      frames: 2400,
      entries,
      holdEcho: true,
      rulesFor: () => flagRules(meta),
      watch: (s) => {
        if (s !== lastSim) {
          lastSim = s
          prevFired = false
        }
        if (!seen.has(s)) {
          seen.add(s)
          rooms.add(s.echoRoom)
        }
        // A warp fired this step: the latch goes up on the threshold frame and stays until the key is
        // let go, so the edge is one warp; a refused warp is not one.
        if (s.warpFired && !s.warpRefused && !prevFired) warps += 1
        prevFired = s.warpFired
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    expect([...rooms].sort((a, b) => a - b), 'every room was fuzzed from its own state').toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(warps, 'the held Echo input really tried a warp').toBeGreaterThan(0)
  })
})
