import { describe, expect, it } from 'vitest'
import type { HungCargo } from '../game/cargo.ts'
import { HarbourWatch, signalLitF } from '../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, RELIC_COIN, tileAt } from '../physics/tilemap.ts'
import { VIEW_H } from '../render/camera.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import {
  CARGO,
  CARGO_INDEX,
  CLOCK,
  DOCK_ROW,
  FLAG,
  FLAG_COLS,
  GOODS_ROW,
  HIGH_ROW,
  LEVEL_META,
  LEVEL_ROWS,
  MOMENT,
  SKY_ROWS,
} from './level2-2.level.ts'
import {
  LEVEL_2_2_COIN_ROUTE,
  LEVEL_2_2_FAST_ROUTE,
  LEVEL_2_2_MISS_ROUTE,
  LEVEL_2_2_PROFILE,
  LEVEL_2_2_ROUTE,
} from './level2-2.route.ts'
import { resolveLevel } from './resolve.ts'
import { createRouteDriver, type RouteWaypoint } from './scripted-route.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as ROOM_ROWS } from './test/test-2-2.level.ts'
import {
  IDLE, LAUNCH_X, PRACTICE, SLOW_RIDE, THE_MOMENT, Watcher, farY, jumpOffTime, leaveEcho, onFarDock, onRaisedLift, pressesThrough, ride, sprintsThrough, walkTo,
} from './test/test-2-2-player.ts'

const MAP = parseLevel(LEVEL_ROWS)
const RULES = LEVEL_2_2_PROFILE.rules

/** The operator's rule: from leaving the Echo to the last landing. */
const RIDE_LIMIT_F = 180
const range = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
const col = (sim: SimState): number => (sim.player.x + PLAYER_W / 2) / TILE
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const ashore = (sim: SimState): boolean => sim.player.grounded && !sim.player.onPlatform

interface Part {
  readonly fromCol: number
  /** Frames from the Echo's press to the next landing on something that is not an Echo. */
  readonly echoToSolid: number
  readonly toCol: number
  readonly toRow: number
  readonly endFrame: number
}

interface Played {
  readonly sim: SimState
  readonly watcher: Watcher
  readonly parts: Part[]
  /** Frames from the switch's Echo until he stands behind the gate. */
  readonly gateF: number | null
}

/** Play a route on the populated level, recording each Echo and where it ended. */
function play(route: readonly RouteWaypoint[]): Played {
  const sim = createSim(MAP, undefined, RULES)
  const watcher = new Watcher()
  const driver = createRouteDriver(route)
  const parts: Part[] = []
  let left: { col: number; frame: number } | null = null
  let switchAt: number | null = null
  let gateF: number | null = null
  for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
    const input = driver.input(sim)
    const before = sim.field.echoes.length
    stepSim(sim, input)
    watcher.step(sim)
    const p = sim.player
    if (input.echoPressed && sim.field.echoes.length > before) {
      left = { col: Math.floor(p.x / TILE), frame: sim.frames }
      if (left.col >= 89 && left.col <= 92) switchAt = sim.frames
    }
    if (!p.grounded) continue
    if (left !== null && !p.onPlatform) {
      parts.push({ fromCol: left.col, echoToSolid: sim.frames - left.frame, toCol: col(sim), toRow: feet(sim), endFrame: sim.frames })
      left = null
    }
    if (switchAt !== null && gateF === null && p.x > 105 * TILE) gateF = sim.frames - switchAt
  }
  return { sim, watcher, parts, gateF }
}

