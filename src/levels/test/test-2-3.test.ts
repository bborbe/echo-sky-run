import { describe, expect, it } from 'vitest'
import { overlaps } from '../../game/enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isRigging, isSolid, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { decodeInputs } from '../replay-format.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import {
  BOT_LURE, HATCH_LURE, IDLE, MAP, MOMENT_LURE, RIDE_KEYS, RULES, Run, Watched, approach, beat1, beat2, beat3, beat4, beat5, beat6,
  feet, lure, mid, standingAt,
} from './test-2-3-player.ts'
import { COIN_RUN, SMALL_RUN } from './test-2-3.runs.ts'
import {
  BOOM_ROW, BOT, CARGO, DOCK_ROW, GULL_DOCK_ROW, HATCH, LEDGE_ROW, LEVEL_META, LEVEL_ROWS, LOW_LEDGE_ROW, MOMENT,
  QUAY_ROW, RIDE, RIDE_DECK_ROW, SHIP, SHIP_ROW,
} from './test-2-3.level.ts'

// Level 2-3's plain room, played through the real fixed step. The full sweeps and the search for ways round
// are in `test-2-3.slow.test.ts`.

const LIMIT_F = 180

const BEATS = [beat1, beat2, beat3, beat4, beat5, beat6] as const
const reached: SimState[] = []
/** The room as it is when beat `n` begins, played there once. */
function before(n: number): Run {
  if (reached.length === 0) {
    const run = new Run()
    for (const beat of BEATS) {
      reached.push(cloneSim(run.sim))
      beat(run)
    }
  }
  return new Run(cloneSim(reached[n - 1]))
}

function replay(keys: readonly SimInput[]): Run {
  const run = new Run()
  for (const input of keys) run.step(input)
  return run
}

interface Tried {
  /** Without a hit or a death. */
  readonly clean: boolean
  /** Frames from the last Echo's press until `past` holds. */
  readonly pastF: number
}

function attempt(n: number, beat: (run: Run) => void, past: (run: Run) => boolean): Tried {
  const run = before(n)
  const deaths = run.sim.deaths
  const watched = new Watched(run, past)
  try {
    beat(run)
  } catch {
    return { clean: false, pastF: -1 }
  }
  return { clean: run.hurtF === 0 && run.sim.deaths === deaths, pastF: watched.pastF }
}

const overHatch = (run: Run): boolean => feet(run.sim) <= HATCH.gullRow * TILE
const overBoom = (run: Run): boolean => feet(run.sim) <= MOMENT.gullRow * TILE
const onNet = (run: Run): boolean => run.sim.player.climb
/** The bot is three tiles away behind him, running after the ghost. */
const botAway = (run: Run): boolean =>
  run.sim.enemies.enemies.some((e) => e.kind === 'chaser-bot' && e.vx < 0 && run.sim.player.x - (e.x + e.w) > 3 * TILE)

describe('test-2-3', () => {
  it('loads from its debug id with its cargo, its Echo and its guarding gulls', () => {
    const resolved = resolveLevel('test-2-3')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([174, 76])
    expect(simRulesFor('test-2-3')).toEqual({ momentumEcho: true, echoByRunKey: true, gullGuards: true, cargo: CARGO })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?rkYn'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 5], ['?', 1], ['r', 1], ['k', 1], ['Y', 2], ['n', 1],
    ])
    expect(LEVEL_META.artKit.name).toBe('brasswater-harbour')
  })

  it('leads small Pip from start to goal by key presses, without a hit, a death or leaving the picture', () => {
    const run = replay(decodeInputs(SMALL_RUN))
    expect([run.sim.goalReached, run.sim.deaths, run.hurtF, run.sim.power, run.outOfPicture]).toEqual([true, 0, 0, 'small', 0])
  })

  it('lets one run take all three coins', () => {
    const run = replay(decodeInputs(COIN_RUN))
    expect([run.sim.goalReached, run.sim.deaths, run.hurtF, run.sim.relicCoins.collected, run.outOfPicture]).toEqual([true, 0, 0, 3, 0])
  })

  it.each([
    [1, 'beat 3, the hatch'],
    [2, 'beat 4, the bot'],
    [3, 'beat 5, the ride'],
    [4, 'beat 6, the moment'],
  ])('fails when the recorded run loses the bait of its Echo %i (%s)', (nth) => {
    const keys = decodeInputs(SMALL_RUN)
    const presses = keys.flatMap((k, i) => (k.echoPressed ? [i] : []))
    expect(presses).toHaveLength(4)
    const run = replay(keys.map((k, i) => (i === presses[nth - 1] ? { ...k, echoPressed: false } : k)))
    expect(run.hurtF > 0 || run.sim.deaths > 0).toBe(true)
    expect(run.sim.goalReached && run.sim.deaths === 0 && run.hurtF === 0).toBe(false)
  })
})

