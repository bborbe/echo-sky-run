/**
 * The rolling switch of 2-1: a wall with a shut gate in its foot, and the switch over the way he came. From the upper plank he
 * leaves a slow Echo to the left; while it rolls over the switch he drops down and runs through the gate. Played through the
 * real step, small and Super. The search for a way without an Echo is in `level2-1.switch.slow.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { echoRefusal } from '../echo/echo.ts'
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
const VIEWS = [['4:3', 1440], ['16:9', 1920]] as const
const SIZES = [['small', false], ['Super', true]] as const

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

/** The view one frame on, as the game moves it. */
function follow(camera: Camera, sim: SimState): void {
  const p = sim.player
  const right = lookRight(LEVEL_META.looks, p.x, p.y)
  camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, viewSettles(p, sim.field.echoes), 1, undefined, right, undefined, right === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
}
/** The whole switch, the whole gate and the floor before it. */
function seesBoth(camera: Camera, viewW: number): boolean {
  return (
    camera.x <= ROLL.gear.col * TILE - 4 &&
    camera.x + viewW >= (ROLL.wallCol + 1) * TILE &&
    camera.y <= ROLL.gear.row * TILE &&
    camera.y + VIEW_H >= DOCK_ROW * TILE + 4
  )
}

interface Cast {
  /** Where he stands on the plank, how many frames after his jump to the left he presses, and whether the run key is down. */
  readonly from: number
  readonly echoAt: number
  readonly run?: boolean
  readonly tall?: boolean
  readonly viewW?: number
  /** Called on the frame after the press. */
  readonly pressed?: (sim: SimState, camera: Camera) => void
}

/** From a stand on the upper plank to the left, the press, and right as far as it goes. */
function cast({ from, echoAt, run = false, tall = false, viewW = logicalViewWidth(1920, 1080), pressed }: Cast): SimState {
  const sim = stand(from, ROLL.plank.row, tall, run ? METER_MAX : 0)
  const camera = new Camera()
  camera.setViewWidth(viewW)
  for (let f = 0; f < 40; f++) {
    stepSim(sim, IDLE)
    follow(camera, sim)
  }
  for (let t = 0; t < 320 && !through(sim); t++) {
    const before = t <= echoAt
    stepSim(sim, { ...IDLE, left: before, right: !before, sprint: run && before, jump: before && t < 40, jumpPressed: t === 0, echoPressed: t === echoAt })
    follow(camera, sim)
    if (t === echoAt) pressed?.(sim, camera)
  }
  return sim
}

