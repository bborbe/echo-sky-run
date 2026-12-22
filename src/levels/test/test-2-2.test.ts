import { describe, expect, it } from 'vitest'
import { cargoPeriodF, type CargoSpec, type HungCargo } from '../../game/cargo.ts'
import { signalLitF } from '../../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { isSolid, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../../render/camera.ts'
import { decodeInputs } from '../replay-format.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import {
  IDLE, LAUNCH_X, MAP, PRACTICE, RULES, SLOW_RIDE, THE_MOMENT, Watcher, atTheLift, jumpOffTime, launch, launchesThrough, onFarDock, ride, roundF, sprintsThrough, walkTo,
} from './test-2-2-player.ts'
import { COIN_RUN, SMALL_RUN } from './test-2-2.runs.ts'
import { CARGO, CARGO_INDEX, CLOCK, DOCK_ROW, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT } from './test-2-2.level.ts'

// Level 2-2's grey room, played through the real fixed step. The complete sweep of sprinting launches is in
// `test-2-2.slow.test.ts`.

const LIMIT_F = 180
const { signals: SIGNALS = [], cargo: CRATES = [], decor: DECOR = [] } = LEVEL_META.artKit
const range = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

interface Part {
  readonly fromCol: number
  readonly echoToSolid: number
}

interface Played {
  readonly sim: SimState
  readonly watcher: Watcher
  /** Every Echo he left: where, and the frames to his next landing on something solid. */
  readonly parts: Part[]
  /** Frames from the switch's Echo until he stands behind the gate. */
  readonly gateF: number | null
}

function play(inputs: readonly SimInput[]): Played {
  const sim = createSim(MAP, undefined, RULES)
  const watcher = new Watcher()
  const parts: Part[] = []
  let left: { col: number; frame: number } | null = null
  let switchAt: number | null = null
  let gateF: number | null = null
  for (const input of inputs) {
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
      parts.push({ fromCol: left.col, echoToSolid: sim.frames - left.frame })
      left = null
    }
    if (switchAt !== null && gateF === null && p.x > 105 * TILE) gateF = sim.frames - switchAt
  }
  return { sim, watcher, parts, gateF }
}

describe('test-2-2', () => {
  it('loads from its debug id, 195 by 30, with its cargo and its Echo in the rules', () => {
    const resolved = resolveLevel('test-2-2')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([195, 30])
    expect(simRulesFor('test-2-2')).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?xstD'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 1], ['c', 3], ['C', 3], ['?', 1], ['x', 2], ['s', 1], ['t', 1], ['D', 1],
    ])
  })

  it('leads small Pip to the goal without a death or a hit, and no part for one Echo takes over 180 frames', () => {
    const { sim, watcher, parts, gateF } = play(decodeInputs(SMALL_RUN))
    expect([sim.goalReached, sim.deaths, sim.power, sim.invuln]).toEqual([true, 0, 'small', 0])
    expect(watcher.outOfPicture).toBe(0)
    expect(gateF).toBeLessThanOrEqual(LIMIT_F)
    // The switch, the practice ride and the moment, each on one Echo.
    const rides = parts.filter((part) => part.fromCol > 105)
    expect(rides).toHaveLength(2)
    expect(rides[0].fromCol).toBeLessThan(134)
    expect(rides[1].fromCol).toBeGreaterThanOrEqual(MOMENT.lift.col)
    for (const part of rides) expect(part.echoToSolid).toBeLessThanOrEqual(LIMIT_F)
  })

  it('lets one run take all three coins', () => {
    const { sim, watcher } = play(decodeInputs(COIN_RUN))
    expect([sim.goalReached, sim.deaths, sim.relicCoins.collected]).toEqual([true, 0, 3])
    expect(watcher.outOfPicture).toBe(0)
  })
})

