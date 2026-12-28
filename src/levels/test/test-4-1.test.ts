import { describe, expect, it } from 'vitest'
import { FAN_PERIOD_F } from '../../game/forces.ts'
import { echoRefusal } from '../../echo/echo.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, RUN_MAX, SPRINT_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../../render/camera.ts'
import { drawWindEdge } from '../../render/world.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { FAN_GROUND, FAR_BANK, GROUND, HALL_BANK, HANG, LEFT_LEDGE, LEVEL_META, LEVEL_ROWS, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL } from './test-4-1.level.ts'
import { FAN_CALL, HALL, IDLE, LIFTS, LOOP_CALL, MAP, Pilot, RULES, cross, hang, lift, loop, playOn, playRoom, type Lift, type Way } from './test-4-1-player.ts'
import { cloneSim } from '../../toolkit/reachability.ts'

// Level 4-1's grey room, played through the real fixed step. What must not be possible is in
// `test-4-1.slow.test.ts`.

/** The 3-second rule: from leaving a needed Echo to the last landing. */
const LIMIT_F = 180
const CAREFUL: Way = { run: false, coins: false, direct: false, hop: false }
const FAST: Way = { run: true, coins: false, direct: true, hop: true }

/** Pip standing at a place, small or Super. */
function standing(col: number, row: number, tall = false): Pilot {
  const p = new Pilot()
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

/** Whether a try leads where it should: the scripted players throw when it does not. */
function works(go: () => void): boolean {
  try {
    go()
    return true
  } catch {
    return false
  }
}

describe('test-4-1', () => {
  it('loads from its debug id, with a plain Echo and nothing else in the rules', () => {
    const resolved = resolveLevel('test-4-1')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-1')).toEqual({})
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCgw?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 5], ['g', 1], ['w', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL, 50], ['fast', FAST, 45]] as const)('is cleared by a %s player', (_, way, seconds) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(30)
    expect(p.sim.frames / 60).toBeLessThan(seconds)
    // The two rides of step 3, the hanging wind, the hall, the gap and the tall shaft, and the first ride for who takes it.
    expect(p.echoes).toHaveLength(way.direct ? 6 : 7)
    for (const { toSolid } of p.echoes) expect(toSolid).toBeLessThanOrEqual(LIMIT_F)
  })

  it('gives all three Relic Coins in one run', () => {
    const p = playRoom({ ...CAREFUL, coins: true })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replaceAll('C', '.'))), undefined, RULES))
    playOn(p, CAREFUL)
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})

