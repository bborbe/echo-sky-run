/**
 * B-2 "The Sleeping Fountain": the designer's scripted route through the real `stepSim`, and the fast line.
 *
 * The careful route is the designer's own route from the paper's `pilot.ts` (the per-step `Pilot` scripts in
 * `test-b-2-route.ts`), ported to a frame-by-frame driver so the whole room runs in one sim from the spawn
 * to the bell — seven steps, the Echo Goggles (two Echoes at once, 6 s each), the stream and the Dream-Eater.
 * It is the recorded designer run the medal table is calibrated from (`test-b-2.times.ts`): 2668 f at 60 Hz
 * (small at the start, Super from flag 117 on), the same clear `test-b-2.test.ts` plays.
 *
 * The fast line is the same route with the run key held where the pilot's move lets it be held and the first
 * safe frame taken at each window: it clears the populated room with no death and earns the author medal.
 */

import type { AutopilotDriver } from '../../autopilot-driver.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookBottomMargin, lookInAir, lookRight, lookTop, lookTopDown } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { TOOLKIT_VIEWPORT, type AutopilotRun, type Takeoff } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'
import { profileRules } from '../level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from '../scripted-route.ts'

const T = TILE
/** The paper's design columns: from 43 on shifted by 5, steps 4 to 7 further by 8 and 35. */
const OFF = 5
const G = 14
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** One frame's keys (the driver fills the rest from IDLE). */
type Keys = Partial<SimInput>
type Script = Generator<Keys, void, void>

const feet = (sim: SimState): number => sim.player.y + sim.player.h
const eaterOf = (sim: SimState) => sim.enemies.enemies.find((e) => e.kind === 'dream-eater')

interface Pilot {
  readonly sim: SimState
  readonly fast: boolean
  readonly px: (c: number) => number
}

/** Hold the run key on a move that travels, when this is the fast line. */
const move = (p: Pilot, k: Keys, sprint: boolean): Keys => {
  if (!p.fast || !sprint) return k
  if (k.echoPressed === true) return k
  if (k.right === true || k.left === true || k.jump === true) return { ...k, sprint: true }
  return k
}

/** Frames until `done()` holds (yielding `k`), giving up after `lim` frames or on a death. */
function* until(p: Pilot, name: string, done: () => boolean, k: Keys | ((i: number) => Keys) = {}, lim = 600, sprint = false): Script {
  for (let i = 0; i < lim; i++) {
    if (done()) return
    if (p.sim.deaths > 0) return
    const keys = typeof k === 'function' ? k(i) : k
    yield move(p, keys, sprint)
  }
  void name
}

/** Brake to rest at x (px): the pilot's own braking, the ground or an Echo platform under him; the fast line holds the run key. */
function* to(p: Pilot, x: number, lim = 900): Script {
  yield* until(
    p,
    `to ${x / T}`,
    () => Math.abs(p.sim.player.x - x) <= 2 && p.sim.player.vx === 0 && p.sim.player.grounded,
    () => {
      const pl = p.sim.player
      const g = pl.onPlatform ? 3 : 0.125
      const a = x - pl.x - (pl.vx * Math.abs(pl.vx)) / g
      return { right: a > 1.5, left: a < -1.5, sprint: p.fast }
    },
    lim,
  )
}

/** Jump holding `dir` for `hold` frames, steering to `aim` when given; done when `untilDone` or landed. */
function* jump(p: Pilot, dir: number, hold = 40, untilDone?: () => boolean, aim?: number, sprint = false): Script {
  let j = 0
  yield* until(
    p,
    'jump',
    () => (untilDone ? untilDone() : j > 3 && p.sim.player.grounded),
    (i) => {
      j = i + 1
      const pl = p.sim.player
      let d = dir
      if (aim !== undefined) {
        const a = aim - pl.x - (pl.vx * Math.abs(pl.vx)) / 0.125
        d = a > 1.5 ? 1 : a < -1.5 ? -1 : 0
      }
      return { right: d > 0, left: d < 0, jump: i < hold, jumpPressed: i === 0, sprint }
    },
    200,
  )
}

/** One frame with the Echo key pressed. */
function* cast(k: Keys = {}): Script {
  yield { ...k, echoPressed: true }
}

