import { describe, expect, it } from 'vitest'
import type { SimInput, SimState } from '../../game/sim.ts'
import { PLAYER_W, RUN_MAX, TILE } from '../../physics/constants.ts'
import { ECHO_W } from '../../echo/echo.ts'
import { isOneWay, isRigging, isSolid, tileAt } from '../../physics/tilemap.ts'
import { DEPART_H, DEPART_W, SHIP_FIT, shipReady } from '../../render/art/departure.ts'
import { VIEW_H } from '../../render/camera.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import type { HarbourKit } from '../art-kit.ts'
import { decodeInputs } from '../replay-format.ts'
import { resolveLevel } from '../resolve.ts'
import { showsSignText } from '../sign-text.ts'
import { simRulesFor } from '../sim-rules.ts'
import {
  BEATS, CATCH, DEPARTURE, FERRY, MAP, MESSENGER, Run, beat2, beat4, beat5, beat6, climbOut, feet, launch, mid, missAndReturn, returnToDock, standingAt, toBox,
  boardShip, hopAboard, type Keys,
} from './test-2-4-player.ts'
import { COIN_RUN, SMALL_RUN } from './test-2-4.runs.ts'
import {
  CARGO, CARGO_INDEX, DOCK_ROW, GATE, GOODS_ROW, LEDGE_ROW, LEVEL_META, LEVEL_ROWS, LIFT, MOMENT, PRACTICE, SHALLOWS_ROW, WATER, YARD, YARD_ROW,
} from './test-2-4.level.ts'

// Level 2-4's plain room, played through the real fixed step. The sweeps of its two departures are in
// `test-2-4.slow.test.ts`.

const LIMIT_F = 180
const KIT = LEVEL_META.artKit as HarbourKit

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

/** Frames from the last Echo's press until `past` first holds, noted while the run goes on. */
function noting(run: Run, past: () => boolean): () => number {
  let at = -1
  const step = run.step.bind(run)
  run.step = (keys: Keys = {}): void => {
    step(keys)
    if (keys.echoPressed === true) at = -1
    if (at < 0 && run.echoAt.length > 0 && past()) at = run.sinceEcho()
  }
  return () => at
}

describe('test-2-4', () => {
  it('loads from its debug id with its cargo and its Echo, and without a guarding gull', () => {
    const resolved = resolveLevel('test-2-4')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([316, 39])
    expect(simRulesFor('test-2-4')).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?pbxsDkrH'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 6], ['?', 1], ['p', 1], ['b', 2], ['x', 1], ['s', 1], ['D', 1], ['k', 0], ['r', 0], ['H', 0],
    ])
    expect(LEVEL_META.artKit.name).toBe('brasswater-harbour')
  })

  it('leads small Pip from start to goal by key presses in under a minute, without a hit, a death or leaving the picture', () => {
    const keys = decodeInputs(SMALL_RUN)
    const run = replay(keys)
    expect([run.sim.goalReached, run.sim.deaths, run.hurtF, run.sim.power, run.outOfPicture]).toEqual([true, 0, 0, 'small', 0])
    expect(keys.length).toBeLessThan(60 * 60)
    expect(keys.length).toBeGreaterThan(40 * 60)
  })

  it('lets one run take all three coins', () => {
    const run = replay(decodeInputs(COIN_RUN))
    expect([run.sim.goalReached, run.sim.deaths, run.hurtF, run.sim.relicCoins.collected, run.outOfPicture]).toEqual([true, 0, 0, 3, 0])
  })

  it.each([
    [1, 'the ferry'],
    [2, 'the messenger'],
    [3, 'the practice'],
    [4, 'the way out'],
    [5, 'the last departure'],
  ])('does not reach the goal when the recorded run loses its Echo %i (%s)', (nth) => {
    const keys = decodeInputs(SMALL_RUN)
    const presses = keys.flatMap((k, i) => (k.echoPressed ? [i] : []))
    expect(presses).toHaveLength(5)
    expect(replay(keys.map((k, i) => (i === presses[nth - 1] ? { ...k, echoPressed: false } : k))).sim.goalReached).toBe(false)
  })
})

