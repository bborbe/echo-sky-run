/**
 * The autopilot: a scripted player that clears a level through the real `stepSim`, so "the level can
 * be finished" is a test rather than a claim. It runs on the *populated* level — enemies, ? blocks
 * and the checkpoint included — because a map with those stripped out is a different level, and that
 * is exactly where G1's two regressions hid.
 *
 * It also records every take-off with the view it was made from and the spot it landed on, which is
 * what the blind-jump check reads. One run, two checks, and no second driver to drift out of step.
 */

import { canPlaceEcho, EchoHold, WARP_HOLD_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import type { Assists } from '../game/assists.ts'
import { CHASER_RANGE, GUST_WING_AMPLITUDE, GUST_WING_H, type Enemy } from '../game/enemies.ts'
import { pistonBox, pistonDescending, WINDMILL_RADIUS } from '../game/props.ts'
import { EPS, FRICTION, PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, tileAt } from '../physics/tilemap.ts'
import { Camera, logicalViewWidth } from '../render/camera.ts'
import { viewSettles } from '../render/view-rest.ts'
import { profileMap, requireEchoAnswer, type LevelToolkitProfile } from './level.ts'

/** One jump: where it started, the view it started from, and where it came down. */
export interface Takeoff {
  readonly frame: number
  readonly x: number
  readonly y: number
  /** Left edge of the view when the jump started. */
  readonly viewLeft: number
  /** Top edge of the view when the jump started. */
  readonly viewTop: number
  /** The highest point the jump reached — the start of the fall that follows. */
  readonly apexY: number
  /** The frame the jump landed, or null when it never did. */
  readonly landingFrame: number | null
  readonly landingX: number | null
  /** The y the jump came down at, or null when it never did. */
  readonly landingY: number | null
}

export interface AutopilotRun {
  readonly won: boolean
  readonly died: boolean
  readonly frames: number
  readonly deaths: number
  readonly echoesPlaced: number
  /** How many of the level's Relic Coins the run collected. */
  readonly coinsCollected: number
  /** The declared placement X of each Echo this run placed, in the order it placed them. */
  readonly echoPlacementsX: readonly number[]
  readonly takeoffs: readonly Takeoff[]
}

export interface AutopilotOptions {
  /** Overrides the profile's answer; null never places an Echo. */
  readonly echoAtX?: number | null
  readonly maxFrames?: number
  /** The window the view is measured against. 960×540 is the smallest viewport agents drive. */
  readonly viewport?: { readonly width: number; readonly height: number }
  /**
   * Holds the sprint key for the whole run. Defaults to `true` — the toolkit's own sprint clear.
   * `false` is the casual baseline: the sprint boost is never engaged, so the top speed is `RUN_MAX`
   * and the run is the pace of a player who never sprints. (The P-meter still fills from running at
   * `RUN_MAX`; it simply never unlocks `SPRINT_MAX`, because nothing reads it without the key.)
   */
  readonly sprint?: boolean
  /**
   * A per-frame sprint plan, read with the player's x at decision time. It overrides `sprint`: a
   * designed route sprints where its line says and runs elsewhere, which is what makes a fast route
   * a route rather than "hold the sprint key". Absent means `sprint` decides every frame.
   */
  readonly sprintPlan?: (x: number) => boolean
  /**
   * The assists the run plays with. Defaults to none. A run with every assist on must still clear,
   * which is what proves an assist never blocks completion.
   */
  readonly assists?: Assists
  /**
   * Whether a Chaser-Bot on Pip's tail makes the autopilot place a decoy Echo. Defaults to `true`.
   * The no-Echo control sets it `false` so the same room can be run both ways.
   */
  readonly decoy?: boolean
  /** Whether a piston on the path makes the autopilot wait for the rod to rise. Defaults to `true`. */
  readonly waitForPiston?: boolean
  /**
   * A sink the run appends every per-frame input to. This is what turns the autopilot into a
   * recorder: the golden replay is exactly the input stream the bot played, replayed through the
   * same `stepSim`. Absent means nothing is recorded and the run allocates no array.
   */
  readonly record?: SimInput[]
  /**
   * World 3's warp: X spots where the run presses and holds the Echo key for `WARP_HOLD_F` frames to
   * warp back to the newest live Echo. A hold starts at the first spot Pip has reached, once an Echo
   * is alive and a press there would place nothing (a press that places an Echo never warps); one
   * spot is spent per hold. Absent means the Echo key is never held.
   */
  readonly holdEchoAtX?: readonly number[]
  /** The sim rules the level declares — `momentumEcho` in particular. Absent runs the shipped defaults. */
  readonly rules?: SimRules
}

/** The viewport the toolkit rates at, and the worst case: a smaller window shows less of the level. */
export const TOOLKIT_VIEWPORT = { width: 960, height: 540 } as const

const MAX_FRAMES = 3000
/** How close an enemy has to be before the autopilot jumps it rather than walking into it. */
const ENEMY_LOOKAHEAD = 40
/** How far ahead of the leading edge a solid tile counts as a wall or ledge to climb. */
const WALL_LOOKAHEAD = TILE

/** The floor under Pip's leading edge is gone — the bot's jump trigger. */
function lipMissingAhead(sim: SimState): boolean {
  const p = sim.player
  // The lane's floor row only, so a one-way platform four tiles above the floor does not read as a
  // missing lip — the floor run keeps running under it.
  const feetRow = Math.floor((p.y + p.h) / TILE)
  const col = Math.floor((p.x + PLAYER_W) / TILE)
  return tileAt(sim.map, col, feetRow) !== '#'
}

/**
 * A solid tile at Pip's body height just ahead — a wall or a step-up the run would stall against.
 *
 * `lipMissingAhead` covers the floor falling away; this covers the floor rising. Both are jump
 * triggers, and both are read while grounded: a flush stop against the wall leaves no run-up and no
 * carry, so the jump has to go in before the wall does. The probe reaches one tile past the leading
 * edge, which presses the jump while there is still room to rise clear of the top instead of on the
 * frame the run has already been stopped.
 */
function wallAhead(sim: SimState): boolean {
  const p = sim.player
  // The lane's bottom body row, so geometry above Pip's head (a catwalk, an overhang) is not a wall
  // to jump at. `lipMissingAhead` covers the floor falling away; this covers the floor rising.
  const row = Math.floor((p.y + p.h - 1) / TILE)
  const first = Math.floor((p.x + PLAYER_W) / TILE)
  const last = Math.floor((p.x + PLAYER_W + WALL_LOOKAHEAD) / TILE)
  for (let col = first; col <= last; col++) {
    if (isSolid(tileAt(sim.map, col, row))) return true
  }
  return false
}

/** A live enemy close enough ahead that holding right would walk into it. */
function enemyAhead(sim: SimState): boolean {
  const p = sim.player
  for (const enemy of sim.enemies.enemies) {
    if (enemy.mode === 'carried' || enemy.dead) continue
    if (!(enemy.x > p.x && enemy.x - p.x < ENEMY_LOOKAHEAD)) continue
    // Only an enemy that can reach Pip's lane is a reason to jump. A walker on a catwalk four tiles
    // up is overhead, not ahead: jumping at it carries Pip onto the catwalk into the very enemy he
    // was trying to avoid.
    //
    // A Gust-Wing gets the same test over its whole sweep, not its current position: it flies a sine
    // of ±GUST_WING_AMPLITUDE, so a wing whose band never enters Pip's body is overhead too. Testing
    // its instantaneous y would make the autopilot jump at a wing it can never touch, and would make
    // an off-lane crossing impossible to build — the autopilot engaged every wing in the level.
    const bandTop = enemy.kind === 'gust-wing' ? enemy.baseY - GUST_WING_AMPLITUDE : enemy.y
    const bandBottom =
      enemy.kind === 'gust-wing' ? enemy.baseY + GUST_WING_AMPLITUDE + GUST_WING_H : enemy.y + enemy.h
    if (bandBottom <= p.y || bandTop >= p.y + p.h) continue
    return true
  }
  return false
}

/**
 * How far ahead of Pip's leading edge a piston counts as being on the path. Wide enough to stop
 * before the sprint carries him into the rod: releasing right at 3 px/f coasts ~52 px before friction
 * bleeds the speed off, so the probe reaches five tiles past his leading edge.
 */
const PISTON_LOOKAHEAD = 5 * TILE

/**
 * A piston on the path ahead whose rod reaches down into Pip's own band. The rod travels up from the
 * floor, so a piston is passable only while its body stands clear of him; waiting at its edge is what
 * lets the crush column sit on the critical path. The column is probed over its whole width rather
 * than its instantaneous box, because the decision has to be made before the rod comes down on him.
 *
 * The test is geometric, not a fixed extension threshold: a rod clipped by terrain (a ceiling a row
 * above its cell) never reaches the old threshold and would stall the run at its edge forever, while
 * a rod fully extended above Pip's head is walk-under even at a short stroke.
 */
function pistonAhead(sim: SimState): boolean {
  const p = sim.player
  const near = p.x + PLAYER_W
  const far = near + PISTON_LOOKAHEAD
  for (const prop of sim.props.props) {
    if (prop.kind !== 'piston') continue
    if (prop.x + prop.w <= near || prop.x >= far) continue
    // A rod whose head is in Pip's own band is a wait (it is solid or crushing until it clears).
    if (pistonBox(prop, sim.frames).y + prop.h > p.y + EPS) return true
    // A descending head also blocks him from below now (D5, reopened 2026-12-07): the rod's underside
    // is solid only while it sinks, so walking in under a head on its way down is the floor crush. Wait
    // out the descent; the rise stays passable, so the crossing goes in on the next rise.
    if (pistonDescending(prop, sim.frames)) return true
  }
  return false
}

/**
 * A moving momentum Echo Pip is standing on, with no solid ground within a few tiles below or ahead —
 * the ride across a gap. He holds still (no walk input, no jump) so the Echo's own carry moves him;
 * walking would outrun the Echo's front edge and jumping would leave it mid-gap.
 */
function ridingMomentumEcho(sim: SimState): boolean {
  const p = sim.player
  if (!p.grounded || sim.rules.momentumEcho !== true) return false
  const first = Math.floor((p.x + PLAYER_W) / TILE)
  const fromRow = Math.floor((p.y + p.h) / TILE)
  for (let col = first; col <= first + 2; col++) {
    for (let row = fromRow; row <= Math.min(sim.map.rows - 1, fromRow + 3); row++) {
      if (isSolid(tileAt(sim.map, col, row))) return false
    }
  }
  for (const echo of sim.field.echoes) {
    if ((echo.vx ?? 0) === 0) continue
    if (Math.abs(p.y + p.h - echo.y) > 1) continue
    if (p.x + PLAYER_W <= echo.x + EPS || p.x >= echo.x + echo.w - EPS) continue
    return true
  }
  return false
}

/**
 * A falling Pip about to land on a moving momentum Echo. He must release the jump key before he
 * touches it: a landing with jump still held arms the jump buffer and bounces him off the Echo, and
 * the Echo would slide out from under him.
 */
function landingOnMomentumEcho(sim: SimState): boolean {
  const p = sim.player
  if (p.grounded || p.vy < 0 || sim.rules.momentumEcho !== true) return false
  for (const echo of sim.field.echoes) {
    if ((echo.vx ?? 0) === 0) continue
    if (p.x + PLAYER_W <= echo.x + EPS || p.x >= echo.x + echo.w - EPS) continue
    const gap = echo.y - (p.y + p.h)
    if (gap >= -2 && gap <= 32) return true
  }
  return false
}

/** Where Pip stands to board a windmill: three tiles left of its hub, under the rising treads. */
const BOARDING_OFFSET = 3 * TILE
/** How close to the boarding spot counts as on it. */
const BOARDING_SLACK = 4

/**
 * The windmill Pip is under and has yet to ride: he is on the ground below its hub, inside the
 * wheel's reach. A wheel is a lift, so the answer to one is not "jump the wall behind it" but "stand
 * under the rising side and hop until a tread takes you".
 */
function windmillToBoard(sim: SimState): { readonly standX: number } | null {
  const p = sim.player
  if (sim.riding >= 0) return null
  for (const prop of sim.props.props) {
    if (prop.kind !== 'windmill') continue
    const hubX = prop.x + prop.w / 2
    const hubY = prop.y + prop.h / 2
    if (p.y + p.h <= hubY) continue
    if (p.x + PLAYER_W < hubX - WINDMILL_RADIUS - 2 * TILE || p.x > hubX + TILE) continue
    return { standX: hubX - BOARDING_OFFSET }
  }
  return null
}

/**
 * The windmill Pip is riding or flying above: its hub, when he is inside the wheel's span and his
 * feet are above the hub. A rider dismounts near the crest, and the Echo above a wheel waits for the
 * jump's apex — a placement by x alone would spend it on the take-off, because a dismount climbs
 * straight up the wall and barely moves along x.
 */
function windmillAbove(sim: SimState): { readonly hubX: number; readonly hubY: number } | null {
  const p = sim.player
  for (const prop of sim.props.props) {
    if (prop.kind !== 'windmill') continue
    const hubX = prop.x + prop.w / 2
    const hubY = prop.y + prop.h / 2
    if (p.y + p.h > hubY) continue
    if (p.x + PLAYER_W < hubX - WINDMILL_RADIUS - TILE || p.x > hubX + WINDMILL_RADIUS + TILE) continue
    return { hubX, hubY }
  }
  return null
}

/** How close to the crest a rider's feet come before he jumps off the tread. */
const DISMOUNT_SLACK = 12

/**
 * How far above Pip's own top edge a Chaser-Bot may sit and still count as on his tail. A bot half
 * a body-height above can still drop onto him as he lands; a bot on a shelf above the lane cannot.
 * The downward direction is deliberately unbounded: while Pip is airborne the bot on the floor below
 * is still closing on him, which is the decoy the Echo is placed for.
 */
const CHASER_LANE_TOLERANCE = TILE / 2

/**
 * A solid tile between Pip and the bot, at the bot's own walking band. A Chaser-Bot moves
 * horizontally only (`enemies.ts` steers `vx` alone), so a wall between them is a pocket Pip can
 * never be caught in — the caged decoy-intro bot is the case this exists for.
 */
function walledOff(sim: SimState, enemy: Enemy): boolean {
  const firstRow = Math.floor(enemy.y / TILE)
  const lastRow = Math.floor((enemy.y + enemy.h - 1) / TILE)
  const firstCol = Math.floor((enemy.x + enemy.w) / TILE)
  const lastCol = Math.floor((sim.player.x - 1) / TILE)
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      if (isSolid(tileAt(sim.map, col, row))) return true
    }
  }
  return false
}