/** Stand under the gear, hop, leave a ghost on it, come down. */
function* gearA(p: Pilot, gearCol: number): Script {
  yield* to(p, p.px(gearCol) + 2)
  let i = 0
  yield* until(p, 'hop', () => i++ >= 9, (n) => ({ jump: n < 5, jumpPressed: n === 0 }))
  yield* cast()
  yield* until(p, 'stand', () => p.sim.player.grounded, {}, 60)
}

function* hang(p: Pilot, brink: number): Script {
  yield* until(p, 'hang', () => p.sim.field.echoes.some((e) => e.x >= p.px(brink) - 0.01 && Math.abs(feet(p.sim) - e.y) < 0.02), {}, 400)
}

/** Walk off the bank into the water, leave the boat, board it. */
function* boatFlush(p: Pilot, edge: number): Script {
  yield* until(p, 'in water', () => p.sim.player.x >= p.px(edge) + 14, () => ({ right: true }))
  yield* until(p, 'settle', () => feet(p.sim) >= G * T - 0.6, {}, 60)
  yield* cast()
  yield* until(p, 'aboard', () => p.sim.player.grounded && p.sim.player.onPlatform, {}, 40)
}

/** From the boat up through the deck (a new ghost), along it, and down onto the boat as it comes out. */
function* overDeck(p: Pilot, c0: number, c1: number): Script {
  const b = p.sim.field.echoes.at(-1)!
  yield* until(p, 'below', () => p.sim.player.x >= p.px(c0) - 4, {}, 100)
  yield* jump(p, 1, 14, undefined, p.px(c0) + 18)
  yield* to(p, p.px(c1) + 2)
  yield* until(p, 'boat out', () => b.x >= p.px(c1 + 1) - 8, {}, 200)
  yield* until(p, 'step off', () => p.sim.player.grounded && p.sim.player.onPlatform, () => ({ right: p.sim.player.x < b.x + 14 }), 80)
}

/** The stomp on the Dream-Eater: steer over it and jump. */
function* hitEater(p: Pilot): Script {
  yield* until(
    p,
    'stomp',
    () => !eaterOf(p.sim),
    (i) => {
      const e = eaterOf(p.sim)!
      const t = e.x + 2
      const a = t - p.sim.player.x - (p.sim.player.vx * Math.abs(p.sim.player.vx)) / 0.1875
      return { right: a > 1, left: a < -1, jump: i < 40, jumpPressed: i === 0 }
    },
    70,
  )
}

/** A clone of the sim: can the stomp be made right now without losing the tier? */
function stompOk(sim: SimState): boolean {
  const z = cloneSim(sim)
  const power = z.power
  const p: Pilot = { sim: z, fast: false, px: (c) => c * T }
  const script = hitEater(p)
  for (let f = 0; f < 80; f++) {
    const next = script.next()
    if (next.done) return z.power === power
    stepSim(z, { ...IDLE, ...next.value })
    if (z.deaths > 0) return false
  }
  return false
}

function* step1(p: Pilot): Script {
  const { px } = p
  yield* gearA(p, 8)
  yield* until(p, 'run', () => p.sim.player.x >= px(15), { right: true }, 600, true)
  let k = 0
  yield* jump(p, 1, 40, () => k++ >= 20, px(17))
  yield* cast({ jump: true })
  yield* until(p, 'on', () => p.sim.player.grounded, {}, 80)
  yield* jump(p, 1, 40)
  yield* until(p, 'gate1', () => p.sim.player.x > px(22), { right: true }, 600, true)
  yield* until(p, 'flag', () => p.sim.player.x >= px(28.5), { right: true }, 600, true)
}

function* step2(p: Pilot): Script {
  const { px } = p
  yield* jump(p, 1, 40, undefined, px(34))
  yield* to(p, px(34))
  yield* boatFlush(p, 36)
  yield* hang(p, 43)
  yield* jump(p, 1, 40)
  yield* until(p, 'flag3', () => p.sim.player.x >= px(50.5), { right: true }, 600, true)
}

function* step3(p: Pilot): Script {
  const { px } = p
  yield* gearA(p, 56)
  yield* until(p, 'off A', () => p.sim.player.grounded && !p.sim.player.onPlatform, () => ({ right: p.sim.player.vx < 1.2 }), 200)
  yield* boatFlush(p, 60)
  yield* hang(p, 65)
  yield* jump(p, 1, 40)
  yield* until(p, 'gate3', () => p.sim.player.x > px(72), { right: true }, 600, true)
  yield* until(p, 'f', () => p.sim.player.x >= px(75), { right: true }, 600, true)
}