// Whatever is done on one Echo takes 180 frames at most, and every press has room.
describe('one Echo, 180 frames', () => {
  const fits = (got: number): void => {
    expect(got).toBeGreaterThan(0)
    expect(got).toBeLessThanOrEqual(LIMIT_F)
  }

  it.each([
    [false, 12], [false, 22], [false, 30], [true, 12], [true, 22], [true, 30],
  ])('beat 2, the ferry over the beetles, fast %s, the Echo %i frames after the jump', (fast, echoAt) => {
    const run = before(2)
    const past = noting(run, () => run.sim.player.grounded && run.sim.player.x > YARD.toCol * TILE && feet(run.sim) === GOODS_ROW * TILE)
    beat2(run, {}, { ...FERRY, fast, echoAt })
    fits(past())
    expect([run.sim.deaths, run.hurtF]).toEqual([0, 0])
  })

  it.each([
    [false, 14], [false, 24], [false, 34], [true, 14], [true, 18], [true, 24],
  ])('beat 4, the messenger and the gate, fast %s, the Echo %i frames after the jump', (fast, echoAt) => {
    const run = before(4)
    const past = noting(run, () => run.sim.player.x > (GATE.col + 1) * TILE && feet(run.sim) === DOCK_ROW * TILE)
    beat4(run, {}, { ...MESSENGER, fast, echoAt })
    fits(past())
  })

  it.each([10, 20, 30])('beat 5, the tender, the Echo %i frames after the jump', (echoAt) => {
    const run = before(5)
    const past = noting(run, () => run.sim.cargoRiding === CARGO_INDEX.tender)
    beat5(run, {}, { ...CATCH, echoAt })
    fits(past())
  })

  it.each([10, 20, 30])('beat 6, both launches, the Echoes %i frames after the jump', (echoAt) => {
    const run = before(6)
    const out = noting(run, () => run.sim.player.grounded && feet(run.sim) === DOCK_ROW * TILE)
    toBox(run, { ...DEPARTURE.out, echoAt })
    fits(out())
    const on = noting(run, () => run.sim.cargoRiding === CARGO_INDEX.ship)
    launch(run, { ...DEPARTURE.on, echoAt })
    boardShip(run, CARGO_INDEX.ship)
    fits(on())
    expect(run.sim.deaths).toBe(0)
  })
})

describe('waiting costs nothing', () => {
  it('has no cargo on a clock of its own', () => {
    for (const c of CARGO) expect(c.look === 'ship' || c.calls?.by === 'rider').toBe(true)
  })

  it('keeps the tender in her berth while he stands anywhere on the dock, and the ship while he stands anywhere on the container', () => {
    const dock = standingAt(mid(121), DOCK_ROW)
    dock.walkTo((PRACTICE.dockEnd + 1) * TILE - 14)
    dock.wait(1200)
    expect(dock.sim.cargo.cargo[CARGO_INDEX.tender].sailed).toBe(0)
    const run = before(6)
    toBox(run)
    run.walkTo((MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols) * TILE - 14)
    run.wait(1200)
    expect(run.sim.cargoRiding).toBe(CARGO_INDEX.box)
    expect(run.sim.cargo.cargo[CARGO_INDEX.ship].sailed).toBe(0)
  })

  // To wait on the dock's end, and from there to stand and hope, brings nobody aboard.
  it('casts off as he leaves, slower than a fast Echo and faster than a slow one', () => {
    for (const c of CARGO) {
      if (c.look !== 'ship') continue
      expect(c.voyage.speed).toBeGreaterThan(1.25)
      expect(c.voyage.speed).toBeLessThan(2.25)
    }
  })
})

describe('the practice', () => {
  it.each([
    ['a plain jump', {}],
    ['a slow Echo', { fast: false }],
  ])('costs no life when %s misses, and the tender is home again when he is back on the dock', (name, change) => {
    const run = before(5)
    if (name === 'a plain jump') missAndReturn(run, CATCH)
    else {
      launch(run, { ...CATCH, ...change })
      run.must('in the shallows', () => run.sim.player.grounded && feet(run.sim) === SHALLOWS_ROW * TILE, {}, 400)
      expect(run.sim.cargoRiding).toBe(-1)
      returnToDock(run)
    }
    expect([run.sim.deaths, run.hurtF, feet(run.sim)]).toEqual([0, 0, DOCK_ROW * TILE])
    // Straight into the next try, without waiting for her: she is home before he is at the edge.
    run.until(() => run.sim.player.x >= CATCH.jumpAt - 2 * TILE, { right: true })
    expect(run.sim.cargo.cargo[CARGO_INDEX.tender].sailed).toBe(0)
    beat5(run)
    expect(run.sim.deaths).toBe(0)
  })
})

