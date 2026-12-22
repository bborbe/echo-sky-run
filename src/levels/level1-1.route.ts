/**
 * Level 1-1's scripted route: First Flight goes out to the mill and comes back over the roofs, so the
 * general rightward autopilot cannot play it. This is 1-1's own waypoint plan — each waypoint names a
 * direction and a target x, with a jump or an Echo-at-apex action — driven through the real `stepSim`
 * wherever 1-1 needs an automatic clear: its toolkit gate, the golden replay, the tile preview,
 * `?autopilot=1`, the fun/section reports, the browser playthrough and the agent baseline.
 *
 * It is a plan of moves, not a recorded input tape: the driver reads the live sim every frame and
 * decides from the player's position. It is still bound to its timing. The positions come from one
 * recorded clear, and nothing in the plan looks at the wheel or at an enemy: it meets the sails and the
 * pens on the frames that clear met them. Start it at the level's first frame, and expect to re-derive
 * the waypoints after a change to the physics, the mill's speed, an enemy or the layout. A run that
 * starts elsewhere, or dies and respawns, is not steered back onto the route.
 */

import type { AutopilotRun, Takeoff } from '../toolkit/autopilot.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, logicalViewWidth } from '../render/camera.ts'
import { LEVEL_1_1_ROWS, LEVEL_1_1_SECTION_BOUNDS, LEVEL_META } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'

export type RouteDirection = 'left' | 'right' | 'none'

/** One move of the route: travel toward `x` in `dir`, optionally jumping or placing an Echo at apex. */
export interface RouteWaypoint {
  readonly dir: RouteDirection
  readonly x?: number
  /** Stop and settle at `x` before the next waypoint (a position for a straight-up jump). */
  readonly stop?: boolean
  /** Press jump once at `x` (or immediately for a `none` direction) and hold through the jump. */
  readonly jump?: boolean
  /** Place the Echo at the top of this jump (one placement per waypoint). */
  readonly echo?: boolean
  /** Keep holding jump while rising after the Echo bounce (carries the leap onto the roof). */
  readonly holdJump?: boolean
  readonly end: 'grounded' | 'stop' | 'bounced' | 'goal'
}

/**
 * The route, in order. Positions are the take-off and stop x values of the recorded clear (the
 * operator-approved First Flight run), expressed as waypoints so the driver can re-derive them.
 */
