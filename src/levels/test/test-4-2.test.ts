import { describe, expect, it } from 'vitest'
import { EEL_PERIOD_F, FAN_PERIOD_F } from '../../game/forces.ts'
import { createSim } from '../../game/sim.ts'
import { echoHoldsSwitch } from '../../game/switches.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H, logicalViewWidth } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { BRINK, DECK, EEL_1, EEL_2, FIRST, GATES, GROUND, LAST, LEVEL_ROWS, LOFT, PIT_WATER, POOL, STREAM, WALK } from './test-4-2.level.ts'
import { MAP, Pilot, RULES, brink, dive, grating, playOn, playRoom, pool, race, rideOut, swim, type Way } from './test-4-2-player.ts'

// Level 4-2's grey room, played through the real fixed step. What must not be possible is in
// `test-4-2.slow.test.ts`.

/** The 3-second rule: from leaving a needed Echo to the last landing, or to the gate. */
const LIMIT_F = 180
const CAREFUL: Way = { run: false, coins: false }

/** Pip at a place, small or Super. */
function standing(col: number, row: number, tall = false, run = false): Pilot {
  const p = new Pilot(run)
  const { player } = p.sim
  if (tall) {
    p.sim.power = 'super'
    player.h = SUPER_H
  }
  player.x = col * TILE
  player.y = row * TILE - player.h
  return p
}

/** Whether a try leads where it should, unhurt: the scripted players throw when it does not. */
function works(p: Pilot, go: (p: Pilot) => void): boolean {
  const { power } = p.sim
  try {
    go(p)
  } catch {
    return false
  }
  return p.sim.deaths === 0 && (power === 'small' || p.sim.power === power)
}

/** The frames in `from` to `to` that work, which must hang together, over the end of the clock too. */
function frames(from: number, to: number, step: number, tryAt: (frame: number) => boolean): number[] {
  const good: number[] = []
  for (let f = from; f < to; f += step) if (tryAt(f)) good.push(f)
  if (good.length > 0) expect(good.at(-1)! - good[0], 'no hole in between').toBe((good.length - 1) * step)
  return good
}

describe('test-4-2', () => {
  it('loads from its debug id, with a plain Echo and nothing else in the rules', () => {
    const resolved = resolveLevel('test-4-2')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-2')).toEqual({})
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCxZsD?'].map((ch) => [ch, count(ch)])).toEqual([['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 4], ['x', 1], ['Z', 3], ['s', 2], ['D', 2], ['?', 0]])
  })

  it.each([['careful, never running', false], ['fast', true]] as const)('is cleared by a %s player', (_, run) => {
    const p = playRoom({ run, coins: false })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture]).toEqual([true, 0, 0])
    expect(p.sim.frames / 60).toBeGreaterThan(30)
    expect(p.sim.frames / 60).toBeLessThan(45)
    // Steps 2, 4, 5, 6 and 7.
    expect(p.echoes).toHaveLength(5)
    if (!run) for (const { done } of p.echoes) expect(done).toBeLessThanOrEqual(LIMIT_F)
  })

  it('gives all three Relic Coins in one run', () => {
    const p = playRoom({ run: false, coins: true })
    expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, 3])
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replaceAll('C', '.'))), undefined, RULES))
    playOn(p, CAREFUL)
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})

