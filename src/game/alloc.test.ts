import { describe, expect, it } from 'vitest'
import { createEchoField, echoPlatforms, placeEcho, tickEchoes } from '../echo/echo.ts'
import { createEnemy, createEnemyField, stepEnemies } from './enemies.ts'
import { collectMushrooms, createPowerField, spawnMushroom } from './power.ts'
import { moveBox } from '../physics/collision.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { createFistsField } from '../boss/fists-field.ts'
import { roomLamps } from './echo-rooms.ts'
import { mouthKeyLines } from '../render/clockmaker-draw.ts'

/**
 * The zero-allocation budget, asserted structurally.
 *
 * A heap or GC-event measurement cannot carry this test: V8 optimises short-lived objects away and
 * scavenges the rest between two `memoryUsage()` samples, so an allocating loop and an allocation-free
 * one both measure ~0 bytes per iteration. (Verified: a control allocating one object per call
 * reported −0.15 bytes/call.) A test built on that number passes whatever the code does.
 *
 * What the refactor actually guarantees is object reuse on the per-frame path, and that is
 * observable and deterministic: every scratch object and every per-frame array keeps its identity
 * across calls. A re-introduced `map`/`filter`/object literal changes an identity, and these
 * assertions fail.
 */

const COLS = 120

/** One row: walls at both ends, `inner` at the left of the open span. */
function row(inner = ''): string {
  return '#' + inner.padEnd(COLS - 2, '.') + '#'
}

/** A flat, empty corridor: no enemies, no ? blocks, no pit, goal tile out of reach in the top row. */
const MAP = parseLevel([
  row('F'),
  row(),
  row(),
  row(),
  row(),
  row(),
  row(),
  row(),
  row(),
  row(),
  row(),
  row('S'),
  '#'.repeat(COLS),
  '#'.repeat(COLS),
])