describe('the rolling switch of 2-1', () => {
  it.each(SIZES)('opens to a slow Echo for more than a quarter of a second of presses, wherever he stands on the plank: %s', (_, tall) => {
    // Measured: 17 frames in a row at the plank's left end, 22 from everywhere else on it.
    for (const [from, first, last] of [[PLANK - 0.5, 14, 30], [PLANK + 0.3, 14, 35], [PLANK + 0.8, 14, 35], [PLANK + 1.6, 14, 35]] as const) {
      for (let echoAt = first; echoAt <= last; echoAt++) {
        const sim = cast({ from, echoAt, tall })
        expect([through(sim), sim.deaths], `from ${from}, press at ${echoAt}`).toEqual([true, 0])
      }
    }
  })

  it('is shut again before he is there when the Echo goes fast: with the run key only a press in the first 16 frames works, before he has any speed', () => {
    for (const [, tall] of SIZES) {
      for (const from of [PLANK - 0.5, PLANK + 0.8, PLANK + 1.6]) {
        for (let echoAt = 17; echoAt <= 45; echoAt++) expect(through(cast({ from, echoAt, run: true, tall })), `from ${from}, press at ${echoAt}`).toBe(false)
      }
    }
  })

  it('lets nobody through who leaves no Echo, whether he walks, hops or runs, from the stack, the dock and both planks', () => {
    const starts = [[128, 19], [134, DOCK_ROW], [ROLL.step.fromCol + 0.3, ROLL.step.row], [PLANK + 0.4, ROLL.plank.row]] as const
    for (const [, tall] of SIZES) {
      for (const sprint of [false, true]) {
        for (const [col, row] of starts) {
          for (const rhythm of [0, 20, 45]) {
            for (let shift = 0; shift < 60; shift += rhythm === 0 ? 60 : 20) {
              const sim = stand(col, row, tall, sprint ? METER_MAX : 0)
              for (let f = 0; f < 300; f++) stepSim(sim, { ...IDLE, right: true, sprint, jump: (f + shift) % 60 < rhythm, jumpPressed: rhythm > 0 && (f + shift) % 60 === 0 })
              expect(through(sim), `from ${col},${row}, sprint ${sprint}, ${rhythm} of 60 frames held`).toBe(false)
            }
          }
        }
      }
    }
  })

  it('leads everybody to the gate who just goes on to the right, hopping or not: there is no other way to stop at', () => {
    for (const sprint of [false, true]) {
      for (const every of [35, 50, 70, 95]) {
        for (const hold of [0, 8, 18, 30]) {
          for (let phase = 0; phase < every; phase += 10) {
            const sim = stand(124, 16, false, sprint ? METER_MAX : 0)
            let atGate = false
            for (let f = 0; f < 360; f++) {
              const t = (f + phase) % every
              stepSim(sim, { ...IDLE, right: true, sprint, jump: t < hold, jumpPressed: hold > 0 && t === 0 })
              if (feet(sim) === DOCK_ROW && sim.player.x + PLAYER_W > (ROLL.wallCol - 0.5) * TILE) atGate = true
            }
            expect(atGate, `every ${every}, held ${hold}, phase ${phase}, sprint ${sprint}`).toBe(true)
          }
        }
      }
    }
  })

  it.each(VIEWS)('in %s shows switch, gate and floor in one picture as he comes down from the stack, small and Super', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    for (const [, tall] of SIZES) {
      const sim = stand(128, 19, tall)
      const camera = new Camera()
      camera.setViewWidth(viewW)
      for (let f = 0; f < 60; f++) {
        stepSim(sim, IDLE)
        follow(camera, sim)
      }
      let seen = 0
      for (let f = 0; f < 300; f++) {
        stepSim(sim, { ...IDLE, right: true })
        follow(camera, sim)
        if (seesBoth(camera, viewW)) seen++
      }
      expect(seen).toBeGreaterThan(20)
    }
  })

  it.each(VIEWS)('in %s shows switch, gate and floor in one picture on the very frame he presses, for every slow cast that works', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    for (const [who, tall] of SIZES) {
      for (const from of [PLANK - 0.4, PLANK + 0.3, PLANK + 1, PLANK + 1.6]) {
        for (let echoAt = 8; echoAt <= 40; echoAt++) {
          let both = false
          const sim = cast({ from, echoAt, tall, viewW, pressed: (s, camera) => (both = seesBoth(camera, viewW) && s.player.x >= camera.x) })
          if (through(sim)) expect(both, `${who}, from ${from}, press at ${echoAt}`).toBe(true)
        }
      }
    }
  })

  // Every jump from the plank whose press comes within half a tile of the painted Echo.
  it.each(SIZES)('takes a player literally who presses C in the framed Echo, over the switch and through the gate: %s', (_, tall) => {
    let inFrame = 0
    for (let from = PLANK - 0.5; from <= PLANK + 1.7; from += 0.2) {
      for (let echoAt = 8; echoAt <= 45; echoAt++) {
        let near = false
        const pressed = (sim: SimState): void => {
          const echo = sim.field.echoes[0]
          near = echo !== undefined && Math.abs(echo.x + echo.w / 2 - ROLL.spot.col * TILE) <= TILE / 2 && Math.abs(echo.y - ROLL.spot.row * TILE) <= TILE / 2
        }
        const sim = cast({ from, echoAt, tall, pressed })
        if (!near) continue
        inFrame++
        expect([through(sim), sim.deaths], `from ${from.toFixed(1)}, press at ${echoAt}`).toEqual([true, 0])
      }
    }
    expect(inFrame).toBeGreaterThan(20)
  })

  // An Echo is ten pixels wider than Pip on each side: the plank ends far enough from the wall.
  it('never refuses the Echo for a wall in a jump off the plank: every pixel of it, small and Super, standing and to either side', () => {
    for (const [, tall] of SIZES) {
      for (const way of ['', 'left', 'right'] as const) {
        for (let x = PLANK * TILE - 10; x < (ROLL.plank.toCol + 1) * TILE; x++) {
          const sim = stand(x / TILE, ROLL.plank.row, tall)
          for (let t = 0; t < 60; t++) {
            stepSim(sim, { ...IDLE, left: way === 'left', right: way === 'right', jump: true, jumpPressed: t === 0 })
            const p = sim.player
            if (p.vy > 0 && feet(sim) > ROLL.plank.row) break
            // Who jumps at the wall itself is beside the plank by then.
            if (t < 2 || p.x >= (ROLL.plank.toCol + 1) * TILE) continue
            expect(echoRefusal(sim.field, { x: p.x, y: p.y, w: PLAYER_W, h: p.h }, MAP), `x ${x}, ${way}, frame ${t}`).toBeNull()
          }
        }
      }
    }
  })

  /** The gate under a rolling Echo, on the frame it opens: a slow cast, then Pip set down where the test wants him. */
  function gateOpens(tall: boolean, col: number): SimState {
    const sim = stand(ROLL.spot.col - PLAYER_W / 2 / TILE, ROLL.spot.row, tall)
    sim.player.grounded = false
    sim.player.vx = -WALK_MAX
    stepSim(sim, { ...IDLE, left: true, echoPressed: true })
    sim.player.x = (ROLL.wallCol - 2) * TILE
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    sim.player.vx = 0
    for (let f = 0; f < 240 && !sim.switches.doors[0].open; f++) stepSim(sim, IDLE)
    expect(sim.switches.doors[0].open).toBe(true)
    sim.player.x = col * TILE
    return sim
  }

  it('hurts nobody and holds nobody when the gate shuts, before it, in the doorway or right behind it, small and Super', () => {
    for (const [who, tall] of SIZES) {
      // His left edge, from just before the gate to just behind it, two px apart.
      for (let col = ROLL.wallCol - 1; col <= ROLL.wallCol + 1.5; col += 0.125) {
        const sim = gateOpens(tall, col)
        const [door] = sim.switches.doors
        const at = `${who} at ${col}`
        for (let f = 0; f < 300; f++) {
          stepSim(sim, IDLE)
          const inside = sim.player.x + PLAYER_W > door.x && sim.player.x < door.x + door.w
          if (inside) expect(door.open, `${at}: open as long as he is in it`).toBe(true)
        }
        expect([sim.deaths, sim.power, sim.player.x], at).toEqual([0, tall ? 'super' : 'small', col * TILE])
        // The Echo is gone. Before the gate the way back is free, and from the doorway on the way ahead is.
        const before = sim.player.x + PLAYER_W <= door.x
        for (let f = 0; f < 240; f++) stepSim(sim, { ...IDLE, left: before, right: !before })
        if (before) expect(sim.player.x, at).toBeLessThan(ROLL.step.fromCol * TILE)
        else expect(through(sim), at).toBe(true)
        expect(sim.deaths, at).toBe(0)
      }
    }
  })

  it('costs a wrong try less than six seconds, from the press until he stands on the plank again', () => {
    const sim = stand(ROLL.plank.toCol, ROLL.plank.row, false)
    const onRow = (row: number) => (s: SimState): boolean => s.player.grounded && !s.player.onPlatform && feet(s) === row
    let arrived = Infinity
    const route = createRouteDriver([
      // A press too low: the Echo goes under the switch. He drops down, runs to the shut gate and waits there for a second.
      { dir: 'left', x: (ROLL.plank.toCol - 0.1) * TILE, jump: true, end: 'when', when: (s) => s.player.vy < 0 && feet(s) < ROLL.plank.row - 1.5 },
      { dir: 'none', echoHold: true, end: 'when', when: (s) => s.field.airCharges === 0 },
      { dir: 'right', x: ROLL.wallCol * TILE - PLAYER_W, end: 'when', when: (s) => onRow(DOCK_ROW)(s) && s.player.x >= ROLL.wallCol * TILE - PLAYER_W - 1 },
      { dir: 'none', end: 'when', when: (s) => s.frames - arrived >= 60 },
      // And back up the planks.
      { dir: 'left', x: (ROLL.step.fromCol - 2) * TILE, stop: true, end: 'stop' },
      { dir: 'right', x: (ROLL.step.fromCol - 2) * TILE, jump: true, landX: (ROLL.step.fromCol + 0.5) * TILE, end: 'grounded' },
      { dir: 'right', x: (ROLL.step.toCol + 0.2) * TILE, jump: true, landX: (ROLL.plank.toCol + 0.2) * TILE, end: 'grounded' },
    ])
    let pressed = -1
    let back = -1
    for (let f = 0; f < 900 && back < 0; f++) {
      const input = route.input(sim)
      if (input.echoPressed) pressed = f
      stepSim(sim, input)
      if (arrived === Infinity && pressed >= 0 && onRow(DOCK_ROW)(sim) && sim.player.x >= ROLL.wallCol * TILE - PLAYER_W - 1) arrived = sim.frames
      if (arrived < Infinity && onRow(ROLL.plank.row)(sim)) back = f
    }
    expect(through(sim)).toBe(false)
    expect(back).toBeGreaterThan(0)
    expect((back - pressed) / 60).toBeLessThan(6)
  })

  it.each([['careful', LEVEL_2_1_ROUTE], ['fast', LEVEL_2_1_FAST_ROUTE]] as const)('shows switch and gate at the press to a player who never stops, on the %s route, in 4:3 and 16:9', (_, route) => {
    for (const [name, w] of VIEWS) {
      const viewW = logicalViewWidth(w, 1080)
      const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
      const driver = createRouteDriver(route)
      const camera = new Camera()
      camera.setViewWidth(viewW)
      let presses = 0
      for (let f = 0; f < 4000 && !through(sim); f++) {
        const input = driver.input(sim)
        stepSim(sim, input)
        follow(camera, sim)
        if (sim.player.x < ROLL.fromCol * TILE) continue
        expect(sim.player.x, `frame ${f}`).toBeGreaterThanOrEqual(camera.x)
        if (!input.echoPressed) continue
        presses++
        expect(seesBoth(camera, viewW), name).toBe(true)
      }
      expect(presses, name).toBe(1)
    }
  })

  it('shows the Echo where a slow one works', () => {
    if (LEVEL_META.artKit.name !== 'brasswater-harbour') throw new Error('not the harbour')
    expect(LEVEL_META.artKit.echoSpots).toEqual([ROLL.spot])
  })
})
