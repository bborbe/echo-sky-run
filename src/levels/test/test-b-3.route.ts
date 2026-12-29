/**
 * B-3 "The Clockmaker's Yard": the designer's scripted route through the real `stepSim`, and the fast line.
 *
 * The careful route is the designer's own route from the paper's `pilot.ts` (the per-step `Pilot`
 * scripts in `test-b-3-route.ts`), ported to a frame-by-frame driver so the whole room runs in one sim
 * from the spawn to the bell — six steps, the Echo Goggles (two Echoes at once, 6 s each), the momentum
 * Echo, the belts and the Dream-Eater. It is the recorded designer run the medal table is calibrated
 * from (`test-b-3.times.ts`): 2109 f at 60 Hz (small at the start, Super from flag 81 on), the same
 * clear `test-b-3.test.ts` plays.
 *
 * The fast line is the same route with the run key held where the pilot's move lets it be held: it
 * clears the populated room with no death and earns the author medal.
 */

import type { AutopilotDriver } from '../../autopilot-driver.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookBottomMargin, lookInAir, lookRight, lookTop, lookTopDown } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { TOOLKIT_VIEWPORT, type AutopilotRun, type Takeoff } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-3.level.ts'
import { profileRules } from '../level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from '../scripted-route.ts'

const T = TILE
const OFF = 2
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** One frame's keys (the driver fills the rest from IDLE). */
type Keys = Partial<SimInput>
type Script = Generator<Keys, void, void>

let SH = 0
const setSH = (n: number): void => {
  SH = n
}
/** A design column to its map px (the paper's design columns: from 53 on shifted by OFF, steps 5 and 6 further by SH). */
const px = (c: number): number => (c >= 53 ? c + OFF + SH : c) * T
const bladeIn = (f: number): number => ((f % 180) + 180) % 180
/**
 * The steps whose straight runs hold the run key on the fast line: steps 1, 2, 3 and 6. Steps 4 and 5
 * are beat-bound (the Dream-Eater's return in step 4 and the saw beats): holding the run key there only
 * moves the arrival into a longer wait, and the room's own beat fixes the total (every step-1 variant
 * clears in the same 2109 f). Measured: the fast line 2105 f against the designer's 2109 f.
 */
const FAST_SPRINT_STEPS: readonly number[] = [1, 2, 3, 6]
const sp = (q: B3Pilot, n: number): boolean => q.fast && FAST_SPRINT_STEPS.includes(n)
const eater = (q: B3Pilot): any => q.sim.enemies.enemies.find((z: any) => z.kind === 'dream-eater')

/** The designer's pilot, as a frame-by-frame generator reading the live sim. */
class B3Pilot {
  readonly sim: SimState
  readonly fast: boolean
  pause = 0
  beatC = 0
  hes = 0
  constructor(sim: SimState, fast = false) {
    this.sim = sim
    this.fast = fast
  }
  get p(): any {
    return this.sim.player
  }
  get x(): number {
    return this.sim.player.x
  }
  get feet(): number {
    return this.sim.player.y + this.sim.player.h
  }
  at(): string {
    return ` f${this.sim.frames} x${(this.x / T).toFixed(2)} feet${(this.feet / T).toFixed(2)}`
  }
  *step(k: Keys = {}): Script {
    const echoPressed = k.echoPressed
    yield k
    if (echoPressed && !this.sim.echoPlacedThisStep) throw new Error('C refused ' + JSON.stringify(this.sim.echoRefusal?.reason) + this.at())
  }
  *until(w: string, done: () => boolean, k: Keys | ((i: number) => Keys) = {}, lim = 600): Script {
    for (let i = 0; i < lim; i++) {
      if (done()) return
      const d = this.sim.deaths
      const pw = this.sim.power
      yield* this.step(typeof k === 'function' ? k(i) : k)
      if (this.sim.deaths > d) throw new Error(w + ' died' + this.at())
      if (pw === 'super' && this.sim.power !== pw) throw new Error(w + ' hit' + this.at())
    }
    throw new Error(w + ' timeout' + this.at())
  }
  *wait(n: number): Script {
    for (let i = 0; i < n; i++) yield* this.step()
  }
  *think(): Script {
    yield* this.wait(this.pause)
  }
  /** Come to rest at x (px). */
  *to(x: number, lim = 400): Script {
    yield* this.until('to ' + x / T, () => Math.abs(this.x - x) <= 3 && this.p.vx === 0 && this.p.grounded, () => {
      const p = this.p
      const a = x - p.x - (p.vx * Math.abs(p.vx)) / (p.onPlatform ? 3 : 0.125)
      return { right: a > 2, left: a < -2 }
    }, lim)
  }
  /** Jump towards aim x (px), land. */
  *hopTo(aim: number, hold = 40, lim = 120): Script {
    let j = 0
    yield* this.until('hopTo ' + aim / T, () => j > 3 && this.p.grounded, (i: number) => {
      j = i + 1
      const p = this.p
      const a = aim - p.x - (p.vx * Math.abs(p.vx)) / 0.125
      return { right: a > 1.5, left: a < -1.5, jump: i < hold, jumpPressed: i === 0 }
    }, lim)
  }
  *c(k: Keys = {}): Script {
    yield* this.step({ ...k, echoPressed: true })
  }
}