// Every press works 10 frames early and late, and from the Echo to safety takes 180 frames at most.
describe('the windows', () => {
  const clean = (n: number, beat: (run: Run) => void, past: (run: Run) => boolean): void => {
    const tried = attempt(n, beat, past)
    expect(tried.clean).toBe(true)
    expect(tried.pastF).toBeGreaterThan(0)
    expect(tried.pastF).toBeLessThanOrEqual(LIMIT_F)
  }
  const around = (at: number): number[] => [at - 10, at, at + 10]

  it.each(around(HATCH_LURE.echoAt))('beat 3, the Echo %i frames after the jump', (echoAt) => {
    clean(3, (run) => beat3(run, { ...HATCH_LURE, echoAt }), overHatch)
  })
  it.each([-10, 0, 10])('beat 3, a running jump %i frames off', (running) => {
    clean(3, (run) => beat3(run, { ...HATCH_LURE, running }), overHatch)
  })
  it.each([0, 10, 19])('beat 3, Up pressed %i frames after the Echo', (upAfter) => {
    clean(3, (run) => beat3(run, { ...HATCH_LURE, upAfter }), overHatch)
  })
  it.each([RIDE_KEYS.echoAt - 10, RIDE_KEYS.echoAt, RIDE_KEYS.echoAt + 10])('beat 5, the Echo %i frames after the jump', (echoAt) => {
    clean(5, (run) => beat5(run, { ...RIDE_KEYS, echoAt }), onNet)
  })
  it.each(around(50))('beat 5, the jump off the Echo %i frames after it', (leaveAt) => {
    clean(5, (run) => beat5(run, { ...RIDE_KEYS, leaveAt }), onNet)
  })
  it.each(around(MOMENT_LURE.echoAt))('beat 6, the Echo %i frames after the jump', (echoAt) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, echoAt }), overBoom)
  })
  it.each([-10, 0, 10])('beat 6, a running jump %i frames off', (running) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, running }), overBoom)
  })
  it.each([0, 10, 19])('beat 6, Up pressed %i frames after the Echo', (upAfter) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, upAfter }), overBoom)
  })
  it.each([10, 20, 30])('beat 4, the Echo sent back %i frames after the jump', (echoAt) => {
    clean(4, (run) => beat4(run, { ...BOT_LURE, echoAt }), botAway)
  })

  it.each([
    [3, 'the hatch', () => attempt(3, (run) => beat3(run, { ...HATCH_LURE, bait: false }), overHatch)],
    [5, 'the ride', () => attempt(5, (run) => beat5(run, { ...RIDE_KEYS, bait: false }), onNet)],
    [6, 'the moment', () => attempt(6, (run) => beat6(run, { ...MOMENT_LURE, bait: false }), overBoom)],
    [4, 'the bot', () => attempt(4, (run) => beat4(run, { ...BOT_LURE, bait: false }), botAway)],
  ])('beat %i, %s, fails with the same keys and no Echo', (_n, _name, tried) => {
    expect(tried().clean).toBe(false)
  })
})

