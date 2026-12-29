/**
 * The scripted route: how a level the general rightward autopilot cannot play (1-1 turns round at the
 * mill, 1-2 winds through four storeys, 1-3 goes back for a hatch, 1-4 climbs a mill to and fro, 2-1 rides moving Echoes, 2-3 climbs nets) clears itself. A level lists its moves as waypoints, each a
 * direction and a target x with a jump or an Echo-at-apex action; this drives them through the real
 * `stepSim`.
 *
 * It is a plan of moves, not a recorded input tape: the driver reads the live sim every frame and decides
 * from the player's position. The driver itself looks at no enemy and no prop; a move that has to wait for a
 * piston says so with `ready`. It starts at the level's first
 * frame; a run that starts elsewhere, or dies and respawns, is not steered back onto the route.
 */

import type { AutopilotRun, Takeoff } from '../toolkit/autopilot.ts'
import type { ProfileRules } from '../toolkit/level.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import type { Assists } from '../game/assists.ts'
import { EchoHold, WARP_HOLD_F } from '../echo/echo.ts'
import { createSim, simRoomWarp, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookBottomMargin, lookHoldMargin, lookInAir, lookRight, lookTop, lookTopDown, type CameraLook } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'

export type RouteDirection = 'left' | 'right' | 'none'

/** One move of the route: travel toward `x` in `dir`, optionally jumping or placing an Echo at apex. */
export interface RouteWaypoint {
  readonly dir: RouteDirection
  readonly x?: number
  /**
   * He stands still until this holds, then the move begins: how a route waits for a piston the way a player
   * does, by looking at it. Asked once a frame, until it holds the first time.
   */
  readonly ready?: (sim: SimState) => boolean
  /** Stop and settle at `x` before the next waypoint (a position for a straight-up jump). */
  readonly stop?: boolean
  /** Press jump once at `x` (or immediately for a `none` direction) and hold through the jump. */
  readonly jump?: boolean
  /** Leave this jump out when he already stands past this x: a sprint takes two steps in one. */
  readonly unlessPast?: number
  /** Steer this jump to come down at `landX` instead of holding the direction: for a landing with an edge behind it. */
  readonly landX?: number
  /** Place the Echo at the top of this jump (one placement per waypoint). */
  readonly echo?: boolean
  /** Leave the Echo no higher than this, feet in pixels: a jump off a full sprint overshoots a switch. */
  readonly echoFrom?: number
  /** Keep holding jump while rising after the Echo bounce (carries the leap onto the roof). */
  readonly holdJump?: boolean
  /**
   * Let this jump go after so many frames. Held to the end, a jump off a moving Echo that comes down on the
   * same Echo springs off it again at once instead of stepping off onto the bank beside it.
   */
  readonly holdF?: number
  /** Hold the sprint key through this move. */
  readonly sprint?: boolean
  /** Hold Up through this move: he grabs a net he touches and climbs it. A jump starts from a net as from the ground. */
  readonly up?: boolean
  /** With `end: 'when'`: the move is over as soon as this holds, for a jump not before he is in the air. */
  readonly when?: (sim: SimState) => boolean
  /**
   * Press the Echo key and hold it for `WARP_HOLD_F` frames: the hold world 3's warp needs. A press
   * that places an Echo never warps however long it is held; a press that can place nothing (on the
   * ground, or with an Echo alive under the one-Echo rule) warps on the 12th held frame. Use it as a
   * standing move (`dir: 'none'`, `end: 'held'`) or after a `stop`.
   */
  readonly echoHold?: boolean
  /**
   * When the move is over. `bounced`: he has sprung off the Echo he just left. `standing`: he lets the
   * jump go as he leaves the Echo and stands on it; the next move starts from there. `cargo`: he has
   * come down on a piece of moving cargo; `platform`: he has come down on any platform, an Echo or
   * cargo (`grounded` never fires there, it asks for no platform). `when`: the move's own `when` holds,
   * for a way no other end names, such as a net he hangs on.
   */
  readonly end: 'grounded' | 'stop' | 'bounced' | 'standing' | 'cargo' | 'platform' | 'goal' | 'held' | 'when'
}

interface MutableInput {
  left: boolean
  right: boolean
  jump: boolean
  jumpPressed: boolean
  sprint: boolean
  echoPressed: boolean
  /** The Echo key stays down this frame (the driver turns it into `echoHeldF`). */
  echoHeld: boolean
  up: boolean
}

function noInput(): MutableInput {
  return { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false, up: false }
}

/** The braking acceleration the player can apply in one frame. */
const BRAKE_ACCEL = 0.09375

interface DriverState {
  index: number
  /** The move's `ready` has held once. */
  begun: boolean
  phase: 'approach' | 'action'
  jumpStarted: boolean
  echoDone: boolean
  onPlatSeen: boolean
  airFrames: number
  released: boolean
  frames: number
  /** Frames the Echo key has been held in this move's `echoHold` action. */
  holdF: number
}

function freshState(): DriverState {
  return {
    index: 0,
    begun: false,
    phase: 'approach',
    jumpStarted: false,
    echoDone: false,
    onPlatSeen: false,
    airFrames: 0,
    released: false,
    frames: 0,
    holdF: 0,
  }
}