/** Run a script on a cloned pilot's own sim (the trial runs of `sure` and `stomp`): no driver, straight steps. */
function drain(z: B3Pilot, g: Script): void {
  let r = g.next()
  while (!r.done) {
    stepSim(z.sim, { ...IDLE, ...r.value })
    r = g.next()
  }
}

/**
 * Run a script on a cloned pilot's own sim with every jump press delivered `delay` frames late — the
 * jitter harness's own rule (`toolkit/jitter.ts`). Used by `stomp`'s beat search so the beat it waits
 * for still lands when the press comes up to three frames late.
 */
function drainDelayed(z: B3Pilot, g: Script, delay: number): void {
  let r = g.next()
  let pending = 0
  let wasTrigger = false
  while (!r.done) {
    const k = r.value
    let jumpPressed = false
    if (k.jumpPressed === true && !wasTrigger) {
      if (delay <= 0) jumpPressed = true
      else pending = delay + 1
    }
    wasTrigger = k.jumpPressed === true
    if (pending > 0) {
      pending -= 1
      if (pending === 0) jumpPressed = true
    }
    stepSim(z.sim, { ...IDLE, ...k, jumpPressed })
    r = g.next()
  }
}

/** The late-press delays a beat must survive: 0 to 3 frames (check H, uniform late-press jitter). */
const JITTER_DELAYS: readonly number[] = [0, 1, 2, 3]

/** Stand still over the belt, hop, C, then walk off the ghost to the left. */
function* slowGhost(q: B3Pilot, at: number, cAt = 6): Script {
  yield* q.to(px(at))
  let i = 0
  for (; i < cAt; i++) yield* q.step({ jump: i < 5, jumpPressed: i === 0 })
  yield* q.c()
  if (q.sim.field.echoes.at(-1)!.vx !== undefined) throw new Error('slow ghost has speed')
}

/** Wait (standing) for the first moment from which the move goes well. */
function* sure(q: B3Pilot, make: (z: B3Pilot) => Script, home?: number): Script {
  const good = (): boolean => {
    const z = new B3Pilot(cloneSim(q.sim), q.fast)
    try {
      drain(z, make(z))
      return true
    } catch {
      return false
    }
  }
  if (home !== undefined && !good())
    yield* q.until('home', () => good() || (Math.abs(q.x - home) < 3 && q.p.vx === 0), () => {
      const a = home! - q.x - (q.p.vx * Math.abs(q.p.vx)) / 0.125
      return { right: a > 2, left: a < -2 }
    }, 120)
  yield* q.until('beat', () => good(), {}, 200)
  yield* make(q)
}

