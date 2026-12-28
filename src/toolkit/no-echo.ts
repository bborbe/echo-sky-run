/**
 * The no-Echo bypass search. "One bot falling proves only that this bot falls" — a single scripted
 * run that comes up short says nothing about the launch it never tried. This sweeps the launch
 * space instead: every position on the approach to a pit, every speed the player can reach, every
 * upward velocity he can leave the ground with (a jump, a sprint jump, and a stomp or shell bounce
 * from four heights), at both power tiers. Zero clears is then a property of the level, not of one
 * driver's reflexes.
 *
 * The Echo is absent by construction: the sweep drives `stepPlayer` with no Echo platforms at all,
 * so nothing here can stand on one.
 *
 * On a map with a net he holds Up as he flies, and a net caught past the near lip counts as a clear: it hangs over
 * the pit or beyond it, and from there he climbs. The sweep tries launches from the near lip's floor only, not
 * jumps off a net.
 */

import { STOMP_BOUNCE } from '../game/enemies.ts'
import { applyForcesToPip, EEL_PERIOD_F, FAN_PERIOD_F, findForceZones, SAW_PERIOD_F, zoneOfKind, type ForceZone } from '../game/forces.ts'
import { INVULN_F, type PowerTier } from '../game/power.ts'
import {
  JUMP_V,
  JUMP_V_SPRINT,
  METER_MAX,
  PLAYER_W,
  RUN_MAX,
  SPRINT_MAX,
  TILE,
  WALK_MAX,
} from '../physics/constants.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import { isOneWay, isRigging, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { floorTop, maxJumpReach, tierHeight, type Pit } from './level.ts'

/** How the player left the ground. */
export type LaunchKind = 'ground' | 'bounce'

export interface LaunchState {
  readonly kind: LaunchKind
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly tier: PowerTier
}

export interface BypassSweep {
  /** How many launch states the sweep simulated. */
  readonly attempts: number
  /** The launches that reached the far side. Empty is the pass. */
  readonly clears: readonly LaunchState[]
  /** How far back from the lip the sweep enumerated, in pixels. */
  readonly reachPx: number
}

/** Every horizontal speed the engine can hold: standing, walking, running, sprinting. */
const SPEEDS = [0, WALK_MAX, RUN_MAX, SPRINT_MAX] as const
/** Every upward velocity the player can start a flight with, without an Echo. */
const LAUNCH_VELOCITIES = [0, -JUMP_V, -JUMP_V_SPRINT] as const
/** Heights a stomp or shell bounce can happen at, above the ground it bounces off. */
const BOUNCE_HEIGHTS = [TILE, TILE * 2, TILE * 3] as const
const TIERS: readonly PowerTier[] = ['small', 'super']
/** A flight is over long before this: the longest is a sprint jump at ~55 frames. */
const MAX_FLIGHT_F = 200
/** A water column floats a rider up 0.5 px/f, so a tall shaft takes far longer than a jump: a clear upper bound. */
const MAX_WATER_FLIGHT_F = 1200
/** How many phases of each clock the sweep starts a flight on. */
const CLOCK_PHASES = 8
/** A flight that has not moved more than this in `STILL_FLIGHT_F` frames is over (a Pip bobbing on water). */
const STILL_FLIGHT_F = 90

/**
 * The frame offsets the sweep starts flights at: several phases of every clock the flight reads — a
 * fan's direction, a Spark-Eel's shock, a saw blade's cut, all functions of the frame in
 * `applyForcesToPip` — so a crossing that waits for a blade to retract or a fan to turn is tried. A
 * map with none starts every flight at frame 0, as it always did. Pistons and timed doors are not
 * modelled in a flight (the sweep steps the map tiles only), so their phase would change nothing.
 */
