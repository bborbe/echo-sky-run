import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { NO_INPUT } from '../physics/player.ts'
import { LEVEL_META, LEVEL_ROWS } from './level3-3.level.ts'
import { LEVEL_3_3_SPEC } from './level3-3.spec.ts'
import { LEVEL_3_3_PROFILE, level33RouteInputs, runLevel33CoinRoute, runLevel33FastRoute, runLevel33Route } from './level3-3.route.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, REFLECTIONS, SIGN_TEXT } from './test/test-reflections.level.ts'
import { ReflectionsPlayer } from './test/reflections-player.ts'
import { guardTries, WAY_FROM, WAY_PAST } from './test/reflections-guard.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_3_3_PROFILE.rules
const STILL = { ...NO_INPUT, echoPressed: false }

/** Play the level with the room's player to the flag, or until a death or the limit. */
function play(options: ConstructorParameters<typeof ReflectionsPlayer>[0] = {}, sim = createSim(MAP, undefined, RULES), limitF = 60 * 90) {
  const player = new ReflectionsPlayer(options)
  let sprinted = false
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0; f++) {
    const input = player.input(sim)
    sprinted ||= input.sprint
    stepSim(sim, input)
  }
  return { sim, player, sprinted }
}

describe('the layout of 3-3', () => {
  it('is the plain room the goal manager played, tile for tile', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
  })

  it('loads as a level, 111 by 27, with one start, one goal, three coins, five slimes, one bot, two plates and their gates, and the warp rules', () => {
    const resolved = resolveLevel('3-3')
    if (resolved.kind !== 'level') throw new Error('3-3 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([111, 27])
    expect(simRulesFor('3-3')).toEqual({ warp: true, oneEcho: true, wells: ROOM_META.wells, plates: ROOM_META.plates })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFiCcfMrD'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['C', 3], ['c', 3], ['f', 1], ['M', 5], ['r', 1], ['D', 2],
    ])
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCfciMrD]/)
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.warp && LEVEL_META.oneEcho).toBe(true)
    expect(LEVEL_META.music).toBe('world-3')
    expect(LEVEL_META.artKit.name).toBe('prism-hollow')
    expect(LEVEL_META.hint).toBe(SIGN_TEXT)
    expect(LEVEL_META.signText).toBe(true)
  })

  it('looks and sounds exactly like its room: the same art kit, sign, sign timing, wells and plates', () => {
    expect(LEVEL_META.artKit).toEqual(ROOM_META.artKit)
    expect(LEVEL_META.hint).toBe(ROOM_META.hint)
    expect(LEVEL_META.hintGoneAtCol).toBe(ROOM_META.hintGoneAtCol)
    expect('hintGoneAtGhost' in ROOM_META).toBe(false)
    expect('hintGoneAtGhost' in LEVEL_META).toBe(false)
    expect(LEVEL_META.wells).toEqual(ROOM_META.wells)
    expect(LEVEL_META.plates).toEqual(ROOM_META.plates)
    expect(LEVEL_META.music).toBe(ROOM_META.music)
  })

  it('holds three Relic Coins, five Mirror-Slimes, one Chaser-Bot, two plates with their gates, one glow well and four checkpoints', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind).sort()).toEqual(['chaser-bot', 'mirror-slime', 'mirror-slime', 'mirror-slime', 'mirror-slime', 'mirror-slime'])
    expect(sim.switches.switches).toHaveLength(2)
    expect(sim.wells.map((w) => w.seed)).toEqual([true])
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual([26, 43, 52, 73])
    expect(sim.superCheckpoint?.x).toBe(73 * TILE)
  })
})