/** Everything that has to hold between the lift, the signal and the stack; an empty list is a sound clock. */
function clockFaults(cargo: readonly CargoSpec[], signal = SIGNALS[1]): string[] {
  const faults: string[] = []
  const [lift, stack] = [cargo[CARGO_INDEX.lift], cargo[CARGO_INDEX.stack]] as [HungCargo, HungCargo]
  if (cargoPeriodF(lift.path) !== CLOCK.round || cargoPeriodF(stack.path) !== CLOCK.round) return ['the two rounds differ']
  const sim = atTheLift(4, { cargo })
  let now = -1
  for (let f = 0; f < CLOCK.round && now < 0; f++) {
    stepSim(sim, IDLE)
    if (signalLitF(signal, sim.cargo.cargo, sim.frames) === 0) now = roundF(sim)
  }
  const [liveLift, liveStack] = [sim.cargo.cargo[CARGO_INDEX.lift], sim.cargo.cargo[CARGO_INDEX.stack]]
  if (liveLift.prevY === liveLift.y || liveLift.y !== (DOCK_ROW - MOMENT.lift.tiles) * TILE) faults.push('the signal is not the lift’s arrival')
  if (liveStack.y !== stack.row * TILE) faults.push('the stack is not down at the signal')
  const through = launchesThrough(SLOW_RIDE, { cargo })
  const from = through.indexOf(now)
  let window = 0
  while (from >= 0 && through[from + window] === now + window) window += 1
  if (window < 18) faults.push(`only ${window} frames to jump from the signal on`)
  if (lift.path.holdF > 240) faults.push('the wait for the lift is over four seconds')
  if (sprintsThrough({ from: 'lift', launches: range(32, 56, 4), presses: range(4, 44, 4), every: 8, cargo }).through.length > 0) {
    faults.push('a sprinting Echo gets through')
  }
  return faults
}

