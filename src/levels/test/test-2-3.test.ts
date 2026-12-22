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
  BOT_LURE, HATCH_LURE, HOPS, IDLE, MAP, MOMENT_LURE, RULES, Run, Watched, approach, beat1, beat2, beat3, beat4, beat5, beat6, feet,
  hopTo, leapKeys, mid, standingAt, HOP_DIRS,
} from './test-2-3-player.ts'
import { COIN_RUN, SMALL_RUN } from './test-2-3.runs.ts'
import {
  BOT, CARGO, DOCK_ROW, GULL_DOCK_ROW, HATCH, HOP, LEVEL_META, LEVEL_ROWS, MOMENT, QUAY_ROW, SHIP, SHIP_ROW,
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
/** In the rigging. */
const caught = (run: Run): boolean => run.sim.player.climb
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
    expect([...'SFiHcC?rkYn'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 0], ['H', 1], ['c', 3], ['C', 5], ['?', 1], ['r', 1], ['k', 1], ['Y', 1], ['n', 1],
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
    [3, 'beat 6, the moment'],
  ])('fails when the recorded run loses the bait of its Echo %i (%s)', (nth) => {
    const keys = decodeInputs(SMALL_RUN)
    const presses = keys.flatMap((k, i) => (k.echoPressed ? [i] : []))
    expect(presses).toHaveLength(3)
    const run = replay(keys.map((k, i) => (i === presses[nth - 1] ? { ...k, echoPressed: false } : k)))
    expect(run.hurtF > 0 || run.sim.deaths > 0).toBe(true)
  })

  it('shows HOLD UP TO CLIMB when he jumps at the hint stone before the first net', () => {
    expect(LEVEL_META.hint).toBe('HOLD UP TO CLIMB')
    const run = standingAt(8 * TILE + 2, DOCK_ROW)
    expect(run.sim.hintSeen).toBe(false)
    run.wait(20, { jump: true })
    run.wait(1, { jump: true, jumpPressed: true })
    run.wait(20, { jump: true })
    expect(run.sim.hintSeen).toBe(true)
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
  it.each([0, 5, 14])('beat 3, Up pressed %i frames after the Echo', (upAfter) => {
    clean(3, (run) => beat3(run, { ...HATCH_LURE, upAfter }), overHatch)
  })
  it.each([10, 20, 30])('beat 4, the Echo sent back %i frames after the jump', (echoAt) => {
    clean(4, (run) => beat4(run, { ...BOT_LURE, echoAt }), botAway)
  })
  it.each(around(MOMENT_LURE.echoAt))('beat 6, the Echo %i frames after the jump', (echoAt) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, echoAt }), caught)
  })
  // Nine frames late, not ten: by then he has run off the end of the quay.
  it.each([-10, 0, 9])('beat 6, a running jump %i frames off', (running) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, running }), caught)
  })
  // The leap: 43 frames wide, from 45 to 87 after the Echo.
  it.each([45, 66, 87])('beat 6, the leap off the Echo %i frames after it', (leaveAt) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, leaveAt }), caught)
  })
  it.each([4, 15, 30])('beat 6, a leap with jump held %i frames', (hold) => {
    clean(6, (run) => beat6(run, { ...MOMENT_LURE, hold }), caught)
  })

  it.each([
    [3, 'the hatch', () => attempt(3, (run) => beat3(run, { ...HATCH_LURE, bait: false }), overHatch)],
    [6, 'the moment', () => attempt(6, (run) => beat6(run, { ...MOMENT_LURE, bait: false }), caught)],
    [4, 'the bot', () => attempt(4, (run) => beat4(run, { ...BOT_LURE, bait: false }), botAway)],
  ])('beat %i, %s, fails with the same keys and no Echo', (_n, _name, tried) => {
    expect(tried().clean).toBe(false)
  })

  // NOT WANTED, and not solved: a sprint jump, braked in the air, an Echo left standing and a second jump off
  // it reach the rigging. This pins the gap so that it is not forgotten; closing it turns this test red.
  it('beat 6 can be passed with an Echo that stands still (known gap)', () => {
    const run = before(6)
    const p = run.sim.player
    run.walkTo(120 * TILE)
    run.until(() => p.x >= 2096, { right: true, sprint: true })
    let f = 0
    run.until(() => run.sim.field.echoes.length > 0, () => {
      const braking = f > 18
      const stand = braking && Math.abs(p.vx) <= 0.001 && p.vy > -1
      return { jump: f < 30, jumpPressed: f++ === 0, right: !braking, sprint: !braking, left: braking && p.vx > 0.05, echoPressed: stand }
    }, 90)
    expect(run.sim.field.echoes[0]?.vx ?? 0).toBe(0)
    run.until(() => p.grounded, {}, 40)
    let g = 0
    run.until(() => p.climb, () => ({ right: true, sprint: true, up: true, jump: g < 30, jumpPressed: g++ === 0 }), 150)
    expect(p.climb).toBe(true)
    expect(p.x).toBeGreaterThan(MOMENT.rigging.from * TILE - 12)
    expect([run.sim.deaths, run.hurtF]).toEqual([0, 0])
  })
})

