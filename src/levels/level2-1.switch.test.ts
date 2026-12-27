/**
 * The rolling switch of 2-1: he leaves a slow Echo from the casting plank, it rolls over a switch that hangs too high for
 * him, and meanwhile he drops down and runs through the gate. Played through the real step, small and Super. The search
 * for a way without an Echo is in `level2-1.switch.slow.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SUPER_H, TILE, WALK_MAX } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookRight, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { DOCK_ROW, LEVEL_META, LEVEL_ROWS, ROLL } from './level2-1.level.ts'
import { LEVEL_2_1_FAST_ROUTE, LEVEL_2_1_PROFILE, LEVEL_2_1_ROUTE } from './level2-1.route.ts'
import { createRouteDriver } from './scripted-route.ts'

const MAP = parseLevel(LEVEL_ROWS)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const PLANK = ROLL.plank.fromCol

function stand(col: number, row: number, tall: boolean, meter = 0): SimState {
  const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
  if (tall) {
    sim.power = 'super'
    sim.player.h = SUPER_H
  }
  sim.player.x = col * TILE
  sim.player.y = row * TILE - sim.player.h
  sim.player.grounded = true
  sim.player.meter = meter
  return sim
}
const feet = (sim: SimState): number => (sim.player.y + sim.player.h) / TILE
const through = (sim: SimState): boolean => sim.player.x > (ROLL.wallCol + 1) * TILE

interface Cast {
  /** Where he jumps off the plank, how many frames later he presses, and whether the run key is down all the while. */
  readonly from: number
  readonly echoAt: number
  readonly run?: boolean
  readonly tall?: boolean
  /** Called on the frame after the press. */
  readonly pressed?: (sim: SimState, camera: Camera) => void
  readonly viewW?: number
}

/** Off the plank to the right, the press, back down into the way in, and right as far as it goes. */
function cast({ from, echoAt, run = false, tall = false, pressed, viewW = logicalViewWidth(1920, 1080) }: Cast): SimState {
  const sim = stand(PLANK + 0.1, ROLL.plank.row, tall, run ? METER_MAX : 0)
  const p = sim.player
  const camera = new Camera()
  camera.setViewWidth(viewW)
  // Half a second on the plank first: he has come up the stairs, and the view has moved over.
  const look = (): void => camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, p.grounded, 1, undefined, lookRight(LEVEL_META.looks, p.x), undefined, CAMERA_LOOK_MARGIN_X)
  for (let f = 0; f < 30; f++) {
    stepSim(sim, IDLE)
    look()
  }
  let left = -1
  for (let f = 0; f < 700 && !through(sim); f++) {
    // On the plank and in the jump he is never out of the picture himself, not even in part.
    if (left < 0 || f - left <= echoAt) expect(p.x, `frame ${f}`).toBeGreaterThanOrEqual(camera.x)
    if (left < 0 && p.x >= from * TILE) left = f
    const t = left < 0 ? -1 : f - left
    const before = t <= echoAt
    // Down again: back to the gap before the slab, and right as soon as he is below it.
    const ahead = (ROLL.mouthCol + 0.4) * TILE - p.x - p.vx * Math.abs(p.vx) * 4
    const falls = !before && feet(sim) <= ROLL.slab.row + 1.2
    stepSim(sim, {
      ...IDLE,
      right: before || (falls ? ahead > 2 : true),
      left: falls && ahead < -2,
      sprint: run && before,
      jump: t >= 0 && before && t < 40,
      jumpPressed: t === 0,
      echoPressed: t === echoAt,
    })
    look()
    if (t === echoAt) pressed?.(sim, camera)
  }
  return sim
}