/** Stomp the eater: wait until a jump from here lands on it. */
function* stomp(q: B3Pilot): Script {
  const hit = (z: B3Pilot): Script =>
    (function* () {
      yield* z.until('stomp', () => !eater(z), (i: number) => {
        const t = eater(z).x + 2
        const a = t - z.x - (z.p.vx * Math.abs(z.p.vx)) / 0.1875
        return { right: a > 1, left: a < -1, jump: i < 30, jumpPressed: i === 0 }
      }, 70)
    })()
  const ok = (): boolean => {
    const w = q.sim.power
    for (const delay of JITTER_DELAYS) {
      const z = new B3Pilot(cloneSim(q.sim), q.fast)
      try {
        drainDelayed(z, hit(z), delay)
        if (z.sim.power !== w) return false
      } catch {
        return false
      }
    }
    return true
  }
  yield* q.until('eater near', () => !eater(q) || ok(), {}, 600)
  if (eater(q)) yield* hit(q)
  yield* q.until('land', () => q.p.grounded, {}, 100)
}

/** Hop up steps while holding a direction until the feet are at that row. */
function* climb(q: B3Pilot, dir: number, row: number): Script {
  let h = 0
  yield* q.until('climb', () => q.p.grounded && q.feet <= row * T + 0.5, () => {
    if (q.p.grounded && h <= 0) h = 30
    else h--
    const slow = q.p.vx * dir < 0.7
    return { right: dir > 0 && slow, left: dir < 0 && slow, jump: h > 0, jumpPressed: h === 30 }
  }, 300)
}

/** Back to the left on foot; out of a trough with a jump. */
function* goLeft(q: B3Pilot, col: number, floor: number): Script {
  let h = 0
  yield* q.until('back', () => q.p.grounded && !q.p.onPlatform && q.feet <= floor * T + 0.5 && q.x < px(col), () => {
    const low = q.p.grounded && q.feet > floor * T + 1
    const H = q.feet > floor * T + 17 ? 26 : 8
    if (low && h <= 0) h = H
    else h--
    return { left: true, jump: h > 0, jumpPressed: low && h === H }
  }, 260)
}

/** Two hops: from floor to the board at row b (stand near x1), from there to row 9 (aim x2, leave from between lo and hi). */
function* climb2(q: B3Pilot, b: number, x1: number, x2: number, lo: number, hi: number): Script {
  let h = 0
  let second = false
  yield* q.until('climb', () => q.p.grounded && q.feet <= 9 * T + 0.5, () => {
    const p = q.p
    if (b === 11 && p.grounded && !p.onPlatform && q.feet > 13 * T + 1 && q.x < 13 * T && h <= 0) h = 27
    if ((b === 11 && q.feet > 13 * T + 1) || (h > 0 && q.x > 7 * T)) {
      h--
      return { left: true, jump: h > 0, jumpPressed: h === 26 }
    }
    const on = p.grounded && q.feet <= b * T + 0.5
    if (p.grounded && h <= 0) second = on
    const aim = second ? (p.grounded && h <= 0 && (q.x < lo || q.x > hi) ? (lo + hi) / 2 : x2) : x1
    const a = aim - q.x - (p.vx * Math.abs(p.vx)) / 0.125
    let first = false
    if (p.grounded && h <= 0 && (second ? q.x >= lo && q.x <= hi : Math.abs(x1 - q.x) < 14)) {
      h = 24
      first = true
    } else h--
    return { right: a > 2, left: a < -2, jump: h > 0, jumpPressed: first }
  }, 400)
}

/** Step 1 (variant C): from the trough up the board at (4-5,11) to the ledge at row 9, then through the gate at g. */
function* roof(q: B3Pilot, g: number): Script {
  yield* climb2(q, 11, 4.6 * T, 6.6 * T, 3.4 * T, 5 * T)
  yield* q.until('gate', () => q.x > (g + 1) * T, { right: true, sprint: sp(q, 1) }, 330)
}

function* start4(q: B3Pilot): Script {
  yield* q.until('off', () => q.p.grounded && !q.p.onPlatform, () => ({ left: q.p.onPlatform }), 80)
  yield* q.think()
  yield* climb(q, 1, 12)
  yield* q.to(px(83.6))
  yield* q.think()
  yield* stomp(q)
  if (q.p.onPlatform || q.feet < 16.9 * T) yield* q.until('down', () => q.feet > 16.9 * T && q.p.grounded, { right: true }, 90)
}

