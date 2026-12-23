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
import { applyForcesToPip, findForceZones, zoneOfKind, type ForceZone } from '../game/forces.ts'
import type { PowerTier } from '../game/power.ts'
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
 * eel ends the flight); a launch can wait on the lip, so the clock starts at frame 0 — the fan's
 * rightward blow, the eel's calm.
 */
function crosses(
  map: TileMap,
  launch: LaunchState,
  lipX: number,
  farLeft: number,
  up: boolean,
  lost: number,
  zones: readonly ForceZone[],
): boolean {
  const player = createPlayer(launch.x, launch.y, tierHeight(launch.tier))
  player.vx = launch.vx
  // A sprint launch needs a full meter, or `stepPlayer` clamps the speed back down to a run.
  player.meter = Math.abs(launch.vx) >= SPRINT_MAX ? METER_MAX : 0
  player.vy = launch.vy
  player.grounded = launch.kind === 'ground' && launch.vy === 0

  const input = { left: false, right: true, jump: true, jumpPressed: false, sprint: true, up }
  for (let frame = 0; frame < MAX_FLIGHT_F; frame++) {
    const box = { x: player.x, y: player.y, w: PLAYER_W, h: player.h }
    const inWater = zones.length > 0 && (zoneOfKind(box, zones, 'water') !== null || zoneOfKind(box, zones, 'flowing-water') !== null)
    stepPlayer(player, input, map, [], inWater ? 0 : undefined)
    if (zones.length > 0) {
      if (applyForcesToPip(player, zones, map, frame, [], false, 0).hit) return false
    }
    if (player.y > lost) return false
    if (player.climb) return player.x + PLAYER_W > lipX
    // Standing on solid ground past the pit's far lip: the pit has been crossed.
    if (player.grounded && player.x + PLAYER_W > farLeft) return true
  }
  return false
}

/**
 * Sweep every launch state on the approach to `pit`. `reachPx` bounds how far back the sweep looks:
 * a launch further from the far lip than a sprint jump carries cannot reach it, so nothing beyond
 * that radius can be a bypass.
 */
export function sweepNoEcho(map: TileMap, pit: Pit, reachPx: number = maxJumpReach()): BypassSweep {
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

  for (let x = fromX; x <= lipX - PLAYER_W; x++) {
    for (const tier of TIERS) {
      const h = tierHeight(tier)
      for (const vx of SPEEDS) {
        for (const vy of LAUNCH_VELOCITIES) {
          attempts += 1
          const launch: LaunchState = { kind: 'ground', x, y: top - h, vx, vy, tier }
          if (crosses(map, launch, lipX, farLeft, up, lost, zones)) clears.push(launch)
        }
        // A bounce needs horizontal speed to be worth simulating; standing still gains nothing.
        if (vx === 0) continue
        for (const above of BOUNCE_HEIGHTS) {
          attempts += 1
          const launch: LaunchState = { kind: 'bounce', x, y: top - h - above, vx, vy: -STOMP_BOUNCE, tier }
          if (crosses(map, launch, lipX, farLeft, up, lost, zones)) clears.push(launch)
        }
      }
    }
  }

  return { attempts, clears, reachPx }
}