describe.each([['small', false], ['Super', true]] as const)('a late player, %s', (_, tall) => {
  it('steps 2 and 5: may leave the Echo almost anywhere in the stream', () => {
    expect(frames(FIRST.from + 1, FIRST.end - 1.5, 0.5, (at) => works(standing(22, GROUND, tall), (p) => rideOut(p, { at })))).toHaveLength(23)
    expect(frames(EEL_1.from + 1, EEL_1.eel - 2, 0.5, (at) => works(standing(82, STREAM, tall), (p) => grating(p, { at })))).toHaveLength(20)
  })

  it('steps 2 and 5: has more than two seconds to jump off it', () => {
    for (const [col, row, at, to, top] of [[22, GROUND, FIRST.from + 3, FIRST.end + 1.5, DECK], [82, STREAM, EEL_1.from + 2, EEL_1.walk + 1.5, WALK]] as const) {
      const p = standing(col, row, tall)
      p.float(at, row)
      let good = 0
      for (; p.sim.field.echoes.length > 0; p.step()) {
        const q = new Pilot(false, cloneSim(p.sim))
        if (works(q, () => q.jump(to, 30)) && q.onSolid && q.row <= top) good += 1
      }
      expect(good).toBeGreaterThan(120)
    }
  })

  it('steps 4 and 7: may lose more than a second and a half on the way to the gate', () => {
    for (const late of [0, 30, 60, 90]) {
      expect(works(standing(63, DECK, tall), (p) => pool(p, { late })), `pool, ${late} late`).toBe(true)
      expect(works(standing(140, STREAM, tall), (p) => race(p, { late })), `race, ${late} late`).toBe(true)
    }
  })

  it('step 6: may set out on any of 80 frames in a row of the fan’s cycle', () => {
    const good = frames(0, FAN_PERIOD_F, 4, (call) => works(standing(122, STREAM, tall), (p) => brink(p, { call })))
    expect(good.length * 4).toBeGreaterThanOrEqual(80)
  })

  it('step 7: may set out on any of 110 frames in a row of the eel’s clock, from before the shock is over', () => {
    const good = frames(-120, EEL_PERIOD_F - 120, 5, (call) => works(standing(140, STREAM, tall), (p) => race(p, { call: (call + EEL_PERIOD_F) % EEL_PERIOD_F })))
    expect(good.length * 5).toBeGreaterThanOrEqual(110)
    expect(good).toContain(0)
  })

  it('step 5: may swim through the second eel’s water on any of 100 frames in a row of its clock', () => {
    const good = frames(-60, EEL_PERIOD_F - 60, 6, (call) => works(standing(105, STREAM, tall), (p) => swim(p, { call: (call + EEL_PERIOD_F) % EEL_PERIOD_F })) && call < 130)
    expect(good.length * 6).toBeGreaterThanOrEqual(100)
  })
})

describe('the streams', () => {
  it('step 5: the Echo he jumped from drifts on under the grating, and a shock destroys it', () => {
    const p = standing(82, STREAM)
    p.until('the clock', () => p.sim.frames % EEL_PERIOD_F === 60)
    grating(p)
    const [echo] = p.sim.field.echoes
    p.until('its end', () => p.sim.field.echoes.length === 0)
    expect(echo.life).toBeGreaterThan(0)
    expect(p.sim.deaths).toBe(0)
  })

  it('step 6: an Echo that comes too early waits at the brink until the fan turns', () => {
    const p = standing(122, STREAM)
    p.until('the clock', () => p.sim.frames % FAN_PERIOD_F === 90)
    p.float(BRINK.from + 1.4, STREAM)
    const [echo] = p.sim.field.echoes
    p.until('the blow against it', () => p.sim.frames % FAN_PERIOD_F === 160)
    const { x } = echo
    p.wait(40)
    expect(Math.abs(echo.x - x)).toBeLessThan(2)
    p.wait(60)
    expect(echo.x - x).toBeGreaterThan(40)
  })

  it('step 7: from the walk he sees his Echo, the eel, the switch and the gate until he is through', () => {
    const p = standing(140, STREAM)
    p.wait(1)
    const viewW = logicalViewWidth(1920, 1080)
    const step = p.step.bind(p)
    let hidden = 0
    let seen = 0
    p.step = (keys) => {
      step(keys)
      const [echo] = p.sim.field.echoes
      if (echo === undefined || p.row > WALK) return
      const { x, y } = p.camera
      const shows = (col: number, row: number): boolean => col * TILE >= x && col * TILE <= x + viewW && row * TILE >= y && row * TILE <= y + VIEW_H
      seen += 1
      if (![[echo.x / TILE, echo.y / TILE], [LAST.eel, STREAM + 1], [LAST.end - 2, WALK], [GATES[1] + 1, WALK - 1]].every(([col, row]) => shows(col, row))) hidden += 1
    }
    race(p)
    expect(seen).toBeGreaterThan(80)
    expect(hidden).toBe(0)
  })

  it('carries who lets go to a place where nothing hurts, except into the last eel', () => {
    for (const [col, row] of [[FIRST.from + 2, GROUND], [POOL.from + 1, DECK], [EEL_2.from + 1, STREAM], [BRINK.end + 3, PIT_WATER]] as const) {
      const p = standing(col, row)
      p.wait(1500)
      expect(p.sim.deaths, `from ${col}`).toBe(0)
    }
    // Out of the pit he comes up on the near bank without a key.
    const p = standing(BRINK.end + 3, PIT_WATER - 2)
    p.wait(1500)
    expect(Math.abs(p.row - STREAM)).toBeLessThan(0.1)
  })
})