const RUN_RIGHT: SimInput = {
  left: false,
  right: true,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

const OPEN = parseLevel(['....', '....', '....', '....', '####'])

describe('the physics hot path reuses its scratch objects', () => {
  it('moveBox returns one shared result object', () => {
    const a = moveBox({ x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }, 1, 0, OPEN)
    const b = moveBox({ x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }, 0, 1, OPEN)
    expect(a).toBe(b)
  })

  it('echoPlatforms returns the live Echo list rather than a copy', () => {
    const field = createEchoField()
    placeEcho(field, { x: 0, y: 16, w: PLAYER_W, h: PLAYER_H }, OPEN)
    expect(field.echoes).toHaveLength(1)
    expect(echoPlatforms(field)).toBe(field.echoes)
  })

  it('tickEchoes ages the Echo list in place instead of filtering it', () => {
    const field = createEchoField()
    placeEcho(field, { x: 0, y: 16, w: PLAYER_W, h: PLAYER_H }, OPEN)
    const list = field.echoes
    tickEchoes(field)
    expect(field.echoes).toBe(list)
  })

  it('an Echo carries its own collision box, so no platform objects are built', () => {
    const field = createEchoField()
    placeEcho(field, { x: 0, y: 16, w: PLAYER_W, h: PLAYER_H }, OPEN)
    const echo = field.echoes[0]
    expect(echo.w).toBeGreaterThan(0)
    expect(echo.h).toBeGreaterThan(0)
  })

  it('stepEnemies returns one shared events object and array', () => {
    const field = createEnemyField()
    field.enemies.push(createEnemy('gear-goomba', 32, 32))
    const player = { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H }

    const first = stepEnemies(field, player, 0, MAP)
    const stomped = first.stomped
    const second = stepEnemies(field, player, 0, MAP)

    expect(second).toBe(first)
    expect(second.stomped).toBe(stomped)
  })

  it('collectMushrooms compacts in place instead of filtering', () => {
    const field = createPowerField()
    field.mushrooms.push(spawnMushroom(0, 0))
    const list = field.mushrooms
    collectMushrooms(field, { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H })
    expect(field.mushrooms).toBe(list)
  })

  it('a FISTS fight reuses its scratch boxes, its sprite objects and its sprite list', () => {
    // The boss hook's own per-frame path, driven the way `stepSim` drives it: step, hits, strike,
    // bump, status. Every object the hook hands back keeps its identity across 2000 frames.
    const field = createFistsField()
    const first = field.status().sprites
    const firstBody = first?.[0]
    const echoes = [] as const
    const props = [] as const
    for (let i = 0; i < 2000; i += 1) {
      field.step(echoes, props)
      field.hits(134, 178, PLAYER_W, 14, echoes, props)
      field.strike(134, 178, PLAYER_W, 14, false, echoes, props)
      field.bump?.(134, 178, PLAYER_W, 14, false, echoes, props)
      const status = field.status()
      expect(status.sprites).toBe(first)
      expect(status.sprites?.[0]).toBe(firstBody)
    }
  })

  it('a FISTS fight with a live Echo shows the way from it with the same objects', () => {
    const field = createFistsField()
    field.entranceStep?.(true)
    const list = field.status().sprites
    const pool: unknown[] = []
    let leaps = 0
    // Pip stands on the Echo he left; every 240 frames a new one takes its place, a little further out.
    const echo = { x: 124, y: 128, w: 32, h: 4, life: 240 }
    const echoes = [echo]
    const props = [] as const
    for (let i = 0; i < 2000; i += 1) {
      echo.life -= 1
      if (echo.life === 0) {
        echo.life = 240
        echo.x -= 1
      }
      field.step(echoes, props)
      field.hits(echo.x + 10, echo.y - 14, PLAYER_W, 14, echoes, props)
      field.strike(echo.x + 10, echo.y - 14, PLAYER_W, 14, false, echoes, props)
      const sprites = field.status().sprites ?? []
      expect(sprites).toBe(list)
      for (let n = 0; n < sprites.length; n += 1) {
        pool[n] ??= sprites[n]
        expect(sprites[n]).toBe(pool[n])
      }
      if (sprites.some((s) => s.name === 'fists-cap-leap' && s.frame === 1)) leaps += 1
    }
    // The way from his own Echo really was what it drew.
    expect(leaps).toBeGreaterThan(1000)
  })

  it('a FISTS fight in rounds 2 and 3 reuses its scratch boxes, its sprite objects and its sprite list', () => {
    // The Echo-driven rounds: the clap's caught Echo, the near fist's solid top, the charge's stripes
    // and the lying lamp all run through the same pool and the same visible list.
    const field = createFistsField()
    field.entranceStep?.(true)
    const first = field.status().sprites
    const firstBoard = first?.[0]
    const echoes: { x: number; y: number; w: number; h: number; life: number }[] = []
    const props = [] as const
    for (const index of [1, 2]) {
      field.setPhase?.(index)
      for (let i = 0; i < 1500; i += 1) {
        const stage = field.state.stage
        if (echoes.length === 0 && field.state.echoHold === 0 && (stage === 'cover' || stage === 'ready')) {
          echoes.push({ x: 124, y: 128, w: 32, h: 4, life: 240 })
        }
        field.step(echoes, props)
        field.hits(134, 178, PLAYER_W, 14, echoes, props)
        field.strike(134, 178, PLAYER_W, 14, false, echoes, props)
        field.bump?.(134, 178, PLAYER_W, 14, false, echoes, props)
        const status = field.status()
        expect(status.sprites).toBe(first)
        expect(status.sprites?.[0]).toBe(firstBoard)
      }
      echoes.length = 0
    }
  })

  it('a long run keeps every per-frame array and object identity stable', () => {
    const sim = createSim(MAP)
    // One Echo in the air, so its list is live during the run rather than trivially empty.
    stepSim(sim, { ...RUN_RIGHT, jump: true, jumpPressed: true })
    stepSim(sim, { ...RUN_RIGHT, jump: true, echoPressed: true })

    const echoList = sim.field.echoes
    const enemyList = sim.enemies.enemies
    const mushroomList = sim.powers.mushrooms
    const player = sim.player

    for (let i = 0; i < 2000; i++) stepSim(sim, RUN_RIGHT)

    expect(sim.field.echoes).toBe(echoList)
    expect(sim.enemies.enemies).toBe(enemyList)
    expect(sim.powers.mushrooms).toBe(mushroomList)
    expect(sim.player).toBe(player)
  })

  it('a per-room Echo limit keeps every per-frame array and object identity stable', () => {
    const echoRooms = [
      { echoes: 2, picture: 'stands' as const, sign: { col: 1, row: 1 }, won: [{ col: 0, row: 0, cols: COLS, rows: 14 }] },
    ]
    const sim = createSim(MAP, undefined, { echoRooms })
    // Walk clear of the left wall (the Echo is 32 px wide) before the jump placement.
    for (let i = 0; i < 40; i++) stepSim(sim, RUN_RIGHT)
    const STILL: SimInput = { ...RUN_RIGHT, right: false }
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    for (let i = 0; i < 6; i++) stepSim(sim, { ...STILL, jump: true })
    stepSim(sim, { ...STILL, jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(1)

    const echoList = sim.field.echoes
    const enemyList = sim.enemies.enemies
    const mushroomList = sim.powers.mushrooms
    const player = sim.player
    const rooms = sim.rules.echoRooms

    for (let i = 0; i < 2000; i++) stepSim(sim, RUN_RIGHT)

    expect(sim.field.echoes).toBe(echoList)
    expect(sim.enemies.enemies).toBe(enemyList)
    expect(sim.powers.mushrooms).toBe(mushroomList)
    expect(sim.player).toBe(player)
    expect(sim.rules.echoRooms).toBe(rooms)
    expect(sim.echoesLeft).toBe(1)
  })

  it('a single-lamp room returns the same lamp list on every step', () => {
    const echoRooms = [
      {
        echoes: 1,
        picture: 'stands' as const,
        sign: { col: 1, row: 1 },
        won: [{ col: 0, row: 0, cols: COLS, rows: 14 }],
        lamp: { col: 5, row: 12 },
      },
    ]
    const sim = createSim(MAP, undefined, { echoRooms })
    const lamps = roomLamps(sim.rules.echoRooms, 0)
    expect(lamps).toHaveLength(1)
    expect(roomLamps(sim.rules.echoRooms, 0)).toBe(lamps)
    for (let i = 0; i < 2000; i++) {
      stepSim(sim, RUN_RIGHT)
      expect(roomLamps(sim.rules.echoRooms, sim.echoRoom)).toBe(lamps)
    }
  })
})

describe('the gold mouth box reuses its wrapped key lines per key name', () => {
  it('the same key name and box width give back the same lines array every frame; another name gets its own, and the first name keeps its array', () => {
    // The 56 px gold box of 5-B room 4 wraps at 7 characters a line.
    const e = mouthKeyLines('E', 7)
    expect(e).toEqual(['E'])
    expect(mouthKeyLines('E', 7), 'same array on the next frame').toBe(e)
    const long = mouthKeyLines('CONTEXTMENU', 7)
    expect(long).toEqual(['CONTEXT', 'MENU'])
    expect(mouthKeyLines('CONTEXTMENU', 7), 'the long name keeps its array').toBe(long)
    expect(mouthKeyLines('E', 7), 'the first name still has its own array').toBe(e)
    // A different box width is wrapped anew for that width (the box width is fixed in play) and cached in turn.
    const narrow = mouthKeyLines('CONTEXTMENU', 5)
    expect(narrow).toEqual(['CONTE', 'XTMEN', 'U'])
    expect(mouthKeyLines('CONTEXTMENU', 5)).toBe(narrow)
    const wide = mouthKeyLines('CONTEXTMENU', 7)
    expect(wide).toEqual(['CONTEXT', 'MENU'])
    expect(mouthKeyLines('CONTEXTMENU', 7)).toBe(wide)
  })
})
