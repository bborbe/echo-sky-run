import { describe, expect, it } from 'vitest'
import { SAW_CUT_F, SAW_PERIOD_F } from '../../game/forces.ts'
import { createSim } from '../../game/sim.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BANK_A, BANK_B, BED_A, BED_B, CHAMBER_SAW, CORRIDOR, GROUND, HATCH_COL, LEDGE, LEVEL_META, LEVEL_ROWS, PISTON_COL, PLATE, ROW_A, SHAFT, SHAFT_TOP, SLOT_BELT, SLOT_PLATE, WALL_A, WALL_B } from './test-4-3.level.ts'
import { MAP, Pilot, RISE, RULES, firstCoin, playOn, playRoom, rise, rowA, rowB, throughSlot, works, type Way } from './test-4-3-player.ts'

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

/** The longest run of neighbouring numbers for which `good` holds, in steps of `step`. */
function widest(from: number, to: number, step: number, good: (n: number) => boolean): number {
  let best = 0
  let now = 0
  for (let n = from; n <= to; n += step) {
    now = good(n) ? now + step : 0
    best = Math.max(best, now)
  }
  return best
}

describe('test-4-3', () => {
  it('loads from its debug id, with a plain Echo and no rule but its standing cargo', () => {
    const resolved = resolveLevel('test-4-3')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-3')).toEqual({ cargo: LEVEL_META.cargo })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCrp?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['r', 1], ['p', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL], ['fast', FAST]] as const)('is cleared by a %s player', (_, way) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(30)
    expect(p.sim.frames / 60).toBeLessThan(40)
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
  it.each([['step 1', PLATE, GROUND], ['step 6', SLOT_PLATE, SLOT_BELT]] as const)('%s: wherever he stands on the plate, his Echo lies on the belt and travels off', (_, plate, row) => {
    for (const tall of [false, true]) {
      for (let col = plate.col; col <= plate.col + plate.cols - 0.76; col += 0.25) {
        const p = standing(col, plate.row, tall)
        expect(p.sim.player.grounded).toBe(true)
        p.step({ echoPressed: true })
        const echo = p.sim.field.echoes[0]
        const { x } = echo
        expect(echo.y + echo.h).toBe(row * TILE)
        p.wait(20)
        expect(echo.x - x, `from ${col}`).toBeGreaterThan(18)
      }
    }
  })

  it('step 2: the Echo goes in under the hatch and is cut, whatever the saw’s clock; who rides it stays outside with it', () => {
    for (let wait = 0; wait < SAW_PERIOD_F; wait += 9) {
      const p = standing(3, GROUND)
      p.wait(wait)
      p.sim.field.echoes.push({ x: 22 * TILE, y: GROUND * TILE - 4, w: 32, h: 4, life: 240 })
      let last = 0
      let lived = 0
      while (p.sim.field.echoes.length > 0) {
        last = p.sim.field.echoes[0].x
        lived += 1
        p.step()
      }
      expect(last + 32).toBeGreaterThan(CHAMBER_SAW[0] * TILE)
      expect(last).toBeLessThan((CHAMBER_SAW[1] + 1) * TILE)
      expect(lived).toBeLessThan(200)
    }
    for (const tall of [false, true]) {
      const p = standing(10.6, PLATE.row, tall)
      p.step({ echoPressed: true })
      p.until('the hatch', () => p.sim.field.echoes.length === 0, () => p.steer((p.sim.field.echoes[0]?.x ?? 0) + 10), 260)
      p.pass(23)
      for (let f = 0; f < 120; f++) p.step({ right: true })
      expect(p.sim.player.x + 12).toBe(HATCH_COL * TILE)
    }
  })

  it('no Echo comes through a saw: it needs longer than the blade is in', () => {
    // One tile of blade and the Echo's own 32 pixels, at the belt's one pixel a frame.
    expect(TILE + 32 - 1).toBeGreaterThan(SAW_PERIOD_F - SAW_CUT_F)
  })
})

describe('a late player', () => {
  // Every frame of these windows, for both sizes, is measured in the slow file.
  it('has at least a third of a second for every needed press', () => {
    const presses: readonly (readonly [string, number, number, (echoAt: number) => boolean])[] = [
      ['step 5', 14, 34, (echoAt) => works(standing(PISTON_COL + 0.6, 28), (q) => rise(q, { ...RISE, echoAt }))],
      ['step 6', 0, 100, (late) => works(standing(103.5, LEDGE), (q) => throughSlot(q, { late }))],
      ['step 7a', 17, 37, (echoAt) => works(standing(134, ROW_A), (q) => rowA(q, { fromCol: BED_A[0] - 1.5, echoAt }))],
      ['step 7b', 16, 36, (echoAt) => works(standing(149, BANK_A), (q) => rowB(q, { call: 175, echoAt }))],
      ['step 7b, the start', 145, 195, (call) => works(standing(149, BANK_A), (q) => rowB(q, { call, echoAt: 26 }))],
    ]
    for (const [what, first, last, good] of presses) {
      for (const at of [first, (first + last) / 2, last]) expect(good(at), `${what} at ${at}`).toBe(true)
      expect(last - first).toBeGreaterThanOrEqual(THIRD_F)
    }
  })

  it('needs no Echo for longer than three seconds', () => {
    for (const [col, row, go, on] of [
      [PISTON_COL + 0.6, 28, rise, LEDGE],
      [103.5, LEDGE, throughSlot, SHAFT_TOP],
      [134, ROW_A, rowA, BANK_A],
      [149, BANK_A, rowB, BANK_B],
    ] as const) {
      const p = standing(col, row)
      go(p)
      expect(p.feet).toBe(on * TILE)
      expect(p.sim.frames - p.echoes[0].at).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('step 7b: a start at any other moment leaves him on the Echo or the bank for a while, and he can try again', () => {
    for (let call = 0; call < 240; call += 40) {
      const p = standing(149, BANK_A, true)
      try {
        rowB(p, { call, echoAt: 26 })
      } catch {
        // Back at the flag or still in the bed: from there he goes on.
        p.wait(300)
        playOn(p, FAST)
        expect(p.sim.goalReached, `call ${call}`).toBe(true)
      }
      expect(p.sim.deaths).toBeLessThanOrEqual(1)
    }
  }, 20_000)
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
      for (const col of [92.6, 93.6, 94.6]) expect(pressAt(standing(col, 28), null, echoAt), `step 5 from ${col}, press at ${echoAt}`).toBe(true)
      for (const run of [false, true]) {
        for (const from of [138, 139, 140]) expect(pressAt(standing(131, ROW_A, false, run), from, echoAt), `step 7a from ${from}, press at ${echoAt}`).toBe(true)
        expect(pressAt(standing(148, BANK_A, false, run), 152.5, echoAt), `step 7b, press at ${echoAt}`).toBe(true)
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

  it('the coin of step 1 has a wide press, too', () => {
    const good = (echoAt: number): boolean => {
      const p = standing(20.2, GROUND)
      return works(p, (q) => firstCoin(q, echoAt)) && p.sim.relicCoins.collected === 1
    }
    expect(widest(0, 46, 1, good)).toBeGreaterThanOrEqual(THIRD_F)
  })
})

describe('the picture', () => {
  it.each([
    ['7a', 139, ROW_A, WALL_A, BANK_A],
    ['7b', 152.5, BANK_A, WALL_B, BANK_B],
  ] as const)('step %s: the tall blade is in it before he jumps', (_, col, row, wall, bank) => {
    const p = standing(col - 4, row)
    for (let f = 0; f < 200; f++) p.step(p.steer(col * TILE))
    const { x, y } = p.camera
    expect((wall + 1) * TILE).toBeLessThan(x + 398)
    // At least its lowest two tiles.
    expect((bank - 2) * TILE).toBeGreaterThanOrEqual(y)
  })
})

describe('the places to stand', () => {
  const places: { col: number; row: number }[] = []
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const free = [1, 2].every((up) => !isSolid(tileAt(MAP, col, row - up)) && tileAt(MAP, col, row - up) !== 'z')
      if (isSolid(tileAt(MAP, col, row)) && free) places.push({ col, row })
    }
  }

  it('leaves at least nine free rows over each of them', () => {
    expect(Math.min(...places.map(({ row }) => row))).toBe(BANK_B)
    expect(BANK_B).toBeGreaterThanOrEqual(9)
  })

  it('leads from each of them to the flag', () => {
    // The chamber is closed to him, and the last bank ends at the flag.
    const some = places.filter(({ col, row }) => col % 2 === 0 && !(row === GROUND && col >= HATCH_COL && col <= 33) && col < 168)
    for (const row of [GROUND, GROUND - 3, CORRIDOR, LEDGE, SHAFT_TOP, ROW_A, BANK_A, BANK_B]) expect(some.map((place) => place.row)).toContain(row)
    for (const { col, row } of some) {
      const p = standing(col + 0.1, row, true)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  }, 20_000)

  it('lets him out of both beds of blades again: Super he walks away with one hit', () => {
    for (const [cols, row, out] of [[BED_A, ROW_A, 'left'], [BED_B, BANK_A + 2, 'left']] as const) {
      for (let col = cols[0]; col <= cols[1]; col++) {
        const p = standing(col + 0.1, row, true)
        for (let f = 0; f < 110 && p.col >= cols[0] - 0.5; f++) p.step({ [out]: true, jump: f % 30 < 20, jumpPressed: f % 30 === 0 })
        expect([p.sim.deaths, p.col < cols[0]], `from ${col}`).toEqual([0, true])
      }
    }
  })
})
