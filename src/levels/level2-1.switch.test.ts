/**
 * The rolling switch of 2-1: a wall with a shut gate in its foot, and the switch beside it, too high for a jump. From the stack
 * he leaves a slow Echo to the right; it rolls on to the switch and stays there, while he drops down and runs through the
 * gate. Played through the real step, small and Super. The search for a way without an Echo is in `level2-1.switch.slow.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { echoRefusal } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { METER_MAX, PLAYER_W, SMALL_H, SUPER_H, TILE, WALK_MAX } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_EASE_Y, CAMERA_GLIDE_X, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookRight, lookTop, lookTopDown, VIEW_H } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { DOCK_ROW, FLAG, LEVEL_META, LEVEL_ROWS, POST_COLS, ROLL } from './level2-1.level.ts'
import { LEVEL_2_1_FAST_ROUTE, LEVEL_2_1_PROFILE, LEVEL_2_1_ROUTE } from './level2-1.route.ts'
import { createRouteDriver } from './scripted-route.ts'

const MAP = parseLevel(LEVEL_ROWS)
/** The same without the Gust-Wing between the posts, where a test has him stand about. */
const CALM = parseLevel(LEVEL_ROWS.map((row) => row.replaceAll('w', '.')))
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const EDGE = ROLL.crate.toCol + 1
/** Where he can jump from on the stack, by his left edge: beside the post, and on to the edge. */
const SPOTS = [125, 125.4, 125.8, 126.2, EDGE - 0.3] as const
const VIEWS = [['4:3', 1440], ['16:9', 1920]] as const
const SIZES = [['small', false], ['Super', true]] as const

