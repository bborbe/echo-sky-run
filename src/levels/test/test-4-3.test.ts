import { describe, expect, it } from 'vitest'
import { SAW_PERIOD_F } from '../../game/forces.ts'
import { findSaws } from '../../game/saw-blade.ts'
import { createSim } from '../../game/sim.ts'
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BANK_A, BELT_A, BLOCK, BLOCK_ROW, CORRIDOR, DRAFT, DRAFT_BANK, DRAFT_BANK_ROW, EXIT, EXIT_ROW, FEED_BELT, FEED_SPOT, GROUND, LEDGE, LEDGE_COL, LEVEL_META, LEVEL_ROWS, LONE_BELT, PISTON_COL, POST, RETURN, ROW_A, SAW_A, TROUGH_FLOOR, WALL_A } from './test-4-3.level.ts'
import { MAP, Pilot, RISE, RULES, feedDraft, fromBelow, lastFromBelow, lastRide, mount, outOfTrough, overBlock, playOn, playRoom, pullRide, rise, works, type Way } from './test-4-3-player.ts'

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
  it('loads from its debug id, with a plain Echo and no rule but its one hanging block', () => {
    const resolved = resolveLevel('test-4-3')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-3')).toEqual({ cargo: LEVEL_META.cargo })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCrp?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['r', 0], ['p', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL], ['fast', FAST]] as const)('is cleared by a %s player', (_, way) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(15)
    expect(p.sim.frames / 60).toBeLessThan(30)
  })

  it('claims its four flags one after the other, and it is step 6’s that makes him Super', () => {
    // The flag at the middle of the map does that, so the room's length decides which one it is.
    const p = new Pilot()
    const seen: (readonly [number, string])[] = []
    p.watch = () => {
      const { respawn, power } = p.sim
      const at = Math.floor(respawn.x / TILE)
      if (seen.at(-1)?.[0] !== at) seen.push([at, power])
    }
    playOn(p, CAREFUL)
    expect(seen.slice(1)).toEqual([[35, 'small'], [60, 'small'], [102, 'super'], [128, 'super']])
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
      ['step 5b', 15, 34, (echoAt) => works(standing(78, LEDGE), (q) => feedDraft(q, { echoAt }))],
      ['step 6', 15, 34, (echoAt) => works(standing(101.2, LEDGE, true), (q) => overBlock(q, { echoAt }))],
      ['step 7', 14, 34, (echoAt) => works(standing(128.5, ROW_A, true), (q) => lastRide(q, { echoAt }))],
    ]
    for (const [what, first, last, good] of presses) {
      for (const at of [first, Math.floor((first + last) / 2), last]) expect(good(at), `${what} at ${at}`).toBe(true)
      expect(last - first + 1).toBeGreaterThanOrEqual(THIRD_F)
    }
  })

  it('needs no Echo for longer than three seconds up to the next safe place', () => {
    for (const [col, row, go, on] of [
      [PISTON_COL + 0.6, 28, rise, LEDGE],
      [101.2, LEDGE, overBlock, EXIT_ROW],
    ] as const) {
      const p = standing(col, row, true)
      go(p)
      expect(p.feet).toBe(on * TILE)
      expect(p.sim.frames - p.echoes[0].at).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('step 6: may stand at the block for a second, and the Echo that comes out still lives for more than one and a half', () => {
    for (const echoAt of [16, 20, 25, 30, 33]) {
      const p = standing(101.2, LEDGE, true)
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
    for (let wait = 0; wait <= 80; wait += 4) expect(works(standing(101.2, LEDGE, true), (q) => overBlock(q, { wait })), `after ${wait}`).toBe(true)
  })

  it('step 7: works at every moment of the saw’s clock, and nobody has to hurry', () => {
    for (let wait = 0; wait < SAW_PERIOD_F; wait += 15) {
      const p = standing(128.5, ROW_A, true)
      p.wait(wait)
      expect(works(p, (q) => lastRide(q)), `after ${wait}`).toBe(true)
    }
    // The Echo rests at the wall for one whole cycle of the saw.
    const p = standing(128.5, ROW_A, true)
    const echo = mount(p, BELT_A[0] - 0.6, 24)
    p.until('it rests', () => echo.x === (WALL_A - 2) * TILE, () => p.steer(echo.x + 10), 200)
    expect(echo.life).toBeGreaterThanOrEqual(SAW_PERIOD_F)
  })
})

describe('step 5b', () => {
  it('the belt brings the Echo into the wind from every take-off up to its last tiles, small and Super', () => {
    for (const tall of [false, true]) {
      for (let from = FEED_BELT[0] - 1; from <= FEED_BELT[1] - 2; from += 1) {
        for (const echoAt of [16, 22, 28]) {
          const p = standing(78, LEDGE, tall)
          feedDraft(p, { from, echoAt })
          expect([p.feet, p.echoes.length, p.sim.deaths], `off at ${from}, press at ${echoAt}`).toEqual([DRAFT_BANK_ROW * TILE, 1, 0])
        }
      }
    }
  })

  it('it is the belt that brings it: over a still floor the same Echo hangs short of the wind', () => {
    const rows = LEVEL_ROWS.map((row, i) => (i === LEDGE ? row.slice(0, FEED_BELT[0]) + '#'.repeat(FEED_BELT[1] - FEED_BELT[0] + 1) + row.slice(FEED_BELT[1] + 1) : row))
    const p = new Pilot(false, createSim(parseLevel(rows), undefined, RULES))
    p.sim.player.x = 78 * TILE
    p.sim.player.y = LEDGE * TILE - p.sim.player.h
    p.wait(2)
    const echo = mount(p, FEED_BELT[0] - 1, 24)
    const { x, y } = echo
    p.wait(120)
    expect([echo.x, echo.y]).toEqual([x, y])
    expect(x + echo.w).toBeLessThan(DRAFT.fromCol * TILE)
  })

  it('nothing in it hurts, and who falls in the trough walks back and tries again', () => {
    for (const tall of [false, true]) {
      for (const col of [RETURN[0] + 0.2, 86, 90, 92.5]) {
        const p = standing(col, TROUGH_FLOOR, tall)
        playOn(p, CAREFUL)
        expect([p.sim.goalReached, p.sim.deaths], `from ${col}`).toEqual([true, 0])
      }
    }
  })

  it('after a real miss he gets out and up in the same run, also while the Echo of the first try is still there', () => {
    let twoAtOnce = 0
    for (const tall of [false, true]) {
      // Pressed too early the Echo runs along under the wind. He leaves it at once, or rides it to the belt's end and falls.
      for (const rides of [false, true]) {
        for (const echoAt of [5, 7, 9]) {
          const at = `${tall ? 'Super' : 'small'}, ${rides ? 'rides' : 'turns back'}, press at ${echoAt}`
          const p = standing(78, LEDGE, tall)
          p.pass(FEED_BELT[0] - 1)
          for (let t = 0; t <= echoAt; t++) p.step({ right: true, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
          const [first] = p.sim.field.echoes
          expect(first, at).toBeDefined()
          if (rides) p.until('the trough', () => p.onSolid && p.feet === TROUGH_FLOOR * TILE, () => ({ right: true }), 400)
          else p.until('back on the ledge', () => p.onSolid && p.feet === LEDGE * TILE && p.col < FEED_BELT[0] - 1.5, () => ({ left: true }), 400)
          expect(first.y, `${at}: the first one never came up`).toBeGreaterThan((DRAFT.toRow + 1) * TILE)
          if (rides) outOfTrough(p)
          p.watch = () => {
            if (p.echoes.length === 2 && p.echoes[1].at === p.sim.frames && p.sim.field.echoes.length === 2) twoAtOnce++
          }
          feedDraft(p)
          expect([p.feet, p.echoes.length, p.sim.deaths, p.sim.power], at).toEqual([DRAFT_BANK_ROW * TILE, 2, 0, tall ? 'super' : 'small'])
        }
      }
    }
    // The control: some of the second tries did begin beside the first Echo.
    expect(twoAtOnce).toBeGreaterThan(0)
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s he sees the top of the bank and the place he lands on, on the very frame he jumps off the Echo to it', (_, w) => {
    const width = logicalViewWidth(w, 1080)
    for (const tall of [false, true]) {
      for (const from of [FEED_BELT[0] - 1, FEED_BELT[0] + 1, FEED_BELT[1] - 2]) {
        const p = standing(LEDGE_COL + 0.5, LEDGE, tall)
        const { player, field } = p.sim
        // The view as the page has it: it settles where the page lets it settle.
        const camera = new Camera()
        camera.setViewWidth(width)
        let rode = false
        let seen = 0
        let right = 0
        p.watch = () => {
          camera.update(player.x, player.y, player.h, MAP.cols * TILE, MAP.rows * TILE, player.vx, viewSettles(player, field.echoes))
          const off = rode && !player.onPlatform && player.vy < 0
          if (off && p.feet < (DRAFT_BANK_ROW + 1) * TILE && seen === 0) {
            seen++
            const at = `${tall ? 'Super' : 'small'}, off at ${from}`
            expect(DRAFT_BANK_ROW * TILE, at).toBeGreaterThanOrEqual(camera.y)
            expect((DRAFT_BANK_ROW + 1) * TILE, at).toBeLessThanOrEqual(camera.y + VIEW_H)
            // In 4:3 the last of its five tiles may still lie outside.
            expect(DRAFT_BANK[1] * TILE - 1, at).toBeLessThanOrEqual(camera.x + width)
            right = camera.x + width
          }
          rode = player.onPlatform
        }
        feedDraft(p, { from })
        expect(seen).toBe(1)
        expect(player.x + PLAYER_W, 'where he landed was in the picture').toBeLessThanOrEqual(right)
      }
    }
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s, on the very frame he presses after a walk from the ledge, he sees the wind’s foot; and from the wind the bank', (_, w) => {
    const width = logicalViewWidth(w, 1080)
    for (const tall of [false, true]) {
      for (const from of [FEED_BELT[0] - 3, FEED_BELT[0] - 1, FEED_BELT[0] + 1]) {
        for (const echoAt of [16, 24, 34]) {
          const p = standing(LEDGE_COL + 0.5, LEDGE, tall)
          p.camera.setViewWidth(width)
          p.wait(60)
          p.watch = () => {
            if (p.echoes.length === 0 || p.sim.frames !== p.echoes[0].at) return
            const at = `${tall ? 'Super' : 'small'}, off at ${from}, press at ${echoAt}`
            // The whole width of the wind, down to under its lowest row.
            expect((DRAFT.toCol + 1) * TILE, at).toBeLessThan(p.camera.x + width)
            expect((DRAFT.toRow + 1) * TILE, at).toBeLessThan(p.camera.y + 224)
            expect(DRAFT.toRow * TILE, at).toBeGreaterThanOrEqual(p.camera.y)
          }
          feedDraft(p, { from, echoAt })
          expect(p.echoes).toHaveLength(1)
          expect((DRAFT_BANK[1] + 1) * TILE).toBeLessThan(p.camera.x + width)
          expect(p.outOfPicture).toBe(0)
        }
      }
    }
  })

  it('the painted Echo hangs where one works: one left just there is taken into the wind', () => {
    expect(LEVEL_META.artKit.echoSpots).toEqual([FEED_SPOT])
    const p = standing(FEED_SPOT.col - PLAYER_W / 2 / TILE, LEDGE)
    // His feet on the painted platform, in the air.
    p.sim.player.y = FEED_SPOT.row * TILE - p.sim.player.h
    p.step({ echoPressed: true })
    const echo = p.sim.field.echoes[0]!
    p.until('up in the wind', () => echo.y <= DRAFT_BANK_ROW * TILE, () => p.steer(echo.x + 10), 200)
    expect(p.sim.player.onPlatform).toBe(true)
  })
})

describe('step 6', () => {
  it('lets big Pip nowhere past the post but over the block, on his Echo or on foot, at any take-off and any press', () => {
    for (const run of [false, true]) {
      for (let from = LONE_BELT[0] - 1.4; from < POST - 0.7; from += 0.4) {
        for (let echoAt = 4; echoAt <= 44; echoAt += 2) {
          for (const held of [true, false]) {
            const p = standing(101.2, LEDGE, true, run)
            p.pass(from)
            for (let t = 0; t < 200 && p.sim.cargoRiding < 0; t++) {
              p.step({ right: true, sprint: run, jump: t < (held ? 60 : echoAt), jumpPressed: t === 0, echoPressed: t === echoAt })
              if (p.col > POST && p.feet > BLOCK_ROW * TILE) throw new Error(`he is below the block: off at ${from}, press at ${echoAt}`)
            }
          }
        }
      }
    }
  }, 20_000)

  it('sends the Echo through the slit from every take-off, up to the foot of the post', () => {
    for (let from = LONE_BELT[0] - 1; from < POST - 1; from += 0.5) {
      for (const echoAt of [15, 20, 25, 30, 34]) {
        const p = standing(101.2, LEDGE, true)
        const echo = mount(p, from, echoAt)
        // He rides up to the block, hops onto it, and looks after it.
        p.until('at the block', () => p.sim.player.x >= BLOCK[0] * TILE - PLAYER_W - 2, () => p.steer(echo.x + 10), 200)
        p.until('on the block', () => p.sim.cargoRiding >= 0, () => ({ right: true, jump: true, jumpPressed: p.sim.player.grounded }), 200)
        p.until('it rests in the open', () => echo.x >= (EXIT - 2) * TILE, () => p.steer((BLOCK[0] + 1) * TILE), 200)
        expect(echo.life, `off at ${from}, press at ${echoAt}`).toBeGreaterThan(90)
      }
    }
  })

  it('nothing in it hurts, whatever he does: he only walks, or jumps all the time', () => {
    for (const tall of [false, true]) {
      for (const sprint of [false, true]) {
        for (const hop of [1, 25, 60]) {
          const p = standing(101.2, LEDGE, tall)
          for (let f = 0; f < 500; f++) p.step({ right: true, sprint, jump: hop > 1 && f % hop < hop / 2, jumpPressed: hop > 1 && f % hop === 0 })
          expect([p.sim.deaths, tall && p.sim.power === 'small', p.col < EXIT + 3]).toEqual([0, false, true])
        }
      }
    }
  })

  it('who has fallen helps himself at the belt’s end with a fresh Echo, small and Super', () => {
    for (const tall of [false, true]) {
      for (const col of [106.2, 107, 108, 109, 110, 111, 112.5]) {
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
  it('step 7: nobody who leaves the exit in a sprint, or jumps off its edge, comes down in the pit', () => {
    for (const tall of [false, true]) {
      for (let late = 0; late < 90; late += 2) {
        const p = standing(EXIT, EXIT_ROW, tall, true)
        p.sim.player.vx = 3
        for (let f = 0; f < 130 && !(p.onSolid && p.feet === ROW_A * TILE); f++) p.step({ right: true, sprint: true, jump: f >= late, jumpPressed: f === late })
        expect([p.feet, p.col < BELT_A[0]], `jumps ${late} late`).toEqual([ROW_A * TILE, true])
      }
    }
  })

  it('step 7: who has come down on the belt goes up from the foot of the wall', () => {
    for (const col of [132.2, 134, 136, 137.5]) expect(works(standing(col, ROW_A, true), lastFromBelow), `from ${col}`).toBe(true)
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
      for (const col of [68.6, 69.6, 70.6]) expect(pressAt(standing(col, 28), null, echoAt), `step 5 from ${col}, press at ${echoAt}`).toBe(true)
      for (const run of [false, true]) {
        // Lower than that it would stand in the post.
        if (echoAt >= 15) expect(pressAt(standing(101.2, LEDGE, false, run), LONE_BELT[0] - 0.6, echoAt), `step 6, press at ${echoAt}`).toBe(true)
        expect(pressAt(standing(125, ROW_A, false, run), BELT_A[0] - 0.6, echoAt), `step 7, press at ${echoAt}`).toBe(true)
      }
    }
  })
})

describe('the picture', () => {
  it.each([
    ['5, from the flag', 60, GROUND, PISTON_COL + 1, GROUND - 5],
    ['6, from the flag', 102, LEDGE, EXIT, EXIT_ROW - 1],
    ['7, from the flag', 128, ROW_A, SAW_A[1], BANK_A - 3],
  ] as const)('step %s: what he has to know is in it before he jumps', (_, col, row, saw, blade) => {
    const p = standing(col - 2, row)
    for (let f = 0; f < 200; f++) p.step(p.steer(col * TILE))
    const { x, y } = p.camera
    expect((saw + 1) * TILE).toBeLessThan(x + 398)
    expect(blade * TILE).toBeGreaterThanOrEqual(y)
  })

  it('nothing pushes him back once he is up on the ledge, and step 7 begins with calm ground and a belt of two tiles', () => {
    for (let col = LEDGE_COL; col < LONE_BELT[0]; col++) {
      // In step 5b's own room there are boards and a belt too, but none that runs back.
      const room = col >= RETURN[0] && col <= DRAFT.toCol
      if (room) for (let row = 0; row < MAP.rows; row++) expect(tileAt(MAP, col, row), `${col},${row}`).not.toBe('<')
      else expect(tileAt(MAP, col, LEDGE)).toBe('#')
    }
    expect(Array.from({ length: 6 }, (_, i) => tileAt(MAP, 127 + i, ROW_A)).join('')).toBe('####>>')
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
    const some = places.filter(({ col }) => col % 2 === 0 && col < 149)
    for (const row of [GROUND, CORRIDOR, LEDGE, EXIT_ROW, BANK_A]) expect(some.map((place) => place.row)).toContain(row)
    for (const { col, row } of some) {
      const p = standing(col + 0.1, row, true)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  }, 20_000)
})