describe('the moment', () => {
  it('missed at the second launch, comes back at the mole beside the container, and lands on the next try', () => {
    const run = before(6)
    toBox(run)
    run.until(() => run.sim.deaths > 0, { right: true }, 600)
    expect(run.sim.deaths).toBe(1)
    expect(run.sim.player.x).toBeGreaterThan(MOMENT.mole.from * TILE - 12)
    expect(run.sim.player.x).toBeLessThan(MOMENT.boxCol * TILE)
    const { cargo } = run.sim.cargo
    expect([cargo[CARGO_INDEX.box].x, cargo[CARGO_INDEX.ship].sailed]).toEqual([MOMENT.boxCol * TILE, 0])
    hopAboard(run)
    run.must('out over the channel', () => cargo[CARGO_INDEX.box].x === (MOMENT.boxCol + MOMENT.boxTiles) * TILE, {}, 400)
    launch(run, DEPARTURE.on)
    boardShip(run, CARGO_INDEX.ship)
    run.must('the goal', () => run.sim.goalReached, () => ({ right: cargo[CARGO_INDEX.ship].sailed === MOMENT.shipTiles * TILE }), 900)
    expect(run.sim.deaths).toBe(1)
  })

  it('missed at the first launch, comes back at the pier, and lands on the next try', () => {
    const run = before(6)
    run.until(() => run.sim.deaths > 0, { right: true }, 600)
    expect(run.sim.player.x).toBeGreaterThan(PRACTICE.pierCol * TILE)
    expect(run.sim.player.x).toBeLessThan(MOMENT.pierEnd * TILE)
    beat6(run)
    expect(run.sim.cargoRiding).toBe(CARGO_INDEX.ship)
  })

  // The jump key still down as he comes down on the Echo jumps once more: the rule every level shares. It is not
  // this room's to change, so this only says what happens: with the key let go, he stands.
  it.each([
    [0, true],
    [30, false],
  ])('leaves him standing on the last Echo when he lets go of jump, and hops him off it when he does not (held %i frames more)', (held, stands) => {
    const run = before(6)
    toBox(run)
    const p = run.sim.player
    run.must('the take-off', () => p.x >= DEPARTURE.on.jumpAt, { right: true })
    for (let f = 0; f <= 20; f++) run.step({ right: true, sprint: true, jump: true, jumpPressed: f === 0, echoPressed: f === 20 })
    let landed = -1
    let left = -1
    for (let f = 0; f < 60; f++) {
      run.step({ jump: f < held })
      if (landed < 0 && p.grounded) landed = f
      if (landed >= 0 && left < 0 && !p.grounded) left = f
    }
    expect(landed).toBeGreaterThanOrEqual(0)
    expect(left).toBe(stands ? -1 : landed + 1)
  })

  // The beam over the mole's left part stops the Echo from the jetty there; the drop it leaves has at
  // least a walking slide of mole on either side, wherever on the Echo he was standing.
  it('stops the Echo from the jetty at the beam over the mole’s left part, and drops him with room to stop on both sides', () => {
    const slide = standingAt(mid(MOMENT.moleBeam - 2), DOCK_ROW)
    const sp = slide.sim.player
    slide.until(() => sp.vx === RUN_MAX, { right: true }, 120)
    const from = sp.x
    slide.until(() => sp.vx === 0, {}, 120)
    const walkSlide = sp.x - from
    expect(walkSlide).toBeGreaterThan(30)
    const run = before(6)
    launch(run, DEPARTURE.out)
    const ghost = run.sim.field.echoes.at(-1)!
    run.until(() => ghost.vx === 0, {}, 300)
    expect(ghost.x + ECHO_W).toBe(MOMENT.moleBeam * TILE)
    // Anywhere his box can stand on the Echo as it stops against the beam.
    const left = ghost.x - 12 + 1e-6
    const right = MOMENT.moleBeam * TILE - 12
    expect(left - MOMENT.mole.from * TILE, 'room on the left').toBeGreaterThanOrEqual(walkSlide)
    expect((MOMENT.mole.to + 1) * TILE - (right + 12), 'room on the right').toBeGreaterThanOrEqual(walkSlide)
    run.must('on the mole', () => run.sim.player.grounded && feet(run.sim) === DOCK_ROW * TILE && run.sim.player.x > MOMENT.mole.from * TILE - 12, {}, 400)
    expect([run.sim.deaths, run.sim.respawn.x]).toEqual([0, (MOMENT.moleBeam - 2) * TILE])
  })

  // The mole's right part is open sky: a full jump from anywhere there is free, and from the last tiles
  // before the gap it lands on the container.
  it('leaves the mole’s right part open, so a full jump from there toward the container is free', () => {
    for (let col = MOMENT.moleBeam + 1; col <= MOMENT.mole.to; col++) {
      for (const sprint of [false, true]) {
        const run = standingAt(mid(col), DOCK_ROW, { full: true })
        const p = run.sim.player
        let bumped = false
        let f = 0
        run.until(() => {
          if (p.hitCeiling) bumped = true
          return f > 3 && p.grounded
        }, () => ({ right: true, sprint, jump: f < 30, jumpPressed: f++ === 0 }), 140)
        expect([bumped, run.sim.deaths], `col ${col} sprint ${sprint}`).toEqual([false, 0])
        if (!sprint && col >= MOMENT.mole.to - 4) expect(run.sim.cargoRiding, `col ${col}`).toBe(CARGO_INDEX.box)
      }
    }
  })

  it('puts the ship farther from the container than any earlier landing place, and moves both under him', () => {
    const run = before(6)
    const start = run.sim.player.x
    beat6(run)
    expect((run.sim.player.x - start) / TILE).toBeGreaterThan(60)
  })
})