function* step4(p: Pilot): Script {
  const { px } = p
  yield* to(p, px(85.1))
  let k = 0
  yield* until(p, 'hop', () => k++ >= 17, (i) => ({ jump: true, jumpPressed: i === 0 }))
  yield* cast({ jump: true })
  yield* until(p, 'on', () => p.sim.player.grounded, {}, 60)
  yield* until(p, 'down', () => p.sim.player.grounded && !p.sim.player.onPlatform, { left: true }, 200)
  yield* gearA(p, 79)
  yield* until(p, 'off A', () => p.sim.player.grounded && !p.sim.player.onPlatform, () => ({ right: p.sim.player.vx < 1.2 }), 200)
  yield* to(p, px(85.1))
  yield* jump(p, 1, 40, undefined, px(85.1))
  yield* jump(p, 1, 40, undefined, px(87) + 2)
  yield* until(p, 'into the yard', () => p.sim.player.grounded && p.sim.player.x > px(90), { right: true }, 200, true)
  yield* to(p, px(92))
  k = 0
  yield* until(p, 'hop', () => k++ >= 17, (i) => ({ jump: true, jumpPressed: i === 0 }))
  yield* cast({ jump: true })
  yield* until(p, 'on', () => p.sim.player.grounded, {}, 60)
  yield* jump(p, 1, 40)
  yield* until(p, 'gate4', () => p.sim.player.x > px(95), { right: true }, 600, true)
  yield* until(p, 'f', () => p.sim.player.x >= px(102), { right: true }, 600, true)
}

function* step5(p: Pilot): Script {
  const { px } = p
  yield* to(p, px(77.8))
  yield* boatFlush(p, 79)
  yield* overDeck(p, 81, 83)
  const g = px(94)
  yield* until(p, 'under gear', () => p.sim.player.x >= g - 26, {}, 300)
  let k = 0
  yield* until(p, 'hop4', () => k++ >= 14, (i) => ({ right: p.sim.player.x < g - 6, jump: true, jumpPressed: i === 0 }))
  yield* cast({ jump: true })
  yield* until(p, 'on A', () => p.sim.player.grounded, {}, 80)
  const b = p.sim.field.echoes[0]!
  yield* until(p, 'down', () => p.sim.player.grounded && Math.abs(feet(p.sim) - b.y) < 1, () => ({ right: p.sim.player.x < b.x + 12, left: p.sim.player.x > b.x + 22 }), 200)
  yield* hang(p, 97)
  yield* jump(p, 1, 40)
  yield* until(p, 'gate4', () => p.sim.player.x > px(104), { right: true }, 600, true)
  yield* until(p, 'f', () => p.sim.player.x >= px(107), { right: true }, 600, true)
}

function* step6(p: Pilot): Script {
  const { px } = p
  yield* to(p, px(112))
  yield* until(p, 'eater near', () => !eaterOf(p.sim) || stompOk(p.sim), {}, 900)
  if (eaterOf(p.sim)) yield* hitEater(p)
  yield* until(p, 'land', () => p.sim.player.grounded, {}, 100)
  yield* until(p, 'ashore', () => p.sim.player.grounded && !p.sim.player.onPlatform && feet(p.sim) > px(13.5) && p.sim.player.x < px(112.5), { left: true }, 300)
  yield* to(p, px(111.5))
  yield* boatFlush(p, 113)
  yield* until(p, 'below', () => p.sim.player.x >= px(115) - 4, {}, 100)
  yield* jump(p, 1, 14, undefined, px(116) + 6)
  yield* to(p, px(117) - 4)
  const b = p.sim.field.echoes[0]!
  let h = 0
  yield* until(p, 'hop', () => h++ >= 8, (i) => ({ jump: i < 1, jumpPressed: i === 0 }))
  yield* cast()
  yield* until(p, 'on A', () => p.sim.player.grounded, {}, 60)
  yield* until(p, 'deck', () => p.sim.player.grounded && !p.sim.player.onPlatform, { right: true }, 60)
  yield* until(
    p,
    'step off',
    () => p.sim.player.grounded && Math.abs(feet(p.sim) - b.y) < 1,
    () => {
      const w = b.x + 10 < px(120) ? Math.min(px(120), b.x + 40) : b.x + 12
      const a = w - p.sim.player.x - (p.sim.player.vx - 1) * Math.abs(p.sim.player.vx - 1) / 0.19
      return { right: a > 0, left: a < -4 }
    },
    160,
  )
  yield* hang(p, 127)
  let k = 0
  yield* until(p, 'up', () => k++ >= 24, (i) => ({ right: p.sim.player.x < px(130), jump: true, jumpPressed: i === 0 }))
  yield* cast({ jump: true })
  yield* until(p, 'on third', () => p.sim.player.grounded, {}, 60)
  yield* jump(p, 1, 40)
  yield* until(p, 'gate5', () => p.sim.player.x > px(133), { right: true }, 600, true)
  yield* until(p, 'f', () => p.sim.player.x >= px(138), { right: true }, 600, true)
}