describe('the layout of 2-2', () => {
  it('is the plain room the goal manager played, tile for tile', () => {
    expect(LEVEL_ROWS).toEqual(ROOM_ROWS)
  })

  it('loads as a level, 195 by 38, with one start, one goal, three coins, three flags and its cargo in the rules', () => {
    const resolved = resolveLevel('2-2')
    if (resolved.kind !== 'level') throw new Error('2-2 did not resolve as a level')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([195, 38])
    expect(simRulesFor('2-2')).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO, wholeGhostPresses: true })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?xstD'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 2], ['c', 3], ['C', 3], ['?', 1], ['x', 2], ['s', 1], ['t', 1], ['D', 1],
    ])
  })

  it('plays under the rules the operator accepted, and under no others', () => {
    expect(LEVEL_META.echoMomentum && LEVEL_META.echoByRunKey).toBe(true)
    expect(LEVEL_META.music).toBe('heavy-lifting')
    expect(LEVEL_META.artKit.name).toBe('brasswater-harbour')
  })

  it('puts a flag right before each hard spot: the water, the switch and gate, the moment', () => {
    const sim = createSim(MAP, undefined, RULES)
    expect(sim.checkpoints.map((c) => c.x / TILE)).toEqual(FLAG_COLS)
    expect(51 - FLAG.water).toBeLessThan(16)
    expect(91 - FLAG.gate).toBeLessThan(16)
    expect(MOMENT.lift.col - FLAG.moment).toBeLessThan(18)
    // Only the last flag, past the level's middle, grants Super: walking through it makes Pip Super.
    expect(sim.superCheckpoint?.x).toBe(FLAG.moment * TILE)
  })
})

describe('the way through 2-2', () => {
  it('is open to small Pip: no death, no hit, small to the last landing, every Echo within 180 frames', () => {
    const { sim, watcher, parts, gateF } = play(LEVEL_2_2_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.power, sim.invuln]).toEqual([true, 0, 'small', 0])
    expect(watcher.outOfPicture).toBe(0)
    expect(gateF).toBeLessThanOrEqual(RIDE_LIMIT_F)
    // The switch, the practice ride and the moment, each on one Echo.
    const rides = parts.filter((part) => part.fromCol > 105)
    expect(rides).toHaveLength(2)
    expect(rides[0].fromCol).toBeLessThan(134)
    expect(rides[1].fromCol).toBeGreaterThanOrEqual(MOMENT.lift.col)
    for (const part of rides) expect(part.echoToSolid).toBeLessThanOrEqual(RIDE_LIMIT_F)
  })

  it('keeps the 180 frames on the fast route too', () => {
    const { sim, watcher, parts, gateF } = play(LEVEL_2_2_FAST_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.power]).toEqual([true, 0, 'small'])
    expect(watcher.outOfPicture).toBe(0)
    expect(gateF).toBeLessThanOrEqual(RIDE_LIMIT_F)
    for (const part of parts.filter((p) => p.fromCol > 105)) expect(part.echoToSolid).toBeLessThanOrEqual(RIDE_LIMIT_F)
  })

  it('lets one run take all three coins', () => {
    expect(LEVEL_ROWS.join('').split(RELIC_COIN)).toHaveLength(4)
    const { sim, watcher, gateF } = play(LEVEL_2_2_COIN_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.relicCoins.collected]).toEqual([true, 0, 3])
    expect(watcher.outOfPicture).toBe(0)
    expect(gateF).toBeLessThanOrEqual(RIDE_LIMIT_F)
  })

  it('forgives a missed moment: a fast Echo stops at the stack, he drops to the dock, walks back and the next try lands', () => {
    const { sim, watcher, parts } = play(LEVEL_2_2_MISS_ROUTE)
    expect([sim.goalReached, sim.deaths, sim.power]).toEqual([true, 0, 'small'])
    const after = parts.filter((part) => part.fromCol >= MOMENT.lift.col)
    // The fast Echo stops at the stack and he drops to the dock beside it, behind the shaft.
    const missed = after[0]!
    expect(missed.toRow).toBe(DOCK_ROW)
    expect(missed.toCol).toBeGreaterThan(MOMENT.lift.col + 4)
    expect(missed.toCol).toBeLessThan(MOMENT.farDock.from)
    // The next try is the careful launch, and it lands on the far dock within 180 frames.
    const second = after[1]!
    expect(second.toRow).toBe(HIGH_ROW)
    expect(second.toCol).toBeGreaterThanOrEqual(MOMENT.farDock.from)
    expect(second.echoToSolid).toBeLessThanOrEqual(RIDE_LIMIT_F)
    // Measured: about 245 frames from the drop to the landing of the next try.
    expect(second.endFrame - missed.endFrame).toBeLessThan(360)
    expect(watcher.outOfPicture).toBe(0)
  })
})

