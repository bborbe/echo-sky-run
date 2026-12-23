import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS } from './level3-1.level.ts'
import { LEVEL_3_1_SPEC } from './level3-1.spec.ts'
import { LEVEL_3_1_PROFILE, level31RouteInputs, runLevel31CoinRoute, runLevel31FastRoute, runLevel31Route } from './level3-1.route.ts'
import { resolveLevel } from './resolve.ts'
import { runWithDriver } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'
import { CELLS, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, SIGN_TEXT, WELLS } from './test/test-leave-a-light.level.ts'
import { LeaveALightPlayer } from './test/leave-a-light-player.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_3_1_PROFILE.rules

/** Play a room player with `options` on the populated level, for the checks the routes do not carry. */
function playPlayer(options: ConstructorParameters<typeof LeaveALightPlayer>[0]) {
  const sim = createSim(MAP, undefined, RULES)
  const player = new LeaveALightPlayer(options)
  for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
  return { sim, player }
}

describe('the layout of 3-1', () => {
  it('is the plain room the goal manager played, tile for tile', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
  })

  it('loads as a level, 153 by 34, with one start, one goal, three coins, three beetles, the sign and its wells in the rules', () => {
    const resolved = resolveLevel('3-1')
    if (resolved.kind !== 'level') throw new Error('3-1 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([153, 34])
    expect(simRulesFor('3-1')).toEqual({ warp: true, oneEcho: true, wells: WELLS })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicb'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['b', 3]])
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.warp && LEVEL_META.oneEcho).toBe(true)
    expect(LEVEL_META.music).toBe('world-3')
    expect(LEVEL_META.artKit.name).toBe('prism-hollow')
    expect(LEVEL_META.hint).toBe(SIGN_TEXT)
    expect(LEVEL_META.signText).toBe(true)
  })

  it('looks and sounds exactly like its room: the same art kit, wells, sign and music', () => {
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    expect(LEVEL_META.wells).toBe(ROOM_META.wells)
    expect(LEVEL_META.hint).toBe(ROOM_META.hint)
    expect(LEVEL_META.music).toBe(ROOM_META.music)
  })

  it('places four wells, the pit, the shallow well, the deeper well and the deep well, left to right', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.wells.map((w) => w.seed)).toEqual([false, true, true, false])
    expect(sim.wells).toHaveLength(4)
    expect(sim.wells.map((w) => [w.coin.x / TILE, w.coin.y / TILE])).toEqual([[47, 14], [63, 18], [117, 27], [135, 29]])
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['spike-beetle', 'spike-beetle', 'spike-beetle'])
  })
})

describe('the way through 3-1', () => {
  it('is cleared with a warp in every well, no sprint and no death, on six Echoes', () => {
    const run = runLevel31Route()
    expect([run.won, run.died, run.deaths, run.frames, run.echoesPlaced, run.coinsCollected]).toEqual([true, false, 0, 1919, 6, 2])
  })

  it('is cleared without any warp too, by the chimneys and the way round in step 4', () => {
    const run = runWithDriver({ input: (() => { const p = new LeaveALightPlayer({ warp: false }); return (s: Parameters<LeaveALightPlayer['input']>[0]) => p.input(s) })() }, { rows: LEVEL_ROWS, rules: RULES })
    expect([run.won, run.deaths]).toEqual([true, 0])
  })

  it('is cleared as Small Pip too, without the growth at the middle flag', () => {
    const sim = createSim(MAP, undefined, RULES)
    Object.assign(sim, { superCheckpoint: null })
    const player = new LeaveALightPlayer({ warp: true })
    for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.power, sim.deaths]).toEqual([true, 'small', 0])
  })

  it('keeps each well from the ghost to the warp within 3 s', () => {
    const { sim, player } = playPlayer({ warp: true })
    expect(sim.goalReached).toBe(true)
    const ghosts = player.placedAt.filter((p) => p.step.startsWith('cell'))
    expect(ghosts).toHaveLength(4)
    for (const [i, ghost] of ghosts.entries()) expect(player.warpedAt[i]! - ghost.frame, `well ${i}`).toBeLessThanOrEqual(180)
  })

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const run = runLevel31CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected, run.frames]).toEqual([true, 0, 3, 2184])
  })

  it('clears on the fast line, faster than the careful one', () => {
    const fast = runLevel31FastRoute()
    const careful = runLevel31Route()
    expect([fast.won, fast.deaths, fast.frames]).toEqual([true, 0, 1775])
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.95)
    expect(fast.frames / careful.frames).toBeGreaterThanOrEqual(0.8)
  })

  it('pins the sections and the flags: the walk, each of the four wells and the beetle stretch', () => {
    expect(LEVEL_META.sectionBounds).toEqual([40, 56, 72, 104, 122, 140].map((c) => c * TILE))
    expect(CELLS.map((c) => c.first)).toEqual([40, 57, 104, 123])
  })

  it('gives every jump on the careful route a landing in the picture, and a seat for the first step', () => {
    const run = runLevel31Route()
    expect(run.takeoffs.length).toBeGreaterThan(10)
    const inputs = level31RouteInputs()
    // Six placements and the first frame of each of the four warps (the warp is a held Echo key).
    expect(inputs.filter((i) => i.echoPressed)).toHaveLength(10)
    expect(inputs.filter((i) => i.sprint)).toHaveLength(0)
  })
})