function* end4(q: B3Pilot): Script {
  yield* q.until('gate', () => q.x > px(103.2), { right: true, sprint: sp(q, 4) })
  let j = 0
  yield* q.until('flag', () => q.x >= px(105), () => ({ right: true, jump: j < 12, jumpPressed: j++ === 0 }))
}

/** Step 2's move (tried on a clone by `sure`): the running cast at the belt, the ride to the wall, the climb. */
const move2 = (q: B3Pilot): Script =>
  (function* () {
    yield* q.until('run', () => q.x >= px(34.8), { right: true })
    let i = 0
    yield* q.until('up', () => i++ >= 12, (n: number) => ({ right: true, jump: true, jumpPressed: n === 0 }))
    yield* q.c({ right: true })
    yield* q.until('on', () => q.p.grounded, {}, 40)
    yield* q.until('ride', () => q.x >= px(48.9), {}, 200)
    yield* q.until('wall', () => q.sim.field.echoes.at(-1)!.vx === 0, {}, 60)
    yield* climb(q, 1, 6)
  })()

/** Step 3's move: the running cast in the trough, over the water on the Echo, to the dry bank. */
const move3 = (q: B3Pilot): Script =>
  (function* () {
    yield* q.until('run', () => q.x >= px(62.3), { right: true })
    let i = 0
    yield* q.until('up', () => i++ >= 8, (n: number) => ({ right: true, jump: n < 7, jumpPressed: n === 0 }))
    yield* q.c({ right: true })
    yield* q.until('on', () => q.p.grounded, {}, 40)
    yield* q.until('dry', () => q.x > px(74.6), {}, 200)
  })()

/** Step 5's first move: the still Echo to the gear, Pip back to the left out of its way. */
const move5a = (q: B3Pilot): Script =>
  (function* () {
    yield* slowGhost(q, 110)
    const e = q.sim.field.echoes.at(-1)!
    if (q.pause) yield* q.wait(10)
    yield* goLeft(q, 106, 12)
    yield* q.until('gear', () => e.x >= px(112.98), () => ({ left: q.x > px(103.5) && q.p.vx > -1.5, right: q.p.vx < 0 && q.x < px(103.2) }), 200)
    if (!q.sim.field.echoes.includes(e)) throw new Error('slow cut')
  })()

/** Step 5's second move: the running cast at the belt, the ride to the wall, the climb. */
const move5b = (q: B3Pilot): Script =>
  (function* () {
    yield* q.until('run', () => q.x >= px(104.4), { right: true })
    let i = 0
    yield* q.until('hop', () => i++ >= 5, (n: number) => ({ right: true, jump: n < 5, jumpPressed: n === 0 }))
    yield* q.c({ right: true })
    yield* q.until('on', () => q.p.onPlatform, {}, 40)
    yield* q.until('wall', () => q.sim.field.echoes.at(-1)!.vx === 0 && q.x > px(114), {}, 120)
    yield* climb(q, 1, 9)
  })()

/** Step 6's move: the last ride to the bell. */
const move6 = (q: B3Pilot): Script =>
  (function* () {
    yield* q.until('run', () => q.x >= px(126), { right: true, sprint: sp(q, 6) })
    let i = 0
    yield* q.until('up', () => i++ >= 12, (n: number) => ({ right: true, jump: n < 12, jumpPressed: n === 0 }))
    yield* q.c({ right: true })
    yield* q.until('on', () => q.p.grounded, {}, 40)
    yield* q.until('stop', () => q.sim.goalReached || (q.x > px(154) && q.sim.field.echoes.at(-1)!.vx === 0), {}, 300)
    yield* q.until('off', () => q.sim.goalReached || (q.p.grounded && !q.p.onPlatform), () => ({ left: q.p.onPlatform, right: !q.p.onPlatform && q.p.vx < 0 }), 100)
    yield* q.until('bell', () => q.sim.goalReached, () => ({ right: q.x < px(158), left: q.x > px(158), sprint: sp(q, 6) }), 200)
  })()