function* step7(p: Pilot): Script {
  const { px } = p
  yield* until(p, 'brink', () => p.sim.player.x >= px(153) - 6, { right: true, sprint: true }, 400)
  let k = 0
  yield* until(p, 'fall', () => k++ >= 10, { right: true, sprint: true })
  yield* cast({ right: true, sprint: true })
  yield* until(p, 'on', () => p.sim.player.grounded, { right: true, sprint: true }, 40)
  yield* jump(p, 1, 40, undefined, undefined, true)
  yield* until(p, 'bell', () => p.sim.goalReached, { right: true, sprint: true })
}

/** The whole room: the seven steps in order, with each step's own column shift. */
function* wholeLevel(sim: SimState, fast: boolean): Script {
  const pilot = (shift: number): Pilot => ({ sim, fast, px: (c) => (c >= 43 ? c + OFF + shift : c) * T })
  yield* step1(pilot(0))
  yield* step2(pilot(0))
  yield* step3(pilot(0))
  yield* step4(pilot(8))
  yield* step5(pilot(35))
  yield* step6(pilot(35))
  yield* step7(pilot(35))
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function testB2Driver(fast: boolean): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      if (sim.deaths > 0) return IDLE
      script ??= wholeLevel(sim, fast)
      const next = script.next()
      if (next.done === true) return IDLE
      const input: SimInput = { ...IDLE, ...next.value }
      if (input.echoPressed) echoes += 1
      return input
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

/** The fast line's measured clear, in frames. */
export const TEST_B_2_FAST_FRAMES = 2620

/** The toolkit profile the routes run against: the room's own rows and rules. */
export const TEST_B_2_PROFILE: LevelToolkitProfile = {
  id: 'test-b-2',
  rows: LEVEL_ROWS,
  // No pit is wider than a sprint jump (the widest is 8 tiles, 128 px), so the room has no Echo beat to answer.
  echoAtX: null,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful designer run: the tests and the tools use this. */
export function createTestB2RouteDriver(): AutopilotDriver {
  return testB2Driver(false)
}

/** A stateful driver for one fast run. */
export function createTestB2FastRouteDriver(): AutopilotDriver {
  return testB2Driver(true)
}

/** Play B-2 to the bell along the designer's route through the real `stepSim`, recording take-offs. */
export function runTestB2Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB2Driver(false), { rows: LEVEL_ROWS, rules: TEST_B_2_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play B-2 along the fast line: the run key held where it can be held. */
export function runTestB2FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB2Driver(true), { rows: LEVEL_ROWS, rules: TEST_B_2_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function testB2RouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB2Driver(false), rows, TEST_B_2_PROFILE.rules)
}

/** The fast route's per-frame input stream. */
export function testB2FastRouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB2Driver(true), rows, TEST_B_2_PROFILE.rules)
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
export function testB2WalkOffDrops(fast: boolean): readonly WalkOffDrop[] {
  const inputs = fast ? testB2FastRouteInputs() : testB2RouteInputs()
  const map = parseLevel(LEVEL_ROWS)
  const sim = createSim(map, undefined, TEST_B_2_PROFILE.rules)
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
      const tile = tileAt(map, Math.floor(sim.player.x / TILE), Math.floor((feet + 1) / TILE))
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

/**
 * True when a walk-off drop's landing is a safe footing: an Echo platform, the room's own solid floor,
 * its one-way deck, or its water surface (B-2's water is waded, not lethal; the Dream-Eater is the one hazard).
 */
export function dropLandsSafely(drop: WalkOffDrop): boolean {
  return drop.onPlatform || isSolid(drop.landingTile) || isOneWay(drop.landingTile) || '~}{'.includes(drop.landingTile)
}
