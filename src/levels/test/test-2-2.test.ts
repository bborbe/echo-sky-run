import { describe, expect, it } from 'vitest'
import type { HungCargo } from '../../game/cargo.ts'
import { HarbourWatch, signalLitF } from '../../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { isSolid, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../../render/camera.ts'
import { decodeInputs } from '../replay-format.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import {
  IDLE, LAUNCH_X, MAP, PRACTICE, RULES, SLOW_RIDE, THE_MOMENT, Watcher, farY, jumpOffTime, leaveEcho, launch, onFarDock, onRaisedLift, pressesThrough, ride, sprintsThrough, walkTo,
} from './test-2-2-player.ts'
import { COIN_RUN, SMALL_RUN } from './test-2-2.runs.ts'
import { CARGO, CARGO_INDEX, CLOCK, DOCK_ROW, GOODS_ROW, HIGH_ROW, LEVEL_META, LEVEL_ROWS, MOMENT, SKY_ROWS } from './test-2-2.level.ts'

// Level 2-2's grey room, played through the real fixed step. The complete sweeps are in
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
  it('loads from its debug id, 195 by 38, with its cargo and its Echo in the rules', () => {
    const resolved = resolveLevel('test-2-2')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect([MAP.cols, MAP.rows]).toEqual([195, 38])
    expect(simRulesFor('test-2-2')).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO })
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicC?xstD'].map((ch) => [ch, count(ch)])).toEqual([
      ['S', 1], ['F', 1], ['i', 2], ['c', 3], ['C', 3], ['?', 1], ['x', 2], ['s', 1], ['t', 1], ['D', 1],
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

  it.each([0, 1, 60, 300, 1200])('lets Pip wait %i frames on the raised lift and still make the moment with the same keys', (wait) => {
    for (const tall of [false, true]) {
      const frames = launch(wait, SLOW_RIDE, { tall })
      expect(frames, `tall ${tall}`).not.toBeNull()
      expect(frames, `tall ${tall}`).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  // The whole window is in `test-2-2.slow.test.ts`; the required part of it is 16..28.
  it.each([false, true])('lets a slow Echo pressed anywhere from 16 to 28 frames after the jump through (Super: %s)', (tall) => {
    expect(pressesThrough({ run: false, hopAt: SLOW_RIDE.hopAt }, { tall }, 16, 28)).toEqual(range(16, 28))
  })

  it('lights and rings a called lift’s signal on arrival, while he stands there, and puts it out when he leaves', () => {
    for (const [index, piece] of [[0, CARGO_INDEX.practiceLift], [1, CARGO_INDEX.lift]] as const) {
      const spec = CARGO[piece] as HungCargo
      const signal = SIGNALS[index]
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
    // How far before the launch he starts to walk, and where he jumps. A player seldom jumps from a standstill.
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

  it('forgives a miss: a fast Echo stops at the stack, he drops, walks back, the lift comes home and the next try lands', () => {
    const sim = onRaisedLift(CARGO_INDEX.lift)
    const watcher = new Watcher()
    const liveLift = sim.cargo.cargo[CARGO_INDEX.lift]
    // A fast Echo as it happens: run over the lift, jump near its edge.
    sim.player.x = LAUNCH_X - 46
    for (let f = 0; f < 80 && sim.player.x < LAUNCH_X - 4; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
    expect(ride(sim, { run: true, echoAt: 19, hopAt: 390 }, watcher)).toBeNull()
    expect(sim.player.x).toBeLessThan(MOMENT.stackCol * TILE)
    expect(sim.player.y + sim.player.h).toBe(DOCK_ROW * TILE)
    const dropped = sim.frames
    walkTo(sim, (MOMENT.lift.col + MOMENT.lift.cols + 2) * TILE, watcher)
    for (let f = 0; f < 400 && liveLift.y !== DOCK_ROW * TILE; f++) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    expect(liveLift.y).toBe(DOCK_ROW * TILE)
    walkTo(sim, LAUNCH_X, watcher)
    for (let f = 0; f < 400 && !(liveLift.y === liftTop && sim.cargoRiding === CARGO_INDEX.lift); f++) {
      stepSim(sim, IDLE)
      watcher.step(sim)
    }
    expect(ride(sim, SLOW_RIDE, watcher)).toBeLessThanOrEqual(LIMIT_F)
    // Measured: 279 frames from the drop to the landing of the next try.
    expect(sim.frames - dropped).toBeLessThan(360)
    expect([sim.deaths, watcher.outOfPicture]).toEqual([0, 0])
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
    const lamp = SIGNALS[1]
    expect(lamp.col * TILE).toBeLessThan(x + width)
    expect((lamp.row + 1) * TILE).toBeGreaterThanOrEqual(y)
    // The second ride board, right before the lift of the moment, is wholly in the picture.
    const boardMid = 146 * TILE + TILE / 2
    expect(x).toBeLessThanOrEqual(boardMid - 73)
    expect(x + width).toBeGreaterThanOrEqual(boardMid + 73)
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
    for (const [col, row] of [[24, GOODS_ROW], [60, DOCK_ROW], [80, DOCK_ROW], [137, GOODS_ROW], [175, HIGH_ROW]] as const) {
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
    const house = kit.winchHouses![0]
    expect([house.fromCol, house.toCol, house.fromRow, house.toRow]).toEqual([105, MOMENT.farDock.from, 0, SKY_ROWS + 15])
    expect(house.shafts).toEqual([{ fromCol: 110, toCol: 112 }, { fromCol: MOMENT.shaft.from, toCol: MOMENT.shaft.to }])
    for (const s of house.shafts) {
      for (let row = house.fromRow; row <= house.toRow; row++) {
        for (let col = s.fromCol; col <= s.toCol; col++) expect(isSolid(tileAt(MAP, col, row))).toBe(false)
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
      for (let col = s.fromCol; col <= s.toCol; col++) expect(isSolid(tileAt(MAP, col, s.row))).toBe(true)
    }
    expect(kit.sprays).toEqual([{ cargo: CARGO_INDEX.stack }])
    const piece = CARGO[CARGO_INDEX.stack] as HungCargo
    expect(piece.solid).toBe(true)
    expect(piece.path.axis).toBe('y')
  })
})
