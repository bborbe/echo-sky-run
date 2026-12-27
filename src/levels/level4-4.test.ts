import { describe, expect, it } from 'vitest'
import { findForceZones } from '../game/forces.ts'
import { findSaws } from '../game/saw-blade.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SUPER_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { findLevel, tileGroups } from './catalogue.ts'
import { FLAG_COLS, LEVEL_4_4_ROWS, LEVEL_META } from './level4-4.level.ts'
import { runLevel44CoinRoute, runLevel44FastRoute, runLevel44Route } from './level4-4.route.ts'
import { relicsKey, timesKey } from './revisions.ts'
import { showsSignText } from './sign-text.ts'
import { simRulesFor } from './sim-rules.ts'
import { BLOCK_ROW, FLOOD, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, RIM, STEPS } from './test/test-4-4.level.ts'

const MAP = parseLevel(LEVEL_4_4_ROWS)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 4-4, Eye of the Storm', () => {
  it('is the accepted room: its map, its look and its music', () => {
    // The room's own tests, `test/test-4-4.test.ts` and its searches, hold for the level because all of that is the same.
    expect(LEVEL_4_4_ROWS).toBe(ROOM_ROWS)
    const { storm, ...roomKit } = ROOM_META.artKit
    const { storm: levelStorm, ...levelKit } = LEVEL_META.artKit
    expect(roomKit).toEqual(levelKit)
    // The one addition is the storm of the moment, over the flood.
    expect(storm).toBeUndefined()
    // The bolt ends on the roof tile at row 10 (the canopy row, 12, is air under it); the storm only
    // strikes while Pip is above the flood's surface row.
    expect(levelStorm).toEqual({ fromCol: FLOOD.from, toCol: FLOOD.end, row: 10, surfaceRow: RIM })
    expect([LEVEL_META.artKit.name, LEVEL_META.artKit.board, LEVEL_META.music]).toEqual(['tempest-works', undefined, 'world-4'])
    expect(simRulesFor('4-4')).toEqual({})
    expect(simRulesFor('4-4')).toEqual(simRulesFor('test-4-4'))
  })

  it('is in the catalogue under World 4, and on the level list behind 4-3', () => {
    const level = findLevel('4-4')!
    expect([level.name, level.set, level.role]).toEqual(['EYE OF THE STORM', 'WORLD 4', 'twist'])
    expect(tileGroups().find((group) => group.set === 'WORLD 4')?.items.map((item) => item.level)).toEqual(['4-1', '4-2', '4-3', '4-4', '4-B'])
    expect(level.rows).toEqual(LEVEL_4_4_ROWS)
    const count = (ch: string): number => LEVEL_4_4_ROWS.join('').split(ch).length - 1
    expect([...'SFicCprn?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['p', 0], ['r', 0], ['n', 0], ['?', 0]])
    expect(findSaws(MAP).map((saw) => [saw.side, saw.fault])).toEqual([['floor', null], ['right', null]])
  })

  it('shows the room’s line at its sign, and takes it down as the room does', () => {
    expect(showsSignText('4-4')).toBe(true)
    expect(LEVEL_META.hint).toBe(ROOM_META.hint)
    expect(LEVEL_META.hintGoneAtCol).toBe(ROOM_META.hintGoneAtCol)
    expect(LEVEL_META.hintGoneAtGhost).toEqual(ROOM_META.hintGoneAtGhost)
  })

  it('counts its times and coins from the first layout on: no older level had the id', () => {
    expect([timesKey('4-4'), relicsKey('4-4')]).toEqual(['4-4', '4-4'])
  })

  it('gives all three Relic Coins in one run', () => {
    const clear = runLevel44CoinRoute()
    expect([clear.won, clear.deaths, clear.coinsCollected]).toEqual([true, 0, 3])
  })

  it('is cleared without a coin, and small as far as the flag before the stream, which makes him Super', () => {
    const clear = runLevel44Route()
    expect([clear.won, clear.deaths, clear.coinsCollected]).toEqual([true, 0, 0])
    const sim = createSim(MAP, undefined, {})
    expect(sim.superCheckpoint?.x).toBe(83 * TILE)
  })

  it('takes the careful player over 40 s and the fast one over 35', () => {
    expect(runLevel44Route().frames / 60).toBeGreaterThan(40)
    expect(runLevel44FastRoute().frames / 60).toBeGreaterThan(35)
  })

  it('stands nothing where a flag flies', () => {
    for (const d of LEVEL_META.artKit.decor ?? []) {
      if (d.kind !== 'gauge' && d.kind !== 'lamp') continue
      for (const col of FLAG_COLS) expect(d.col > col && d.col < col + 2.5, `${d.kind} at ${d.col} beside the flag at ${col}`).toBe(false)
    }
  })
})