describe('the calls of the moment', () => {
  const lift = CARGO[CARGO_INDEX.lift] as HungCargo
  const stack = CARGO[CARGO_INDEX.stack] as HungCargo
  const liftTop = farY(lift)

  it('calls every lift by its rider and the stack by leaving the lift, and leaves the other cargo on its clock', () => {
    for (const index of [CARGO_INDEX.firstLift, CARGO_INDEX.practiceLift, CARGO_INDEX.lift]) {
      expect((CARGO[index] as HungCargo).calls).toEqual({ by: 'rider', returnAfterF: CLOCK.returnAfterF })
    }
    expect(stack.calls).toEqual({ by: 'leaving', cargo: CARGO_INDEX.lift, afterF: CLOCK.stackAfterF, letsOut: { fromCol: 163, toCol: 165 } })
    expect(stack.path.farHoldF).toBe(CLOCK.stackStands)
    for (const index of [CARGO_INDEX.crab, CARGO_INDEX.shuttle, CARGO_INDEX.walkUnder]) {
      expect((CARGO[index] as HungCargo).calls).toBeUndefined()
    }
  })

  it('pins the moment’s clock at the measured frames', () => {
    expect(CLOCK).toEqual({ liftSpeed: 4, returnAfterF: 60, stackAfterF: 22, stackStands: 120, stackSpeed: 4 })
  })

  it('starts the stack stackAfterF frames after he leaves the lift at its far end', () => {
    const sim = onRaisedLift(CARGO_INDEX.lift)
    const live = sim.cargo.cargo[CARGO_INDEX.stack]
    const home = (SKY_ROWS + 14) * TILE
    let firstMove = -1
    for (let t = 0; t < 120; t++) {
      stepSim(sim, { ...IDLE, right: true, jump: t < 20, jumpPressed: t === 0 })
      if (firstMove < 0 && live.y !== home) firstMove = t
    }
    // The lift sees him leave on the step after the jump.
    expect(firstMove).toBe(1 + CLOCK.stackAfterF)
  })

  it('opens the stack for a hop on the raised lift too, brings it home again and lets the next launch through', () => {
    const sim = onRaisedLift(CARGO_INDEX.lift)
    const live = sim.cargo.cargo[CARGO_INDEX.stack]
    const home = (SKY_ROWS + 14) * TILE
    let highest = home
    for (let t = 0; t < 300; t++) {
      stepSim(sim, { ...IDLE, jump: t < 12, jumpPressed: t === 0 })
      highest = Math.min(highest, live.y)
    }
    expect(highest).toBe(farY(stack))
    expect([live.y, live.callState]).toEqual([home, 0])
    expect(ride(sim, SLOW_RIDE)).not.toBeNull()
  })

  // After the hop the stack starts at about frame 23, is up from about 75 to 195 and home at about 247.
  it.each([false, true])('lets the same launch through at any time after a hop, the stack still up or coming down (Super: %s)', (tall) => {
    const sim = onRaisedLift(CARGO_INDEX.lift, { tall })
    const missed: number[] = []
    for (let t = 0; t < 330; t++) {
      if (t >= 60 && t % 6 === 0 && ride(cloneSim(sim), SLOW_RIDE) === null) missed.push(t)
      stepSim(sim, { ...IDLE, jump: t < 12, jumpPressed: t === 0 })
    }
    expect(missed).toEqual([])
  })

  it.each([0, 1, 60, 300, 1200])('lets Pip wait %i frames on the raised lift and still make the moment with the same keys', (wait) => {
    for (const tall of [false, true]) {
      const frames = ride(onRaisedLift(CARGO_INDEX.lift, { wait, tall }), SLOW_RIDE)
      expect(frames, `tall ${tall}`).not.toBeNull()
      expect(frames, `tall ${tall}`).toBeLessThanOrEqual(RIDE_LIMIT_F)
    }
  })

  // The whole window is in `test-2-2.slow.test.ts`; the required part of it is 16..28.
  it.each([false, true])('lets a slow Echo pressed anywhere from 16 to 28 frames after the jump through (Super: %s)', (tall) => {
    expect(pressesThrough({ run: false, hopAt: SLOW_RIDE.hopAt }, { tall }, 16, 28)).toEqual(range(16, 28))
  })

  it('lights and rings a called lift’s signal on arrival, while he stands there, and puts it out when he leaves', () => {
    const { signals: SIGNALS = [] } = LEVEL_META.artKit
    for (const [index, piece] of [[0, CARGO_INDEX.practiceLift], [1, CARGO_INDEX.lift]] as const) {
      const spec = CARGO[piece] as HungCargo
      const signal = SIGNALS[index]!
      const sim = createSim(MAP, undefined, RULES)
      sim.enemies.enemies.length = 0
      const p = sim.player
      p.x = (spec.col + spec.cols) * TILE - 17
      p.y = spec.row * TILE - p.h
      const watch = new HarbourWatch({ signals: SIGNALS }, sim)
      const top = farY(spec)
      let rings = 0
      for (let f = 0; f < 400; f++) {
        stepSim(sim, IDLE)
        watch.step(sim)
        if (signalLitF(signal, sim.cargo.cargo, sim.frames) === 0) {
          expect(watch.signalled, `signal ${index} rings on arrival`).toBe(true)
          rings += 1
        }
        if (sim.cargo.cargo[piece].y === top && sim.cargoRiding === piece) break
      }
      expect(rings).toBe(1)
      expect(signalLitF(signal, sim.cargo.cargo, sim.frames)).toBe(0)
      for (let f = 0; f < 40; f++) {
        stepSim(sim, IDLE)
        watch.step(sim)
        expect(signalLitF(signal, sim.cargo.cargo, sim.frames), `signal ${index} stays lit`).toBe(f + 1)
        expect(watch.signalled).toBe(false)
      }
      for (let f = 0; f < 4; f++) {
        stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: f === 0 })
        watch.step(sim)
      }
      expect(signalLitF(signal, sim.cargo.cargo, sim.frames), `signal ${index} goes out`).toBe(-1)
    }
  })

  it('pours a curtain of spray off the stack as it rises, and splashes once as Pip glides through it', () => {
    const sim = onRaisedLift(CARGO_INDEX.lift)
    const watch = new HarbourWatch(LEVEL_META.artKit, sim)
    let poured = 0
    let sprayed = 0
    let raisedWhenSprayed = false
    const tick = (input: SimInput): void => {
      stepSim(sim, input)
      watch.step(sim)
      if (watch.poured) poured += 1
      if (watch.sprayed) {
        sprayed += 1
        raisedWhenSprayed = sim.cargo.cargo[CARGO_INDEX.stack].y === farY(stack)
      }
    }
    for (let t = 0; t <= SLOW_RIDE.echoAt; t++) {
      tick({ ...IDLE, right: true, jump: t < SLOW_RIDE.echoAt, jumpPressed: t === 0, echoPressed: t === SLOW_RIDE.echoAt })
    }
    for (let t = SLOW_RIDE.echoAt + 1; t < 400 && !onFarDock(sim); t++) {
      const off = t >= SLOW_RIDE.hopAt
      tick({ ...IDLE, right: off, jump: off && t < SLOW_RIDE.hopAt + 40, jumpPressed: t === SLOW_RIDE.hopAt })
    }
    expect(onFarDock(sim)).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(poured).toBe(1)
    expect(sprayed).toBe(1)
    expect(raisedWhenSprayed).toBe(true)
  })

  it('gives him time to jump off the Echo: a slow and a fast practice ride and the moment', () => {
    for (const [crossing, run] of [[PRACTICE, false], [PRACTICE, true], [THE_MOMENT, false]] as const) {
      const { frames, beforeEnd, holes } = jumpOffTime(crossing, { after: 0, runUp: 0, short: 0, echoAt: 19, run, tall: false })
      expect(frames).toBeGreaterThanOrEqual(75)
      expect(beforeEnd).toBeGreaterThanOrEqual(75)
      expect(holes).toBe(0)
    }
  })

  // Only a launch from a fresh lift (waits 0) is swept here; a second launch after the stack was already
  // called by a first leave is not, so the name says exactly this sweep.
  it('lets no Echo left at a sprint through from a fresh lift, waiting on it included', () => {
    for (const from of ['lift', 'dock'] as const) {
      const { through, tried } = sprintsThrough({ from, waits: [0], presses: range(4, 44, 8), every: 8 })
      expect(tried).toBeGreaterThan(5)
      expect(through).toEqual([])
    }
  })

  it('lets a slow Echo through from a jump with a run-up too, and a fast one from none', () => {
    for (const [start, jump] of [[-14, -4], [-28, -4], [-44, -16], [-46, -4], [-46, 6]]) {
      for (const echoAt of [15, 20, 25]) {
        if (jump > 0 && echoAt > 20) continue
        for (const run of [false, true]) {
          const sim = onRaisedLift(CARGO_INDEX.lift, { wait: 30 })
          sim.player.x = LAUNCH_X + start
          stepSim(sim, IDLE)
          for (let f = 0; f < 80 && sim.player.x < LAUNCH_X + jump; f++) stepSim(sim, { ...IDLE, right: true, sprint: run })
          const landed = ride(sim, { run, echoAt, hopAt: 110 }) !== null
          expect(landed, `start ${start} jump ${jump} echo ${echoAt} run ${run}`).toBe(!run)
        }
      }
    }
  })

  it('lets him out again when he stays on the Echo and drops behind the stack', () => {
    for (const tall of [false, true]) {
      for (const stands of [0, 200, 400]) {
        const sim = onRaisedLift(CARGO_INDEX.lift, { tall })
        leaveEcho(sim, SLOW_RIDE)
        for (let f = 0; f < 400 && !(sim.player.grounded && !sim.player.onPlatform); f++) stepSim(sim, IDLE)
        expect(sim.player.x / TILE).toBeGreaterThan(162.5)
        for (let f = 0; f < stands; f++) stepSim(sim, IDLE)
        for (let f = 0; f < 420 && sim.player.x > 158 * TILE; f++) stepSim(sim, { ...IDLE, left: true })
        expect(sim.player.x, `tall ${tall} stands ${stands}`).toBeLessThanOrEqual(158 * TILE)
        expect(sim.deaths).toBe(0)
      }
    }
  })

  it('needs an Echo: whoever only walks, runs or jumps to the right never comes up to the far dock', () => {
    for (const [sprint, every] of [[false, 0], [true, 0], [false, 50], [true, 50], [true, 33]] as const) {
      const sim = createSim(MAP, undefined, RULES)
      sim.player.x = 143 * TILE
      sim.player.y = DOCK_ROW * TILE - sim.player.h
      for (let f = 0; f < 1500; f++) {
        const t = every === 0 ? 99 : f % every
        stepSim(sim, { ...IDLE, right: true, sprint, jump: t < 20, jumpPressed: t === 0 })
        if (onFarDock(sim) || sim.player.x > MOMENT.farDock.from * TILE) throw new Error(`he came up at frame ${f}, sprint ${sprint}, a jump every ${every}`)
      }
    }
  })

  it('shows the far dock, the signal and the ride board in the picture as he stands at the launch', () => {
    const sim = createSim(MAP, undefined, RULES)
    sim.enemies.enemies.length = 0
    const watcher = new Watcher()
    const p = sim.player
    // He comes from the flag, on the left.
    p.x = 144 * TILE
    p.y = DOCK_ROW * TILE - p.h
    // At the lift's right edge, his toes at the launch.
    walkTo(sim, LAUNCH_X + 4, watcher)
    for (let f = 0; f < 400 && !(sim.cargo.cargo[CARGO_INDEX.lift].y === liftTop && sim.cargoRiding === CARGO_INDEX.lift); f++) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    for (let f = 0; f < 30; f++) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    const { x, y, width } = watcher.camera
    expect(x + width - MOMENT.farDock.from * TILE).toBeGreaterThanOrEqual(10)
    expect(HIGH_ROW * TILE - y).toBeGreaterThanOrEqual(16)
    expect(HIGH_ROW * TILE).toBeLessThan(y + VIEW_H)
    const lamp = LEVEL_META.artKit.signals![1]!
    expect(lamp.col * TILE).toBeLessThan(x + width)
    expect((lamp.row + 1) * TILE).toBeGreaterThanOrEqual(y)
    // The second ride board, right before the lift of the moment, is wholly in the picture.
    const boardMid = 146 * TILE + TILE / 2
    expect(x).toBeLessThanOrEqual(boardMid - 73)
    expect(x + width).toBeGreaterThanOrEqual(boardMid + 73)
  })
})