/**
 * A Chaser-Bot close behind Pip and in a lane it can actually reach. The Echo is placed at Pip's
 * feet, so an Echo left behind him is the nearer target and the bot parks on it — which is the
 * decoy: it stops chasing and Pip runs on. Two checks are load-bearing beyond the x gap, because
 * `chaserTarget` steers by Euclidean distance and would otherwise read any bot behind on x as a
 * tail: the bot must not sit above Pip's body band vertically, and no wall may separate them
 * horizontally. A caged bot on a shelf fails one or both.
 */
export function chaserBehind(sim: SimState): boolean {
  const p = sim.player
  for (const enemy of sim.enemies.enemies) {
    if (enemy.kind !== 'chaser-bot' || enemy.dead || enemy.mode === 'carried') continue
    const gap = p.x - enemy.x
    if (!(gap > 0 && gap <= CHASER_RANGE)) continue
    // Vertical: a bot on a ledge above reads as behind on x alone and would spend the Echo where the
    // bot never goes. Below Pip is left unbounded — the floor bot under an airborne Pip is the
    // decoy the Echo exists for.
    if (enemy.y < p.y - CHASER_LANE_TOLERANCE) continue
    // Lane: a solid wall between them is a pocket Pip can never be caught in.
    if (walledOff(sim, enemy)) continue
    return true
  }
  return false
}