describe('a late player', () => {
  const needed: readonly (readonly [string, Lift, number, number, number])[] = [
    ['step 1', LIFTS.first, 9, GROUND, 140],
    ['step 3, up to the left ledge', LIFTS.lower, 47, GROUND, 140],
    ['step 3, up to the right ledge', LIFTS.upper, 45, LEFT_LEDGE, 100],
    ['step 7', LIFTS.shaft, 149, SHAFT_FOOT, 90],
  ]

  it.each(needed)('%s: may press late in the jump, and may stay on the Echo', (_, ride, col, row, late) => {
    for (const tall of [false, true]) {
      // The Echo's press: anywhere in the jump, from right after it to just before he is down again.
      for (let echoAt = 4; echoAt <= 44; echoAt += 4) {
        expect(works(() => lift(standing(col, row, tall), { ...ride, hold: 30, echoAt })), `press at ${echoAt}`).toBe(true)
      }
      // Getting off: from the first frame it leads onto the ledge, how much longer he may wait.
      const p = standing(col, row, tall)
      p.walkTo(ride.col)
      p.jump(ride.col, ride)
      const good: number[] = []
      for (; p.sim.field.echoes.length > 0; p.step()) {
        const q = new Pilot(false, cloneSim(p.sim))
        if (works(() => q.stepTo(ride.toCol)) && q.feet < (ride.offRow + 1) * TILE) good.push(p.sim.frames)
      }
      expect(good.length, `tall ${tall}`).toBeGreaterThanOrEqual(late)
      expect(good.at(-1)! - good[0] + 1, 'no hole in between').toBe(good.length)
    }
  })

  it('step 4: may start on any of 80 frames of the fan’s cycle, far more than a third of a second', () => {
    for (const tall of [false, true]) {
      const calls: number[] = []
      for (let call = 0; call < FAN_PERIOD_F; call += 4) if (works(() => cross(standing(96, GROUND, tall), HALL, { call }))) calls.push(call)
      expect(calls.length * 4).toBeGreaterThanOrEqual(80)
      expect(calls.at(-1)! - calls[0]).toBe((calls.length - 1) * 4)
      expect(calls).toContain(FAN_CALL)
    }
  })

  it('step 4: whatever the moment, nothing hurts, and he comes down on the hall’s floor or its bank', () => {
    for (let call = 0; call < FAN_PERIOD_F; call += 5) {
      const p = standing(98.6, GROUND)
      p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
      p.jump(98.6, { hold: 30, echoAt: 28 })
      p.wait(500)
      expect([p.sim.deaths, p.onSolid, p.feet], `call ${call}`).toEqual([0, true, GROUND * TILE])
      if (call % 40 !== 0) continue
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths]).toEqual([true, 0])
    }
  })

  it('step 5: may start on any of 90 frames in a row, and press on any of 12 frames of the jump', () => {
    for (const tall of [false, true]) {
      // From the end of the still air on, over the turn of the clock.
      for (const echoAt of [24, 28, 32, 36]) {
        for (let call = -57; call <= 33; call += 6) {
          const p = standing(115, FAN_GROUND, tall)
          loop(p, { call: (call + FAN_PERIOD_F) % FAN_PERIOD_F, echoAt })
          expect(p.sim.deaths).toBe(0)
        }
      }
    }
  })

  it('step 5: fits in 180 frames from the Echo to the ledge, on any of 18 frames of the cycle', () => {
    for (let call = LOOP_CALL - 6; call <= LOOP_CALL + 12; call += 3) {
      const p = standing(115, FAN_GROUND)
      loop(p, { call })
      expect(p.echoes[0].toSolid, `call ${call}`).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('step 5: he may watch the fan from the edge as long as he likes, and it does not push him off', () => {
    const p = standing(119, FAN_GROUND)
    p.wait(2 * FAN_PERIOD_F)
    expect([p.sim.deaths, p.sim.player.x]).toEqual([0, 119 * TILE])
  })
})


/** Up to the lip's edge, jump, leave the Echo at `echoAt` frames, and stand on it. */
function hangToEcho(p: Pilot, echoAt: number): void {
  p.pass(HANG.lip.col + 0.3)
  for (let t = 0; t < 200; t++) {
    p.step({ right: t <= echoAt, jump: t <= echoAt, jumpPressed: t === 0, echoPressed: t === echoAt })
    if (t > 3 && p.sim.player.grounded) break
  }
  if (p.onSolid) throw new Error('hang: he missed his Echo')
}

describe('step 3b', () => {
  const LIP = HANG.lip.col
  it('takes an Echo left on any of 20 frames of a jump from the lip, small and Super', () => {
    for (const tall of [false, true]) {
      for (let echoAt = 20; echoAt <= 39; echoAt++) {
        const p = standing(65, HANG.lip.row, tall)
        hang(p, { from: LIP + 0.3, echoAt })
        expect([p.echoes.length, p.sim.deaths], `press at ${echoAt}`).toEqual([1, 0])
        expect(p.echoes[0].toSolid).toBeLessThanOrEqual(LIMIT_F)
      }
    }
  })

  it('a sample of presses (16, 28, 41): one hop within the 3-second rule and one late hop that still lands', () => {
    const landed = (p: Pilot): boolean => {
      if (!(p.sim.player.grounded && !p.sim.player.onPlatform && p.feet === HANG.bank.row * TILE)) return false
      try {
        p.stepTo(HANG.bank.fromCol + 2)
      } catch {
        return false
      }
      return p.feet === HANG.bank.row * TILE
    }
    for (const echoAt of [16, 28, 41]) {
      const at = `press ${echoAt}`
      // A hop as soon as the Echo is high enough to carry him over the bank's edge (a few frames into the rise).
      const p = new Pilot(false)
      p.sim.player.x = 65 * TILE
      p.sim.player.y = HANG.lip.row * TILE - p.sim.player.h
      p.wait(2)
      hangToEcho(p, echoAt)
      p.rideTo(HANG.bank.row + 3)
      p.jump(HANG.bank.fromCol + 2, { hold: 30 })
      expect(landed(p), at).toBe(true)
      expect(p.echoes[0].toSolid, at).toBeLessThanOrEqual(LIMIT_F)
      // And a late hop: waiting until the Echo is level with the bank, and 20 frames longer, still lands.
      for (const wait of [0, 20]) {
        const q = new Pilot(false)
        q.sim.player.x = 65 * TILE
        q.sim.player.y = HANG.lip.row * TILE - q.sim.player.h
        q.wait(2)
        hangToEcho(q, echoAt)
        q.rideTo(HANG.bank.row)
        for (let f = 0; f < wait; f++) q.step({ right: false })
        q.jump(HANG.bank.fromCol + 2, { hold: 30 })
        q.stepTo(HANG.bank.fromCol + 2)
        expect([q.feet, q.sim.deaths], `${at}, ${wait} frames after the bank's height`).toEqual([HANG.bank.row * TILE, 0])
      }
    }
  }, 30_000)

  it('leaves an Echo hanging that was left early, over the still air, and that costs the way back and nothing else', () => {
    for (const tall of [false, true]) {
      for (const echoAt of [8, 12, 16]) {
        const p = standing(65, HANG.lip.row, tall)
        p.pass(LIP - 0.5)
        for (let t = 0; t <= echoAt; t++) p.step({ right: true, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
        const echo = p.sim.field.echoes[0]
        const { y } = echo
        expect(echo.x + echo.w, `press at ${echoAt}`).toBeLessThanOrEqual(HANG.wind.fromCol * TILE)
        p.wait(200)
        expect(echo.y, 'it hangs where he left it').toBe(y)
        p.until('it is gone', () => p.sim.field.echoes.length === 0)
        playOn(p, { ...CAREFUL, direct: true })
        expect([p.sim.goalReached, p.sim.deaths]).toEqual([true, 0])
      }
    }
  })

  it('is back on the lip within four seconds after a wrong try, and the second one works beside the first Echo', () => {
    for (const tall of [false, true]) {
      for (const echoAt of [8, 12, 16, 20]) {
        const at = `${tall ? 'Super' : 'small'}, first press at ${echoAt}`
        const p = standing(65, HANG.lip.row, tall)
        const { player, field } = p.sim
        p.pass(LIP - 0.5)
        for (let t = 0; t <= echoAt; t++) p.step({ right: true, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
        const pressed = p.sim.frames
        // He runs on off it, down to the floor, and goes back up over the step.
        p.until('the floor', () => p.onSolid, () => ({ right: true }), 300)
        p.walkTo(HANG.step.col + 1.6)
        p.jump(HANG.step.col, { hold: 30 })
        p.jump(LIP - 1, { hold: 30 })
        expect([p.onSolid, p.feet], at).toEqual([true, HANG.lip.row * TILE])
        // Measured: 3.2 s at most.
        expect((p.sim.frames - pressed) / 60, at).toBeLessThan(4)
        expect(field.echoes, `${at}: the first one still hangs there`).toHaveLength(1)
        // Off the lip again. It hangs in his way: he comes down on it, jumps on, and presses as he comes down at the wind.
        p.pass(LIP + 0.3)
        for (let t = 0; t < 260 && !(player.onPlatform && p.echoes.length === 2); t++) {
          const steps = player.onPlatform && t > 3
          const down = player.vy > 0 && !player.grounded && player.x >= (HANG.wind.fromCol - 0.6) * TILE
          p.step({ right: true, jump: t < 40 || steps, jumpPressed: t === 0 || steps, echoPressed: down && p.echoes.length === 1 })
        }
        p.rideTo(HANG.bank.row - 0.5)
        p.jump(HANG.bank.fromCol + 2, { hold: 12 })
        expect([p.feet, p.sim.deaths], at).toEqual([HANG.bank.row * TILE, 0])
      }
    }
  })

  it('leads on from the higher bank at a walk: down to the floor and to the hall, with no hit, small Pip', () => {
    for (const run of [false, true]) {
      const p = standing(79, HANG.bank.row)
      p.wait(2)
      for (let f = 0; f < 900; f++) {
        p.step({ right: true, sprint: run })
        expect(p.sim.invuln, `hit at frame ${f}`).toBe(0)
        if (p.sim.player.grounded && !p.sim.player.onPlatform && p.feet === GROUND * TILE) break
      }
      expect([p.feet, p.sim.deaths]).toEqual([GROUND * TILE, 0])
      for (let f = 0; f < 600 && p.sim.player.x < 98 * TILE; f++) {
        p.step({ right: true, sprint: run })
        expect(p.sim.invuln, `hit on the way to the hall at frame ${f}`).toBe(0)
      }
      expect([p.sim.player.x >= 98 * TILE, p.sim.deaths]).toEqual([true, 0])
    }
  })

  it('draws the line of the hanging wind on the very pixel where the wind takes an Echo along', () => {
    expect(LEVEL_META.artKit.windEdge).toBe(HANG.wind.fromCol)
    const drawn: number[][] = []
    const ctx = { fillStyle: '', globalAlpha: 1, fillRect: (...r: number[]) => drawn.push(r) }
    drawWindEdge(ctx as unknown as CanvasRenderingContext2D, MAP, HANG.wind.fromCol)
    const left = Math.min(...drawn.map(([x]) => x!))
    const foot = Math.max(...drawn.map(([, y, , h]) => y! + h!))
    /** Whether the wind takes an Echo along that he leaves in the air with his middle at `x` and his feet at `y`. */
    const rises = (x: number, y: number): boolean => {
      const p = standing(65, HANG.lip.row)
      p.sim.player.x = x - PLAYER_W / 2
      p.sim.player.y = y - p.sim.player.h
      p.step({ echoPressed: true })
      const [echo] = p.sim.field.echoes
      const from = echo!.y
      p.wait(20)
      return echo!.y < from - 10
    }
    // The Echo reaches 16 px to either side of his middle, and lies with its top at his feet.
    expect([rises(left - 16, foot - 40), rises(left - 15, foot - 40)]).toEqual([false, true])
    expect([rises(left + 24, foot), rises(left + 24, foot - 1)]).toEqual([false, true])
  })

  it('keeps the board off the wind’s lower left corner, and on a running jump off the lip: C as he passes it carries him to the bank, three frames early or late too', () => {
    const { col, row } = HANG.spot
    // The board is 44 px wide and 50 high, 26 of them over its line.
    expect(col * TILE - 22).toBeGreaterThanOrEqual((HANG.wind.fromCol + 0.5) * TILE)
    expect(row * TILE + 24).toBeLessThan((HANG.wind.toRow + 1) * TILE)
    // The plain jump of a player who comes along the lip and holds jump, with no run key, which this step never asks for.
    // It passes the painted Echo at 3.1 px, 34 frames after he leaves the ground.
    const jump = (echoAt: number): { off: number; up: boolean } => {
      const p = standing(65, HANG.lip.row)
      p.pass(HANG.lip.col + 0.5)
      for (let t = 0; t < echoAt; t++) p.step({ right: true, jump: t < 30, jumpPressed: t === 0 })
      const off = Math.hypot(p.sim.player.x + PLAYER_W / 2 - col * TILE, p.feet - row * TILE)
      p.step({ right: true, echoPressed: true })
      return { off, up: works(() => p.rideTo(HANG.bank.row)) && p.sim.player.onPlatform }
    }
    const offs = Array.from({ length: 50 }, (_, t) => jump(t).off)
    const at = offs.indexOf(Math.min(...offs))
    expect(offs[at]).toBeLessThan(5)
    for (let echoAt = at - 3; echoAt <= at + 3; echoAt++) expect(jump(echoAt).up, `C on frame ${echoAt}`).toBe(true)
  })

  it('shows the Echo where one works, with ten pixels to spare on either side: one left there comes up to the bank, small and Super', () => {
    expect(LEVEL_META.artKit.echoSpots).toEqual([HANG.spot])
    for (const tall of [false, true]) {
      for (const off of [-10, 0, 10]) {
        const p = standing(65, HANG.lip.row, tall)
        p.sim.player.x = HANG.spot.col * TILE - PLAYER_W / 2 + off
        p.sim.player.y = HANG.spot.row * TILE - p.sim.player.h
        p.step({ echoPressed: true })
        p.rideTo(HANG.bank.row - 0.5)
        expect(p.sim.player.onPlatform, `${tall ? 'Super' : 'small'}, ${off} px beside it`).toBe(true)
      }
    }
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s he sees himself, the foot of the wind and the top of the bank on the very frame he presses', (_, w) => {
    const width = logicalViewWidth(w, 1080)
    for (const tall of [false, true]) {
      for (const echoAt of [20, 30, 39]) {
        const p = standing(65, HANG.lip.row, tall)
        p.camera.setViewWidth(width)
        // He has come down the tower and stands on the lip's first tiles for a moment.
        p.wait(45)
        p.pass(LIP + 0.3)
        for (let t = 0; t <= echoAt; t++) p.step({ right: true, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
        const at = `press at ${echoAt}`
        expect((HANG.wind.toRow + 1) * TILE, at).toBeLessThanOrEqual(p.camera.y + VIEW_H)
        expect((HANG.bank.fromCol + 1) * TILE, at).toBeLessThanOrEqual(p.camera.x + width)
        expect(HANG.bank.row * TILE, at).toBeGreaterThanOrEqual(p.camera.y)
        expect(p.sim.player.x, at).toBeGreaterThanOrEqual(p.camera.x)
        expect(p.outOfPicture, at).toBe(0)
      }
    }
  })
})

describe('the lip before the hanging wind', () => {
  // An Echo is ten pixels wider than Pip on each side: a wall beside the place where he needs it would refuse it.
  // The bank's own side does so for its last ten pixels: a sprinter who presses late, against the bank, is refused.
  // One test per size and way: all six together take longer than a test should on GitHub.
  const WAYS = [['standing', 0], ['running', RUN_MAX], ['at a sprint', SPRINT_MAX]] as const
  it.each([false, true].flatMap((tall) => WAYS.map(([way, vx]) => [tall ? 'Super' : 'small', way, tall, vx] as const)))('refuses the Echo for a wall only within ten pixels of the bank’s side: every pixel of the lip, %s, %s', (who, way, tall, vx) => {
    for (let x = 64 * TILE; x < (HANG.lip.col + 1) * TILE; x++) {
      const sim = createSim(MAP, undefined, RULES)
      const { player } = sim
      if (tall) {
        sim.power = 'super'
        player.h = SUPER_H
      }
      Object.assign(player, { x, y: HANG.lip.row * TILE - player.h, vx, grounded: true, meter: METER_MAX })
      for (let t = 0; t < 60; t++) {
        stepSim(sim, { ...IDLE, right: vx > 0, sprint: vx === SPRINT_MAX, jump: true, jumpPressed: t === 0 })
        // Down to the wind's foot: an Echo left lower does not rise.
        if (sim.player.vy > 0 && sim.player.y + sim.player.h > (HANG.wind.toRow + 1) * TILE) break
        if (t < 2 || sim.player.x + PLAYER_W + 10 > HANG.bank.fromCol * TILE) continue
        const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
        expect(echoRefusal(sim.field, box, MAP, false, sim.player.grounded), `${who}, ${way}, x ${x}, frame ${t}`).toBeNull()
      }
    }
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s wind and bank are in the picture at the press when he comes straight down from the tower', (_, w) => {
    const width = logicalViewWidth(w, 1080)
    for (const tall of [false, true]) {
      for (const run of [false, true]) {
        for (const echoAt of [16, 28, 41]) {
          const p = standing(49, RIGHT_LEDGE, tall)
          p.camera.setViewWidth(width)
          p.run = run
          p.until('the lip', () => p.onSolid && p.feet === HANG.lip.row * TILE, () => ({ right: true, sprint: run }))
          p.pass(HANG.lip.col - 0.6)
          for (let t = 0; t <= echoAt; t++) p.step({ right: true, sprint: run, jump: true, jumpPressed: t === 0, echoPressed: t === echoAt })
          const at = `${tall ? 'Super' : 'small'}, ${run ? 'at a sprint' : 'running'}, press at ${echoAt}`
          expect((HANG.wind.toRow + 1) * TILE, at).toBeLessThanOrEqual(p.camera.y + VIEW_H)
          expect(HANG.bank.row * TILE, at).toBeGreaterThanOrEqual(p.camera.y)
          expect((HANG.bank.fromCol + 1) * TILE, at).toBeLessThanOrEqual(p.camera.x + width)
          expect(p.sim.player.x, at).toBeGreaterThanOrEqual(p.camera.x)
        }
      }
    }
  })
})

describe('getting on and off', () => {
  /** Run at a wall, stand against whatever stops him, jump, and press on frame `echoAt` with the key still held or let go. */
  function pressAt(col: number, row: number, way: 'left' | 'right', echoAt: number, held: boolean): boolean {
    const p = standing(col, row)
    for (let f = 0; f < 90; f++) p.step({ [way]: true })
    for (let t = 0; t <= echoAt; t++) p.step({ [way]: held, jump: t < 30, jumpPressed: t === 0, echoPressed: t === echoAt })
    return p.echoes.length === 1
  }

  it.each([
    ['the right wall of the tower’s foot', 49, GROUND, 'right'],
    ['the left wall of its ledge', 45, LEFT_LEDGE, 'left'],
    ['the right wall of the tall shaft’s foot', 159, SHAFT_FOOT, 'right'],
  ] as const)('leaves an Echo room for a player who leans on %s', (_, col, row, way) => {
    for (let echoAt = 5; echoAt <= 36; echoAt++) expect(pressAt(col, row, way, echoAt, false), `let go, press at ${echoAt}`).toBe(true)
    for (let echoAt = 5; echoAt <= 24; echoAt++) expect(pressAt(col, row, way, echoAt, true), `held, press at ${echoAt}`).toBe(true)
  })

  /** Leave an Echo at the foot of the tall shaft. */
  function inShaft(col: number, tall = false): Pilot {
    const p = standing(col, SHAFT_FOOT, tall)
    p.jump(col, { hold: 20, echoAt: 16 })
    return p
  }

  it('step 7: only an Echo left below the opening goes up; any other stops under the ceiling, and he tries again', () => {
    for (const tall of [false, true]) {
      for (const col of [156.7, 157.2, 157.6, 158, 158.5]) {
        const p = inShaft(col, tall)
        p.rideTo(SHAFT_TOP - 1)
      }
      for (const col of [152.8, 154, 155, 156, 159, 160, 161.2]) {
        const p = inShaft(col, tall)
        p.wait(100)
        expect(p.feet, `from ${col}`).toBeGreaterThan((SHAFT_FOOT - 6) * TILE)
        p.wait(200)
        playOn(p, { ...CAREFUL, direct: true })
        expect([p.sim.goalReached, p.sim.deaths]).toEqual([true, 0])
      }
    }
  })

  it('step 7: who holds left while the window goes by is in it, from more than a second of the ride', () => {
    for (const col of [156.8, 157.6, 158.4]) {
      const p = inShaft(col)
      let good = 0
      for (; p.feet > (SHAFT_TOP - 1) * TILE; p.step()) {
        const q = new Pilot(false, cloneSim(p.sim))
        for (let f = 0; f < 120 && !q.onSolid; f++) q.step({ left: true })
        if (q.feet === WINDOW_SILL * TILE) good += 1
      }
      expect(good, `from ${col}`).toBeGreaterThanOrEqual(60)
    }
  })

  it('step 1: a step to the right is enough to reach the slab, wherever in the wind he left the Echo', () => {
    for (const col of [10.2, 10.8, 11.4, 12, 12.6]) {
      const p = standing(col, GROUND)
      p.jump(col, { hold: 20, echoAt: 14 })
      p.rideTo(GROUND - 7)
      for (let f = 0; f < 90 && !p.onSolid; f++) p.step({ right: true })
      expect(p.feet, `from ${col}`).toBe((GROUND - 5) * TILE)
    }
  })
})

describe('the places to stand', () => {
  const places: { col: number; row: number }[] = []
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const free = !isSolid(tileAt(MAP, col, row - 1)) && !isSolid(tileAt(MAP, col, row - 2))
      if (isSolid(tileAt(MAP, col, row)) && free) places.push({ col, row })
    }
  }

  it('leaves at least nine free rows over each of them', () => {
    expect(Math.min(...places.map(({ row }) => row))).toBe(SHAFT_TOP)
    expect(SHAFT_TOP).toBeGreaterThanOrEqual(9)
  })

  const some = places.filter(({ col }) => col % 3 === 0)

  it('has every floor among the places tried: the slab, the ledges, the steps down, the far bank and the windows', () => {
    for (const row of [GROUND, GROUND - 5, LEFT_LEDGE, RIGHT_LEDGE, HANG.lip.row, HANG.step.row, HANG.bank.row, HALL_BANK, FAN_GROUND, FAR_BANK, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL]) {
      expect(some.map((place) => place.row)).toContain(row)
    }
  })

  // In eight parts, each every eighth place: one test of them all takes longer than a test may on GitHub.
  it.each([0, 1, 2, 3, 4, 5, 6, 7])('leads from each of them to the flag, part %i of 0 to 7', (part) => {
    for (const { col, row } of some.filter((_, i) => i % 8 === part)) {
      const p = standing(col + 0.1, row)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  })

  it('catches a fall in the shafts of steps 3 and 7 on the floor below', () => {
    for (const [col, row, floor] of [[49, LEFT_LEDGE - 1, GROUND], [45, RIGHT_LEDGE - 2, LEFT_LEDGE], [157, SHAFT_TOP - 2, SHAFT_FOOT]] as const) {
      const p = standing(col, row)
      p.wait(200)
      expect([p.feet, p.sim.deaths]).toEqual([floor * TILE, 0])
    }
  })
})
