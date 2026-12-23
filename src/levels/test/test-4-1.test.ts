import { describe, expect, it } from 'vitest'
import { FAN_PERIOD_F } from '../../game/forces.ts'
import { createSim } from '../../game/sim.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { FAN_GROUND, FAR_BANK, GROUND, HALL_BANK, LEFT_LEDGE, LEVEL_ROWS, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL } from './test-4-1.level.ts'
import { FAN_CALL, GAP, HALL, LIFTS, MAP, Pilot, RULES, cross, lift, playOn, playRoom, type Lift, type Way } from './test-4-1-player.ts'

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
    expect([...'SFicCtw?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['t', 1], ['w', 1], ['?', 0]])
  })

  it.each([['careful, never running', CAREFUL, 50], ['fast', FAST, 45]] as const)('is cleared by a %s player', (_, way, seconds) => {
    const p = playRoom(way)
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(30)
    expect(p.sim.frames / 60).toBeLessThan(seconds)
    // The two rides of step 3, the hall, the gap and the tall shaft, and the first ride for who takes it.
    expect(p.echoes).toHaveLength(way.direct ? 5 : 6)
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
    ['step 7', LIFTS.shaft, 127, SHAFT_FOOT, 90],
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

  it.each([['step 4', HALL, 74, GROUND], ['step 5', GAP, 93, FAN_GROUND]] as const)('%s: may start on any of 80 frames of the fan’s cycle, far more than a third of a second', (_, way, col, row) => {
    for (const tall of [false, true]) {
      const calls: number[] = []
      for (let call = 0; call < FAN_PERIOD_F; call += 4) if (works(() => cross(standing(col, row, tall), way, { call }))) calls.push(call)
      expect(calls.length * 4).toBeGreaterThanOrEqual(80)
      expect(calls.at(-1)! - calls[0]).toBe((calls.length - 1) * 4)
      expect(calls).toContain(FAN_CALL)
    }
  })

  it('step 4: whatever the moment, nothing hurts, and he comes down on the hall’s floor or its bank', () => {
    for (let call = 0; call < FAN_PERIOD_F; call += 5) {
      const p = standing(76.6, GROUND)
      p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
      p.jump(76.6, { hold: 30, echoAt: 28 })
      p.wait(500)
      expect([p.sim.deaths, p.onSolid, p.feet], `call ${call}`).toEqual([0, true, GROUND * TILE])
      if (call % 40 !== 0) continue
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths]).toEqual([true, 0])
    }
  })

  it('step 5: whoever chose the wrong moment steps back onto the ledge, whatever the fan does', () => {
    for (let call = 0; call < FAN_PERIOD_F; call += 5) {
      for (const stays of [0, 30, 60]) {
        const p = standing(96.6, FAN_GROUND)
        p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
        p.jump(96.6, { hold: 30, echoAt: 28 })
        p.wait(stays)
        // Once the Echo has carried him over the gap it is the far wind's.
        if (p.sim.player.x > 97.5 * TILE) continue
        p.stepTo(95)
        expect([p.sim.deaths, p.feet], `call ${call}, stays ${stays}`).toEqual([0, FAN_GROUND * TILE])
      }
    }
  })

  it('step 5: standing still on the Echo costs a life only for a fifth of the cycle, and never at once', () => {
    let lost = 0
    for (let call = 0; call < FAN_PERIOD_F; call += 5) {
      const p = standing(96.6, FAN_GROUND)
      p.until('the fan', () => p.sim.frames % FAN_PERIOD_F === call)
      p.jump(96.6, { hold: 30, echoAt: 28 })
      let up = false
      for (let f = 0; f < 500 && p.sim.deaths === 0; f++) {
        p.step()
        up ||= p.sim.player.onPlatform && p.feet <= FAR_BANK * TILE
        if (p.sim.deaths > 0) expect(f).toBeGreaterThan(180)
      }
      if (p.sim.deaths > 0 && !up) lost += 5
    }
    expect(lost).toBeLessThanOrEqual(FAN_PERIOD_F / 5)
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
    ['the right wall of the tall shaft’s foot', 137, SHAFT_FOOT, 'right'],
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
      for (const col of [134.7, 135.2, 135.6, 136, 136.5]) {
        const p = inShaft(col, tall)
        p.rideTo(SHAFT_TOP - 1)
      }
      for (const col of [130.8, 132, 133, 134, 137, 138, 139.2]) {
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
    for (const col of [134.8, 135.6, 136.4]) {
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
    // The upper window of the shaft is the highest.
    expect(Math.min(...places.map(({ row }) => row))).toBe(SHAFT_TOP - 1)
    expect(SHAFT_TOP - 1).toBeGreaterThanOrEqual(9)
  })

  it('leads from each of them to the flag', () => {
    const some = places.filter(({ col }) => col % 3 === 0)
    // Every floor is among them: the slab, the ledges, the steps down, the far bank and the windows.
    for (const row of [GROUND, GROUND - 5, LEFT_LEDGE, RIGHT_LEDGE, HALL_BANK, FAN_GROUND, FAR_BANK, SHAFT_FOOT, SHAFT_TOP, SHAFT_TOP - 1, WINDOW_SILL]) {
      expect(some.map((place) => place.row)).toContain(row)
    }
    for (const { col, row } of some) {
      const p = standing(col + 0.1, row)
      playOn(p, { ...CAREFUL, direct: true })
      expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
    }
  })

  it('catches a fall in the shafts of steps 3 and 7 on the floor below', () => {
    for (const [col, row, floor] of [[49, LEFT_LEDGE - 1, GROUND], [45, RIGHT_LEDGE - 2, LEFT_LEDGE], [135, SHAFT_TOP - 2, SHAFT_FOOT]] as const) {
      const p = standing(col, row)
      p.wait(200)
      expect([p.feet, p.sim.deaths]).toEqual([floor * TILE, 0])
    }
  })
})