/** How long he may take to jump off the Echo: frames on which a jump off it lands on the far bank. */
function plainJump(start: SimState, edgeCol: number, landCol: number, landRow: number, sprint: boolean, late: number): boolean {
  const sim = cloneSim(start)
  const edge = (edgeCol + 1) * TILE - PLAYER_W + late
  let left = -1
  for (let f = 0; f < 400; f++) {
    const press = left < 0 && sim.player.x >= edge
    if (press) left = f
    stepSim(sim, { ...IDLE, right: true, sprint, jump: left >= 0 && f - left < 60, jumpPressed: press })
    if (sim.deaths > 0) return false
    if (left >= 0 && f - left > 3 && ashore(sim)) return col(sim) >= landCol && feet(sim) <= landRow
  }
  return false
}

/** Up a wall from the ground below with two Echoes: leave one at `first` frames into a jump, step down for the
 * charge, back onto it, leave the second `second` frames into the jump from there, and from that onto the bank. */
function climb(landCol: number, landRow: number, first: number, second: number): { up: boolean; deaths: number; echoes: number; frames: number } {
  const wall = landCol * TILE
  const sim = createSim(MAP, undefined, RULES)
  sim.enemies.enemies.length = 0
  sim.player.x = (landCol - 3) * TILE
  sim.player.y = DOCK_ROW * TILE - sim.player.h
  let echoes = 0
  let frames = 0
  const go = (dir: -1 | 0 | 1, press: boolean, done: (f: number) => boolean, echoAt = -1): void => {
    for (let f = 0; f < 200 && !(f > 0 && done(f)); f++) {
      const alive = sim.field.echoes.length
      stepSim(sim, { ...IDLE, left: dir < 0, right: dir > 0, jump: press && f < 60, jumpPressed: press && f === 0, echoPressed: f === echoAt })
      if (sim.field.echoes.length > alive) echoes++
      frames++
    }
  }
  const standing = (f: number): boolean => f > 2 && sim.player.grounded
  go(0, false, (f) => f > 10)
  go(0, true, standing, first)
  go(-1, false, () => ashore(sim))
  go(1, false, () => sim.player.vx > 1 && col(sim) >= landCol - 6.5)
  go(1, true, standing)
  go(0, false, (f) => f > 12 && sim.player.grounded)
  go(0, true, standing, second)
  go(1, true, (f) => f > 2 && sim.player.grounded)
  const up = ashore(sim) && feet(sim) === landRow && sim.player.x + PLAYER_W > wall
  return { up, deaths: sim.deaths, echoes, frames }
}

