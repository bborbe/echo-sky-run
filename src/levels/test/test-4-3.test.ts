import { describe, expect, it } from 'vitest'
import { SAW_PERIOD_F } from '../../game/forces.ts'
import { findSaws } from '../../game/saw-blade.ts'
import { createSim } from '../../game/sim.ts'
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BANK_A, BELT_A, BLOCK, BLOCK_ROW, CORRIDOR, EXIT, EXIT_ROW, GROUND, LEDGE, LEVEL_ROWS, LONE_BELT, PISTON_COL, ROW_A, SAW_A, WALL_A } from './test-4-3.level.ts'
import { MAP, Pilot, RISE, RULES, fromBelow, lastFromBelow, lastRide, mount, overBlock, playOn, playRoom, pullRide, rise, works, type Way } from './test-4-3-player.ts'

// Level 4-3's grey room, played through the real fixed step. What must not be possible is in
// `test-4-3.slow.test.ts`.

/** The 3-second rule: from leaving a needed Echo to the last landing. */
const LIMIT_F = 180
/** A needed press never has to come within less than a third of a second. */
const THIRD_F = 20
const CAREFUL: Way = { run: false, coins: false, direct: false }
const FAST: Way = { run: true, coins: false, direct: true }

/** Pip standing at a place, small or Super. */
function standing(col: number, row: number, tall = false, run = false): Pilot {
  const p = new Pilot(run)
  const { player } = p.sim
  if (tall) {
    p.sim.power = 'super'
    player.h = SUPER_H
  }
  player.x = col * TILE
  player.y = row * TILE - player.h
  p.wait(2)
  return p
}

describe('test-4-3', () => {
  it('loads from its debug id, with a plain Echo and no rule of its own', () => {
    const resolved = resolveLevel('test-4-3')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-3')).toEqual({})
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCrp?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 3], ['r', 1], ['p', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL], ['fast', FAST]] as const)('is cleared by a %s player', (_, way) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(20)
    expect(p.sim.frames / 60).toBeLessThan(35)
  })

  it('gives all three Relic Coins in one run, and none to who goes straight on', () => {
    const p = playRoom({ ...CAREFUL, coins: true })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
    expect(playRoom(CAREFUL).sim.relicCoins.collected).toBe(0)
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replaceAll('C', '.'))), undefined, RULES))
    playOn(p, CAREFUL)
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})

describe('the belt and the saw', () => {
  it('step 1: an Echo left in the air over the belt takes him over the dips, wherever in the jump he leaves it', () => {
    for (const tall of [false, true]) {
      for (let echoAt = 8; echoAt <= 40; echoAt += 4) {
        const p = standing(6, GROUND, tall)
        pullRide(p, { echoAt })
        expect(p.echoes).toHaveLength(1)
        expect([p.sim.deaths, p.col > 18]).toEqual([0, true])
      }
    }
  })

  it('has only fair saws: compact, and each out of a floor, a wall or a ceiling', () => {
    expect(findSaws(MAP).map((saw) => [saw.side, saw.fault])).toEqual([['floor', null], ['floor', null]])
  })
})