function stand(col: number, row: number, tall: boolean, meter = 0): SimState {
  const sim = createSim(CALM, undefined, LEVEL_2_1_PROFILE.rules)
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
function follow(camera: Camera, sim: SimState, look = true): void {
  const p = sim.player
  const right = look ? lookRight(LEVEL_META.looks, p.x, p.y) : undefined
  camera.update(p.x, p.y, p.h, MAP.cols * TILE, MAP.rows * TILE, p.vx, viewSettles(p, sim.field.echoes), 1, undefined, right, look ? lookTop(LEVEL_META.looks, p.x, p.y) : undefined, right === undefined ? undefined : CAMERA_LOOK_MARGIN_X, look && lookTopDown(LEVEL_META.looks, p.x, p.y))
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
  /** Where he stands on the stack, how many frames after his jump he presses, how long he holds the jump, and whether the run key is down. */
  readonly from: number
  readonly echoAt: number
  readonly hold?: number
  readonly run?: boolean
  readonly tall?: boolean
  readonly viewW?: number
  readonly row?: number
  /** Called on the frame after the press. Where it says false, the rest of the jump can change nothing for the test, and is not played. */
  readonly pressed?: (sim: SimState, camera: Camera) => boolean
}

/** From a stand on the stack a jump to the right, the press, and on to the right as far as it goes. */
function cast({ from, echoAt, hold = 40, run = false, tall = false, viewW = logicalViewWidth(1920, 1080), row = ROLL.crate.row, pressed }: Cast): SimState {
  const sim = stand(from, row, tall, run ? METER_MAX : 0)
  const camera = new Camera()
  camera.setViewWidth(viewW)
  for (let f = 0; f < 60; f++) {
    stepSim(sim, IDLE)
    follow(camera, sim)
  }
  for (let t = 0; t < 420 && !through(sim); t++) {
    stepSim(sim, { ...IDLE, right: true, sprint: run && t <= echoAt, jump: t < hold, jumpPressed: t === 0, echoPressed: t === echoAt })
    follow(camera, sim)
    if (t === echoAt && pressed?.(sim, camera) === false) break
  }
  return sim
}

describe('the rolling switch of 2-1', () => {
  it.each(SIZES)('opens to an Echo left on any of 25 frames of a full jump, wherever he stands on the stack: %s', (_, tall) => {
    for (const from of SPOTS) {
      for (let echoAt = 15; echoAt <= 39; echoAt++) {
        const sim = cast({ from, echoAt, tall })
        expect([through(sim), sim.deaths], `from ${from}, press at ${echoAt}`).toEqual([true, 0])
      }
    }
  })

  it.each(SIZES)('and to one from a low jump too, on 14 frames, since the whole ghost presses the switch: %s', (_, tall) => {
    for (const from of SPOTS.slice(1)) {
      for (let echoAt = 12; echoAt <= 25; echoAt++) expect(through(cast({ from, echoAt, hold: 8, tall })), `from ${from}, press at ${echoAt}`).toBe(true)
    }
  })

  it('opens to a fast Echo as well, which is only sooner at the switch', () => {
    for (const [, tall] of SIZES) {
      for (const from of [125.4, 126, 126.6]) {
        const sim = cast({ from, echoAt: 14, run: true, tall })
        expect([through(sim), sim.deaths], `from ${from}`).toEqual([true, 0])
      }
    }
  })

  it('is out of reach for Pip himself and for an Echo that stands still: from the floor, both crates, and off an Echo in the air without a new charge', () => {
    const { x: left, y: top, w, h } = stand(125, ROLL.crate.row, false).switches.switches[0]
    let tries = 0
    for (const [who, tall] of SIZES) {
      const tallness = tall ? SUPER_H : SMALL_H
      for (const run of [false, true]) {
        // The stack and the lower crate end far from the switch; under it he may stand on any spot of the floor.
        for (const [row, cols] of [[ROLL.crate.row, SPOTS], [ROLL.step.row, [127, 128, 129.7]], [DOCK_ROW, [135, 136, 137, 138, 139.2]]] as const) {
          for (const from of cols) {
            for (const way of ['', 'left', 'right'] as const) {
              const sim = stand(from, row, tall, run ? METER_MAX : 0)
              for (let t = 0; t < 70; t++) {
                stepSim(sim, { ...IDLE, left: way === 'left', right: way === 'right', sprint: run, jump: t < 45, jumpPressed: t === 0 })
                const p = sim.player
                if (p.grounded && t > 5) break
                // The box of Pip, and of an Echo left here that stays: his height, and the plank ten pixels wider to each side.
                const high = p.y < top + h && p.y + tallness > top
                expect(high && p.x + PLAYER_W + 10 > left && p.x - 10 < left + w, `${who} from ${from},${row}, run ${run}, ${way}, frame ${t}`).toBe(false)
                tries++
              }
            }
          }
        }
        // Off an Echo left in the air under the switch, as high as a jump from the floor takes it: Pip may touch the switch from
        // there, but the gate is shut again before he is down, and he has no second Echo before the ground.
        for (const from of [135, 136, 137, 138]) {
          for (const echoAt of [12, 20, 28, 36]) {
            const sim = stand(from, DOCK_ROW, tall, run ? METER_MAX : 0)
            for (let t = 0; t < 400; t++) {
              const on = sim.player.onPlatform
              stepSim(sim, { ...IDLE, sprint: run, jump: t < echoAt + 1 || !sim.player.grounded, jumpPressed: t === 0 || on, echoPressed: t === echoAt || (t > echoAt && !sim.player.grounded && t % 7 === 0), right: t > echoAt + 60 })
            }
            expect(through(sim), `${who} off an Echo at ${from}, press at ${echoAt}, run ${run}`).toBe(false)
          }
        }
      }
    }
    expect(tries).toBeGreaterThan(5000)
  })

  // A skilled way with the Echo, not a way round it: two Echoes, two timed jumps, and the gate really held open.
  it.each(SIZES)('and yet opens to a second Echo left from the back of a first one that stands still under it: %s', (_, tall) => {
    const { switches } = stand(125, ROLL.crate.row, false).switches
    const sim = stand(switches[0].x / TILE - 0.5, DOCK_ROW, tall)
    const step = (frames: number, input: (t: number) => Partial<SimInput>): void => {
      for (let t = 0; t < frames; t++) stepSim(sim, { ...IDLE, ...input(t) })
    }
    const until = (input: Partial<SimInput>, done: () => boolean): void => {
      for (let t = 0; !done(); t++) {
        expect(t, 'gets there').toBeLessThan(120)
        stepSim(sim, { ...IDLE, ...input })
      }
    }
    // The first Echo, straight up from the dock. It alone presses nothing.
    step(21, (t) => ({ jump: true, jumpPressed: t === 0, echoPressed: t === 20 }))
    until({}, () => sim.player.onPlatform)
    expect(sim.switches.doors[0].open).toBe(false)
    // Off it to the left, braking as he falls, a new charge on the dock, and a jump back up on it.
    const [first] = sim.field.echoes
    until({ left: true }, () => !sim.player.onPlatform && feet(sim) > first.y / TILE + 0.1)
    until({ right: true }, () => sim.player.vx >= 0)
    until({}, () => sim.player.grounded && !sim.player.onPlatform)
    expect(sim.field.airCharges).toBe(1)
    until({ right: true }, () => sim.player.x + PLAYER_W > first.x - 8)
    until({ left: true }, () => sim.player.vx <= 0)
    step(1, () => ({ jump: true, jumpPressed: true }))
    until({ jump: true }, () => feet(sim) < first.y / TILE - 0.1)
    until({ jump: true, right: true }, () => sim.player.x >= first.x)
    until({}, () => sim.player.onPlatform)
    // Under the switch, where the body of the next one touches it.
    until({ right: true }, () => sim.player.x >= switches[0].x - 10)
    until({ left: true }, () => sim.player.vx <= 0)
    // From its back the second one, and the switch is held.
    step(27, (t) => ({ jump: true, jumpPressed: t === 0, echoPressed: t === 26 }))
    expect(sim.field.echoes).toHaveLength(2)
    expect(sim.switches.doors[0].open).toBe(true)
    until({ left: true }, () => sim.player.grounded && !sim.player.onPlatform)
    until({ right: true }, () => through(sim))
    expect(sim.deaths).toBe(0)
  })

  it('lets nobody through who leaves no Echo, whether he walks, hops or runs, from the stack, the lower crate and the dock', () => {
    const starts = [[125, ROLL.crate.row], [126.5, ROLL.crate.row], [ROLL.step.fromCol + 0.6, ROLL.step.row], [134, DOCK_ROW]] as const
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

  it.each(VIEWS)('in %s shows switch, gate and the floor before it on the open end of the stack, before he jumps, small and Super', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    for (const [who, tall] of SIZES) {
      for (const from of SPOTS) {
        const sim = stand(from, ROLL.crate.row, tall)
        const camera = new Camera()
        camera.setViewWidth(viewW)
        for (let f = 0; f < 90; f++) {
          stepSim(sim, IDLE)
          follow(camera, sim)
        }
        expect(seesBoth(camera, viewW), `${who} at ${from}`).toBe(true)
        expect(sim.player.x, `${who} at ${from}`).toBeGreaterThanOrEqual(camera.x)
        // And he stays in it when he sets off: the look-ahead runs on with the view faster than the look lets go of it. Right
        // beside the post he is a third of a tile over its left edge for a few frames, on the narrow screen only.
        if (from === ROLL.crate.fromCol) continue
        for (let t = 0; t < 40; t++) {
          stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: t === 0 })
          follow(camera, sim)
          expect(sim.player.x, `${who} from ${from}, frame ${t}`).toBeGreaterThanOrEqual(camera.x)
        }
      }
    }
  })

  it.each(VIEWS)('in %s shows switch, gate and floor in one picture on the very frame he presses, for every full jump that works', (_, w) => {
    const viewW = logicalViewWidth(w, 1080)
    let seen = 0
    for (const [who, tall] of SIZES) {
      for (const from of SPOTS) {
        for (let echoAt = 8; echoAt <= 44; echoAt++) {
          let both = false
          // Where he sees it all, it does not matter whether the jump works.
          const sim = cast({ from, echoAt, tall, viewW, pressed: (s, camera) => !(both = seesBoth(camera, viewW) && s.player.x >= camera.x) })
          if (!both) expect(through(sim), `${who}, from ${from}, press at ${echoAt}: works, and does not show it all`).toBe(false)
          seen += both ? 1 : 0
        }
      }
    }
    expect(seen).toBeGreaterThan(100)
  })

  // Every jump off the stack whose press comes within half a tile of the painted Echo. In four parts, each every fourth start: one
  // test of them all takes longer than a test may on GitHub.
  const STARTS: number[] = []
  for (let from = 125; from < EDGE; from += 0.1) STARTS.push(from)
  const PARTS = SIZES.flatMap(([who, tall]) => [0, 1, 2, 3].map((part) => [who, part, tall] as const))
  it.each(PARTS)('takes a player literally who presses C in the framed Echo, over the switch and through the gate: %s, part %i of 0 to 3', (_, part, tall) => {
    let inFrame = 0
    for (const from of STARTS.filter((_, n) => n % 4 === part)) {
      for (let echoAt = 8; echoAt <= 45; echoAt++) {
        let near = false
        const pressed = (sim: SimState): boolean => {
          const echo = sim.field.echoes[0]
          return (near = echo !== undefined && Math.abs(echo.x + echo.w / 2 - ROLL.spot.col * TILE) <= TILE / 2 && Math.abs(echo.y - ROLL.spot.row * TILE) <= TILE / 2)
        }
        const sim = cast({ from, echoAt, tall, pressed })
        if (!near) continue
        inFrame++
        expect([through(sim), sim.deaths], `from ${from.toFixed(1)}, press at ${echoAt}`).toEqual([true, 0])
      }
    }
    // Every part has its own presses in the frame, so that each says something by itself.
    expect(inFrame).toBeGreaterThan(20)
  })

  // An Echo is ten pixels wider than Pip on each side: beside the post it is refused until he has moved clear of it.
  it('never refuses the Echo in the part of a jump to the right that the switch needs: every pixel of the stack from the post on, small and Super', () => {
    for (const [, tall] of SIZES) {
      for (let x = 125 * TILE; x < EDGE * TILE; x++) {
        const sim = stand(x / TILE, ROLL.crate.row, tall)
        for (let t = 0; t < 40; t++) {
          stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: t === 0 })
          const p = sim.player
          if (t >= 15) expect(echoRefusal(sim.field, { x: p.x, y: p.y, w: PLAYER_W, h: p.h }, MAP), `x ${x}, frame ${t}`).toBeNull()
        }
      }
    }
  })

  it('carries a rider to the switch, and lets him through if he steps off in time', () => {
    /** He keeps to the Echo's middle, steps off to the left on frame `off`, and runs for the gate once he is under it. */
    const ride = (off: number): { sim: SimState; rode: number; opened: number } => {
      const sim = stand(126, ROLL.crate.row, false)
      let [rode, opened, under] = [0, -1, false]
      for (let f = 0; f < 480 && !through(sim); f++) {
        const p = sim.player
        const echo = sim.field.echoes[0]
        if (p.onPlatform) rode++
        if (f > off && !p.onPlatform && feet(sim) > ROLL.gear.row + 0.7) under = true
        const lead = echo === undefined ? 0 : p.x + PLAYER_W / 2 - echo.x - echo.w / 2
        const way = f <= 24 || under ? 1 : f > off ? -1 : lead < -3 ? 1 : lead > 3 ? -1 : 0
        stepSim(sim, { ...IDLE, right: way > 0, left: way < 0, jump: f < 40, jumpPressed: f === 0, echoPressed: f === 24 })
        if (opened < 0 && sim.switches.doors[0].open) opened = f
      }
      return { sim, rode, opened }
    }
    for (const off of [70, 100, 130, 150]) {
      const { sim, rode } = ride(off)
      expect([through(sim), sim.deaths], `steps off on frame ${off}`).toEqual([true, 0])
      expect(rode).toBeGreaterThan(10)
    }
    // Who stays on it to the end is put down before the shut gate, unhurt.
    const { sim, opened } = ride(Infinity)
    expect(opened).toBeGreaterThan(0)
    expect([through(sim), sim.deaths, feet(sim), sim.switches.doors[0].open]).toEqual([false, 0, DOCK_ROW, false])
  })

  /** The gate under a rolling Echo, on the frame it opens: a slow cast, then Pip set down where the test wants him. */
  function gateOpens(tall: boolean, col: number): SimState {
    const sim = stand(ROLL.spot.col - PLAYER_W / 2 / TILE, ROLL.spot.row, tall)
    sim.player.grounded = false
    sim.player.vx = WALK_MAX
    stepSim(sim, { ...IDLE, right: true, echoPressed: true })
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
        if (before) expect(sim.player.x, at).toBeLessThan((ROLL.step.toCol + 2) * TILE)
        else expect(through(sim), at).toBe(true)
        expect(sim.deaths, at).toBe(0)
      }
    }
  })

  it('leaves the careful player more than a second and a half of the Echo when he is through, and the last press that works a few frames', () => {
    /** The life left in the Echo at the switch on the frame he is through the gate. */
    const spare = (sim: SimState): number => sim.field.echoes[0]?.life ?? 0
    const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_2_1_ROUTE)
    for (let f = 0; f < 4000 && !through(sim); f++) stepSim(sim, driver.input(sim))
    expect(spare(sim)).toBeGreaterThanOrEqual(90)
    // From a stand, on the way up and with a full jump: from the 14th frame on nearly a second is left. Before it he has hardly
    // any speed yet, the Echo is as slow as he, and on the 10th frame it is at the switch only as it fades.
    expect(spare(cast({ from: 126, echoAt: 14 }))).toBeGreaterThanOrEqual(50)
    const last = cast({ from: 126, echoAt: 10 })
    expect(through(last)).toBe(true)
    expect(spare(last)).toBeLessThan(10)
  })

  it('costs a wrong try less than six seconds, from the press until he stands on the stack again, and the second try gets through', () => {
    const sim = stand(126, ROLL.crate.row, false)
    const onRow = (row: number) => (s: SimState): boolean => s.player.grounded && !s.player.onPlatform && feet(s) === row
    let arrived = Infinity
    const route = createRouteDriver([
      // A press too early: the Echo goes under the switch. He drops down, runs to the shut gate and waits there for a second.
      { dir: 'right', x: 0, jump: true, end: 'when', when: (s) => s.player.vy < 0 && feet(s) < ROLL.crate.row - 1 },
      { dir: 'none', echoHold: true, end: 'when', when: (s) => s.field.airCharges === 0 },
      { dir: 'right', x: ROLL.wallCol * TILE - PLAYER_W, end: 'when', when: (s) => onRow(DOCK_ROW)(s) && s.player.x >= ROLL.wallCol * TILE - PLAYER_W - 1 },
      { dir: 'none', end: 'when', when: (s) => s.frames - arrived >= 60 },
      // And back up the two crates.
      { dir: 'left', x: (ROLL.step.toCol + 2.4) * TILE, jump: true, landX: (ROLL.step.toCol - 0.2) * TILE, end: 'grounded' },
      { dir: 'left', x: (ROLL.step.toCol - 0.4) * TILE, jump: true, landX: (ROLL.crate.toCol - 0.2) * TILE, end: 'grounded' },
      // The second try, as on the careful route.
      { dir: 'right', x: ROLL.crate.toCol * TILE, jump: true, echo: true, end: 'standing' },
      { dir: 'right', x: LEVEL_ROWS[0].length * TILE, end: 'when', when: through },
    ])
    let pressed = -1
    let back = -1
    for (let f = 0; f < 900 && back < 0; f++) {
      const input = route.input(sim)
      if (input.echoPressed) pressed = f
      stepSim(sim, input)
      if (arrived === Infinity && pressed >= 0 && onRow(DOCK_ROW)(sim) && sim.player.x >= ROLL.wallCol * TILE - PLAYER_W - 1) arrived = sim.frames
      if (arrived < Infinity && onRow(ROLL.crate.row)(sim)) back = f
    }
    expect(through(sim)).toBe(false)
    expect(back).toBeGreaterThan(0)
    expect((back - pressed) / 60).toBeLessThan(6)
    for (let f = 0; f < 600 && !through(sim); f++) stepSim(sim, route.input(sim))
    expect([through(sim), sim.deaths]).toEqual([true, 0])
  })

  it('moves the view for the look at a glide and never at a jump, sideways and up and down: at the shut gate, back up the crates and over the edge of the look, and after a respawn', () => {
    for (const [name, w] of VIEWS) {
      const viewW = logicalViewWidth(w, 1080)
      // The same run seen twice: with the level's looks, and as Pip alone would have the view.
      const [seen, plain] = [new Camera(), new Camera()]
      for (const camera of [seen, plain]) camera.setViewWidth(viewW)
      // He has walked past the water's flag, and so claimed it. The Gust-Wing waits until the test needs it.
      const sim = stand(FLAG.water, DOCK_ROW, false)
      for (let f = 0; f < 120; f++) stepSim(sim, { ...IDLE, right: f < 30 })
      expect(sim.respawn.x / TILE).toBe(FLAG.water)
      Object.assign(sim.player, { x: (POST_COLS[1] - 3) * TILE, y: ROLL.crate.row * TILE - sim.player.h, vx: 0 })
      const wing = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules).enemies.enemies.find((e) => e.kind === 'gust-wing')!
      const start = sim.frames
      let shift = { x: 0, y: 0 }
      const most = { x: 0, y: 0 }
      const look = (): void => {
        follow(seen, sim)
        follow(plain, sim, false)
        const now = { x: seen.x - plain.x, y: seen.y - plain.y }
        const at = `${name}, frame ${sim.frames}`
        if (sim.frames > start + 1) {
          expect(Math.abs(now.x - shift.x), `${at}, sideways`).toBeLessThanOrEqual(CAMERA_GLIDE_X + 1e-9)
          // The look moves the view by no more than its row lies over the dock's rest line.
          expect(Math.abs(now.y - shift.y), `${at}, up and down`).toBeLessThanOrEqual(CAMERA_EASE_Y * 4.5 * TILE + 0.5)
        }
        shift = now
        most.x = Math.max(most.x, Math.abs(now.x))
        most.y = Math.max(most.y, Math.abs(now.y))
      }
      const go = (input: Partial<SimInput>, until: (f: number) => boolean): void => {
        for (let f = 0; !until(f); f++) {
          expect(f, `${name}: gets there`).toBeLessThan(400)
          stepSim(sim, { ...IDLE, ...input })
          look()
        }
      }
      go({}, (f) => f >= 60)
      expect(shift.y, `${name}: the floor under the gate comes into the picture`).toBeCloseTo(8, 0)
      go({ right: true }, () => sim.player.x >= ROLL.wallCol * TILE - PLAYER_W - 1)
      go({ right: true }, (f) => f >= 60)
      expect(shift.y, `${name}: and down at the gate the view is his own`).toBeCloseTo(0, 0)
      // Back, where his own view would lose the gate, and up the two crates.
      const up = createRouteDriver([
        { dir: 'left', x: (ROLL.step.toCol + 2.4) * TILE, jump: true, landX: (ROLL.step.toCol - 0.2) * TILE, end: 'grounded' },
        { dir: 'left', x: (ROLL.step.toCol - 0.4) * TILE, jump: true, landX: (ROLL.crate.toCol - 0.2) * TILE, end: 'grounded' },
        { dir: 'none', end: 'when', when: () => false },
      ])
      for (let f = 0; f < 400 && !(sim.player.grounded && feet(sim) === ROLL.crate.row); f++) {
        stepSim(sim, up.input(sim))
        look()
      }
      expect(feet(sim), `${name}: is back on the stack`).toBe(ROLL.crate.row)
      go({}, (f) => f >= 60)
      expect(shift.x, `${name}: held on the stack`).toBeGreaterThan(8)
      // Over the look's edge, which is the post's, and it lets go of him.
      go({ left: true }, () => sim.player.x < (POST_COLS[1] - 2) * TILE)
      go({}, (f) => f >= 90)
      expect(shift.x, `${name}: and lets go of it again`).toBe(0)
      // A death inside the look: the sim puts him back at the last flag, and the shell drops the shift, as it does on every death.
      go({ right: true }, () => sim.player.x >= ROLL.crate.fromCol * TILE + 4)
      go({}, (f) => f >= 60)
      expect(shift.x, `${name}: held before the death`).toBeGreaterThan(4)
      // The Gust-Wing comes to him, small Pip dies of it, and stands at the flag he has claimed himself.
      Object.assign(wing, { x: sim.player.x + 4, y: sim.player.y, baseY: sim.player.y })
      sim.enemies.enemies.push(wing)
      for (let f = 0; f < 120 && sim.deaths === 0; f++) {
        stepSim(sim, IDLE)
        if (sim.deaths === 0) look()
      }
      expect([sim.deaths, sim.player.x / TILE], `${name}: dies and is back at the water's flag`).toEqual([1, FLAG.water])
      for (const camera of [seen, plain]) camera.resetShift()
      // On the first frame, drawn from the state the death itself leaves, the shift to the side is gone at once. The
      // view's height is not cut: it glides on from where it is, as it does after every respawn.
      follow(seen, sim)
      follow(plain, sim, false)
      shift = { x: seen.x - plain.x, y: seen.y - plain.y }
      expect(shift.x, `${name}: after a respawn, sideways`).toBeCloseTo(0)
      go({}, (f) => f >= 90)
      expect([shift.x, shift.y].map(Math.round), name).toEqual([0, 0])
      expect(most.y, `${name}: the looks do move the view down`).toBeGreaterThan(4)
    }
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
        if (sim.player.x < ROLL.crate.fromCol * TILE) continue
        expect(sim.player.x, `frame ${f}`).toBeGreaterThanOrEqual(camera.x)
        if (!input.echoPressed) continue
        presses++
        expect(seesBoth(camera, viewW), name).toBe(true)
      }
      expect(presses, name).toBe(1)
    }
  })

  it('shows the Echo where a slow one works, and which way it rolls', () => {
    if (LEVEL_META.artKit.name !== 'brasswater-harbour') throw new Error('not the harbour')
    expect(LEVEL_META.artKit.echoSpots).toEqual([{ ...ROLL.spot, rolls: 'right' }])
  })
})