describe('no quick way round a ride', () => {
  it('two Echoes, one above the other, do climb the far dock from the yard, slower than a ride', () => {
    const { up, deaths, echoes, frames } = climb(MOMENT.farDock.from, HIGH_ROW, 26, 26)
    expect({ up, deaths, echoes }).toEqual({ up: true, deaths: 0, echoes: 2 })
    expect(frames).toBeGreaterThan(RIDE_LIMIT_F)
  })

  it('from the yard below, a jump, an Echo and a second jump stay under the far dock', () => {
    const need = (DOCK_ROW - HIGH_ROW) * TILE
    let top = 0
    const start = createSim(MAP, undefined, RULES)
    start.enemies.enemies.length = 0
    start.player.x = 163 * TILE
    start.player.y = DOCK_ROW * TILE - start.player.h
    start.player.meter = METER_MAX
    stepSim(start, IDLE)
    for (let echo = 20; echo <= 36; echo++) {
      for (let hop = echo + 1; hop <= echo + 16; hop++) {
        const sim = cloneSim(start)
        for (let f = 0; f < hop + 40; f++) {
          stepSim(sim, { ...IDLE, sprint: true, jump: f < echo || f >= hop, jumpPressed: f === 0 || f === hop, echoPressed: f === echo })
          top = Math.max(top, DOCK_ROW * TILE - sim.player.y - sim.player.h)
        }
      }
    }
    // Two full jumps high, so the sweep did find the best of it; and still short of the dock.
    expect(top).toBeGreaterThan(160)
    expect(top).toBeLessThan(need)
  })

  it('no plain jump crosses the practice gap or reaches the far dock, small or Super, at any speed', () => {
    for (const [piece, landCol, landRow, edgeCol] of [[CARGO_INDEX.practiceLift, 134, GOODS_ROW, 121], [CARGO_INDEX.lift, MOMENT.farDock.from, HIGH_ROW, 154]] as const) {
      for (const tall of [false, true]) {
        for (const [sprint, meter] of [[false, 0], [true, 0], [true, METER_MAX]] as const) {
          for (let late = -30; late <= 24; late += 3) {
            const sim = onRaisedLift(piece, { tall })
            sim.player.meter = meter
            expect(plainJump(sim, edgeCol, landCol, landRow, sprint, late), `${piece}, tall ${tall}, sprint ${sprint} ${meter}, ${late} px`).toBe(false)
          }
        }
      }
    }
  })

  it('would notice one that does: the same jump clears a gap of eight tiles', () => {
    // A flat dock with a goal at its end: the same launch from its edge lands eight tiles on.
    const flat = parseLevel(['.'.repeat(20), '.'.repeat(20), '.'.repeat(20), `S${'.'.repeat(17)}F`, '#'.repeat(20)])
    const start = createSim(flat, undefined, RULES)
    start.player.x = TILE
    start.player.y = 4 * TILE - start.player.h
    start.player.meter = METER_MAX
    expect(plainJump(start, 1, 9, 4, true, 0)).toBe(true)
  })
})