describe('no soft lock', () => {
  /** A seeded random player without an Echo: it holds keys for a while. */
  function wander(run: Run, seed: number, out: (sim: SimState) => boolean, frames = 30000): 'out' | 'died' | 'stuck' {
    let s = seed
    const next = (): number => (s = (s * 48271) % 2147483647)
    const deaths = run.sim.deaths
    let keys: Keys = {}
    let left = 0
    for (let f = 0; f < frames; f++) {
      const fresh = left === 0
      if (fresh) {
        left = 6 + (next() % 60)
        const dir = next() % 2
        keys = { left: dir === 0, right: dir === 1, up: next() % 3 !== 0, jump: next() % 2 === 0 }
      }
      run.step({ ...keys, jumpPressed: fresh && keys.jump === true })
      left -= 1
      if (run.sim.deaths > deaths) return 'died'
      if (out(run.sim)) return 'out'
    }
    return 'stuck'
  }
  const upTo = (row: number) => (sim: SimState): boolean => sim.player.grounded && feet(sim) <= row * TILE

  it.each([
    ['the beetles’ yard', 36, YARD_ROW, upTo(GOODS_ROW)],
    ['the well before the gate', 98, DOCK_ROW, upTo(LEDGE_ROW)],
  ])('gets a random player without an Echo off %s', (_name, col, row, out) => {
    for (const seed of [1, 7, 99]) expect(wander(standingAt(col * TILE, row), seed, out), `seed ${seed}`).not.toBe('stuck')
  })

  it('leads back up to the dock from the far end of the shallows', () => {
    const run = standingAt(mid(PRACTICE.pierCol - 1), SHALLOWS_ROW)
    returnToDock(run)
    expect(run.sim.deaths).toBe(0)
  })

  it('lets nobody through the gate without an Echo', () => {
    for (const seed of [3, 5, 11]) {
      const run = standingAt(98 * TILE, DOCK_ROW)
      expect(wander(run, seed, (sim) => sim.player.x > (GATE.col + 1) * TILE && feet(sim) > (LEDGE_ROW + 1) * TILE, 20000), `seed ${seed}`).not.toBe('out')
    }
  })

  it('leads out of the beetles’ yard on foot, unhurt', () => {
    const run = before(2)
    launch(run, { ...FERRY, fast: false })
    run.must('down in the yard', () => run.sim.player.grounded && feet(run.sim) === YARD_ROW * TILE, () => ({ left: run.sim.player.x > (YARD.fromCol + 7) * TILE }), 300)
    climbOut(run)
    expect([run.sim.deaths, feet(run.sim)]).toEqual([0, GOODS_ROW * TILE])
  })

  // Cargo that sets off level with the floor beside it runs out from under a foot that is only half on it.
  it.each([
    [WATER.fromCol - 1, CARGO_INDEX.crab],
    [MOMENT.mole.to, CARGO_INDEX.box],
  ])('is caught and carried by the container beside column %i, whatever the hop onto it', (col, index) => {
    for (const from of [col, col - 1]) {
      for (const hold of [2, 8, 16, 30]) {
        const run = standingAt(mid(from), DOCK_ROW)
        const crab = run.sim.enemies.enemies.find((e) => e.kind === 'crate-crab')!
        crab.dead = true
        if (from < col) run.until(() => run.sim.player.x >= mid(col), { right: true }, 60)
        run.hop('aboard', { right: true }, hold)
        run.wait(20)
        expect([run.sim.cargoRiding, run.sim.deaths], `from ${from}, held ${hold}`).toEqual([index, 0])
      }
    }
  })

  it('brings each called piece back for a player who stepped off it too early', () => {
    for (const [index, col, row] of [[CARGO_INDEX.crab, 64, DOCK_ROW], [CARGO_INDEX.box, MOMENT.mole.to, DOCK_ROW]] as const) {
      const run = standingAt(mid(col), row)
      const piece = run.sim.cargo.cargo[index]
      const home = piece.x
      piece.x += 3 * TILE
      piece.callState = 1
      run.wait(400)
      expect(piece.x, `piece ${index}`).toBe(home)
    }
  })
})

