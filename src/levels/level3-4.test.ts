import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { roomSoundsOf } from '../audio/events.ts'
import { artKitFor } from './art-kit.ts'
import { LEVEL_META, LEVEL_ROWS } from './level3-4.level.ts'
import { LEVEL_3_4_SPEC } from './level3-4.spec.ts'
import { LEVEL_3_4_PROFILE, level34RouteInputs, runLevel34CoinRoute, runLevel34FastRoute, runLevel34Route } from './level3-4.route.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, CATHEDRAL as C } from './test/test-cathedral.level.ts'
import { CathedralPlayer } from './test/cathedral-player.ts'
import { DOOR_FROM, DOOR_WAY, doorTries, randomDoorTries } from './test/cathedral-door.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_3_4_PROFILE.rules

/** Play the level with the room's player to the flag, or until a death or the limit. */
function play(options: ConstructorParameters<typeof CathedralPlayer>[0] = {}, sim = createSim(MAP, undefined, RULES), limitF = 60 * 90) {
  const player = new CathedralPlayer(options)
  let sprinted = false
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0; f++) {
    const input = player.input(sim)
    sprinted ||= input.sprint
    stepSim(sim, input)
  }
  return { sim, player, sprinted }
}

describe('the layout of 3-4', () => {
  it('is the plain room the goal manager played, tile for tile', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
  })

  it('loads as a level, 88 by 41, with one start, one goal, three coins, three bats, one slime, two pistons, a wall, a switch and its door, and the warp rules', () => {
    const resolved = resolveLevel('3-4')
    if (resolved.kind !== 'level') throw new Error('3-4 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([88, 41])
    expect(simRulesFor('3-4')).toEqual(simRulesFor('test-cathedral'))
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFCcGMsjKpq'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['C', 3], ['c', 3], ['G', 3], ['M', 1], ['s', 1], ['j', 6], ['K', 1], ['p', 1], ['q', 1],
    ])
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCcGMsjKpq]/)
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.warp && LEVEL_META.oneEcho).toBe(true)
    expect(LEVEL_META.music).toBe('world-3')
    expect(LEVEL_META.artKit.name).toBe('prism-hollow')
    expect('hint' in LEVEL_META).toBe(false)
  })

  it('looks and sounds exactly like its room: the same art kit, music, rows and rules, one source for both', () => {
    expect(LEVEL_META.artKit).toBe(ROOM_META.artKit)
    expect(LEVEL_META.music).toBe(ROOM_META.music)
    expect(artKitFor('3-4')).toBe(artKitFor('test-cathedral'))
    expect(roomSoundsOf(LEVEL_META.artKit)).toEqual(roomSoundsOf(ROOM_META.artKit))
    // Everything the room draws by its kit is the shipped level's own: the pass board, the bats' window, the last door, the church.
    const art = LEVEL_META.artKit.cathedral!
    expect(art.passBoards).toHaveLength(1)
    expect(art.batWindow).toEqual({ col: C.roomLast, fromRow: C.ledge - 2, toRow: C.ledge - 1 })
    expect(art.sunDoor.col).toBe(C.door)
    expect(art.church).toHaveLength(3)
  })

  it('holds three Relic Coins, three Glow-Bats, one Mirror-Slime, two pistons, a moving wall, a switch-started door and three checkpoints', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.map((e) => e.kind).sort()).toEqual(['glow-bat', 'glow-bat', 'glow-bat', 'mirror-slime'])
    expect(sim.props.props.map((p) => p.kind)).toEqual(['piston', 'piston'])
    expect(sim.walls).toHaveLength(1)
    expect(sim.timedDoors.map((d) => d.switched)).toEqual([true])
    expect(sim.wells).toHaveLength(0)
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual([16, 32, 62])
    expect(sim.superCheckpoint?.x).toBe(62 * TILE)
  })
})

describe('the way through 3-4', () => {
  it('is cleared with 0.6 s to react, no sprint and no death, Super after the last flag', () => {
    const { sim, player, sprinted } = play()
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(sim.invuln).toBe(0)
    expect(sim.power).toBe('super')
    expect(sprinted).toBe(false)
    expect(player.warps).toBe(2)
    for (const step of ['step2', 'step4'] as const) {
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

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const run = runLevel34CoinRoute()
    console.log('3-4 coin route', JSON.stringify({ frames: run.frames, ghosts: run.echoesPlaced }))
    expect([run.won, run.died, run.deaths, run.coinsCollected, run.frames, run.echoesPlaced]).toEqual([true, false, 0, 3, 1994, 3])
  })

  it('clears on the fast line, faster than the careful one', () => {
    const fast = runLevel34FastRoute()
    const careful = runLevel34Route()
    expect([fast.won, fast.deaths, fast.frames]).toEqual([true, 0, 1500])
    expect(fast.frames).toBeLessThan(careful.frames)
  })

  it('pins the sections: past the tower\'s corridor, past the wall\'s lane, past the two bats\' room', () => {
    expect(LEVEL_META.sectionBounds).toEqual([C.towerLast + 1, C.roomFirst, C.roomLast + 1].map((c) => c * TILE))
  })
})

describe('its look and its known facts', () => {
  it('can be climbed at step 1 without the pistons, with the warp and a full meter', () => {
    const sim = createSim(MAP, undefined, RULES)
    const h = SMALL_H
    Object.assign(sim.player, { x: 196, y: C.floor1 * TILE - h, h, grounded: true })
    sim.player.meter = METER_MAX
    let jumped = false
    let echoF = 0
    let rode = false
    const plan: readonly (readonly [string, number])[] = [
      ['j', 30], ['jc', 1], ['', 4], ['r', 30], ['', 40], ['c', 14], ['j', 18], ['jc', 1], ['', 10], ['jr', 34], ['r', 12],
    ]
    for (const [keys, frames] of plan) for (let f = 0; f < frames; f++) {
      const jump = keys.includes('j')
      echoF = keys.includes('c') ? echoF + 1 : 0
      stepSim(sim, { left: false, right: keys.includes('r'), jump, jumpPressed: jump && !jumped, sprint: true, echoPressed: echoF === 1, echoHeldF: echoF })
      jumped = jump
      const feet = sim.player.y + sim.player.h
      rode ||= sim.player.grounded && sim.player.onPlatform && !sim.field.echoes.some((e) => Math.abs(e.y - feet) < 0.01)
    }
    expect(sim.deaths).toBe(0)
    expect(rode).toBe(false)
    expect(sim.player.y + sim.player.h).toBe(C.corridorFloor * TILE)
    expect(sim.player.x).toBeGreaterThan(C.towerLast * TILE)
  })

  it('can be passed at step 4 without a ghost and without the warp, by keys that are right to the frame', () => {
    for (const h of [SMALL_H, SUPER_H]) {
      expect(doorTries(h)(DOOR_FROM, DOOR_WAY), `height ${h}`).toEqual({ through: true, touched: DOOR_WAY.again - 1, left: 125 })
      expect(randomDoorTries(h, 5, 1000), `height ${h}`).toBe(0)
    }
  })
})

describe('the beats of the level check', () => {
  const beats = LEVEL_3_4_SPEC.beats.map((beat) => ({ id: beat.id, target: beat.target }))
  it('names every beat with a free target, and the level\'s own route touches each one', () => {
    expect(beats.length).toBeGreaterThan(0)
    const inputs = level34RouteInputs()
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