describe('an Echo pressed while leaning on a wall', () => {
  /** Swim against the wall, press on `frame`. */
  function pressAt(col: number, row: number, frame: number): boolean {
    const p = standing(col, row)
    for (let f = 0; f < 90 + frame; f++) p.step({ right: true })
    p.step({ right: true, echoPressed: true })
    return p.echoes.length === 1
  }

  // He bobs by three eighths of a pixel, and with his feet out of the water the Echo sticks in the wall. The
  // water that goes on under the wall gives the Echo room on the other frames; without it there would be none.
  it.each([['the first stream', FIRST.end - 3, GROUND], ['the first eel’s stream', EEL_1.end - 2, STREAM]] as const)('works on every third frame at the end of %s', (_, col, row) => {
    const good = Array.from({ length: 30 }, (_, f) => pressAt(col, row, f)).filter(Boolean)
    expect(good.length).toBeGreaterThanOrEqual(10)
  })

  it('is possible within four frames of leaving any bank', () => {
    for (const [col, row] of [[FIRST.from, GROUND], [POOL.from, DECK], [EEL_1.from, STREAM], [BRINK.from, STREAM], [LAST.from, STREAM]] as const) {
      const p = standing(col - 0.9, row)
      p.until('the water', () => p.col >= col, () => ({ right: true }))
      for (let f = 0; f < 12; f++) p.step({ right: true })
      p.step({ echoPressed: true })
      expect(p.echoes, `at ${col}`).toHaveLength(1)
    }
  })
})

describe('the places to stand', () => {
  const places: { col: number; row: number; water: boolean }[] = []
  for (let row = 2; row < MAP.rows; row++) {
    for (let col = 1; col < MAP.cols - 1; col++) {
      const ch = tileAt(MAP, col, row)
      const free = !isSolid(tileAt(MAP, col, row - 1)) && !isSolid(tileAt(MAP, col, row - 2))
      const water = '~}{Z'.includes(ch)
      // Not inside a shut gate, and not in the water under the grating's wall: nobody sinks, so nobody gets there.
      if (!free || col === GATES[0] || col === GATES[1] || (col === EEL_1.end && row > WALK)) continue
      if (water || isSolid(ch) || ch === '=') places.push({ col, row, water })
    }
  }

  it('leaves at least nine free rows over each of them', () => {
    const top = Math.min(...places.filter(({ water }) => !water).map(({ row }) => row))
    expect(top).toBe(LOFT - 1)
    expect(top).toBeGreaterThanOrEqual(9)
  })

  it('leads from each of them, and from inside every stream, to the flag', () => {
    const some = places.filter(({ col, row }) => (col + row) % 3 === 0)
    for (const row of [GROUND, GROUND - 6, DECK, LOFT, STREAM, WALK, PIT_WATER]) expect(some.map((place) => place.row)).toContain(row)
    for (const { col, row, water } of some) {
      for (const tall of [false, true]) {
        const p = standing(col + 0.1, water ? row + 0.2 : row, tall)
        playOn(p, CAREFUL)
        expect([p.sim.goalReached, p.sim.deaths], `from ${col},${row}`).toEqual([true, 0])
      }
    }
  })
})

describe('a gate', () => {
  it('is open only while an Echo holds its switch, and shuts when the Echo has gone', () => {
    for (const [col, row, go] of [[63, DECK, pool], [140, STREAM, race]] as const) {
      const p = standing(col, row)
      p.wait(1)
      const step = p.step.bind(p)
      let open = 0
      p.step = (keys) => {
        step(keys)
        const { switches, field, player } = p.sim
        const door = switches.doors.find((d) => Math.abs(d.x - p.sim.player.x) < 20 * TILE)!
        if (!door.open) return
        open += 1
        const inside = player.x < door.x + door.w && player.x + 12 > door.x
        expect(inside || echoHoldsSwitch(switches, field.echoes)).toBe(true)
      }
      go(p)
      expect(open).toBeGreaterThan(0)
      // Too late: the Echo has gone.
      expect(works(standing(col, row), (q) => go(q, { late: 170 }))).toBe(false)
    }
  })

  it('is not passed by who does nothing but dive and walk', () => {
    const p = new Pilot()
    dive(p)
    expect(p.onSolid).toBe(true)
    const q = standing(POOL.walk, LOFT)
    for (let f = 0; f < 300; f++) q.step({ right: true, jump: f % 60 < 30, jumpPressed: f % 60 === 0 })
    expect(q.col).toBeLessThan(GATES[0])
  })
})
