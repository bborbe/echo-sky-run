import { describe, expect, it } from 'vitest'
import { SAW_CUT_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { createSim } from '../../game/sim.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BANK_A, BED_A, BED_B, BELT_B, BOARD, BOARD_ROW, CORRIDOR, GROUND, LAST_BANK, LAST_ROW, LEDGE, LEVEL_ROWS, LONE_BELT, PASSAGE, PASSAGE_SAWS, PISTON_COL, ROW_A, ROW_B, SAWS_B, SHAFT, SHAFT_TOP, WALL_A } from './test-4-3.level.ts'
import { MAP, Pilot, RISE, RULES, mount, playOn, playRoom, pullRide, rise, rowA, rowB, rowBAgain, sendAlone, works, type Way } from './test-4-3-player.ts'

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
    expect([...'SFicCrp?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['r', 1], ['p', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL], ['fast', FAST]] as const)('is cleared by a %s player', (_, way) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(25)
    expect(p.sim.frames / 60).toBeLessThan(45)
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

  it('step 6: the Echo goes on alone over the blades and stops across the shaft, whatever the saws’ clock', () => {
    for (let wait = 0; wait < SAW_PERIOD_F; wait += 9) {
      const p = standing(91.4, LEDGE, true)
      p.wait(wait)
      sendAlone(p)
      expect([p.echoes.length, p.sim.power, p.feet]).toEqual([1, 'super', SHAFT_TOP * TILE])
      expect(p.sim.field.echoes[0].x).toBe((SHAFT - 1) * TILE)
    }
  })

  it('step 6: whoever stays on it is held by the wall, and no press at any moment costs him a hit', () => {
    let held = 0
    for (let echoAt = 4; echoAt <= 34; echoAt++) {
      const p = standing(91.4, LEDGE, true)
      try {
        const echo = mount(p, LONE_BELT[0] - 0.6, echoAt)
        for (let f = 0; f < 170; f++) p.step(p.steer(echo.x + 10))
        if (p.sim.player.onPlatform && p.col < PASSAGE[0] + 1) held += 1
      } catch {
        // He came down beside his Echo.
      }
      expect([p.sim.deaths, p.sim.power], `press at ${echoAt}`).toEqual([0, 'super'])
    }
    // The first and the last frame of the right press leave it low enough to ride through.
    expect(held).toBeGreaterThanOrEqual(24)
  })

  it('no Echo comes through a saw: it needs longer than the blade is in', () => {
    // One tile of blade and the Echo's own 32 pixels, at the belt's one pixel a frame.
    expect(TILE + 32 - 1).toBeGreaterThan(SAW_PERIOD_F - SAW_CUT_F)
  })
})

describe('a late player', () => {
  // Every frame of these windows, for both sizes, is measured in the slow file.
  it('has at least a third of a second for every needed press', () => {
    const presses: readonly (readonly [string, number, number, (at: number) => boolean])[] = [
      ['step 5', 14, 34, (echoAt) => works(standing(PISTON_COL + 0.6, 28), (q) => rise(q, { ...RISE, echoAt }))],
      ['step 6', 15, 34, (echoAt) => works(standing(91.4, LEDGE, true), (q) => sendAlone(q, { echoAt }))],
      ['step 7a', 12, 36, (echoAt) => works(standing(126.5, ROW_A), (q) => rowA(q, { echoAt }))],
      ['step 7b', 9, 38, (echoAt) => works(standing(142.3, BANK_A), (q) => rowB(q, { echoAt }))],
      ['step 7b, a fresh Echo from the board', 12, 48, (echoAt) => works(standing(BOARD[0] + 0.2, BOARD_ROW), (q) => rowBAgain(q, echoAt))],
    ]
    for (const [what, first, last, good] of presses) {
      for (const at of [first, Math.floor((first + last) / 2), last]) expect(good(at), `${what} at ${at}`).toBe(true)
      expect(last - first + 1).toBeGreaterThanOrEqual(THIRD_F)
    }
  })

  it('needs no Echo for longer than three seconds up to the next safe place', () => {
    for (const [col, row, go, on] of [
      [PISTON_COL + 0.6, 28, rise, LEDGE],
      [91.4, LEDGE, sendAlone, SHAFT_TOP],
      [126.5, ROW_A, rowA, BANK_A],
    ] as const) {
      const p = standing(col, row, true)
      go(p)
      expect(p.feet).toBe(on * TILE)
      expect(p.sim.frames - p.echoes[0].at).toBeLessThanOrEqual(LIMIT_F)
    }
    // Step 7b's safe place is the board; from there a fresh Echo does as well as the first one.
    const p = standing(142.3, BANK_A)
    rowB(p)
    expect(p.echoes[0].toSolid).toBeLessThanOrEqual(LIMIT_F)
    expect(p.feet).toBe(LAST_ROW * TILE)
  })

  it('step 7: works at every moment of the saws’ clock', () => {
    for (let wait = 0; wait < SAW_PERIOD_F; wait += 15) {
      for (const [col, row, go] of [[126.5, ROW_A, rowA], [142.3, BANK_A, rowB]] as const) {
        const p = standing(col, row, true)
        p.wait(wait)
        expect(works(p, (q) => go(q)), `after ${wait}`).toBe(true)
      }
    }
  }, 20_000)

  it('step 7b: who keeps holding right is held by the post, stands there as long as he likes, and gets on from there', () => {
    const p = standing(142.3, BANK_A, true)
    rowB(p, { held: true })
    expect([p.sim.deaths, p.sim.power, p.feet]).toEqual([0, 'super', LAST_ROW * TILE])
    // On the board he runs into the post for four seconds, until the Echo is gone, and still loses nothing.
    const q = standing(BOARD[0] + 0.2, BOARD_ROW, true)
    for (let f = 0; f < 240; f++) q.step({ right: true })
    expect([q.sim.deaths, q.sim.power, q.feet]).toEqual([0, 'super', BOARD_ROW * TILE])
    rowBAgain(q)
    expect([q.sim.deaths, q.sim.power, q.feet]).toEqual([0, 'super', LAST_ROW * TILE])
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

  it('leaves an Echo room for a player who holds right all the way into the walls of steps 5 and 7', () => {
    for (let echoAt = 1; echoAt <= 25; echoAt++) {
      for (const col of [80.6, 81.6, 82.6]) expect(pressAt(standing(col, 28), null, echoAt), `step 5 from ${col}, press at ${echoAt}`).toBe(true)
      for (const run of [false, true]) {
        expect(pressAt(standing(124, ROW_A, false, run), BED_A[0] - 1.9, echoAt), `step 7a, press at ${echoAt}`).toBe(true)
        // The belt stands a tile higher than the bank, so the first frames of this jump are too low for an Echo.
        if (echoAt > 4) expect(pressAt(standing(141, BANK_A, false, run), BELT_B[0] - 0.9, echoAt), `step 7b, press at ${echoAt}`).toBe(true)
      }
    }
  })

  it('step 6: the lip leads nobody over the blades, however late he jumps off it in a sprint', () => {
    for (const tall of [false, true]) {
      for (let wait = 0; wait < SAW_PERIOD_F; wait += 10) {
        for (let late = 0; late <= 16; late += 2) {
          const p = standing(91.4, LEDGE, tall, true)
          p.wait(wait)
          const { player } = p.sim
          player.x = PASSAGE[0] * TILE - 10
          player.y = PASSAGE_SAWS * TILE - player.h
          player.vx = 3
          for (let f = 0; f < 60 && p.sim.deaths === 0; f++) {
            p.step({ right: true, sprint: true, jump: f >= late, jumpPressed: f === late })
            if (p.sim.player.grounded && p.feet <= SHAFT_TOP * TILE) throw new Error(`he is out after ${wait}, ${late} late`)
          }
        }
      }
    }
  })

  it('step 6: the shaft takes the Echo from the belt and no other, at any height and any place in it', () => {
    for (const tall of [false, true]) {
      for (let x = SHAFT * TILE; x <= SHAFT * TILE + 4; x += 1) {
        for (let echoAt = 1; echoAt < 44; echoAt++) {
          const p = standing(x / TILE, LEDGE, tall)
          for (let t = 0; t <= echoAt; t++) p.step({ jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
          expect(p.echoes).toHaveLength(0)
        }
      }
    }
  })
})

describe('the picture', () => {
  it.each([
    ['6, from the flag', 90, LEDGE, SHAFT, SHAFT_TOP],
    ['7a, from the flag', 126, ROW_A, WALL_A - 0.5, BANK_A - 2],
    ['7a', 127.5, ROW_A, WALL_A, BANK_A - 2],
    ['7b', 144.5, BANK_A, SAWS_B[0], BOARD_ROW - 1],
  ] as const)('step %s: what he has to know is in it before he jumps', (_, col, row, saw, blade) => {
    const p = standing(col - 2, row)
    for (let f = 0; f < 200; f++) p.step(p.steer(col * TILE))
    const { x, y } = p.camera
    expect((saw + 1) * TILE).toBeLessThan(x + 398)
    expect(blade * TILE).toBeGreaterThanOrEqual(y)
  })

  it('step 7b: from the board he sees the last bank', () => {
    const p = standing(BOARD[0] + 0.2, BOARD_ROW)
    p.wait(120)
    expect(LAST_BANK * TILE).toBeLessThan(p.camera.x + 398)
    expect(LAST_ROW * TILE).toBeLessThan(p.camera.y + 224)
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
    expect(Math.min(...places.map(({ row }) => row))).toBe(BOARD_ROW - 1)
    expect(BOARD_ROW - 1).toBeGreaterThanOrEqual(9)
  })

  it('leads from each of them to the flag', () => {
    // The last bank ends at the flag.
    const some = places.filter(({ col }) => col % 2 === 0 && col < 173)
    for (const row of [GROUND, CORRIDOR, LEDGE, SHAFT_TOP, ROW_A, BANK_A, LAST_ROW]) expect(some.map((place) => place.row)).toContain(row)
    for (const { col, row } of some) {
      const p = standing(col + 0.1, row, true)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  }, 20_000)

  it('lets him out of both beds of blades again: Super he walks away with one hit', () => {
    for (const [cols, row] of [[BED_A, ROW_A], [BED_B, ROW_B]] as const) {
      for (let col = cols[0]; col <= cols[0] + 6; col++) {
        const p = standing(col + 0.1, row, true)
        for (let f = 0; f < 110 && p.col >= cols[0] - 0.8; f++) p.step({ left: true, jump: f % 30 < 20, jumpPressed: f % 30 === 0 })
        expect([p.sim.deaths, p.col < cols[0]], `from ${col}`).toEqual([0, true])
      }
    }
  })
})