describe('the gulls', () => {
  /** Lure as recorded, then stay put and watch the gull at `col` for `frames`. */
  function dive(n: 3 | 6, col: number): { run: Run; through: number; onPip: number; diveF: number; lowest: number } {
    const run = before(n)
    const gull = run.sim.enemies.enemies.find((e) => e.homeX === col * TILE)!
    const keys = n === 3 ? HATCH_LURE : MOMENT_LURE
    approach(run, keys)
    let through = 0
    let onPip = 0
    let diveF = 0
    let lowest = 0
    let entered = false
    for (let f = 0; f < 200; f++) {
      const p = run.sim.player
      entered ||= p.climb
      run.step(f <= keys.echoAt ? { right: true, jump: true, jumpPressed: f === 0, echoPressed: f === keys.echoAt } : entered ? { up: true } : { right: true, up: true })
      if ((gull.dive ?? 0) === 0) continue
      diveF += 1
      lowest = Math.max(lowest, gull.y)
      if (run.sim.field.echoes.some((e) => overlaps(gull, e))) through += 1
      if (overlaps(gull, { x: p.x, y: p.y, w: 12, h: p.h })) onPip += 1
    }
    return { run, through, onPip, diveF, lowest }
  }

  it('dives through the ghost and on into the sea in the moment, past nothing solid and never through Pip', () => {
    const { run, through, onPip, diveF, lowest } = dive(6, MOMENT.netCol)
    expect(through).toBeGreaterThan(0)
    expect([onPip, run.hurtF]).toEqual([0, 0])
    // It dives its whole time: nothing stops it.
    expect(diveF).toBeGreaterThanOrEqual(99)
    expect(lowest).toBeGreaterThan((QUAY_ROW + 2) * TILE)
    expect(lowest + 16).toBeLessThanOrEqual(LOW_LEDGE_ROW * TILE)
  })

  it('dives to the dock at the hatch, away from Pip', () => {
    const { run, onPip, diveF, lowest } = dive(3, HATCH.col)
    expect(diveF).toBeGreaterThan(20)
    expect([onPip, run.hurtF]).toEqual([0, 0])
    expect(lowest).toBeLessThanOrEqual((GULL_DOCK_ROW - 1) * TILE)
  })

  it.each([
    [3, HATCH.col, GULL_DOCK_ROW],
    [6, MOMENT.netCol, QUAY_ROW],
  ])('throws Pip down when he meets the one of beat %i, big and invincible from a hit as well', (n, col, floor) => {
    const run = before(n)
    const gull = run.sim.enemies.enemies.find((e) => e.homeX === col * TILE)!
    run.sim.power = 'super'
    run.sim.player.h = 26
    run.sim.invuln = 600
    run.sim.player.x = col * TILE + 2
    run.sim.player.y = gull.baseY + 10
    run.sim.player.climb = true
    let highest = run.sim.player.y
    for (let f = 0; f < 90; f++) {
      run.step({ up: true })
      highest = Math.min(highest, run.sim.player.y)
    }
    expect(highest).toBeGreaterThan(gull.baseY)
    expect(gull.dead).toBe(false)
    expect(run.sim.player.y).toBeGreaterThan(Math.min(floor * TILE - 27, gull.baseY + 16))
  })
})

describe('the ledge under the gap', () => {
  it.each([14, 22, 29])('lets him send the ghost again from there, %i frames after the jump', (echoAt) => {
    const run = standingAt(MOMENT.netFromCol * TILE - 14, LEDGE_ROW)
    lure(run, 'right', { echoAt })
    run.must('the net', () => run.sim.player.climb, { right: true, up: true }, 120)
    run.climbTo(MOMENT.gullRow + 1)
    run.must('through the boom', () => feet(run.sim) <= (BOOM_ROW - 1) * TILE, { up: true, right: true })
    expect([run.sim.deaths, run.hurtF]).toEqual([0, 0])
  })
})

describe('the edge of the next goal', () => {
  it.each([
    [1, 9 * TILE, DOCK_ROW, 11],
    [3, HATCH_LURE.from, GULL_DOCK_ROW, HATCH.netFromCol],
    [5, RIDE_KEYS.from, RIDE_DECK_ROW, RIDE.netCol],
    [6, MOMENT_LURE.from, QUAY_ROW, MOMENT.netFromCol],
  ])('is in the picture as beat %i begins', (n, x, _row, col) => {
    const run = before(n)
    run.walkTo(x)
    run.wait(60)
    expect(col * TILE + 8).toBeLessThanOrEqual(run.camera.x + run.camera.width)
  })
})