/** Steer to a standstill at `x`: run there, brake in time, come back when he slid past. */
function settle(p: SimState['player'], x: number, input: MutableInput): void {
  const dx = x - p.x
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
}

/** Move on to the route's next waypoint; only the frame count carries over. */
function nextWaypoint(st: DriverState): void {
  Object.assign(st, { ...freshState(), index: st.index + 1, frames: st.frames })
}

/** The route's decision for one step, with the driver's state threaded through. */
function routeStep(route: readonly RouteWaypoint[], sim: SimState, st: DriverState): MutableInput {
  const p = sim.player
  const frame = st.frames
  st.frames += 1
  const wp = route[st.index]
  if (wp === undefined) return noInput()
  // One settling frame at the spawn, exactly as the recorded run begins.
  if (frame === 0) return noInput()
  if (!st.begun) {
    if (wp.ready !== undefined && !wp.ready(sim)) return noInput()
    st.begun = true
  }
  if (wp.end === 'when' && (!wp.jump || st.airFrames > 0) && wp.when?.(sim) === true) {
    nextWaypoint(st)
    return routeStep(route, sim, st)
  }
  /** On his feet or on a net: a jump starts from either. */
  const footing = p.grounded || p.climb

  if (st.phase === 'approach') {
    if (wp.unlessPast !== undefined && p.grounded && (wp.dir === 'right' ? p.x >= wp.unlessPast : p.x <= wp.unlessPast)) {
      nextWaypoint(st)
      return routeStep(route, sim, st)
    }
    if (wp.dir === 'none') {
      st.phase = 'action'
      return routeStep(route, sim, st)
    }
    const x = wp.x ?? p.x
    const dx = x - p.x
    const input: MutableInput = { ...noInput(), sprint: wp.sprint === true, up: wp.up === true }
    if (wp.holdJump && !p.grounded && p.vy < 0) input.jump = true
    if (wp.stop) {
      settle(p, x, input)
    } else if (Math.abs(dx) > 0.02) {
      if (dx > 0) input.right = true
      else input.left = true
    }
    if (wp.jump && footing && (wp.dir === 'right' ? p.x >= x - 1e-9 : p.x <= x + 1e-9)) {
      st.phase = 'action'
      return routeStep(route, sim, st)
    }
    if (wp.stop && Math.abs(dx) <= (p.vx === 0 ? 0.4 : 0.35) && Math.abs(p.vx) < 0.05) {
      st.phase = 'action'
      return routeStep(route, sim, st)
    }
    return input
  }

  // action
  const input: MutableInput = { ...noInput(), sprint: wp.sprint === true, up: wp.up === true }
  if (wp.landX !== undefined) settle(p, wp.landX, input)
  else if (wp.dir === 'left') input.left = true
  else if (wp.dir === 'right') input.right = true
  if (wp.echoHold) {
    // A press on the first held frame, then the key stays down: one counter for the hold, the
    // driver's `EchoHold`, turns this into `echoHeldF`.
    input.echoHeld = true
    input.echoPressed = st.holdF === 0
    st.holdF += 1
  }
  if (wp.jump) {
    if (!st.jumpStarted) {
      if (footing) {
        input.jump = true
        input.jumpPressed = true
        st.jumpStarted = true
        st.airFrames = 0
      }
    } else {
      if (!footing) st.airFrames += 1
      if (wp.echo) {
        // A lift's head is a platform too: only what he stands on after the placement can be the Echo.
        if (p.onPlatform && st.echoDone) st.onPlatSeen = true
        if (!st.echoDone && !p.grounded && p.vy >= -0.5 && p.y + p.h >= (wp.echoFrom ?? -Infinity) && sim.field.airCharges > 0) {
          input.echoPressed = true
          st.echoDone = true
          if (wp.end === 'standing') st.released = true
        }
        if (st.onPlatSeen && !p.onPlatform && p.vy >= 0) st.released = true
        input.jump = !st.released
      } else {
        input.jump = wp.holdF === undefined || st.airFrames < wp.holdF
      }
    }
  }
  let done = false
  if (wp.end === 'goal') done = sim.goalReached
  else if (wp.end === 'bounced') done = st.onPlatSeen && !p.onPlatform && !p.grounded
  else if (wp.end === 'standing') done = st.echoDone
  else if (wp.end === 'grounded') done = st.jumpStarted && st.airFrames > 1 && p.grounded && !p.onPlatform
  else if (wp.end === 'cargo') done = st.jumpStarted && st.airFrames > 1 && p.grounded && sim.cargoRiding >= 0
  else if (wp.end === 'platform') done = st.jumpStarted && st.airFrames > 1 && p.grounded && p.onPlatform
  else if (wp.end === 'stop') done = Math.abs(p.x - (wp.x ?? p.x)) <= 0.6 && Math.abs(p.vx) < 0.1
  else if (wp.end === 'held') done = st.holdF >= WARP_HOLD_F
  if (done) nextWaypoint(st)
  return input
}