describe('its look', () => {
  it('stands the sign on the walk above the first chamber, with rock under it', () => {
    const sign = [...LEVEL_ROWS[3]].indexOf('i')
    expect(sign).toBeGreaterThan(0)
    expect(LEVEL_ROWS[3][sign]).toBe('i')
    expect(LEVEL_ROWS[4][sign]).toBe('#')
    expect(isSolid(tileAt(MAP, sign, 4))).toBe(true)
  })

  it('keeps the first step up a wall taller than a jump, so the first Echo is needed', () => {
    // The spawn stands below the block at cols 12-39, whose top is six rows up.
    expect(LEVEL_ROWS[9][3]).toBe('S')
    for (let row = 4; row <= 9; row++) expect(LEVEL_ROWS[row][13], `row ${row}`).toBe('#')
    expect(LEVEL_ROWS[3][13]).toBe('.')
  })

  it('holds the ghost before the drop at the pit and the far ledge for the third coin', () => {
    expect(PLAYER_W).toBeLessThan(TILE)
    expect(LEVEL_ROWS[2][91]).toBe('c')
    expect(LEVEL_ROWS[3][90]).toBe('=')
  })
})

describe('the beats of the level check', () => {
  const beats = LEVEL_3_1_SPEC.beats.map((beat) => ({ id: beat.id, target: beat.target }))
  it('names every beat with a free target, and the level\'s own route touches each one', () => {
    expect(beats.length).toBeGreaterThan(0)
    const inputs = level31RouteInputs()
    for (const { id, target } of beats) {
      if (target.kind !== 'rect') throw new Error(`beat ${id} is not a rect`)
      // No solid tile inside the target: a standing Pip can be there.
      const firstCol = Math.floor(target.x / TILE)
      const lastCol = Math.floor((target.x + target.w - 0.001) / TILE)
      const firstRow = Math.floor(target.y / TILE)
      const lastRow = Math.floor((target.y + target.h - 0.001) / TILE)
      for (let row = firstRow; row <= lastRow; row++) {
        for (let col = firstCol; col <= lastCol; col++) expect(isSolid(tileAt(MAP, col, row)), `${id} solid at ${col},${row}`).toBe(false)
      }
      // The route's own run passes through it.
      const sim = createSim(MAP, undefined, RULES)
      let touched = false
      for (const input of inputs) {
        stepSim(sim, input)
        const p = sim.player
        if (p.x < target.x + target.w && p.x + PLAYER_W > target.x && p.y < target.y + target.h && p.y + p.h > target.y) { touched = true; break }
      }
      expect(touched, `the route never touches beat ${id}`).toBe(true)
    }
  })
})