describe('what a slow Echo costs', () => {
  it('the open water costs a life and returns him to the flag at the dock', () => {
    const sim = createSim(MAP, undefined, RULES)
    sim.enemies.enemies.length = 0
    sim.player.x = 45 * TILE
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    for (let f = 0; f < 600 && sim.deaths === 0; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
    expect([sim.deaths, sim.lastDeath]).toEqual([1, 'pit'])
    expect(sim.respawn.x).toBe(FLAG.water * TILE)
  })

  it('never a life in the moment, whenever he jumps off it', () => {
    for (const echo of [14, 24]) {
      for (let hop = echo + 6; hop < echo + 236; hop += 23) {
        const sim = onRaisedLift(CARGO_INDEX.lift)
        let jumped = -1
        for (let f = 0; f < 700; f++) {
          const press = jumped < 0 && sim.player.x >= LAUNCH_X
          if (press) jumped = f
          const t = jumped < 0 ? -1 : f - jumped
          const run = t <= echo || t >= hop
          stepSim(sim, { ...IDLE, right: run, sprint: run && t !== echo, jump: (t >= 0 && t < echo) || (t >= hop && t < hop + 30), jumpPressed: press || t === hop, echoPressed: t === echo })
          if (t > hop + 3 && ashore(sim)) break
        }
        expect(sim.deaths, `Echo at ${echo}, off at ${hop}`).toBe(0)
      }
    }
  })
})

describe('the room above him', () => {
  it('leaves nine rows over every place to stand, cargo at its highest included', () => {
    const tops: number[] = []
    for (let row = 1; row < MAP.rows; row++) {
      for (let c = 1; c < MAP.cols - 1; c++) if (isSolid(tileAt(MAP, c, row)) && !isSolid(tileAt(MAP, c, row - 1))) tops.push(row)
    }
    for (const cargo of CARGO) {
      // A solid stack goes up into its shaft; nobody can get onto it.
      if (cargo.look === 'ship' || cargo.solid === true) continue
      tops.push(cargo.row + (cargo.path.axis === 'y' ? Math.min(0, cargo.path.tiles) : 0))
    }
    expect(Math.min(...tops)).toBe(HIGH_ROW)
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(9)
  })

  it.each([false, true])('keeps his head in the picture on a jump, an Echo at its top and a second jump (Super: %s)', (tall) => {
    for (const [atCol, row] of [[24, GOODS_ROW], [60, DOCK_ROW], [80, DOCK_ROW], [137, GOODS_ROW], [175, HIGH_ROW]] as const) {
      const sim = createSim(MAP, undefined, { ...RULES, cargo: [] })
      sim.enemies.enemies.length = 0
      const p = sim.player
      if (tall) {
        sim.power = 'super'
        p.h = 26
      }
      p.x = (atCol === 60 ? 50 : atCol) * TILE
      p.y = row * TILE - p.h
      const watcher = new Watcher()
      for (let f = 0; f < 30; f++) {
        stepSim(sim, IDLE)
        watcher.step(sim)
      }
      watcher.outOfPicture = 0
      for (let f = 0; f < 90; f++) {
        stepSim(sim, { ...IDLE, jump: f !== 27, jumpPressed: f === 0 || (p.onPlatform && p.grounded), echoPressed: f === 27 })
        watcher.step(sim)
      }
      expect(sim.deaths, `column ${atCol}`).toBe(0)
      expect(watcher.outOfPicture, `column ${atCol}`).toBe(0)
      expect(p.y, `column ${atCol}`).toBeGreaterThan(0)
    }
  })

  it('is open sky and nothing else: the roof and the walls reach the top, and air between them', () => {
    for (const row of LEVEL_ROWS.slice(0, SKY_ROWS)) expect(row).toBe(LEVEL_ROWS[SKY_ROWS])
  })
})

describe('its look', () => {
  const { cargo: CRATES = [], decor: DECOR = [], signals: SIGNALS = [] } = LEVEL_META.artKit

  it('draws crates only on solid tiles and plants its decoration', () => {
    for (const r of CRATES) {
      for (let row = r.fromRow; row <= r.toRow; row++) {
        for (let c = r.fromCol; c <= r.toCol; c++) expect(isSolid(tileAt(MAP, c, row)), `${c},${row}`).toBe(true)
      }
    }
    for (const d of DECOR) {
      const row = 'row' in d ? d.row : d.floorRow
      const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 1) : 1)) - 1
      for (let c = Math.floor(d.col); c <= last; c++) expect(isSolid(tileAt(MAP, c, row)), `${d.kind} at ${c}`).toBe(true)
    }
  })

  it('puts the ride board again right before the lift of the moment, on the dock', () => {
    expect(LEVEL_META.artKit.board).toBe('ride')
    expect(tileAt(MAP, 146, DOCK_ROW - 1)).toBe('i')
    expect(isSolid(tileAt(MAP, 146, DOCK_ROW))).toBe(true)
    expect(tileAt(MAP, 147, DOCK_ROW - 1)).not.toBe('i')
  })

  it('hangs a signal under the roof at the practice lift and at the lift of the moment', () => {
    expect(SIGNALS.map((s) => s.cargo)).toEqual([CARGO_INDEX.practiceLift, CARGO_INDEX.lift])
    for (const s of SIGNALS) {
      expect(s.points).toBe('right')
      expect(isSolid(tileAt(MAP, Math.floor(s.col), s.row))).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(s.col), s.row + 1))).toBe(false)
      const lift = CARGO[s.cargo] as HungCargo
      expect(s.col).toBeGreaterThan(lift.col)
      expect(s.col).toBeLessThanOrEqual(lift.col + lift.cols + 1)
    }
  })

  it('builds the winch house over the yard with a shaft for each stack, and a hatch under each lift', () => {
    const kit = LEVEL_META.artKit
    expect(kit.winchHouses).toHaveLength(1)
    const house = kit.winchHouses![0]!
    expect([house.fromCol, house.toCol, house.fromRow, house.toRow]).toEqual([105, MOMENT.farDock.from, 0, SKY_ROWS + 15])
    expect(house.shafts).toEqual([{ fromCol: 110, toCol: 112 }, { fromCol: MOMENT.shaft.from, toCol: MOMENT.shaft.to }])
    for (const s of house.shafts) {
      for (let row = house.fromRow; row <= house.toRow; row++) {
        for (let c = s.fromCol; c <= s.toCol; c++) expect(isSolid(tileAt(MAP, c, row))).toBe(false)
      }
    }
    const lifts = CARGO.filter((c): c is HungCargo => c.look === 'pallet' && c.path.axis === 'y' && c.path.tiles < 0)
    expect((kit.hatches ?? []).map((h) => [h.fromCol, h.toCol, h.row])).toEqual(lifts.map((l) => [l.col, l.col + l.cols - 1, DOCK_ROW]))
  })

  it('draws the yard’s low dock under the winch house and on to the goal, and pours spray off the great stack', () => {
    const kit = LEVEL_META.artKit
    expect(kit.lowDock).toEqual([
      { fromCol: 105, toCol: MOMENT.farDock.from - 1, row: DOCK_ROW },
      { fromCol: 177, toCol: 193, row: DOCK_ROW },
    ])
    for (const s of kit.lowDock ?? []) {
      for (let c = s.fromCol; c <= s.toCol; c++) expect(isSolid(tileAt(MAP, c, s.row))).toBe(true)
    }
    expect(kit.sprays).toEqual([{ cargo: CARGO_INDEX.stack }])
    const piece = CARGO[CARGO_INDEX.stack] as HungCargo
    expect(piece.solid).toBe(true)
    expect(piece.path.axis).toBe('y')
  })
})