/** One step's decision, and the Echo bookkeeping that moves with it. */
export interface AutopilotDecision {
  /** Hold right. False while waiting out a piston on the path, or riding or boarding a windmill. */
  readonly right: boolean
  /** Hold left. True only while walking back to a windmill's boarding spot. */
  readonly left: boolean
  /**
   * Hold the jump key. True everywhere but at a windmill, where it is held only while rising: a
   * landing on a one-way top with jump still held jumps again, which would bounce him off the tread.
   */
  readonly jump: boolean
  readonly jumpPressed: boolean
  readonly echoPressed: boolean
  /** The Echo key is down this frame — a placement press frame counts, as the game counts it. */
  readonly echoHeld: boolean
  /** Why the Echo was placed this step: a declared placement spot, a decoy, or not at all. */
  readonly echoReason: 'spot' | 'decoy' | null
  /** True once the Echo has been placed; the caller threads it back in on the next step. */
  readonly echoUsed: boolean
}

/**
 * The scripted decision for one step. The vitest run and the browser's `?autopilot=1` driver both
 * call this, so a change here moves both and neither can drift out of step.
 *
 * `echoUsed` is threaded in and out rather than held here: the browser driver owns one per run and
 * resets it on a restart, while the toolkit run owns one per call. Holding it in this function would
 * make the second call place the Echo again.
 */
