/**
 * B-4 "The Thirteenth Hour": the designer's scripted route through the real `stepSim`, and the fast line.
 *
 * The careful route is the designer's own route from the paper's scripts (the per-step `steps` in
 * `test-b-4-route.ts`), ported to a frame-by-frame generator so the whole room runs in one sim from the
 * spawn to the bell, with the paper's 30-frame pause at every wait: the human-paced designer run the medal
 * table is calibrated from (`test-b-4.times.ts`). It is 2376 f at 60 Hz (39.6 s), 0 deaths, 0 hits, five
 * flags, and it runs the room's own Echo warp (C held).
 *
 * The fast line is the same route with the 30-frame pause kept only in steps 1a and 1b (where the dash
 * search and the blades need it) and none at the waits of steps 2–5: 2196 f (36.6 s), 7.6 % shorter than
 * the careful run, 0 deaths. The paper's all-pause-free clear (2016 f) leaps off the ledge in step 1b
 * (frame 537) into a 6.5-tile fall the view does not show five tiles below; keeping step 1b's pause takes
 * the ledge as the careful route does. The fast line earns the author medal.
 */

import type { AutopilotDriver } from '../../autopilot-driver.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookBottomMargin, lookInAir, lookRight, lookTop, lookTopDown } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { TOOLKIT_VIEWPORT, type AutopilotRun, type Takeoff } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import { profileRules } from '../level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from '../scripted-route.ts'
import { A, B, C4, D5, EDGE4, F1, G, HOLE4, IDLE, L, LB4, LEDGE, REST, S3, T, type StepName } from './test-b-4-route.ts'

/** The careful designer run's pause at every wait, in frames: the paper's 30-frame pause. */
export const TEST_B_4_CAREFUL_PAUSES: Partial<Record<StepName, number>> = { '1a': 30, '1b': 30, '2': 30, '3': 30, '4': 30, '5': 30 }
/** The fast line's pauses: 30 frames in steps 1a and 1b only; steps 2–5 run pause-free. */
export const TEST_B_4_FAST_PAUSES: Partial<Record<StepName, number>> = { '1a': 30, '1b': 30 }

/** One frame's keys, with the Echo key press and hold the way the room's pilot reads them. */
type Script = Generator<SimInput, void, void>

/** The designer's pilot, as a frame-by-frame generator reading the live sim. */
class B4Pilot {
  held = 0
  readonly sim: SimState
  constructor(sim: SimState) {
    this.sim = sim
  }
  get x(): number {
    return this.sim.player.x
  }
  get p() {
    return this.sim.player
  }
  get feet(): number {
    return this.sim.player.y + this.sim.player.h
  }
  get ph(): number {
    return this.sim.frames % 180
  }
  get e(): any {
    return this.sim.field.echoes.at(-1)
  }

  /** One frame: `k` with `c` read as the Echo key (press on the first held frame, hold after). */
  *step(k: any = {}): Script {
    const c = k.c || k.echoPressed
    const press = !!c && this.held === 0
    this.held = c ? this.held + 1 : 0
    const { c: _c, ...rest } = k
    yield { ...IDLE, ...rest, echoPressed: press, echoHeldF: this.held }
  }

  *until(w: string, done: () => boolean, k: any = {}, lim = 600): Script {
    for (let i = 0; i < lim; i++) {
      if (done()) return
      if (this.sim.deaths > 0) return
      yield* this.step(typeof k === 'function' ? k(i) : k)
    }
    throw new Error(w + ' timeout')
  }

  *wait(n: number, k: any = {}): Script {
    for (let i = 0; i < n; i++) yield* this.step(k)
  }

  *to(x: number, lim = 900): Script {
    yield* this.until(
      'to ' + (x / T).toFixed(2),
      () => Math.abs(this.x - x) <= 2 && Math.abs(this.p.vx) < 0.1 && this.p.grounded,
      () => {
        const p = this.p
        const g = p.onPlatform ? 3 : 0.125
        const a = x - p.x - (p.vx * Math.abs(p.vx)) / g
        return { right: a > 1.5, left: a < -1.5 }
      },
      lim,
    )
  }