/** The paper's six steps (the designer's own route). */
const STEPS: Record<number, (q: B3Pilot) => Script> = {
  1(q) {
    return (function* () {
      setSH(0)
      yield* q.think()
      yield* slowGhost(q, 8.1)
      yield* q.think()
      yield* roof(q, 19)
      yield* q.until('flag', () => q.x >= 28 * T, { right: true, sprint: sp(q, 1) })
    })()
  },
  2(q) {
    return (function* () {
      setSH(0)
      yield* q.to(px(30.5))
      yield* sure(q, move2)
      if (q.pause) {
        yield* q.until('down', () => q.feet > 8.9 * T && q.p.grounded, () => ({ right: q.p.vx < 1 }), 200)
        yield* q.to(px(53.4))
      } else yield* q.until('flag', () => q.x >= px(53), { right: true, sprint: sp(q, 2) })
    })()
  },
  3(q) {
    return (function* () {
      setSH(0)
      yield* q.until('edge', () => q.x >= px(55.5), { right: true, sprint: sp(q, 3) })
      yield* q.hopTo(px(61))
      yield* q.think()
      if (q.beatC) yield* q.until('plan', () => bladeIn(q.sim.frames) === q.beatC, {}, 200)
      yield* slowGhost(q, 61)
      if (q.pause) yield* q.wait(10)
      yield* q.until('off', () => q.x < px(59.9), { left: true }, 200)
      if (q.hes) yield* q.wait(q.hes)
      yield* q.until('fall', () => q.p.grounded && q.feet > 15.9 * T, () => ({ right: q.p.vx < -0.6 || q.x < px(58.3) }), 120)
      yield* q.until('run', () => q.x >= px(60.3), { right: true })
      yield* sure(q, move3, px(59.6))
      yield* q.until('gate', () => q.x > px(78), { right: true, sprint: sp(q, 3) })
      yield* q.until('flag', () => q.x >= px(79), { right: true, sprint: sp(q, 3) })
    })()
  },
  4(q) {
    return (function* () {
      setSH(0)
      if (q.fast) {
        // The fast line: no stomp wait — climb the hump, and once the Dream-Eater is far to the right,
        // step off the hump onto the floor and run to the cast spot before it comes back.
        yield* q.until('off', () => q.p.grounded && !q.p.onPlatform, () => ({ left: q.p.onPlatform }), 80)
        yield* climb(q, 1, 12)
        yield* q.to(px(83.6))
        yield* q.until('eater far', () => { const e = eater(q); return e === undefined || e.x >= 95 * T }, {}, 600)
        yield* q.until('floor', () => q.p.grounded && q.feet >= 17 * T - 0.5 && q.x >= 87 * T, { right: true }, 120)
        yield* q.until('run', () => q.x >= px(88.2), { right: true, sprint: true })
        let i = 0
        yield* q.until('hop', () => i++ >= 8, (n: number) => ({ right: true, jump: n < 6, jumpPressed: n === 0 }))
        yield* q.c({ right: true })
        yield* q.until('wall', () => q.sim.field.echoes.at(-1)!.vx === 0 && q.p.onPlatform, {}, 120)
        yield* climb(q, 1, 13)
        yield* end4(q)
        return
      }
      yield* start4(q)
      yield* q.to(px(86.4))
      yield* q.until('run', () => q.x >= px(88.2), { right: true })
      let i = 0
      yield* q.until('hop', () => i++ >= 8, (n: number) => ({ right: true, jump: n < 6, jumpPressed: n === 0 }))
      yield* q.c({ right: true })
      yield* q.until('wall', () => q.sim.field.echoes.at(-1)!.vx === 0 && q.p.onPlatform, {}, 120)
      yield* climb(q, 1, 13)
      yield* end4(q)
    })()
  },
  5(q) {
    return (function* () {
      setSH(5)
      yield* q.think()
      yield* q.to(px(110))
      yield* sure(q, move5a)
      yield* q.to(px(102.9))
      yield* sure(q, move5b)
      yield* q.until('gate', () => q.x > px(119.2), { right: true, sprint: sp(q, 5) })
      yield* q.until('flag', () => q.x >= px(121), { right: true, sprint: sp(q, 5) })
    })()
  },
  6(q) {
    return (function* () {
      setSH(5)
      yield* q.until('off', () => q.p.grounded && !q.p.onPlatform, () => ({ left: q.p.onPlatform }), 80)
      yield* q.think()
      yield* q.to(px(122.5))
      yield* sure(q, move6)
    })()
  },
}

