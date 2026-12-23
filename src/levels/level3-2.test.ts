import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS } from './level3-2.level.ts'
import { LEVEL_3_2_SPEC } from './level3-2.spec.ts'
import { LEVEL_3_2_PROFILE, level32RouteInputs, runLevel32CoinRoute, runLevel32FastRoute, runLevel32Route } from './level3-2.route.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { CLOSING, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, SIGN_TEXT } from './test/test-closing-time.level.ts'
import { ClosingTimePlayer } from './test/closing-time-player.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_3_2_PROFILE.rules

describe('the layout of 3-2', () => {
  it('is the plain room the goal manager played, tile for tile', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
  })

  it('loads as a level, 137 by 43, with one start, one goal, three coins, two bats, three switch doors, one wall and the warp rules', () => {
    const resolved = resolveLevel('3-2')
    if (resolved.kind !== 'level') throw new Error('3-2 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([137, 43])
    expect(simRulesFor('3-2')).toEqual({ warp: true, oneEcho: true })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFiKcGjs'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['K', 3], ['c', 3], ['G', 2], ['j', 12], ['s', 3],
    ])
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.warp && LEVEL_META.oneEcho).toBe(true)
    expect(LEVEL_META.music).toBe('world-3')
    expect(LEVEL_META.artKit.name).toBe('prism-hollow')
    expect(LEVEL_META.hint).toBe(SIGN_TEXT)
    expect(LEVEL_META.signText).toBe(true)
  })

  it('looks and sounds exactly like its room: the same art kit, sign, sign timing and music', () => {
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    expect(LEVEL_META.hint).toBe(ROOM_META.hint)
    expect(LEVEL_META.hintGoneAtCol).toBe(ROOM_META.hintGoneAtCol)
    expect(LEVEL_META.hintGoneAtGhost).toEqual(ROOM_META.hintGoneAtGhost)
    expect(LEVEL_META.music).toBe(ROOM_META.music)
  })

  it('holds three Relic Coins, two Glow-Bats, three switch doors, one moving wall and three checkpoints', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind)).toEqual(['glow-bat', 'glow-bat'])
    expect(sim.timedDoors.map((d) => d.switched)).toEqual([true, true, true])
    expect(sim.walls).toHaveLength(1)
    expect(sim.checkpoints).toHaveLength(3)
  })
})

describe('the way through 3-2', () => {
  it('is cleared with no sprint and no death, with 0.6 s to react, ghost to warp within 3 s', () => {
    const run = runLevel32Route()
    expect([run.won, run.died, run.deaths, run.frames, run.echoesPlaced, run.coinsCollected]).toEqual([true, false, 0, 2138, 5, 1])
  })

  it('is cleared with a full second to react: the wall refuses the first warp, and the next ghost gets him across', () => {
    const sim = createSim(MAP, undefined, RULES)
    const player = new ClosingTimePlayer({ reactF: 60 })
    for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.deaths, player.warps]).toEqual([true, 0, 3])
  })

  it('is cleared as Small Pip too, without the growth at the middle flag', () => {
    const sim = createSim(MAP, undefined, RULES)
    Object.assign(sim, { superCheckpoint: null })
    const player = new ClosingTimePlayer()
    for (let f = 0; f < 6000 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
    expect([sim.goalReached, sim.power, sim.deaths]).toEqual([true, 'small', 0])
  })

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const run = runLevel32CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected, run.frames]).toEqual([true, 0, 3, 2797])
  })

  it('clears on the fast line, faster than the careful one', () => {
    const fast = runLevel32FastRoute()
    const careful = runLevel32Route()
    expect([fast.won, fast.deaths, fast.frames]).toEqual([true, 0, 2066])
    expect(fast.frames).toBeLessThan(careful.frames)
  })

  it('pins the sections: past door 1, past door 2, past the bat tunnel, past the wall ledge', () => {
    expect(LEVEL_META.sectionBounds).toEqual([CLOSING.door1 + 4, CLOSING.door2 + 4, CLOSING.checkpoint4, CLOSING.ledgeLast + 1].map((c) => c * TILE))
  })
})

describe('its look', () => {
  it('stands the sign on the walkway where Pip must pass, and takes the line down past door 2', () => {
    const sign = [...LEVEL_ROWS[7]].indexOf('i')
    expect(sign).toBeGreaterThan(0)
    expect(LEVEL_ROWS[8][sign]).toBe('#')
    expect(LEVEL_META.hintGoneAtCol).toBe(CLOSING.door2 + 1)
  })

  it('leaves the first look ledge out of reach from the floor, and the bat behind a one-tile wall', () => {
    expect((14 - CLOSING.lookLedgeRow) * TILE).toBeGreaterThan(88)
    expect(tileAt(MAP, CLOSING.lookWall, 14 - 4)).toBe('#')
  })
})

describe('the beats of the level check', () => {
  const beats = LEVEL_3_2_SPEC.beats.map((beat) => ({ id: beat.id, target: beat.target }))
  it('names every beat with a free target, and the level\'s own route touches each one', () => {
    expect(beats.length).toBeGreaterThan(0)
    const inputs = level32RouteInputs()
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