export const LEVEL_1_1_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 100.625, jump: true, end: 'grounded' },
  { dir: 'right', x: 195.063, jump: true, end: 'grounded' },
  { dir: 'left', x: 324.844, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  { dir: 'right', x: 402.531, jump: true, holdJump: true, end: 'grounded' },
  { dir: 'right', x: 611.594, jump: true, echo: true, end: 'grounded' },
  { dir: 'right', x: 1162.656, jump: true, end: 'grounded' },
  { dir: 'left', x: 1208.063, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'left', x: 1176.063, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'left', x: 1104.1, stop: true, end: 'stop' },
  { dir: 'left', x: 1037.688, jump: true, echo: true, end: 'grounded' },
  { dir: 'left', x: 603.5, jump: true, end: 'grounded' },
  { dir: 'left', x: 430, jump: true, end: 'grounded' },
  { dir: 'left', x: 176.875, jump: true, end: 'grounded' },
  { dir: 'left', x: 100, end: 'goal' },
]

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_1_1_PROFILE: LevelToolkitProfile = {
  id: '1-1',
  rows: LEVEL_1_1_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

interface MutableInput { left: boolean; right: boolean; jump: boolean; jumpPressed: boolean; sprint: boolean; echoPressed: boolean }

function noInput(): MutableInput {
  return { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
}

/** The braking acceleration the player can apply in one frame. */
const BRAKE_ACCEL = 0.09375

interface DriverState {
  index: number
  phase: 'approach' | 'action'
  jumpStarted: boolean
  echoDone: boolean
  onPlatSeen: boolean
  airFrames: number
  released: boolean
  frames: number
}

function freshState(): DriverState {
  return {
    index: 0,
    phase: 'approach',
    jumpStarted: false,
    echoDone: false,
    onPlatSeen: false,
    airFrames: 0,
    released: false,
    frames: 0,
  }
}

/** The route's decision for one step, with the driver's state threaded through. */
function routeStep(sim: SimState, st: DriverState): SimInput {
  const p = sim.player
  const frame = st.frames
  st.frames += 1
  const wp = LEVEL_1_1_ROUTE[st.index]
  if (wp === undefined) return noInput()
  // One settling frame at the spawn, exactly as the recorded run begins.
  if (frame === 0) return noInput()

  if (st.phase === 'approach') {
    if (wp.dir === 'none') {
      st.phase = 'action'
      return routeStep(sim, st)
    }
    const x = wp.x ?? p.x
    const dx = x - p.x
    const input: MutableInput = noInput()
    if (wp.holdJump && !p.grounded && p.vy < 0) input.jump = true
    if (wp.stop) {
      const dirTo = Math.sign(dx)
      const vToward = p.vx * dirTo
      const stopDist = (vToward * vToward) / (2 * BRAKE_ACCEL)
      if (Math.abs(dx) <= 0.4 && Math.abs(p.vx) < 0.1) {
        // settled
      } else if (vToward > 0.02 && Math.abs(dx) <= stopDist + 0.5) {
        if (dirTo > 0) input.left = true
        else input.right = true
      } else if (Math.abs(dx) > 0.4) {
        if (dirTo > 0) input.right = true
        else input.left = true
      } else if (Math.abs(p.vx) > 0.1) {
        if (p.vx > 0) input.left = true
        else input.right = true
      }
    } else if (Math.abs(dx) > 0.02) {
      if (dx > 0) input.right = true
      else input.left = true
    }
    if (wp.jump && p.grounded && (wp.dir === 'right' ? p.x >= x - 1e-9 : p.x <= x + 1e-9)) {
      st.phase = 'action'
      return routeStep(sim, st)
    }
    if (wp.stop && Math.abs(dx) <= 0.35 && Math.abs(p.vx) < 0.05) {
      st.phase = 'action'
      return routeStep(sim, st)
    }
    return input
  }

  // action
  const input: MutableInput = noInput()
  if (wp.dir === 'left') input.left = true
  if (wp.dir === 'right') input.right = true
  if (wp.jump) {
    if (!st.jumpStarted) {
      if (p.grounded) {
        input.jump = true
        input.jumpPressed = true
        st.jumpStarted = true
        st.airFrames = 0
      }
    } else {
      if (!p.grounded) st.airFrames += 1
      if (wp.echo) {
        if (p.onPlatform) st.onPlatSeen = true
        if (!st.echoDone && !p.grounded && p.vy >= -0.5 && sim.field.airCharges > 0) {
          input.echoPressed = true
          st.echoDone = true
        }
        if (st.onPlatSeen && !p.onPlatform && p.vy >= 0) st.released = true
        input.jump = !st.released
      } else {
        input.jump = true
      }
    }
  }
  let done = false
  if (wp.end === 'goal') done = sim.goalReached
  else if (wp.end === 'bounced') done = st.onPlatSeen && !p.onPlatform && !p.grounded
  else if (wp.end === 'grounded') done = st.jumpStarted && st.airFrames > 1 && p.grounded && !p.onPlatform
  else if (wp.end === 'stop') done = Math.abs(p.x - (wp.x ?? p.x)) <= 0.6 && Math.abs(p.vx) < 0.1
  if (done) {
    const next = freshState()
    next.index = st.index + 1
    next.frames = st.frames
    Object.assign(st, next)
  }
  return input
}

export interface Level11RouteDriver {
  input(sim: SimState): SimInput
  reset(): void
  readonly echoPlaced: boolean
  readonly echoesPlaced: number
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel11RouteDriver(): Level11RouteDriver {
  let st = freshState()
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      const input = routeStep(sim, st)
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      st = freshState()
      echoes = 0
    },
    get echoPlaced(): boolean {
      return st.echoDone
    },
    get echoesPlaced(): number {
      return echoes
    },
  }
}

export interface Level11RouteOptions {
  readonly rows?: readonly string[]
  readonly maxFrames?: number
  readonly viewport?: { readonly width: number; readonly height: number }
  readonly record?: SimInput[]
}

/** Play 1-1 along the scripted route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel11Route(options: Level11RouteOptions = {}): AutopilotRun {
  const rows = options.rows ?? LEVEL_1_1_ROWS
  const map = parseLevel(rows)
  const sim = createSim(map, undefined, LEVEL_1_1_PROFILE.rules)
  const viewport = options.viewport ?? TOOLKIT_VIEWPORT
  const maxFrames = options.maxFrames ?? 4000
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(viewport.width, viewport.height))
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE
  const driver = createLevel11RouteDriver()

  const takeoffs: Takeoff[] = []
  const placedX: number[] = []
  let open: Takeoff | null = null
  let openApexY = 0
  let echoesPlaced = 0
  let previousEchoes = 0

  const finish = (won: boolean, died: boolean, frames: number): AutopilotRun => {
    if (open !== null) takeoffs.push(open)
    return { won, died, frames, deaths: sim.deaths, echoesPlaced, coinsCollected: sim.relicCoins.collected, echoPlacementsX: placedX, takeoffs }
  }

  for (let frame = 0; frame < maxFrames; frame++) {
    const p = sim.player
    camera.update(p.x, p.y, p.h, worldW, worldH, p.vx, p.grounded)
    const input = driver.input(sim)
    const wasGrounded = p.grounded
    const takeoffX = p.x
    const takeoffY = p.y
    const viewLeft = camera.x
    const viewTop = camera.y
    if (input.echoPressed) placedX.push(p.x)
    options.record?.push(input)
    stepSim(sim, input)
    if (sim.field.echoes.length > previousEchoes) echoesPlaced += 1
    previousEchoes = sim.field.echoes.length

    if (open !== null && sim.player.y < openApexY) openApexY = sim.player.y
    if (open !== null && sim.player.grounded) {
      takeoffs.push({ ...open, apexY: openApexY, landingFrame: frame, landingX: sim.player.x, landingY: sim.player.y })
      open = null
    }
    if (input.jumpPressed && wasGrounded) {
      openApexY = takeoffY
      open = {
        frame,
        x: takeoffX,
        y: takeoffY,
        viewLeft,
        viewTop,
        apexY: takeoffY,
        landingFrame: null,
        landingX: null,
        landingY: null,
      }
    }
    if (sim.goalReached) return finish(true, false, frame + 1)
    if (sim.deaths > 0) return finish(false, true, frame + 1)
  }
  return finish(false, false, maxFrames)
}

/** The route's per-frame input stream, recorded through the real step — for replays and the browser. */
export function level11RouteInputs(rows: readonly string[] = LEVEL_1_1_ROWS): SimInput[] {
  const inputs: SimInput[] = []
  runLevel11Route({ rows, record: inputs })
  return inputs
}

/** The route's no-sprint clear — 1-1's automatic-clear reference, in frames. */
export const LEVEL_1_1_ROUTE_FRAMES = 1407

/** Compatibility name used by the rating inputs and the fast-route test. */
export function runLevel11FastRoute(): AutopilotRun {
  return runLevel11Route()
}

export const LEVEL_1_1_FAST_FRAMES = LEVEL_1_1_ROUTE_FRAMES