describe('the way through 3-3', () => {
  it('is cleared with 0.6 s to react, no sprint and no death, Super after the last flag', () => {
    const { sim, player, sprinted } = play()
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
    expect(sim.power).toBe('super')
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(3)
    expect(sim.signSeen).toBe(true)
    for (const step of ['step1', 'step2', 'step5'] as const) {
      const t = player.times[step]!
      expect(t.warpedAt - t.ghostAt, step).toBeGreaterThan(0)
      expect(t.warpedAt - t.ghostAt, step).toBeLessThanOrEqual(180)
    }
  })

  it('is cleared as Small Pip too, without the growth at the last flag', () => {
    const sim = createSim(MAP, undefined, RULES)
    Object.assign(sim, { superCheckpoint: null })
    const { sim: done } = play({}, sim)
    expect([done.goalReached, done.power, done.deaths]).toEqual([true, 'small', 0])
  })

  it('gives up each coin: the first two to a jump off a ghost, the last to a plain one', () => {
    for (const [col, floor, ghost] of [[40, REFLECTIONS.slabRow, true], [68, REFLECTIONS.outRow4, true], [100, REFLECTIONS.slabs5[4], false]] as const) {
      for (const use of ghost ? [true, false] : [false]) {
        const sim = createSim(MAP, undefined, RULES)
        sim.enemies.enemies.length = 0
        Object.assign(sim.player, { x: col * TILE + 2, y: floor * TILE - sim.player.h, grounded: true })
        let held = 0
        for (let f = 0, air = 0, was = false; f < 150; f++) {
          const p = sim.player
          air = p.grounded ? 0 : air + 1
          const again = p.grounded && (f === 0 || p.onPlatform)
          if (again) held = 28
          if (use && air === 20) held = 0
          const jump = held-- > 0
          stepSim(sim, { ...STILL, jump, jumpPressed: jump && !was, echoPressed: use && air === 20 })
          was = jump
        }
        expect(sim.relicCoins.collected, `coin ${col}, ghost ${use}`).toBe(use || !ghost ? 1 : 0)
      }
    }
  })

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const run = runLevel33CoinRoute()
    console.log('3-3 coin route', JSON.stringify({ frames: run.frames, ghosts: run.echoesPlaced }))
    expect([run.won, run.died, run.deaths, run.coinsCollected, run.frames, run.echoesPlaced]).toEqual([true, false, 0, 3, 2799, 6])
  })

  it('clears on the fast line, faster than the careful one', () => {
    const fast = runLevel33FastRoute()
    const careful = runLevel33Route()
    expect([fast.won, fast.deaths, fast.frames]).toEqual([true, 0, 2197])
    expect(fast.frames).toBeLessThan(careful.frames)
  })

  it('pins the sections: past the first gate, past the tunnel, past the lower corridor, past the guard\'s way out', () => {
    expect(LEVEL_META.sectionBounds).toEqual([REFLECTIONS.gate1.col + 1, REFLECTIONS.out2, REFLECTIONS.downLast + 1, REFLECTIONS.entry5].map((c) => c * TILE))
  })
})

describe('its look and its known facts', () => {
  it('stands the sign on the walkway where Pip must pass, and takes the line down past the pit', () => {
    const sign = [...LEVEL_ROWS[11]].indexOf('i')
    expect(sign).toBeGreaterThan(0)
    expect(LEVEL_ROWS[12][sign]).toBe('#')
    expect(LEVEL_META.hintGoneAtCol).toBe(REFLECTIONS.pitLast + 1)
  })

  it('can be passed at step 4 without a ghost, by keys that are right to the frame', () => {
    for (const sprint of [false, true]) expect(guardTries(LEVEL_ROWS, WAY_FROM, sprint)(WAY_PAST), `sprint ${sprint}`).toBe(true)
    expect(guardTries(LEVEL_ROWS, WAY_FROM)([WAY_PAST[0]])).toBe(false)
  })
})

describe('the beats of the level check', () => {
  const beats = LEVEL_3_3_SPEC.beats.map((beat) => ({ id: beat.id, target: beat.target }))
  it('names every beat with a free target, and the level\'s own route touches each one', () => {
    expect(beats.length).toBeGreaterThan(0)
    const inputs = level33RouteInputs()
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