describe('from net to net', () => {
  /** The room as beat 5 begins, holding the first net, then `n` leaps on. */
  function after(n: number): Run {
    const run = before(5)
    run.must('the first net', () => run.sim.player.climb, { right: true, up: true }, 300)
    for (let k = 1; k <= n; k++) expect(hopTo(run, k, HOPS[k - 1])).toBe(true)
    return run
  }

  it('is three leaps, no two alike: right and a little up, back left and far up, far right and down', () => {
    const [a, b, c] = HOP.nets
    expect(HOP_DIRS).toEqual(['right', 'left', 'right'])
    expect([b.col - a.col, c.col - b.col, HOP.quayFromCol - c.col]).toEqual([4, -3, 11])
    expect([a.top - b.top, b.top - c.top, c.top - QUAY_ROW]).toEqual([5, 10, -10])
  })

  // Up is never let go: from high on the net, jump and a direction reach the next place with a short press too.
  it.each([
    [1, 6, 0],
    [2, 1, 1],
    [3, 14, 2],
  ])('makes leap %i with any press of %i frames and more, up to %i rows below the top', (n, shortest, deepest) => {
    for (const hold of [shortest, 20, 40]) {
      for (let down = 0; down <= deepest; down++) {
        const run = after(n - 1)
        expect(hopTo(run, n, { hold, at: HOP.nets[n - 1].top + down }), `hold ${hold} at ${down}`).toBe(true)
        expect(run.sim.deaths).toBe(0)
      }
    }
  })

  it.each([0, 1, 2])('lets a miss after %i leaps fall to the ledge, which leads back to the first net', (n) => {
    const run = after(n)
    const p = run.sim.player
    run.step({ down: true, jump: true, jumpPressed: true })
    // Off the first net he may still come down on the deck he came from, which is as good.
    run.must('solid ground', () => p.grounded && (feet(run.sim) === HOP.ledgeRow * TILE || n === 0), {}, 300)
    run.walkTo(mid(HOP.nets[0].col))
    run.climbTo(HOP.nets[0].top)
    expect([run.sim.deaths, run.hurtF]).toEqual([0, 0])
  })

  it('reaches no net but the first from the ledge', () => {
    for (const net of HOP.nets.slice(1)) {
      const run = standingAt(mid(net.col), HOP.ledgeRow)
      for (let f = 0; f < 120; f++) run.step({ up: true, jump: f < 40, jumpPressed: f === 0 })
      expect(run.sim.player.climb && feet(run.sim) < HOP.nets[0].top * TILE, `net at ${net.col}`).toBe(false)
    }
  })

  // Without the run key nobody gets from the second net to the quay, past the third.
  it('cannot leave out the third net at a walk', () => {
    for (const hold of [4, 15, 40]) {
      const run = after(1)
      const p = run.sim.player
      run.climbTo(HOP.nets[1].top)
      const keys = leapKeys('right', hold)
      run.until(() => p.grounded, keys, 300)
      expect(feet(run.sim), `hold ${hold}`).toBeGreaterThan(QUAY_ROW * TILE)
    }
  })

  it('shows the next place as he stands to leap, and the ledge under the first two', () => {
    const run = after(0)
    const shows = (col: number, row: number): void => {
      expect(col * TILE, `col ${col}`).toBeLessThan(run.camera.x + run.camera.width)
      expect((col + 1) * TILE, `col ${col}`).toBeGreaterThan(run.camera.x)
      expect(row * TILE, `row ${row}`).toBeLessThan(run.camera.y + VIEW_H)
    }
    const [a, b, c] = HOP.nets
    for (const [n, to] of [[1, [b.col, b.top]], [2, [c.col, c.bottom]], [3, [HOP.quayFromCol, QUAY_ROW]]] as const) {
      run.climbTo(HOP.nets[n - 1].top)
      run.wait(60, { up: true })
      shows(to[0], to[1])
      if (n < 3) shows(a.col, HOP.ledgeRow)
      expect(hopTo(run, n, HOPS[n - 1])).toBe(true)
    }
  })
})