function phaseOffsets(zones: readonly ForceZone[]): number[] {
  const periods: number[] = []
  if (zones.some((z) => z.kind === 'fan')) periods.push(FAN_PERIOD_F)
  if (zones.some((z) => z.kind === 'spark-eel')) periods.push(EEL_PERIOD_F)
  if (zones.some((z) => z.kind === 'saw-blade')) periods.push(SAW_PERIOD_F)
  if (periods.length === 0) return [0]
  const offsets = new Set<number>()
  for (const period of periods) for (let k = 0; k < CLOCK_PHASES; k++) offsets.add(Math.floor((k * period) / CLOCK_PHASES))
  return [...offsets].sort((a, b) => a - b)
}

/** True when the map holds a rope net. Without one the Up key is not held, and the sweep is what it always was. */
function hasNet(map: TileMap): boolean {
  for (let row = 0; row < map.rows; row++) for (let col = 0; col < map.cols; col++) if (isRigging(tileAt(map, col, row))) return true
  return false
}

/**
 * Where the near bank is left: the y of the floor he stands on, and the column behind its last one. `floorTop`
 * looks down from the spawn's row, so on a level that climbs it finds the inside of the bank; the bank's top is
 * the first solid with air over it. A plank that goes on from there over the pit is ground to launch from too.
 */
function nearLip(map: TileMap, pit: Pit): { readonly top: number; readonly lipCol: number } {
  let row = floorTop(map, pit.firstCol - 1) / TILE
  while (row > 0 && isSolid(tileAt(map, pit.firstCol - 1, row - 1))) row -= 1
  let lipCol = pit.firstCol
  while (lipCol <= pit.lastCol && isOneWay(tileAt(map, lipCol, row))) lipCol += 1
  return { top: row * TILE, lipCol }
}

/**
 * The y under which nothing past the near lip can hold him any more: the lowest floor top, plank or net cell there.
 * A flight below it is over, which spares a high bank the long fall to the map's end.
 */
function lowestHold(map: TileMap, lipCol: number): number {
  for (let row = map.rows - 1; row > 0; row--) {
    for (let col = lipCol; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (isOneWay(ch) || isRigging(ch) || (isSolid(ch) && !isSolid(tileAt(map, col, row - 1)))) return (row + 1) * TILE
    }
  }
  return 0
}

/**
 * Run one launch forward and report whether it reaches the far side of the pit, or a net past its near lip.
 * World 4's forces are applied each frame as the sim does (water suspends gravity, a blade or a live
 * eel hurts); the flight starts at the clock `phase` the sweep is trying. A Super Pip survives one
 * hit, shrinking to Small and winning the game's invulnerability window, as the sim does; a Small Pip
 * dies. A water column may carry the flight up a tall shaft, so the flight runs longer there.
 */