// A proof by the map, not a search. The flag stands on the far bank, past the flood: the last floor at its height
// before it is the rim, and between the two lie the water, the block and a pit seven rows deep. Nothing there lifts
// him or carries him but the current, a floating Pip cannot jump, and a jump from the rim or from the block does not
// reach the bank. So the goal cannot be reached without an Echo to stand on.
describe('4-4 cannot be finished without an Echo', () => {
  /** The last column of the rim's floor, and the first column of the far bank's top. */
  const rimEnd = ((): number => {
    let col = STEPS.rim + 1
    while (isSolid(tileAt(MAP, col + 1, RIM))) col += 1
    return col
  })()
  const bankStart = ((): number => {
    let col = FLOOD.far
    while (!isSolid(tileAt(MAP, col, RIM))) col += 1
    return col
  })()

  /** How far right and how high a jump takes him from where he stands: every start frame, both sizes, with and without the run key. */
  function reach(col: number, row: number): { far: number; rise: number } {
    let far = col
    let rise = 0
    for (let wait = 0; wait < 40; wait++) {
      for (const tall of [false, true]) {
        for (const run of [false, true]) {
          const sim = createSim(MAP, undefined, {})
          const p = sim.player
          if (tall) {
            sim.power = 'super'
            p.h = SUPER_H
          }
          p.x = col * TILE
          p.y = row * TILE - p.h
          if (run) p.meter = METER_MAX
          for (let f = 0; f < wait; f++) {
            p.vx = 0
            stepSim(sim, IDLE)
          }
          for (let t = 0; t < 80; t++) {
            stepSim(sim, { ...IDLE, right: true, sprint: run, jump: true, jumpPressed: t === 0 })
            if (sim.deaths > 0) break
            far = Math.max(far, (p.x + PLAYER_W) / TILE)
            rise = Math.max(rise, row - (p.y + p.h) / TILE)
            if (t > 3 && p.grounded) break
          }
        }
      }
    }
    return { far, rise }
  }

  it('has the rim’s floor end at column 115 and the far bank begin at column 131, past the water and a pit', () => {
    expect([rimEnd, bankStart]).toEqual([115, FLOOD.far])
    // The far bank is a solid wall from its top down to the floor of the pit, which lies seven rows below it.
    for (let row = RIM; row < MAP.rows; row++) expect(isSolid(tileAt(MAP, bankStart, row)), `row ${row}`).toBe(true)
    // Between the two, from the block's row down to the water: the block above the flood is the only solid tile.
    for (let col = rimEnd + 1; col < bankStart; col++) {
      for (let row = BLOCK_ROW; row <= RIM + 1; row++) {
        const solid = isSolid(tileAt(MAP, col, row))
        if (solid) expect(col === FLOOD.block && row === BLOCK_ROW, `solid at ${col},${row}`).toBe(true)
      }
    }
    // Below the flood's bed the pit is open down to its floor, seven rows under the far bank's top.
    for (let col = FLOOD.end; col < bankStart; col++) for (let row = RIM + 2; row < RIM + 7; row++) expect(isSolid(tileAt(MAP, col, row)), `${col},${row}`).toBe(false)
    for (let col = FLOOD.end; col < bankStart; col++) expect(isSolid(tileAt(MAP, col, RIM + 7)), `${col}`).toBe(true)
  })

  it('cannot be jumped: the rim jump lands in the pit, the block is roofed, and the pit floor is seven rows below the bank', () => {
    // From the rim's edge, the farthest a jump reaches is still short of the bank's top.
    expect(reach(rimEnd + 0.5, RIM).far).toBeLessThan(bankStart)
    // From the block the ceiling stops him at once, and from the pit's floor a jump rises a fraction of the seven rows.
    expect(reach(FLOOD.block + 0.1, BLOCK_ROW).far).toBeLessThan(bankStart)
    expect(reach(FLOOD.end + 0.5, RIM + 7).rise).toBeLessThan(RIM + 7 - RIM)
  })

  it('has nothing over the flood that lifts him or carries him but the water, the current and the eel', () => {
    const zones = findForceZones(MAP).filter((z) => z.x >= (rimEnd + 1) * TILE && z.x <= bankStart * TILE)
    expect(new Set(zones.map((z) => z.kind))).toEqual(new Set(['water', 'flowing-water', 'spark-eel']))
    const sim = createSim(MAP, undefined, {})
    expect(sim.enemies.enemies).toEqual([])
    expect(sim.props.props).toEqual([])
    expect(sim.cargo.cargo).toEqual([])
  })

  it('keeps a floating Pip from jumping, so the water itself is no way across', () => {
    const sim = createSim(MAP, undefined, {})
    const p = sim.player
    p.x = (FLOOD.from + 2) * TILE
    p.y = RIM * TILE - p.h
    for (let f = 0; f < 20; f++) stepSim(sim, IDLE)
    const before = p.y
    for (let f = 0; f < 30; f++) stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: f === 0 })
    // He never leaves the surface: a jump pressed in the water lifts him not at all (a jump on the ground rises 32 px).
    expect(p.grounded).toBe(false)
    expect(before - p.y).toBeLessThan(2)
  })

  it('is searched on the same map in the slow file: on foot it finds no way to the flag', () => {
    // The searches live in `test/test-4-4.slow.test.ts`; this pins the fast route's Echoes that make the way.
    expect(runLevel44FastRoute().echoesPlaced).toBe(5)
  })
})