/** The whole level from the spawn to the bell: the six steps in order. */
function* wholeLevel(sim: SimState, fast: boolean): Script {
  const q = new B3Pilot(sim, fast)
  for (const k of [1, 2, 3, 4, 5, 6]) yield* STEPS[k]!(q)
}

/** One stateful driver for a route run: careful (the designer's own) or fast (the run key held where it can be). */
export function testB3Driver(fast: boolean): AutopilotDriver {
  let gen: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      if (sim.deaths > 0) return { ...IDLE }
      gen ??= wholeLevel(sim, fast)
      const r = gen.next()
      if (r.done === true) return { ...IDLE }
      const input: SimInput = { ...IDLE, ...r.value }
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      gen = null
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

/** The fast line's measured clear, in frames. */
export const TEST_B_3_FAST_FRAMES = 1761

/** The toolkit profile the routes run against: the room's own rows and rules. */
export const TEST_B_3_PROFILE: LevelToolkitProfile = {
  id: 'test-b-3',
  rows: LEVEL_ROWS,
  // The step-3 trough is wider than a sprint jump: the running cast at its near edge is the answer
  // (px(62.3) = 1028.8 px). The tests run the designer route's own driver, not the autopilot.
  echoAtX: (62.3 + OFF) * T,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful designer run: the tests and the tools use this. */
export function createTestB3RouteDriver(): AutopilotDriver {
  return testB3Driver(false)
}

/** A stateful driver for one fast run. */
export function createTestB3FastRouteDriver(): AutopilotDriver {
  return testB3Driver(true)
}

/** Play B-3 to the bell along the designer's route through the real `stepSim`, recording take-offs. */
export function runTestB3Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB3Driver(false), { rows: LEVEL_ROWS, rules: TEST_B_3_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play B-3 along the fast line: the run key held where it can be held. */
export function runTestB3FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB3Driver(true), { rows: LEVEL_ROWS, rules: TEST_B_3_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function testB3RouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB3Driver(false), rows, TEST_B_3_PROFILE.rules)
}

/** The fast route's per-frame input stream. */
export function testB3FastRouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB3Driver(true), rows, TEST_B_3_PROFILE.rules)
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
export function testB3WalkOffDrops(fast: boolean): readonly WalkOffDrop[] {
  const inputs = fast ? testB3FastRouteInputs() : testB3RouteInputs()
  const map = parseLevel(LEVEL_ROWS)
  const sim = createSim(map, undefined, TEST_B_3_PROFILE.rules)
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height))
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE
  const looks = LEVEL_META.looks
  const drops: WalkOffDrop[] = []
  let open: Takeoff | null = null
  let apex = 0
  for (let frame = 0; frame < inputs.length; frame++) {
    const p = sim.player
    const look = lookRight(looks, p.x, p.y)
    camera.update(p.x, p.y, p.h, worldW, worldH, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, undefined, look, lookTop(looks, p.x, p.y), look === undefined ? undefined : CAMERA_LOOK_MARGIN_X, lookTopDown(looks, p.x, p.y), lookInAir(looks, p.x, p.y), lookBottomMargin(looks, p.x, p.y), sim.cameraStop)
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
      // The tile under his feet: any column of his box (a landing on a wall corner straddles an open column).
      const row = Math.floor((feet + 1) / TILE)
      let tile = tileAt(map, Math.floor(sim.player.x / TILE), row)
      if (!isSolid(tile) && !isOneWay(tile)) {
        for (let c = Math.floor(sim.player.x / TILE); c <= Math.floor((sim.player.x + PLAYER_W - 1e-6) / TILE); c++) {
          const t = tileAt(map, c, row)
          if (isSolid(t) || isOneWay(t)) {
            tile = t
            break
          }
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