describe('no soft lock', () => {
  /** A seeded random player: it holds keys for a while, Up more often than not. */
  function wander(run: Run, seed: number, out: (sim: SimState) => boolean, frames = 30000): 'out' | 'died' | 'stuck' {
    let s = seed
    const next = (): number => (s = (s * 48271) % 2147483647)
    const deaths = run.sim.deaths
    let keys: Partial<SimInput> = {}
    let left = 0
    for (let f = 0; f < frames; f++) {
      if (left === 0) {
        left = 6 + (next() % 60)
        const dir = next() % 2
        const jump = next() % 3 === 0
        keys = { left: dir === 0, right: dir === 1, up: next() % 3 !== 0, jump, echoPressed: false }
        run.step({ ...keys, jumpPressed: jump })
      } else run.step({ ...keys, jumpPressed: false })
      left -= 1
      if (run.sim.deaths > deaths) return 'died'
      if (out(run.sim)) return 'out'
    }
    return 'stuck'
  }
  const stands = (sim: SimState, row: number): boolean => sim.player.grounded && !sim.player.onPlatform && feet(sim) <= row * TILE

  it.each([
    ['the dock behind the first stack', 30, DOCK_ROW, DOCK_ROW - 1],
    ['the dock under the gull’s deck, past the hatch', 74, GULL_DOCK_ROW, -1],
    ['the ledge under the gap', 133.5, LEDGE_ROW, QUAY_ROW],
    ['the low ledge under the net', 136, LOW_LEDGE_ROW, QUAY_ROW],
  ])('gets a random player off %s', (_name, col, row, outRow) => {
    for (const seed of [1, 7, 99]) {
      const run = standingAt(col * TILE, row)
      // From the dock under the gull's deck the way is back to the hatch, on foot.
      const out = outRow < 0 ? (sim: SimState) => sim.player.x < mid(HATCH.col) : (sim: SimState) => stands(sim, outRow)
      expect(wander(run, seed, out), `seed ${seed}`).not.toBe('stuck')
    }
  })
})

describe('the room above him', () => {
  it('leaves nine rows free over every place to stand or hang, the cargo at its highest included', () => {
    const solid = (col: number, row: number): boolean => isSolid(tileAt(MAP, col, row))
    const places: [number, number][] = []
    for (let col = 1; col < MAP.cols - 1; col++) {
      for (let row = 1; row < MAP.rows; row++) {
        const ch = tileAt(MAP, col, row)
        // A `?` block is a thing to hit from below, so it is no roof.
        if ((isSolid(ch) && !solid(col, row - 1)) || isOneWay(ch) || (isRigging(ch) && !isRigging(tileAt(MAP, col, row - 1)) && !solid(col, row - 1))) places.push([col, row])
      }
    }
    for (const c of CARGO) {
      if (c.look === 'ship') continue
      const top = c.row + (c.path.axis === 'y' ? Math.min(0, c.path.tiles) : 0)
      const reach = c.path.axis === 'x' ? Math.max(0, c.path.tiles) : 0
      for (let col = c.col; col < c.col + c.cols + reach; col++) places.push([col, top])
    }
    for (const [col, row] of places) {
      expect(row, `${col},${row}`).toBeGreaterThanOrEqual(9)
      for (let up = 1; up <= 9; up++) expect(solid(col, row - up) && tileAt(MAP, col, row - up) !== '?', `over ${col},${row}`).toBe(false)
    }
  })

  it('shows the gull and the next goal as he stands to jump', () => {
    for (const [n, keys, col, row] of [
      [3, HATCH_LURE, HATCH.col, HATCH.gullRow],
      [5, RIDE_KEYS, RIDE.gullCol, RIDE.gullRow],
      [6, MOMENT_LURE, MOMENT.netCol, MOMENT.gullRow],
    ] as const) {
      const run = before(n)
      approach(run, keys)
      run.wait(60)
      const { x, y, width } = run.camera
      expect((col + 1) * TILE, `beat ${n}`).toBeLessThanOrEqual(x + width)
      expect(row * TILE, `beat ${n}`).toBeGreaterThanOrEqual(y)
      expect((row + 1) * TILE, `beat ${n}`).toBeLessThanOrEqual(y + VIEW_H)
    }
  })

  it('puts Nimbus on the ship, behind every beat', () => {
    const sim = createSim(MAP, undefined, RULES)
    stepSim(sim, IDLE)
    const nimbus = sim.nimbus.nimbus!
    expect(nimbus.x).toBeGreaterThan(SHIP.fromCol * TILE)
    expect(nimbus.y).toBeLessThan(SHIP_ROW * TILE)
    expect(BOOM_ROW).toBeGreaterThan(SHIP_ROW)
    expect(BOT.col).toBeLessThan(SHIP.fromCol)
  })
})