export interface AutopilotBehaviour {
  /** Whether a Chaser-Bot on Pip's tail makes him place a decoy Echo. */
  readonly decoy?: boolean
  /** Whether a piston on the path makes him wait. Both default to true. */
  readonly waitForPiston?: boolean
  /**
   * World 3's warp: true on the frames the Echo key is to be held down. The key goes down with a
   * press on the first held frame and stays down while this stays true; the caller counts the frames
   * (`EchoHold`) and supplies `echoHeldF`. `keyDown` is whether the key is down from the previous
   * frame (a placing press, or a hold): a hold needs a press of its own, so it waits for a frame up.
   */
  readonly holdEcho?: (sim: SimState, keyDown: boolean) => boolean
}

/**
 * The hold plan behind `holdEchoAtX`: one press-and-hold per X spot. A hold starts once Pip has
 * reached the spot, an Echo is alive to return to, and the press cannot place a new one (a press
 * that places an Echo never warps, however long it is held — the sim's own rule). It lasts
 * `WARP_HOLD_F` frames, then the spot is spent.
 */
export interface EchoHoldPlan {
  /** `keyDown` is whether the Echo key was down on the previous frame. */
  readonly hold: (sim: SimState, keyDown?: boolean) => boolean
  readonly reset: () => void
}