describe('a late player', () => {
  // Every frame of these windows, for both sizes, is measured in the slow file.
  it('has at least a third of a second for every needed press', () => {
    const presses: readonly (readonly [string, number, number, (at: number) => boolean])[] = [
      ['step 5', 14, 34, (echoAt) => works(standing(PISTON_COL + 0.6, 28), (q) => rise(q, { ...RISE, echoAt }))],
      ['step 6', 13, 35, (echoAt) => works(standing(89.2, LEDGE, true), (q) => overBlock(q, { echoAt }))],
      ['step 7', 14, 34, (echoAt) => works(standing(126.5, ROW_A, true), (q) => lastRide(q, { echoAt }))],
    ]
    for (const [what, first, last, good] of presses) {
      for (const at of [first, Math.floor((first + last) / 2), last]) expect(good(at), `${what} at ${at}`).toBe(true)
      expect(last - first + 1).toBeGreaterThanOrEqual(THIRD_F)
    }
  })

  it('needs no Echo for longer than three seconds up to the next safe place', () => {
    for (const [col, row, go, on] of [
      [PISTON_COL + 0.6, 28, rise, LEDGE],
      [89.2, LEDGE, overBlock, EXIT_ROW],
    ] as const) {
      const p = standing(col, row, true)
      go(p)
      expect(p.feet).toBe(on * TILE)
      expect(p.sim.frames - p.echoes[0].at).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('step 6: may stand at the block for a second, and the Echo that comes out still lives for more than one and a half', () => {
    for (const echoAt of [16, 20, 25, 30, 33]) {
      const p = standing(89.2, LEDGE, true)
      let left = 0
      p.watch = () => {
        // He can step down as soon as a few pixels of it are out.
        const echo = p.sim.field.echoes[0]
        if (left === 0 && echo !== undefined && echo.x + echo.w > (BLOCK[1] + 1) * TILE + 4) left = echo.life
      }
      overBlock(p, { echoAt, wait: 60 })
      expect([p.feet, p.echoes.length]).toEqual([EXIT_ROW * TILE, 1])
      expect(left, `press at ${echoAt}`).toBeGreaterThanOrEqual(90)
    }
  })

  it('step 6: gets onto the block at any moment while he stands at it, for more than a second', () => {
    for (let wait = 0; wait <= 80; wait += 4) expect(works(standing(89.2, LEDGE, true), (q) => overBlock(q, { wait })), `after ${wait}`).toBe(true)
  })

  it('step 7: works at every moment of the saw’s clock, and nobody has to hurry', () => {
    for (let wait = 0; wait < SAW_PERIOD_F; wait += 15) {
      const p = standing(126.5, ROW_A, true)
      p.wait(wait)
      expect(works(p, (q) => lastRide(q)), `after ${wait}`).toBe(true)
    }
    // The Echo rests at the wall for longer than one whole cycle of the saw.
    const p = standing(126.5, ROW_A, true)
    const echo = mount(p, BELT_A[0] - 0.6, 24)
    p.until('it rests', () => echo.x === (WALL_A - 2) * TILE, () => p.steer(echo.x + 10), 200)
    expect(echo.life).toBeGreaterThan(SAW_PERIOD_F)
  })
})

describe('step 6', () => {
  it('the block holds big Pip wherever he takes off, up to two tiles on the belt; an Echo left low gets through with him', () => {
    const held = (tall: boolean, echoAt: number, from = LONE_BELT[0] - 0.6): boolean => {
      const p = standing(89.2, LEDGE, tall)
      const echo = mount(p, from, echoAt)
      for (let f = 0; f < 120 && p.sim.player.onPlatform; f++) p.step(p.steer(echo.x + 10))
      return p.sim.player.x <= BLOCK[0] * TILE - PLAYER_W
    }
    for (const on of [-1.4, -0.6, 0, 0.8, 1.4, 2]) {
      for (let echoAt = 16; echoAt <= 33; echoAt++) expect(held(true, echoAt, LONE_BELT[0] + on), `off ${on} tiles on the belt, press at ${echoAt}`).toBe(true)
    }
    expect([held(true, 12), held(true, 38)]).toEqual([false, false])
  })

  it('nothing in it hurts, whatever he does: he only walks, or jumps all the time', () => {
    for (const tall of [false, true]) {
      for (const sprint of [false, true]) {
        for (const hop of [1, 25, 60]) {
          const p = standing(89.2, LEDGE, tall)
          for (let f = 0; f < 500; f++) p.step({ right: true, sprint, jump: hop > 1 && f % hop < hop / 2, jumpPressed: hop > 1 && f % hop === 0 })
          expect([p.sim.deaths, tall && p.sim.power === 'small', p.col < EXIT + 3]).toEqual([0, false, true])
        }
      }
    }
  })

  it('who has fallen helps himself at the belt’s end with a fresh Echo, small and Super', () => {
    for (const tall of [false, true]) {
      for (const col of [92, 94, 96, 98, 100, 101, 102, 103.5]) {
        const p = standing(col, LEDGE, tall)
        fromBelow(p)
        expect([p.feet, p.echoes.length, p.sim.deaths], `from ${col}`).toEqual([EXIT_ROW * TILE, 1, 0])
      }
    }
  })

  it('no sprinter jumps from the block to the exit, at whatever moment', () => {
    for (const tall of [false, true]) {
      for (let late = 0; late < 40; late++) {
        const p = standing(BLOCK[0], BLOCK_ROW, tall, true)
        p.sim.player.vx = 3
        for (let f = 0; f < 100; f++) {
          p.step({ right: true, sprint: true, jump: f >= late, jumpPressed: f === late })
          if (p.onSolid && p.col > EXIT - 1 && p.feet <= EXIT_ROW * TILE) throw new Error(`he is out, ${late} late`)
        }
      }
    }
  })
  it('step 7: who has come down on the belt goes up from the foot of the wall', () => {
    for (const col of [131, 133, 134.5]) expect(works(standing(col, ROW_A, true), lastFromBelow), `from ${col}`).toBe(true)
  })
})

describe('getting on and off', () => {
  /** Hold right from a run-up or from rest, jump, and press on frame `echoAt` with the key still held. */
  function pressAt(p: Pilot, from: number | null, echoAt: number): boolean {
    if (from !== null) p.pass(from)
    else p.until('the head', () => p.sim.frames % 120 === 58)
    for (let t = 0; t <= echoAt; t++) p.step({ right: true, sprint: p.run, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
    return p.echoes.length === 1
  }

  it('leaves an Echo room for a player who holds right all the way into the walls of steps 5, 6 and 7', () => {
    for (let echoAt = 1; echoAt <= 25; echoAt++) {
      for (const col of [80.6, 81.6, 82.6]) expect(pressAt(standing(col, 28), null, echoAt), `step 5 from ${col}, press at ${echoAt}`).toBe(true)
      for (const run of [false, true]) {
        expect(pressAt(standing(89.2, LEDGE, false, run), LONE_BELT[0] - 0.6, echoAt), `step 6, press at ${echoAt}`).toBe(true)
        expect(pressAt(standing(124, ROW_A, false, run), BELT_A[0] - 0.6, echoAt), `step 7, press at ${echoAt}`).toBe(true)
      }
    }
  })
})

describe('the picture', () => {
  it.each([
    ['6, from the flag', 90, LEDGE, EXIT - 0.3, EXIT_ROW - 1],
    ['7, from the flag', 126, ROW_A, SAW_A[1], BANK_A - 3],
  ] as const)('step %s: what he has to know is in it before he jumps', (_, col, row, saw, blade) => {
    const p = standing(col - 2, row)
    for (let f = 0; f < 200; f++) p.step(p.steer(col * TILE))
    const { x, y } = p.camera
    expect((saw + 1) * TILE).toBeLessThan(x + 398)
    expect(blade * TILE).toBeGreaterThanOrEqual(y)
  })

  it('step 6: on the block he has the Echo below him and the exit in it', () => {
    const p = standing(BLOCK[1] - 0.2, BLOCK_ROW, true)
    p.wait(150)
    const { x, y } = p.camera
    expect((LEDGE - 2) * TILE).toBeLessThan(y + 224)
    expect([(EXIT + 2) * TILE < x + 398, EXIT_ROW * TILE > y]).toEqual([true, true])
  })
})

describe('the places to stand', () => {
  const places: { col: number; row: number }[] = []
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      // Boards count as well; a bed of blades does not.
      const free = [1, 2].every((up) => !isSolid(tileAt(MAP, col, row - up)) && tileAt(MAP, col, row - up) !== 'z')
      if ((isSolid(tileAt(MAP, col, row)) || tileAt(MAP, col, row) === '=') && free) places.push({ col, row })
    }
  }

  it('leaves at least nine free rows over each of them', () => {
    expect(Math.min(...places.map(({ row }) => row))).toBeGreaterThanOrEqual(9)
  })

  it('leads from each of them to the flag', () => {
    // The last bank ends at the flag.
    const some = places.filter(({ col }) => col % 2 === 0 && col < 146)
    for (const row of [GROUND, CORRIDOR, LEDGE, BLOCK_ROW, ROW_A, BANK_A]) expect(some.map((place) => place.row)).toContain(row)
    for (const { col, row } of some) {
      const p = standing(col + 0.1, row, true)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  }, 20_000)
})