  *jump(dir: number, hold = 40, aim?: number, k: any = {}): Script {
    let j = 0
    yield* this.until(
      'jump',
      () => j > 3 && this.p.grounded,
      (i: number) => {
        j = i + 1
        const p = this.p
        let d = dir
        if (aim !== undefined) {
          const a = aim - p.x - (p.vx * Math.abs(p.vx)) / 0.125
          d = a > 1.5 ? 1 : a < -1.5 ? -1 : 0
        }
        return { right: d > 0, left: d < 0, jump: i < hold, jumpPressed: i === 0, ...k }
      },
      200,
    )
  }
}

/** Hop at the belt's edge, leave the Echo, step back. edge = first belt col. */
function* send(q: B4Pilot, edge: number, rise = 9, hold = 9): Script {
  yield* q.to(edge * T - 13)
  let i = 0
  yield* q.until('hop', () => i++ >= rise, (n: number) => ({ jump: n < hold, jumpPressed: n === 0 }))
  yield* q.step({ c: true, left: true, jump: hold > rise })
  if (!q.sim.echoPlacedThisStep) throw new Error('C refused ' + JSON.stringify(q.sim.echoRefusal))
}

/** Drop into the hole at col c whose lip is at row top. */
function* drop(q: B4Pilot, c: number, top = G): Script {
  yield* q.until(
    'drop',
    () => q.p.grounded && q.feet >= (top + 2) * T - 0.5,
    () => {
      const a = c * T + 2 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 1, left: a < -1 }
    },
    300,
  )
}

/** Hold C: the warp. */
function* warp(q: B4Pilot, k: any = {}): Script {
  const e = q.e
  if (!e) throw new Error('no Echo')
  let i = 0
  yield* q.until('warp', () => i++ >= 12, { ...k, c: true })
  if (q.sim.warpRefused || q.sim.field.echoes.includes(e)) throw new Error('warp refused')
}

/** Jump from left of the hole at col c to right of it. */
function* over(q: B4Pilot, c: number): Script {
  yield* q.to((c - 1) * T - 2)
  yield* q.jump(1, 6, (c + 1.6) * T)
}

function* onIsland(q: B4Pilot): Script {
  yield* q.to((C4 + 4) * T - 14)
  yield* q.jump(1, 12, (C4 + 7.6) * T)
}

function* down(q: B4Pilot): Script {
  yield* q.until(
    'down',
    () => q.p.grounded && q.feet >= L * T - 0.5,
    () => {
      const a = (C4 + 6) * T + 1 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.17
      return { left: a < -1, right: a > 1 }
    },
    200,
  )
}

/** Past a floor blade a..b, never into it while it is out. */
function* past(q: B4Pilot, a: number, b: number, goal: number, speed = 2.1): Script {
  yield* q.until(
    'past',
    () => q.x > goal,
    () => {
      const inF = (180 - q.ph) % 180
      const need = (b - q.x) / speed + 4
      const stop = q.x + 12 + (q.p.vx * Math.abs(q.p.vx)) / 0.12 + 3 >= a && q.x < b && (q.ph < 45 || (q.x + 12 < a + 2 && inF < need))
      return stop ? { left: q.p.vx > 0.1 } : { right: true }
    },
    500,
  )
}

function* run4(q: B4Pilot): Script {
  yield* past(q, LB4 * T, (LB4 + 3) * T, (LB4 + 3.1) * T)
  yield* drop(q, HOLE4, L)
}

/** Hop from the floor into the shaft, leave the Echo with his left edge at dx px from the shaft's left wall; rise = frames of the jump before C. */
function* cast(q: B4Pilot, dx: number, rise: number): Script {
  const aim = S3 * T + dx
  yield* q.to(aim)
  let i = 0
  yield* q.until('hop', () => i++ >= rise, (n: number) => {
    const a = aim - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
    return { right: a > 0.5, left: a < -0.5, jump: true, jumpPressed: n === 0 }
  })
  yield* q.step({ c: true, jump: true })
  if (!q.sim.echoPlacedThisStep) throw new Error('C refused ' + q.sim.echoRefusal?.reason)
}