describe('the gulls', () => {
  /** Play the beat and watch its gull. */
  function watch(n: 3 | 6, col: number): { run: Run; through: number; diveF: number; lowest: number } {
    const run = before(n)
    const gull = run.sim.enemies.enemies.find((e) => e.homeX === col * TILE)!
    let through = 0
    let diveF = 0
    let lowest = 0
    const step = run.step.bind(run)
    run.step = (keys = {}): void => {
      step(keys)
      if ((gull.dive ?? 0) === 0) return
      diveF += 1
      lowest = Math.max(lowest, gull.y)
      if (run.sim.field.echoes.some((e) => overlaps(gull, e))) through += 1
    }
    if (n === 3) beat3(run)
    else beat6(run)
    return { run, through, diveF, lowest }
  }

  it('dives through the ghost and on down into the sea in the moment, and never through Pip', () => {
    const { run, through, diveF, lowest } = watch(6, MOMENT.gullCol)
    expect(through).toBeGreaterThan(0)
    expect(run.hurtF).toBe(0)
    // It dives its whole time: nothing stops it.
    expect(diveF).toBeGreaterThanOrEqual(99)
    expect(lowest).toBeGreaterThan(QUAY_ROW * TILE)
  })

  it('dives to the dock at the hatch, away from Pip', () => {
    const { run, diveF, lowest } = watch(3, HATCH.col)
    expect(diveF).toBeGreaterThan(10)
    expect(run.hurtF).toBe(0)
    expect(lowest).toBeLessThanOrEqual((GULL_DOCK_ROW - 1) * TILE)
  })

  it.each([
    [3, HATCH.col, GULL_DOCK_ROW],
    [6, MOMENT.gullCol, QUAY_ROW],
  ])('throws Pip down when he meets the one of beat %i, big and invincible from a hit as well', (n, col, floor) => {
    const run = before(n)
    const gull = run.sim.enemies.enemies.find((e) => e.homeX === col * TILE)!
    run.sim.power = 'super'
    run.sim.player.h = 26
    run.sim.invuln = 600
    run.sim.player.x = col * TILE + 2
    run.sim.player.y = gull.baseY + 10
    run.sim.player.climb = n === 3
    let highest = run.sim.player.y
    for (let f = 0; f < 40; f++) {
      run.step({ up: true })
      highest = Math.min(highest, run.sim.player.y)
    }
    expect(highest).toBeGreaterThan(gull.baseY)
    expect(gull.dead).toBe(false)
    expect(run.sim.player.y).toBeGreaterThan(Math.min(floor * TILE - 27, gull.baseY + 16))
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
  const off = (row: number) => (sim: SimState): boolean => feet(sim) <= row * TILE && (sim.player.climb || sim.player.grounded)

  it.each([
    ['the dock behind the first stack', 30, DOCK_ROW, off(DOCK_ROW - 3)],
    ['the dock under the gull’s deck, past the hatch', 74, GULL_DOCK_ROW, (sim: SimState) => sim.player.x < mid(HATCH.col)],
    ['the ledge under the first gap', 106, HOP.ledgeRow, off(HOP.ledgeRow - 4)],
    ['the ledge between the nets', 111, HOP.ledgeRow, off(HOP.ledgeRow - 4)],
    ['the ledge under the quay’s face', 114, HOP.ledgeRow, off(HOP.ledgeRow - 4)],
  ])('gets a random player off %s', (_name, col, row, out) => {
    for (const seed of [1, 7, 99]) expect(wander(standingAt(col * TILE, row), seed, out), `seed ${seed}`).not.toBe('stuck')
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
      // Under the deck of beat 3 there are seven: it reaches down to the gull, which has to be in the picture.
      const under = row === GULL_DOCK_ROW || (row === HATCH.gullRow && col >= HATCH.netFromCol && col <= HATCH.col)
      const free = under && col >= HATCH.fromCol && col <= HATCH.toCol ? 7 : 9
      for (let up = 1; up <= (row === HATCH.gullRow && under ? 0 : free); up++) {
        expect(solid(col, row - up) && tileAt(MAP, col, row - up) !== '?', `over ${col},${row}`).toBe(false)
      }
    }
  })

  it.each([
    [3, HATCH_LURE, HATCH.col, HATCH.gullRow],
    [6, MOMENT_LURE, MOMENT.gullCol, MOMENT.gullRow],
  ])('shows the whole gull of beat %i, two rows under the top edge, as he stands to jump', (n, keys, col, row) => {
    const run = before(n)
    approach(run, keys)
    run.wait(90)
    const { x, y, width } = run.camera
    expect(col * TILE).toBeGreaterThanOrEqual(x)
    expect((col + 1) * TILE).toBeLessThanOrEqual(x + width)
    expect(row * TILE - y).toBeGreaterThanOrEqual(2 * TILE)
    expect((row + 1) * TILE).toBeLessThanOrEqual(y + VIEW_H)
  })

  it('has two columns of the rigging in the picture while he is on the Echo, before the leap', () => {
    const run = before(6)
    let seen = -1
    let leapt = -1
    let onEcho = false
    const step = run.step.bind(run)
    run.step = (keys = {}): void => {
      step(keys)
      const { camera, sim } = run
      if (seen < 0 && camera.x + camera.width >= (MOMENT.rigging.from + 2) * TILE) {
        seen = run.keys.length
        onEcho = sim.field.echoes.length > 0
      }
      if (leapt < 0 && keys.jumpPressed === true && sim.field.echoes.length > 0) leapt = run.keys.length
    }
    beat6(run)
    expect(onEcho).toBe(true)
    expect(seen).toBeGreaterThan(0)
    expect(seen).toBeLessThan(leapt)
  })

  it('shows the line of pennants from her rigging at the quay’s end, and no flag on a pole before the ship', () => {
    const decor = LEVEL_META.artKit.decor ?? []
    expect(decor.filter((d) => d.kind === 'flagpole' && d.col < SHIP.fromCol)).toEqual([])
    const line = decor.find((d) => d.kind === 'flags' && d.col < MOMENT.rigging.from)
    if (line?.kind !== 'flags') throw new Error('no pennant line')
    expect(line.col + line.tiles).toBe(MOMENT.rigging.from)
    const run = before(6)
    approach(run, MOMENT_LURE)
    run.wait(90)
    expect(line.col * TILE + 2 * TILE).toBeLessThanOrEqual(run.camera.x + run.camera.width)
    expect(line.floorRow * TILE).toBeGreaterThan(run.camera.y + 2 * TILE)
  })

  it('puts Nimbus on the ship, behind every beat', () => {
    const sim = createSim(MAP, undefined, RULES)
    stepSim(sim, IDLE)
    const nimbus = sim.nimbus.nimbus!
    expect(nimbus.x).toBeGreaterThan(SHIP.fromCol * TILE)
    expect(nimbus.y).toBeLessThan(SHIP_ROW * TILE)
    expect(MOMENT.rigging.to).toBeLessThan(SHIP.fromCol)
    expect(BOT.col).toBeLessThan(SHIP.fromCol)
  })
})