export interface RouteDriver {
  input(sim: SimState): SimInput
  reset(): void
  readonly echoPlaced: boolean
  readonly echoesPlaced: number
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createRouteDriver(route: readonly RouteWaypoint[]): RouteDriver {
  let st = freshState()
  let echoes = 0
  const hold = new EchoHold()
  return {
    input(sim: SimState): SimInput {
      const step = routeStep(route, sim, st)
      const echoHeldF = hold.frames(step.echoHeld, step.echoPressed, sim.frames)
      if (step.echoPressed) echoes += 1
      const input: SimInput = {
        left: step.left,
        right: step.right,
        jump: step.jump,
        jumpPressed: step.jumpPressed,
        sprint: step.sprint,
        echoPressed: step.echoPressed,
        ...(step.up ? { up: true } : {}),
      }
      // A level without the warp keeps the inputs it always produced; a warp level always carries the
      // count, as the game's own keyboard input does.
      return simRoomWarp(sim) ? { ...input, echoHeldF } : input
    },
    reset(): void {
      st = freshState()
      echoes = 0
      hold.reset()
    },
    get echoPlaced(): boolean {
      return st.echoDone
    },
    get echoesPlaced(): number {
      return echoes
    },
  }
}

export interface ScriptedRunOptions {
  readonly rows: readonly string[]
  /** The level's own sim rules, so the route is driven under the rules the game plays it with. */
  readonly rules: ProfileRules
  readonly maxFrames?: number
  readonly viewport?: { readonly width: number; readonly height: number }
  readonly record?: SimInput[]
  /** Hold the sprint key from the first move on: a fast route's pace. A single move can also ask for it (`RouteWaypoint.sprint`). */
  readonly sprint?: boolean
  /** The level's `looks`, so the run's take-offs are seen in the view the game shows. */
  readonly looks?: readonly CameraLook[]
  /** The assists the run plays with. Defaults to none. */
  readonly assists?: Assists
}

/** Play a scripted route through the real `stepSim`, recording take-offs for the toolkit. */
export function runScriptedRoute(route: readonly RouteWaypoint[], options: ScriptedRunOptions): AutopilotRun {
  return runWithDriver(createRouteDriver(route), options)
}

/**
 * Play a route given as a driver through the real `stepSim`, recording take-offs for the toolkit. A level
 * whose route is its own scripted player (3-1 to 3-4) wraps that player as a driver and comes through here.
 */
export function runWithDriver(driver: { input(sim: SimState): SimInput }, options: ScriptedRunOptions): AutopilotRun {
  const map = parseLevel(options.rows)
  const sim = createSim(map, options.assists, options.rules)
  const viewport = options.viewport ?? TOOLKIT_VIEWPORT
  const maxFrames = options.maxFrames ?? 4000
  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(viewport.width, viewport.height))
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE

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
    const look = lookRight(options.looks, p.x, p.y)
    camera.update(p.x, p.y, p.h, worldW, worldH, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, undefined, look, lookTop(options.looks, p.x, p.y), look === undefined ? undefined : CAMERA_LOOK_MARGIN_X, lookTopDown(options.looks, p.x, p.y), lookInAir(options.looks, p.x, p.y), lookBottomMargin(options.looks, p.x, p.y), sim.cameraStop, lookHoldMargin(options.looks, p.x, p.y))
    const move = driver.input(sim)
    const input = options.sprint === true && frame > 0 ? { ...move, sprint: true } : move
    // A leap off a net is a take-off, and catching one is a landing.
    const hadFooting = p.grounded || p.climb
    const takeoffX = p.x
    const takeoffY = p.y
    const viewLeft = camera.x
    const viewTop = camera.y
    if (input.echoPressed) placedX.push(p.x)
    options.record?.push(input)
    const warpBefore = sim.warpFired
    const restartsBefore = sim.roomRestarts
    stepSim(sim, input)
    if (sim.warpFired && !warpBefore && !sim.warpRefused) camera.resetLag()
    if (sim.roomRestarts > restartsBefore) camera.resetLag()
    if (sim.field.echoes.length > previousEchoes) echoesPlaced += 1
    previousEchoes = sim.field.echoes.length

    if (open !== null && sim.player.y < openApexY) openApexY = sim.player.y
    if (open !== null && (sim.player.grounded || sim.player.climb)) {
      takeoffs.push({ ...open, apexY: openApexY, landingFrame: frame, landingX: sim.player.x, landingY: sim.player.y })
      open = null
    }
    if (input.jumpPressed && hadFooting) {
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

/** A route's per-frame input stream on `rows`, recorded through the real step. */
export function scriptedRouteInputs(route: readonly RouteWaypoint[], rows: readonly string[], rules: ProfileRules, sprint = false): SimInput[] {
  const inputs: SimInput[] = []
  runScriptedRoute(route, { rows, rules, record: inputs, sprint })
  return inputs
}

/** A driver route's per-frame input stream on `rows`, recorded through the real step. */
export function driverRouteInputs(driver: { input(sim: SimState): SimInput }, rows: readonly string[], rules: ProfileRules): SimInput[] {
  const inputs: SimInput[] = []
  runWithDriver(driver, { rows, rules, record: inputs })
  return inputs
}