export function createEchoHoldPlan(spots: readonly number[]): EchoHoldPlan {
  let index = 0
  let held = 0
  // True while this plan is the one holding the key; false before the hold has pressed.
  let started = false
  return {
    hold(sim: SimState, keyDown = false): boolean {
      if (started) {
        if (held >= WARP_HOLD_F) {
          index += 1
          held = 0
          started = false
          return false
        }
        held += 1
        return true
      }
      const x = spots[index]
      if (x === undefined) return false
      // A hold must start with a press of its own: continuing a placing press never warps, so the
      // key goes up for a frame first when it is already down (a placement that just happened).
      if (keyDown) return false
      const p = sim.player
      if (p.x < x || sim.field.echoes.length === 0) return false
      // A press that places an Echo is spent on the placement and never warps: wait until it cannot.
      if (canPlaceEcho(sim.field, { x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map, sim.rules.oneEcho === true)) {
        return false
      }
      started = true
      held = 1
      return true
    },
    reset(): void {
      index = 0
      held = 0
      started = false
    },
  }
}

/** True when a solid tile stands anywhere below `y` in the column under `x` — a deck, not a pit. */
function groundBelow(sim: SimState, x: number, y: number): boolean {
  const col = Math.floor(x / TILE)
  if (col < 0 || col >= sim.map.cols) return false
  for (let row = Math.max(0, Math.floor(y / TILE)); row < sim.map.rows; row++) {
    if (isSolid(tileAt(sim.map, col, row))) return true
  }
  return false
}

export function autopilotDecision(
  sim: SimState,
  echoAtX: number | null,
  echoUsed: boolean,
  behaviour: AutopilotBehaviour = {},
  holding = false,
): AutopilotDecision {
  const p = sim.player
  const decoyAllowed = behaviour.decoy ?? true
  const waitAllowed = behaviour.waitForPiston ?? true
  // A piston on the path is a wait, not a jump: it is solid or crushing until the rod is clear.
  const waiting = waitAllowed && p.grounded && pistonAhead(sim)
  // A windmill is ridden, not jumped: stand still on a tread, and under the wheel walk to the
  // boarding spot and hop until a tread takes him. A hop that misses lands where it started.
  const mill = windmillToBoard(sim)
  const riding = sim.riding >= 0
  // Where he will stop if he lets go now, so he walks to the spot and coasts onto it without hunting.
  const coast = (Math.sign(p.vx) * p.vx * p.vx) / (2 * FRICTION)
  const offSpot = mill === null ? 0 : p.x + coast - mill.standX
  const onSpot = mill !== null && Math.abs(offSpot) <= BOARDING_SLACK
  const hop = onSpot && p.grounded && p.vx === 0
  // Near the crest a rider jumps off the tread: where the rim stands above the wheel, the crest is the
  // highest take-off the lift offers, and the Echo carries him the rest of the way.
  const above = windmillAbove(sim)
  const dismount = riding && above !== null && p.y + p.h <= above.hubY - WINDMILL_RADIUS + DISMOUNT_SLACK
  const echoRide = ridingMomentumEcho(sim)
  const echoLanding = landingOnMomentumEcho(sim)
  const routeJump = mill === null && !riding && !echoRide && (lipMissingAhead(sim) || wallAhead(sim) || enemyAhead(sim))
  const jumpPressed = !waiting && p.grounded && (routeJump || hop || dismount)
  const right = !waiting && !riding && !echoRide && (mill === null || (p.grounded && offSpot < -BOARDING_SLACK))
  const left = mill !== null && p.grounded && offSpot > BOARDING_SLACK
  // The Echo is placed mid-air. Either the profile says where, or a Chaser-Bot is on Pip's tail and
  // the Echo left at his feet becomes the nearer target that holds it.
  // No Echo while still boarding a wheel; above one, only at the top of a jump that peaks higher than
  // the wheel's crest — a dismount does, a boarding hop (even a sprint hop) does not.
  const atApexOverCrest =
    above !== null && !p.grounded && p.vy >= 0 && p.y + p.h <= above.hubY - WINDMILL_RADIUS
  const atSpot = echoAtX !== null && p.x >= echoAtX && mill === null && (above === null || atApexOverCrest)
  const decoy = decoyAllowed && chaserBehind(sim)
  const wantEcho = !echoUsed && !p.grounded && sim.field.airCharges > 0 && (atSpot || decoy)
  // A hold is a press on its first frame (while the key was up) and the key down after it. It never
  // places: the hold plan only starts one where a press cannot place.
  const wantHold = behaviour.holdEcho !== undefined && behaviour.holdEcho(sim, holding)
  const echoPressed = wantHold ? !holding : wantEcho
  const echoHeld = wantHold || wantEcho
  // A declared spot outranks the decoy: the placement list is the level's answer, and the decoy is a
  // fallback that must not consume a slot.
  const echoReason: 'spot' | 'decoy' | null = wantEcho ? (atSpot ? 'spot' : 'decoy') : null
  // --- World 2's momentum Echo: the platform keeps his speed, so a ride is a different move from a
  // static Echo's. Placing at the TOP of the arc puts the platform where he lands on it; while he is
  // on it the key is released, because holding it walks him off the 32 px ledge; and where the ground
  // resumes he holds the key again to step off onto the deck. A world 4 level with force zones rides
  // the generic path instead (a held jump reaches a mid-air placement; the Echo is pushed by wind).
  if (sim.rules.momentumEcho === true && mill === null && !riding && sim.forceZones.length === 0) {
    const overSolid = groundBelow(sim, p.x + PLAYER_W / 2, p.y + p.h)
    // "Riding" includes the frame he lands: `onPlatform` is not yet true on it, and the generic path
    // would read the pit ahead as a missing lip and jump him straight back off the platform.
    const onEcho = p.onPlatform || (p.grounded && !overSolid)
    if (onEcho) {
      const steer = !p.grounded || overSolid
      return { right: steer, left: false, jump: false, jumpPressed: false, echoPressed: echoPressed, echoHeld, echoReason: null, echoUsed }
    }
    if (!p.grounded) {
      const atApex = echoAtX !== null && p.x >= echoAtX && p.vy >= 0
      const place = !echoUsed && atApex && sim.field.airCharges > 0 && !wantHold
      return {
        right: !waiting,
        left: false,
        jump: false,
        jumpPressed: false,
        echoPressed: wantHold ? echoPressed : place,
        echoHeld: wantHold || place,
        echoReason: place ? 'spot' : null,
        echoUsed: echoUsed || place,
      }
    }
  }

  const jump = (mill === null && !riding && !echoRide && !echoLanding) || p.vy < 0 || jumpPressed
  return {
    right,
    left,
    jump,
    jumpPressed,
    echoPressed,
    echoHeld,
    echoReason,
    echoUsed: echoUsed || wantEcho,
  }
}

/**
 * Play a level to the goal. Deterministic: the same level and options give the same run, so a
 * failure is reproducible from the profile alone.
 */
/**
 * The placements a run will make, in order: an explicit `options.echoAtX` wins, then the profile's
 * per-speed list for this run's speed, then its single `echoAtX`. An empty list places no Echo.
 */
export function resolveEchoPlacements(
  profile: LevelToolkitProfile,
  options: AutopilotOptions,
  sprint: boolean,
): readonly number[] {
  if (options.echoAtX !== undefined) return options.echoAtX === null ? [] : [options.echoAtX]
  const placements = profile.echoPlacements
  if (placements !== undefined) return sprint ? placements.sprint : placements.noSprint
  return profile.echoAtX === null ? [] : [profile.echoAtX]
}

export function runAutopilot(profile: LevelToolkitProfile, options: AutopilotOptions = {}): AutopilotRun {
  requireEchoAnswer(profile)

  const map = profileMap(profile)
  const sim = createSim(map, options.assists, options.rules ?? profile.rules)
  const viewport = options.viewport ?? TOOLKIT_VIEWPORT
  const maxFrames = options.maxFrames ?? MAX_FRAMES
  const sprint = options.sprint ?? true
  const echoPlacements = resolveEchoPlacements(profile, options, sprint)
  const sprintPlan = options.sprintPlan ?? null
  const holdPlan = createEchoHoldPlan(options.holdEchoAtX ?? [])
  const behaviour: AutopilotBehaviour = {
    decoy: options.decoy,
    waitForPiston: options.waitForPiston,
    holdEcho: holdPlan.hold,
  }
  const echoHold = new EchoHold()
  let holding = false

  const camera = new Camera()
  camera.setViewWidth(logicalViewWidth(viewport.width, viewport.height))
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE

  const takeoffs: Takeoff[] = []
  let open: Takeoff | null = null
  /** The highest point the open jump has reached; folded into the Takeoff when it lands. */
  let openApexY = 0
  let echoesPlaced = 0
  let previousEchoes = 0
  /** The next declared placement to consume, the X of each already placed, and the Echo latch. */
  let placementIndex = 0
  const placedX: number[] = []
  let echoUsed = false

  const finish = (won: boolean, died: boolean, frames: number): AutopilotRun => {
    if (open !== null) takeoffs.push(open)
    return { won, died, frames, deaths: sim.deaths, echoesPlaced, coinsCollected: sim.relicCoins.collected, echoPlacementsX: placedX, takeoffs }
  }

  for (let frame = 0; frame < maxFrames; frame++) {
    const p = sim.player
    // The view the player is looking at as he decides, which is the view a jump is made from. `p.vx`
    // is passed so the camera applies its look-ahead exactly as the game's renderer does — the
    // blind-jump check has to measure the view the player actually has, not a narrower one.
    camera.update(p.x, p.y, p.h, worldW, worldH, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo))

    const nextEchoAtX = placementIndex < echoPlacements.length ? echoPlacements[placementIndex] : null
    const decision = autopilotDecision(sim, nextEchoAtX, echoUsed, behaviour, holding)
    const jumpPressed = decision.jumpPressed
    const wantEcho = decision.echoPressed
    const echoHeldF = echoHold.frames(decision.echoHeld, decision.echoPressed, sim.frames)
    holding = decision.echoHeld
    if (decision.echoReason === 'spot' && nextEchoAtX !== null) {
      placedX.push(nextEchoAtX)
      placementIndex += 1
      // A profile with a next slot keeps the Echo available for it; the last slot latches the run,
      // exactly as a single-placement profile always did.
      echoUsed = placementIndex >= echoPlacements.length
    } else {
      echoUsed = decision.echoUsed
    }

    const wasGrounded = p.grounded
    const takeoffX = p.x
    const takeoffY = p.y
    const viewLeft = camera.x
    const viewTop = camera.y

    const input: SimInput = {
      left: decision.left,
      right: decision.right,
      jump: decision.jump,
      jumpPressed,
      sprint: sprintPlan === null ? sprint : sprintPlan(p.x),
      echoPressed: wantEcho,
      ...(sim.rules.warp === true ? { echoHeldF } : {}),
    }
    options.record?.push(input)
    stepSim(sim, input)

    if (sim.field.echoes.length > previousEchoes) echoesPlaced += 1
    previousEchoes = sim.field.echoes.length

    // Track the apex: a jump that rises before it falls has a longer drop than its net displacement,
    // and the long-fall check must measure the drop, not the take-off point.
    if (open !== null && sim.player.y < openApexY) openApexY = sim.player.y

    // Close a landing before opening the next jump: a landing frame can also be a take-off frame.
    if (open !== null && sim.player.grounded) {
      takeoffs.push({
        ...open,
        apexY: openApexY,
        landingFrame: frame,
        landingX: sim.player.x,
        landingY: sim.player.y,
      })
      open = null
    }
    if (jumpPressed && wasGrounded) {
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