function* rideUp(q: B4Pilot): Script {
  const e = q.e
  yield* q.until(
    'on',
    () => q.p.grounded && q.p.onPlatform,
    () => {
      const a = e.x + 10 - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 1, left: a < -1 }
    },
    60,
  )
  yield* q.until(
    'top',
    () => e.y + 4 <= REST * T + 0.01,
    () => {
      if (!q.sim.field.echoes.includes(e)) throw new Error('Echo cut')
      if (!q.p.onPlatform && q.feet > e.y + 6) throw new Error('fell off')
      return {}
    },
    240,
  )
}

function* hopOff(q: B4Pilot): Script {
  yield* q.jump(1, 40)
  if (q.feet > LEDGE * T + 1 || q.x < (S3 + 3) * T - 12) throw new Error('missed the ledge')
}

/** Right key held, jumps found by the search; waits at the start for a good beat. */
function* dash(q: B4Pilot, to: number): Script {
  for (let w = 0; w < 200; w += 4) {
    const z: any = cloneSim(q.sim)
    const d0 = z.deaths
    let dead = false
    for (let i = 0; i < w; i++) {
      stepSim(z, IDLE)
      if (z.deaths > d0) {
        dead = true
        break
      }
    }
    if (dead) throw new Error('dash: hit while waiting')
    let list: any[] = [[z, []]]
    let got: number[] | null = null
    for (let d = 0; d < 80 && list.length && !got; d++) {
      const nx: any[] = []
      const seen = new Set<string>()
      for (const [s, p] of list) {
        for (const j of [0, 1]) {
          const y: any = cloneSim(s)
          const d0 = y.deaths
          const pw = y.power
          let bad = false
          for (let i = 0; i < 4; i++) {
            stepSim(y, { ...IDLE, right: true, jump: !!j, jumpPressed: !!j && !y.__j })
            y.__j = j
            if (y.deaths > d0 || (y.power !== pw && pw === 'super')) {
              bad = true
              break
            }
          }
          if (bad) continue
          const P = y.player
          const path = [...p, j]
          if ((P.x >= to * T && P.grounded) || y.goalReached) {
            got = path
            break
          }
          const k = [Math.round(P.x / 2), Math.round(P.y / 2), Math.round(P.vx * 4), Math.round(P.vy * 2), P.grounded, y.__j].join()
          if (seen.has(k)) continue
          seen.add(k)
          nx.push([y, path])
        }
        if (got) break
      }
      nx.sort((a, b) => b[0].player.x - a[0].player.x)
      list = nx.slice(0, 160)
    }
    if (!got) continue
    yield* q.wait(w)
    let pj = 0
    for (const j of got) {
      for (let i = 0; i < 4; i++) {
        if (q.sim.goalReached) return
        yield* q.step({ right: true, jump: !!j, jumpPressed: !!j && !pj })
        pj = j
      }
    }
    return
  }
  throw new Error('no dash')
}

function* phaseIn(q: B4Pilot, a: number, b: number): Script {
  yield* q.until('phase', () => (a <= b ? q.ph >= a && q.ph <= b : q.ph >= a || q.ph <= b), {}, 200)
}

/**
 * One jump of a rolling chain: press as soon as Pip is grounded at or past `trig` (a column, in tiles),
 * hold the jump `hold` frames and the run key (with sprint) throughout. The press window is the stretch
 * of ground before `trig` plus the hold's travel; the chain was chosen so a press 0–3 frames late still
 * lands (check H).
 */
function* chainJump(q: B4Pilot, trig: number, hold: number): Script {
  const runKeys = { right: true, sprint: true }
  for (let i = 0; i < 240; i++) {
    if (q.sim.deaths > 0) return
    if (q.p.grounded && q.x / T >= trig) break
    yield* q.step(runKeys)
  }
  yield* q.step({ ...runKeys, jump: true, jumpPressed: true })
  for (let i = 1; i < hold; i++) yield* q.step({ ...runKeys, jump: true })
  yield* q.until('chain land', () => q.p.grounded, runKeys, 120)
}