describe('the lift and the net', () => {
  /** Jump toward the net with Up held, from `x`, `after` frames later. */
  function catches(x: number, after: number, tall = false): boolean {
    const run = standingAt(x, DOCK_ROW, { tall })
    run.wait(after)
    let f = 0
    return run.until(() => run.sim.player.climb, () => ({ right: true, up: true, jump: f < 30, jumpPressed: f++ === 0 }), 60)
  }

  it('needs the lift, near its top: more than half a second of each turn', () => {
    const lift = mid(LIFT.col) + 8
    const good = Array.from({ length: 24 }, (_, i) => catches(lift, 100 + i * 5))
    expect(good.filter(Boolean).length).toBeGreaterThanOrEqual(7)
    for (const col of [11, 14, 15]) expect(catches(mid(col), 60), `from the dock at ${col}`).toBe(false)
  })
})

describe('what he sees', () => {
  it('leaves nine rows free over every place to stand or hang, the cargo at its highest included', () => {
    const solid = (col: number, row: number): boolean => isSolid(tileAt(MAP, col, row))
    const places: [number, number][] = []
    for (let col = 1; col < MAP.cols - 1; col++) {
      for (let row = 1; row < MAP.rows; row++) {
        const ch = tileAt(MAP, col, row)
        if (ch === '?') continue
        if ((isSolid(ch) && !solid(col, row - 1)) || isOneWay(ch) || (isRigging(ch) && !isRigging(tileAt(MAP, col, row - 1)))) places.push([col, row])
      }
    }
    for (const c of CARGO) places.push([Math.floor(c.col), c.row])
    // Roofs, all inside the picture: the warehouse with its eave, the dock over the shallows, and the two beams.
    const roofed = (col: number, row: number): boolean => row > DOCK_ROW || (col >= GATE.eaveFrom && col <= GATE.wallTo) || col === MOMENT.moleBeam || col === MOMENT.quayBeam
    for (const [col, row] of places) {
      expect(row, `${col},${row}`).toBeGreaterThanOrEqual(9)
      if (roofed(col, row)) continue
      for (let up = 1; up <= 9; up++) expect(solid(col, row - up) && tileAt(MAP, col, row - up) !== '?', `over ${col},${row}`).toBe(false)
    }
  })

  const shows = (run: Run, fromCol: number, row: number, cols: number): void => {
    const { x, y, width } = run.camera
    expect(fromCol * TILE, `col ${fromCol}`).toBeGreaterThanOrEqual(x)
    expect((fromCol + cols) * TILE, `col ${fromCol}`).toBeLessThanOrEqual(x + width)
    expect(row * TILE).toBeGreaterThanOrEqual(y)
    expect(row * TILE).toBeLessThan(y + VIEW_H)
  }

  it('shows each ship’s stern, three tiles of it, at the edge he leaps from', () => {
    const dock = standingAt(mid(121), DOCK_ROW)
    dock.walkTo(mid(PRACTICE.dockEnd))
    dock.wait(60)
    shows(dock, PRACTICE.sternCol, DOCK_ROW, 3)
    const run = before(6)
    toBox(run)
    run.walkTo(mid(MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols - 1))
    run.wait(60)
    shows(run, MOMENT.sternCol, DOCK_ROW, 3)
  })

  // The boards say what a line of text said too late: whole in the picture from his first step on the pier, and
  // again where the mole's flag puts him back.
  it('shows the board about the leaving ship from the pier’s first step on, and the other at the mole’s flag', () => {
    const [pier, mole] = KIT.departureBoards!
    for (const [at, board] of [[PRACTICE.pierCol, pier], [MOMENT.moleBeam - 2, mole]] as const) {
      const run = standingAt(mid(at), DOCK_ROW)
      run.wait(60)
      const { x, y, width } = run.camera
      expect(board.col * TILE).toBeGreaterThanOrEqual(x)
      expect(board.col * TILE + DEPART_W).toBeLessThanOrEqual(x + width)
      expect(board.floorRow * TILE - DEPART_H - (board.post ?? 9) - 3).toBeGreaterThanOrEqual(y)
    }
    expect('hint' in LEVEL_META).toBe(false)
    expect(showsSignText('test-2-4')).toBe(false)
  })

  // The sign that she is about to leave: seen before he leaps, and not while he is far from it.
  it.each([
    ['the tender', 0],
    ['the steamer', 1],
  ])('shows %s getting ready, her stern lamp in the picture, before he leaps', (_name, n) => {
    const departure = KIT.departures![n]
    const run = n === 0 ? standingAt(mid(121), DOCK_ROW) : before(6)
    const ship = run.sim.cargo.cargo[departure.cargo]
    const front = (): number => run.sim.player.x + PLAYER_W
    if (n === 0) run.walkTo(mid(PRACTICE.dockEnd))
    else {
      toBox(run)
      expect(shipReady(ship, MOMENT.boxCol * TILE), 'at rest while he is on the mole').toBe(false)
      run.walkTo(mid(MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols - 1))
    }
    run.wait(60)
    expect([ship.sailed, shipReady(ship, front())]).toEqual([0, true])
    const { lamp } = SHIP_FIT[departure.build]
    expect(ship.x + lamp.x + 9).toBeLessThanOrEqual(run.camera.x + run.camera.width)
    expect(DOCK_ROW * TILE - lamp.up - 9).toBeGreaterThanOrEqual(run.camera.y)
  })

  it('shows a buoy ahead from the container’s left end, where a player who only hopped onto it stands', () => {
    const run = standingAt(mid(MOMENT.mole.to), DOCK_ROW)
    hopAboard(run)
    run.wait(400)
    const col = LEVEL_META.artKit.name === 'brasswater-harbour' ? LEVEL_META.artKit.buoys?.cols.find((c) => c > MOMENT.boxCol + MOMENT.boxTiles) : undefined
    expect(run.sim.player.x).toBeLessThan((MOMENT.boxCol + MOMENT.boxTiles + 4) * TILE)
    shows(run, col!, DOCK_ROW, 1)
  })

  it('shows the switch, the roof and the gate from the ledge, and the beetles from the goods', () => {
    const ledge = standingAt(mid(92), LEDGE_ROW)
    ledge.walkTo(mid(GATE.ledgeEnd) - 8)
    shows(ledge, GATE.switchCol, GATE.switchRow, 1)
    shows(ledge, GATE.col, DOCK_ROW - 1, 1)
    const goods = standingAt(mid(22), GOODS_ROW)
    goods.walkTo(mid(YARD.fromCol - 1))
    shows(goods, 33, YARD_ROW - 1, 1)
    shows(goods, 38, YARD_ROW - 1, 1)
  })

  it('shows the mole and its flag for a second before a fast rider is over it, where the beam stops him', () => {
    const run = before(6)
    let seen = -1
    let over = -1
    const step = run.step.bind(run)
    run.step = (keys: Keys = {}): void => {
      step(keys)
      if (seen < 0 && run.camera.x + run.camera.width >= (MOMENT.mole.from + 2) * TILE) seen = run.keys.length
      if (over < 0 && run.sim.player.x >= MOMENT.mole.from * TILE) over = run.keys.length
    }
    toBox(run)
    expect(seen).toBeGreaterThan(0)
    expect(over - seen).toBeGreaterThanOrEqual(60)
  })
})