describe('the clock of the moment', () => {
  const shift = (index: number, path: Partial<HungCargo['path']>): CargoSpec[] =>
    CARGO.map((c, i) => (i === index ? { ...(c as HungCargo), path: { ...(c as HungCargo).path, ...path } } : c))
  const [lift, stack] = [CARGO[CARGO_INDEX.lift], CARGO[CARGO_INDEX.stack]] as [HungCargo, HungCargo]
  /** The lift stands `farHoldF` frames at the top: it still arrives on the same frame, and its round is as long. */
  const stands = (farHoldF: number): CargoSpec[] => {
    const longer = farHoldF - CLOCK.liftStands
    return shift(CARGO_INDEX.lift, { farHoldF, holdF: lift.path.holdF - longer, phase: (CLOCK.round - longer) % CLOCK.round })
  }

  it('keeps lift, signal and stack in order', () => {
    expect(clockFaults(CARGO)).toEqual([])
  })

  it.each([
    ['the lift sets off later', shift(CARGO_INDEX.lift, { phase: CLOCK.round - 8 }), 'a sprinting Echo gets through'],
    ['the lift sets off earlier', shift(CARGO_INDEX.lift, { phase: 8 }), 'only 0 frames to jump from the signal on'],
    ['the lift stands longer', stands(CLOCK.liftStands + 16), 'a sprinting Echo gets through'],
    ['the lift stands shorter', stands(CLOCK.liftStands - 9), 'only 12 frames to jump from the signal on'],
    ['the stack rises later', shift(CARGO_INDEX.stack, { phase: stack.path.phase! - 8 }), 'only 0 frames to jump from the signal on'],
    ['the stack rises earlier', shift(CARGO_INDEX.stack, { phase: stack.path.phase! + 8 }), 'a sprinting Echo gets through'],
    ['the stack’s round is longer', shift(CARGO_INDEX.stack, { holdF: stack.path.holdF + 8 }), 'the two rounds differ'],
  ])('is out of order when only one is changed: %s', (_name, cargo, fault) => {
    expect(clockFaults(cargo)).toContain(fault)
  })

  it('is out of order when only the signal is changed', () => {
    expect(clockFaults(CARGO, { ...SIGNALS[1], afterF: 8 })).not.toEqual([])
    expect(clockFaults(CARGO, { ...SIGNALS[1], cargo: CARGO_INDEX.stack })).not.toEqual([])
  })

  it('opens at the signal, for small and for Super Pip, without a hole', () => {
    // The lift arrives on 16. The first three frames before it work too.
    for (const tall of [false, true]) expect(launchesThrough(SLOW_RIDE, { tall })).toEqual(range(13, 36))
  })

  it('leaves room for the Echo’s press and for the hop', () => {
    for (const at of [17, 23, 29, 35]) {
      for (const echoAt of [16, 19, 22]) {
        for (const hopAt of [115, 125, 140, 160, 180]) {
          expect(launch(at, { run: false, echoAt, hopAt }), `${at} ${echoAt} ${hopAt}`).not.toBeNull()
        }
      }
      expect(launch(at, SLOW_RIDE)).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  // Operator, 2026-12-22, on 2-1: "the ghost disappears before we reach the other side, so you have to jump in
  // the last second". So on every ride a jump off the Echo has to lead over for at least 75 frames, and from at
  // least 75 frames before the Echo is gone.
  it.each([
    ['the practice ride, slow', PRACTICE, false],
    ['the practice ride, fast', PRACTICE, true],
    ['the moment', THE_MOMENT, false],
  ] as const)('gives him time to jump off the Echo: %s', (_name, crossing, run) => {
    const starts = [
      // From a stand, early, on the signal and late; at the edge and up to two tiles short of it.
      ...[-2, 8, 19].flatMap((after) => [0, 32].flatMap((short) => [16, 19].map((echoAt) => ({ after, short, echoAt, runUp: 0 })))),
      // A late Echo, and a short run-up on the lift, get there sooner: at the moment both need a late start.
      ...[22, 25].map((echoAt) => ({ after: 8, short: 0, echoAt, runUp: 0 })),
      { after: 18, short: 0, echoAt: 19, runUp: 16 },
    ]
    for (const start of starts) {
      for (const tall of [false, true]) {
        const { frames, beforeEnd, holes } = jumpOffTime(crossing, { ...start, run, tall })
        const at = JSON.stringify({ ...start, tall })
        expect(frames, at).toBeGreaterThanOrEqual(75)
        expect(beforeEnd, at).toBeGreaterThanOrEqual(75)
        expect(holes, at).toBe(0)
      }
    }
  })

  it('lets no Echo left at a sprint through, waiting on it included', () => {
    for (const from of ['lift', 'dock'] as const) {
      const { through, tried } = sprintsThrough({ from, launches: range(0, 276, 12), presses: range(4, 44, 8), every: 8 })
      expect(tried).toBeGreaterThan(40)
      expect(through).toEqual([])
    }
  })

  it('forgives a miss: a fast Echo stops at the stack, he drops to the dock, walks back and lands on a later lift', () => {
    const sim = atTheLift(4)
    const watcher = new Watcher()
    while (roundF(sim) !== 16) stepSim(sim, IDLE)
    expect(ride(sim, { run: true, echoAt: 19, hopAt: 390 }, watcher)).toBeNull()
    expect(sim.player.y + sim.player.h).toBe(DOCK_ROW * TILE)
    // An Echo he waits on holds him for its whole life, so the first lift after that is the next but one at most.
    const dropped = sim.frames
    // Only on foot, and only while the lift is down in the dock.
    walkTo(sim, (MOMENT.lift.col + MOMENT.lift.cols + 1) * TILE, watcher)
    while (roundF(sim) !== 60) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    walkTo(sim, LAUNCH_X, watcher)
    while (roundF(sim) !== 18) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    expect(sim.frames - dropped).toBeLessThan(2 * CLOCK.round)
    expect(ride(sim, SLOW_RIDE, watcher)).toBeLessThanOrEqual(LIMIT_F)
    expect([sim.deaths, watcher.outOfPicture]).toEqual([0, 0])
  })

  it('shows the far dock and the signal in the picture as he stands at the launch', () => {
    const sim = atTheLift(200)
    const watcher = new Watcher()
    // He comes from the flag, on the left.
    sim.player.x = 144 * TILE
    walkTo(sim, LAUNCH_X, watcher)
    while (roundF(sim) !== 16) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    const { x, y, width } = watcher.camera
    expect(x + width - MOMENT.farDock.from * TILE).toBeGreaterThanOrEqual(10)
    expect(HIGH_ROW * TILE - y).toBeGreaterThanOrEqual(16)
    expect(HIGH_ROW * TILE).toBeLessThan(y + VIEW_H)
    const lamp = SIGNALS[1]
    expect(lamp.col * TILE).toBeLessThan(x + width)
    expect((lamp.row + 1) * TILE).toBeGreaterThanOrEqual(y)
    // As soon as he sets off, the camera leans ahead and shows two tiles of it.
    for (let f = 0; f < 12; f++) {
      stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: f === 0 })
      watcher.step(sim)
    }
    expect(watcher.camera.x + width - MOMENT.farDock.from * TILE).toBeGreaterThanOrEqual(32)
  })
})

describe('the room above him', () => {
  it('leaves nine rows over every place to stand, cargo at its highest included', () => {
    const tops: number[] = []
    for (let row = 1; row < MAP.rows; row++) {
      for (let col = 1; col < MAP.cols - 1; col++) if (isSolid(tileAt(MAP, col, row)) && !isSolid(tileAt(MAP, col, row - 1))) tops.push(row)
    }
    for (const c of CARGO) {
      // A solid stack goes up into its shaft; nobody can get onto it.
      if (c.look === 'ship' || c.solid === true) continue
      tops.push(c.row + (c.path.axis === 'y' ? Math.min(0, c.path.tiles) : 0))
    }
    expect(Math.min(...tops)).toBe(HIGH_ROW)
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(9)
  })

  it.each([false, true])('keeps his head in the picture on a jump, an Echo at its top and a second jump (Super: %s)', (tall) => {
    for (const [col, row] of [[24, 23], [60, DOCK_ROW], [80, DOCK_ROW], [137, 23], [175, HIGH_ROW]] as const) {
      const sim = createSim(MAP, undefined, { ...RULES, cargo: [] })
      sim.enemies.enemies.length = 0
      const p = sim.player
      if (tall) {
        sim.power = 'super'
        p.h = 26
      }
      p.x = (col === 60 ? 50 : col) * TILE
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
      expect(sim.deaths, `column ${col}`).toBe(0)
      expect(watcher.outOfPicture, `column ${col}`).toBe(0)
      expect(p.y, `column ${col}`).toBeGreaterThan(0)
    }
  })

  it('has no way up to the far dock from below with one Echo', () => {
    const sim = createSim(MAP, undefined, RULES)
    const p = sim.player
    for (const echoAt of range(18, 32, 2)) {
      sim.field.echoes.length = 0
      sim.field.airCharges = 1
      p.x = MOMENT.farDock.from * TILE - PLAYER_W - 1
      p.y = DOCK_ROW * TILE - p.h
      p.vx = p.vy = 0
      stepSim(sim, IDLE)
      for (let f = 0; f < ECHO_LIFE_F; f++) {
        const again = p.grounded && p.onPlatform
        stepSim(sim, { ...IDLE, right: f > echoAt, sprint: true, jump: f !== echoAt, jumpPressed: f === 0 || again, echoPressed: f === echoAt })
        expect(onFarDock(sim)).toBe(false)
      }
    }
  })
})

describe('its look', () => {
  it('draws crates only on solid tiles and plants its decoration', () => {
    for (const r of CRATES) {
      for (let row = r.fromRow; row <= r.toRow; row++) {
        for (let col = r.fromCol; col <= r.toCol; col++) expect(isSolid(tileAt(MAP, col, row)), `${col},${row}`).toBe(true)
      }
    }
    for (const d of DECOR) {
      const row = 'row' in d ? d.row : d.floorRow
      const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 1) : 1)) - 1
      for (let col = Math.floor(d.col); col <= last; col++) expect(isSolid(tileAt(MAP, col, row)), `${d.kind} at ${col}`).toBe(true)
    }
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
})