/**
 * Step 4's warp hold starts on the first frame the Echo's left edge is at or past this x: the first
 * position clear of the blade's cutting circle (centre 1928, 232, radius 24 less the 2 px grace — the
 * Echo's box touches it while x < 1948.25). The 12-frame hold walks the Echo 12 px, so the warp fires
 * at 1960.9 px (122.56 tiles), past the gate at 122 and behind the blade for every beat of it.
 */
const WARP4_X = 1948.5

/**
 * The careful designer route: the paper's steps with every dash jump replaced by a jump with margin
 * (a standing run-up whose press lands inside a window, taken at its middle), and the tunnel crossed the
 * same way — so a jump press 0–3 frames late still clears (check H). Longer than the paper's route.
 */
const stepsB4: Record<StepName, (q: B4Pilot, t: number) => Script> = {
  '1a': function* (q, t) {
    yield* q.wait(t)
    yield* q.to(6.5 * T)
    yield* dash(q, 12.5)
    yield* q.to(15.5 * T)
    yield* q.wait(t)
    yield* dash(q, 39)
    yield* q.until('flag', () => q.sim.respawn.x >= F1 * T, { right: true })
  },
  '1b': function* (q, t) {
    yield* q.to((F1 + 1.6) * T)
    yield* q.wait(t)
    yield* dash(q, 64)
    yield* q.until('flag', () => q.sim.respawn.x >= A * T, { right: true })
  },
  '2': function* (q, t) {
    yield* q.wait(t)
    yield* over(q, A + 4)
    yield* q.wait(t)
    yield* send(q, A + 7)
    yield* drop(q, A + 4)
    yield* q.until('Echo past', () => q.e.x + 10 > (A + 11) * T, {}, 200)
    yield* warp(q)
    yield* q.until('grounded', () => q.p.grounded, {}, 60)
    yield* q.wait(t)
    yield* q.until('flag', () => q.sim.respawn.x >= B * T, { right: true })
  },
  '3': function* (q, t) {
    yield* q.wait(t)
    yield* q.to(S3 * T + 18)
    yield* q.wait(t)
    yield* phaseIn(q, 45, 90)
    yield* cast(q, 18, 12)
    yield* rideUp(q)
    yield* q.wait(t)
    yield* hopOff(q)
    yield* q.until('flag', () => q.sim.respawn.x >= C4 * T, { right: true })
  },
  '4': function* (q, t) {
    yield* q.wait(t)
    yield* onIsland(q)
    yield* q.to(EDGE4 * T - 13)
    yield* q.wait(t)
    yield* phaseIn(q, 135, 160)
    yield* send(q, EDGE4)
    yield* down(q)
    yield* run4(q)
    yield* q.until('Echo clear', () => q.e.x >= WARP4_X, {}, 200)
    yield* warp(q)
    yield* q.until('flag', () => q.sim.respawn.x >= D5 * T, { right: true })
  },
  '5': function* (q, t) {
    yield* q.wait(t)
    yield* over(q, D5 + 4)
    yield* q.to((D5 + 7) * T - 13)
    yield* q.wait(t)
    yield* phaseIn(q, 150, 170)
    yield* send(q, D5 + 7)
    yield* q.to((D5 + 6) * T - 4)
    yield* q.until('bite over', () => q.ph >= 46 && q.ph < 58, {}, 200)
    yield* drop(q, D5 + 4)
    yield* q.until('Echo past', () => q.e.x + 10 > (D5 + 12) * T, {}, 200)
    yield* warp(q)
  },
  bell: function* (q) {
    yield* q.until('run', () => q.x > (D5 + 12.5) * T, { right: true })
    let n = 0
    yield* q.until('bell', () => q.sim.goalReached, () => {
      n = q.p.grounded ? 0 : n + 1
      return { right: true, jump: true, jumpPressed: q.p.grounded }
    })
  },
}