describe('the rolling switch of 2-1', () => {
  it('opens to a slow Echo from every take-off on the plank, and for a third of a second of presses, small and Super', () => {
    for (const tall of [false, true]) {
      for (const from of [PLANK, PLANK + 0.4, PLANK + 0.8, PLANK + 1.2, PLANK + 1.6]) {
        for (let echoAt = 15; echoAt <= 34; echoAt++) {
          const sim = cast({ from, echoAt, tall })
          expect([through(sim), sim.deaths], `${tall ? 'Super' : 'small'}, off at ${from}, press at ${echoAt}`).toEqual([true, 0])
        }
      }
    }
  })

  it('is shut again before he is there when he leaves the Echo at a run', () => {
    for (const tall of [false, true]) {
      for (const from of [PLANK + 0.8, PLANK + 1.2, PLANK + 1.6]) {
        for (let echoAt = 12; echoAt <= 34; echoAt += 2) {
          expect(through(cast({ from, echoAt, run: true, tall })), `off at ${from}, press at ${echoAt}`).toBe(false)
        }
      }
    }
  })

  it('lets nobody through who leaves no Echo, whether he walks, hops or runs, from the stack and from every stair', () => {
    const starts = [[128, 19], [131.5, 19], [133.6, 17], [PLANK + 0.4, ROLL.plank.row]] as const
    for (const tall of [false, true]) {
      for (const sprint of [false, true]) {
        for (const [col, row] of starts) {
          for (const rhythm of [0, 20, 45]) {
            for (let shift = 0; shift < 60; shift += rhythm === 0 ? 60 : 20) {
              const sim = stand(col, row, tall, sprint ? METER_MAX : 0)
              for (let f = 0; f < 300; f++) stepSim(sim, { ...IDLE, right: true, sprint, jump: (f + shift) % 60 < rhythm, jumpPressed: rhythm > 0 && (f + shift) % 60 === 0 })
              expect(sim.player.x, `from ${col},${row}, sprint ${sprint}, ${rhythm} of 60 frames held`).toBeLessThan((ROLL.wallCol + 1) * TILE)
            }
          }
        }
      }
    }
  })

  it.each([['4:3', 1440], ['16:9', 1920]] as const)('in %s he sees the whole switch on the very frame he presses', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    let seen = 0
    for (const tall of [false, true]) {
      for (const from of [PLANK, PLANK + 1.6]) {
        for (const echoAt of [15, 24, 34]) {
          cast({
            from,
            echoAt,
            tall,
            viewW,
            pressed: (_sim, camera) => {
              seen++
              expect((ROLL.gear.col + 1) * TILE, `off at ${from}, press at ${echoAt}`).toBeLessThanOrEqual(camera.x + viewW)
              expect(ROLL.gear.row * TILE).toBeGreaterThanOrEqual(camera.y)
              expect((ROLL.gear.row + 1) * TILE).toBeLessThanOrEqual(camera.y + VIEW_H)
            },
          })
        }
      }
    }
    expect(seen).toBe(12)
  })

  /** The gate under a rolling Echo, on the frame it opens: a slow cast, then Pip set down where the test wants him. */
  function gateOpens(tall: boolean, col: number): SimState {
    const sim = stand(ROLL.spot.col - PLAYER_W / 2 / TILE, ROLL.spot.row, tall)
    sim.player.grounded = false
    sim.player.vx = WALK_MAX
    stepSim(sim, { ...IDLE, echoPressed: true })
    sim.player.x = (ROLL.mouthCol + 0.5) * TILE
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    sim.player.vx = 0
    for (let f = 0; f < 240 && !sim.switches.doors[0].open; f++) stepSim(sim, IDLE)
    expect(sim.switches.doors[0].open).toBe(true)
    sim.player.x = col * TILE
    return sim
  }

  it('hurts nobody and holds nobody when the gate shuts, before it, in the doorway or right behind it, small and Super', () => {
    for (const tall of [false, true]) {
      // His left edge, from just before the gate to just behind it, two px apart.
      for (let col = ROLL.gateCol - 1; col <= ROLL.gateCol + 1.5; col += 0.125) {
        const sim = gateOpens(tall, col)
        const [door] = sim.switches.doors
        const at = `${tall ? 'Super' : 'small'} at ${col}`
        for (let f = 0; f < 300; f++) {
          stepSim(sim, IDLE)
          const inside = sim.player.x + PLAYER_W > door.x && sim.player.x < door.x + door.w
          if (inside) expect(door.open, `${at}: open as long as he is in it`).toBe(true)
        }
        expect([sim.deaths, sim.power, sim.player.x], at).toEqual([0, tall ? 'super' : 'small', col * TILE])
        // The Echo is gone. Before the gate the way back is free, and from the doorway on the way ahead is.
        const before = sim.player.x + PLAYER_W <= door.x
        for (let f = 0; f < 240; f++) stepSim(sim, { ...IDLE, left: before, right: !before })
        if (before) expect(sim.player.x, at).toBeLessThan(ROLL.mouthCol * TILE)
        else expect(through(sim), at).toBe(true)
        expect(sim.deaths, at).toBe(0)
      }
    }
  })

  it('has a way on from every place behind the gate, small and Super', () => {
    for (const tall of [false, true]) {
      for (let col = ROLL.gateCol + 1; col < ROLL.wallCol + 1; col++) {
        const sim = stand(col, DOCK_ROW, tall)
        for (let f = 0; f < 240 && !through(sim); f++) stepSim(sim, { ...IDLE, right: true })
        expect([through(sim), sim.deaths], `from ${col}`).toEqual([true, 0])
      }
    }
  })

  it('costs a wrong try less than six seconds, from the press until he stands on the plank again', () => {
    const sim = stand(PLANK + 0.1, ROLL.plank.row, false)
    const onRow = (row: number) => (s: SimState): boolean => s.player.grounded && !s.player.onPlatform && feet(s) === row
    const route = createRouteDriver([
      // A press too low: the Echo goes under the switch. He drops down, runs to the shut gate and waits there for a second.
      { dir: 'right', x: (PLANK + 0.8) * TILE, jump: true, end: 'when', when: (s) => s.player.vy < 0 && feet(s) < ROLL.plank.row - 1.5 },
      { dir: 'none', echoHold: true, end: 'when', when: (s) => s.field.airCharges === 0 },
      { dir: 'right', x: (ROLL.mouthCol + 0.5) * TILE, stop: true, end: 'when', when: onRow(DOCK_ROW) },
      { dir: 'right', x: ROLL.gateCol * TILE - PLAYER_W, stop: true, end: 'stop' },
      { dir: 'none', end: 'when', when: (s) => s.frames - arrived >= 60 },
      // And back up the stairs.
      { dir: 'left', x: (ROLL.fromCol + 3) * TILE, stop: true, end: 'stop' },
      { dir: 'none', jump: true, end: 'grounded' },
      { dir: 'right', x: (ROLL.fromCol + 3.2) * TILE, jump: true, landX: (PLANK + 0.2) * TILE, end: 'grounded' },
    ])
    let arrived = Infinity
    let pressed = -1
    let back = -1
    for (let f = 0; f < 900 && back < 0; f++) {
      const input = route.input(sim)
      if (input.echoPressed) pressed = f
      stepSim(sim, input)
      if (arrived === Infinity && pressed >= 0 && onRow(DOCK_ROW)(sim) && sim.player.x >= ROLL.gateCol * TILE - PLAYER_W - 1) arrived = sim.frames
      if (arrived < Infinity && onRow(ROLL.plank.row)(sim)) back = f
    }
    expect(through(sim)).toBe(false)
    expect(back).toBeGreaterThan(0)
    // Measured: 5.4 s, with the second he waits at the gate.
    expect((back - pressed) / 60).toBeLessThan(6)
  })

  it.each([['careful', LEVEL_2_1_ROUTE], ['fast', LEVEL_2_1_FAST_ROUTE]] as const)('shows the whole switch at the press to a player who never stops, on the %s route, in 4:3 and 16:9, and never leaves him behind', (_, route) => {
    for (const [w, tall] of [[1440, false], [1440, true], [1920, false], [1920, true]] as const) {
      const viewW = logicalViewWidth(w, 1080)
      const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
      if (tall) {
        sim.power = 'super'
        sim.player.y -= SUPER_H - sim.player.h
        sim.player.h = SUPER_H
      }
      const driver = createRouteDriver(route)
      const camera = new Camera()
      camera.setViewWidth(viewW)
      const p = sim.player
      let presses = 0
      for (let f = 0; f < 4000 && p.x < ROLL.toCol * TILE; f++) {
        const input = driver.input(sim)
        stepSim(sim, input)
        const right = lookRight(LEVEL_META.looks, p.x)
        camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, viewSettles(p, sim.field.echoes), 1, undefined, right, undefined, right === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
        if (p.x < ROLL.fromCol * TILE) continue
        expect(p.x, `frame ${f}`).toBeGreaterThanOrEqual(camera.x)
        if (!input.echoPressed) continue
        presses++
        // The plate is drawn 4 px wider than its tile on each side; half a tile more than the tile itself is a small margin.
        expect(camera.x + viewW - (ROLL.gear.col + 1) * TILE, `${w}, ${tall ? 'Super' : 'small'}`).toBeGreaterThanOrEqual(TILE / 2)
        expect(ROLL.gear.row * TILE).toBeGreaterThanOrEqual(camera.y)
      }
      expect(presses, `${w}, ${tall ? 'Super' : 'small'}`).toBe(1)
    }
  })

  it('holds the view over for the whole switch as soon as he runs up: the later look comes first in the list', () => {
    // The game takes the first look that covers him, so the other order would leave the second one without effect.
    expect(lookRight(LEVEL_META.looks, (PLANK + 0.5) * TILE)).toBe(ROLL.gear.col * TILE)
    expect(lookRight(LEVEL_META.looks, (PLANK + 1) * TILE)).toBe((ROLL.gear.col + 1) * TILE)
    expect(lookRight(LEVEL_META.looks, (ROLL.gear.col - 1) * TILE)).toBe((ROLL.gear.col + 1) * TILE)
  })

  it('shows the Echo where a slow one works', () => {
    if (LEVEL_META.artKit.name !== 'brasswater-harbour') throw new Error('not the harbour')
    expect(LEVEL_META.artKit.echoSpots).toEqual([ROLL.spot])
    const sim = stand(ROLL.spot.col - PLAYER_W / 2 / TILE, ROLL.spot.row, false)
    sim.player.grounded = false
    sim.player.vx = WALK_MAX
    stepSim(sim, { ...IDLE, echoPressed: true })
    let lit = 0
    for (let f = 0; f < 240; f++) {
      stepSim(sim, IDLE)
      if (sim.switches.doors[0].open) lit++
    }
    expect(lit).toBeGreaterThan(30)
    expect(feet(sim)).toBeLessThanOrEqual(DOCK_ROW)
  })
})