function crosses(
  map: TileMap,
  launch: LaunchState,
  lipX: number,
  farLeft: number,
  up: boolean,
  lost: number,
  zones: readonly ForceZone[],
  phase: number,
  maxFlight: number,
): boolean {
  const player = createPlayer(launch.x, launch.y, tierHeight(launch.tier))
  player.vx = launch.vx
  // A sprint launch needs a full meter, or `stepPlayer` clamps the speed back down to a run.
  player.meter = Math.abs(launch.vx) >= SPRINT_MAX ? METER_MAX : 0
  player.vy = launch.vy
  player.grounded = launch.kind === 'ground' && launch.vy === 0
  let superAlive = launch.tier === 'super'
  let invuln = 0
  let anchorX = player.x
  let anchorY = player.y
  let still = 0

  const input = { left: false, right: true, jump: true, jumpPressed: false, sprint: true, up }
  for (let i = 0; i < maxFlight; i++) {
    const frame = phase + i
    const box = { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
    const inWater = zones.length > 0 && (zoneOfKind(box, zones, 'water') !== null || zoneOfKind(box, zones, 'flowing-water') !== null)
    stepPlayer(player, input, map, [], inWater ? 0 : undefined)
    if (zones.length > 0) {
      // The forces always act — water still floats him, a current still carries him while he is
      // invulnerable; only the hit is ignored for the `INVULN_F` frames after one landed.
      const hit = applyForcesToPip(player, zones, map, frame, [], false, 0).hit
      if (invuln > 0) invuln -= 1
      else if (hit) {
        if (!superAlive) return false
        // A hit on a Super Pip shrinks him to Small and leaves him invulnerable for `INVULN_F` frames.
        superAlive = false
        const smallH = tierHeight('small')
        player.y += player.h - smallH
        player.h = smallH
        invuln = INVULN_F
      }
    }
    if (player.y > lost) return false
    if (player.climb) return player.x + PLAYER_W > lipX
    // Standing on solid ground past the pit's far lip: the pit has been crossed.
    if (player.grounded && player.x + PLAYER_W > farLeft) return true
    // A flight that has stopped making progress is over: a Pip bobbing on still water, or one held
    // against a wall. A water shaft or a current keeps him moving, so its flight runs on.
    if (Math.abs(player.x - anchorX) <= 1 && Math.abs(player.y - anchorY) <= 2) still += 1
    else {
      anchorX = player.x
      anchorY = player.y
      still = 0
    }
    if (still >= STILL_FLIGHT_F) return false
  }
  return false
}

/**
 * Which part of the launch columns one `sweepNoEcho` call sweeps. The parts together are the whole
 * sweep: every launch column goes to exactly one part (`(x - fromX) % count === index`), so the
 * attempts of all parts add up to the one-call sweep's.
 */
export interface SweepPart {
  readonly index: number
  readonly count: number
}

/**
 * Sweep every launch state on the approach to `pit`. `reachPx` bounds how far back the sweep looks:
 * a launch further from the far lip than a sprint jump carries cannot reach it, so nothing beyond
 * that radius can be a bypass. `part` sweeps only one part of the launch columns (default: all).
 */
export function sweepNoEcho(map: TileMap, pit: Pit, reachPx: number = maxJumpReach(), part: SweepPart = { index: 0, count: 1 }): BypassSweep {
  const { top, lipCol } = nearLip(map, pit)
  const lipX = lipCol * TILE
  const farLeft = (pit.lastCol + 1) * TILE
  const fromX = Math.max(0, Math.round(lipX - reachPx))

  const clears: LaunchState[] = []
  let attempts = 0
  const up = hasNet(map)
  const zones = findForceZones(map)
  // A water or flowing-water column holds a falling Pip and floats him back up, so the lowest floor
  // past the lip is no longer where a flight is over: only falling out of the map is.
  const heldByWater = zones.some((z) => z.kind === 'water' || z.kind === 'flowing-water' || z.kind === 'spark-eel')
  const lost = heldByWater ? map.rows * TILE : lowestHold(map, lipCol)
  const maxFlight = heldByWater ? MAX_WATER_FLIGHT_F : MAX_FLIGHT_F
  const phases = phaseOffsets(zones)

  for (let x = fromX; x <= lipX - PLAYER_W; x++) {
    if ((x - fromX) % part.count !== part.index) continue
    for (const tier of TIERS) {
      const h = tierHeight(tier)
      for (const vx of SPEEDS) {
        for (const vy of LAUNCH_VELOCITIES) {
          const launch: LaunchState = { kind: 'ground', x, y: top - h, vx, vy, tier }
          for (const phase of phases) {
            attempts += 1
            if (crosses(map, launch, lipX, farLeft, up, lost, zones, phase, maxFlight)) {
              clears.push(launch)
              break
            }
          }
        }
        // A bounce needs horizontal speed to be worth simulating; standing still gains nothing.
        if (vx === 0) continue
        for (const above of BOUNCE_HEIGHTS) {
          const launch: LaunchState = { kind: 'bounce', x, y: top - h - above, vx, vy: -STOMP_BOUNCE, tier }
          for (const phase of phases) {
            attempts += 1
            if (crosses(map, launch, lipX, farLeft, up, lost, zones, phase, maxFlight)) {
              clears.push(launch)
              break
            }
          }
        }
      }
    }
  }

  return { attempts, clears, reachPx }
}