const stepsRobust: Record<StepName, (q: B4Pilot, t: number) => Script> = {
  '1a': function* (q) {
    yield* chainJump(q, 7.4, 12)
    yield* q.to(13.5 * T)
    yield* phaseIn(q, 0, 50)
    yield* chainJump(q, 15.5, 4)
    yield* chainJump(q, 20.05, 4)
    yield* chainJump(q, 26.05, 8)
    yield* chainJump(q, 32.05, 6)
    yield* q.until('flag', () => q.sim.respawn.x >= F1 * T, { right: true })
  },
  '1b': function* (q) {
    yield* q.to(44.58 * T)
    yield* phaseIn(q, 9, 45)
    yield* chainJump(q, 46, 10)
    yield* chainJump(q, 52, 10)
    yield* chainJump(q, 57, 40)
    yield* q.until('flag', () => q.sim.respawn.x >= A * T, { right: true })
  },
  '2': function* (q, t) {
    yield* q.wait(t)
    yield* over(q, A + 4)
    yield* q.wait(t)
    yield* send(q, A + 7)
    yield* drop(q, A + 4)
    yield* q.until('Echo past', () => q.e.x + 10 > (A + 11) * T, {}, 200)
    yield* warp(q)
    yield* q.until('grounded', () => q.p.grounded, {}, 60)
    yield* q.wait(t)
    yield* q.until('flag', () => q.sim.respawn.x >= B * T, { right: true })
  },
  '3': stepsB4['3'],
  '4': stepsB4['4'],
  '5': stepsB4['5'],
  bell: stepsB4.bell,
}

/** The paper's route, one function per step, with the pause `t` frames at each wait (0 or 30). */
const STEP_ORDER: readonly StepName[] = ['1a', '1b', '2', '3', '4', '5', 'bell']

/** The whole room: the seven stretches in order, each with its pause. */
function* wholeLevel(sim: SimState, steps: Record<StepName, (q: B4Pilot, t: number) => Script>, pauses: Partial<Record<StepName, number>>): Script {
  const q = new B4Pilot(sim)
  for (const name of STEP_ORDER) yield* steps[name](q, pauses[name] ?? 0)
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function b4Driver(steps: Record<StepName, (q: B4Pilot, t: number) => Script>, pauses: Partial<Record<StepName, number>>): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      if (sim.deaths > 0) return IDLE
      script ??= wholeLevel(sim, steps, pauses)
      const next = script.next()
      if (next.done === true) return IDLE
      if (next.value.echoPressed) echoes += 1
      return next.value
    },
    reset(): void {
      script = null
      echoes = 0
    },
    get echoPlaced(): boolean {
      return echoes > 0
    },
    get echoesPlaced(): number {
      return echoes
    },
  }
}

/** The careful designer run's measured clear, in frames. */
export const TEST_B_4_FRAMES = 2376

/** The fast line's measured clear, in frames. */
export const TEST_B_4_FAST_FRAMES = 2196

/** The toolkit profile the routes run against: the room's own rows and rules. */
export const TEST_B_4_PROFILE: LevelToolkitProfile = {
  id: 'test-b-4',
  rows: LEVEL_ROWS,
  // No bottomless pit: the room's beats are the blades, the belts, the shaft and the gates.
  echoAtX: null,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful designer run: the tests and the tools use this. */
export function createTestB4RouteDriver(): AutopilotDriver {
  return b4Driver(stepsRobust, TEST_B_4_CAREFUL_PAUSES)
}

/** A stateful driver for one fast run. */
export function createTestB4FastRouteDriver(): AutopilotDriver {
  return b4Driver(stepsB4, TEST_B_4_FAST_PAUSES)
}

/** Play B-4 to the bell along the designer's route through the real `stepSim`, recording take-offs. */
export function runTestB4Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(b4Driver(stepsRobust, TEST_B_4_CAREFUL_PAUSES), { rows: LEVEL_ROWS, rules: TEST_B_4_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play B-4 along the fast line: steps 2–5 pause-free. */
export function runTestB4FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(b4Driver(stepsB4, TEST_B_4_FAST_PAUSES), { rows: LEVEL_ROWS, rules: TEST_B_4_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function testB4RouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(b4Driver(stepsRobust, TEST_B_4_CAREFUL_PAUSES), rows, TEST_B_4_PROFILE.rules)
}

/** The fast route's per-frame input stream. */
export function testB4FastRouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(b4Driver(stepsB4, TEST_B_4_FAST_PAUSES), rows, TEST_B_4_PROFILE.rules)
}

/** A walk-off drop: footing lost without a jump press, tracked to its landing. */
export interface WalkOffDrop {
  readonly takeoff: Takeoff
  /** True when the landing was on an Echo platform rather than the room's own ground. */
  readonly onPlatform: boolean
  /** The tile under the feet on the landing frame (the room's own ground when not on an Echo). */
  readonly landingTile: string
}

/**
 * The walk-off drops of a route: every frame footing is lost without a jump press, tracked to its
 * landing with the same camera and `looks` as the run, so check E's visibility checks can see them
 * too. A jump (`jumpPressed` while on footing) is not a drop — it is already in the route's takeoffs.
 */
export function testB4WalkOffDrops(fast: boolean): readonly WalkOffDrop[] {
  const inputs = fast ? testB4FastRouteInputs() : testB4RouteInputs()
  const map = parseLevel(LEVEL_ROWS)
  const sim = createSim(map, undefined, TEST_B_4_PROFILE.rules)
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height))
  const worldW = map.cols * T
  const worldH = map.rows * T
  const looks = LEVEL_META.looks
  const drops: WalkOffDrop[] = []
  let open: Takeoff | null = null
  let apex = 0
  for (let frame = 0; frame < inputs.length; frame++) {
    const p = sim.player
    const look = lookRight(looks, p.x, p.y)
    camera.update(p.x, p.y, p.h, worldW, worldH, p.vx, viewSettles(p, sim.field.echoes), 1, undefined, look, lookTop(looks, p.x, p.y), look === undefined ? undefined : CAMERA_LOOK_MARGIN_X, lookTopDown(looks, p.x, p.y), lookInAir(looks, p.x, p.y), lookBottomMargin(looks, p.x, p.y), sim.cameraStop)
    const input = inputs[frame]!
    const hadFooting = p.grounded || p.climb
    const x = p.x
    const y = p.y
    const viewLeft = camera.x
    const viewTop = camera.y
    stepSim(sim, input)
    if (open !== null && sim.player.y < apex) apex = sim.player.y
    if (open !== null && (sim.player.grounded || sim.player.climb)) {
      const feet = sim.player.y + sim.player.h
      const row = Math.floor((feet + 1) / T)
      // A landing can straddle a hole's edge: the footing is any solid or one-way tile under his box.
      let tile = tileAt(map, Math.floor(sim.player.x / T), row)
      for (let c = Math.floor(sim.player.x / T); c <= Math.floor((sim.player.x + PLAYER_W - 1e-6) / T); c++) {
        const tt = tileAt(map, c, row)
        if (isSolid(tt) || isOneWay(tt)) {
          tile = tt
          break
        }
      }
      drops.push({
        takeoff: { ...open, apexY: apex, landingFrame: frame, landingX: sim.player.x, landingY: sim.player.y },
        onPlatform: sim.player.onPlatform,
        landingTile: tile,
      })
      open = null
    }
    if (open === null && hadFooting && input.jumpPressed !== true && input.jump !== true && !sim.player.grounded && !sim.player.climb) {
      apex = y
      open = { frame, x, y, viewLeft, viewTop, apexY: y, landingFrame: null, landingX: null, landingY: null }
    }
  }
  if (open !== null) drops.push({ takeoff: open, onPlatform: false, landingTile: '' })
  return drops
}

/** True when a walk-off drop's landing is a safe footing: an Echo platform, the room's own solid floor or its one-way board. */
export function dropLandsSafely(drop: WalkOffDrop): boolean {
  return drop.onPlatform || isSolid(drop.landingTile) || isOneWay(drop.landingTile)
}
