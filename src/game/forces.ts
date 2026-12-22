// World 4's four environmental forces, from the game description's world 4 section
// (`spec/world-4-forces.md`). Each force acts on Pip and on a live Echo. The constants below are the
// numbers the spec's table quotes, and `forces.test.ts` asserts them against that file, so a tuning
// change without the spec fails the suite.
//
// Pure and DOM-free: a zone's effect is a function of the box and the frame, so the fixed step stays
// deterministic. No shipped level places a force tile, so every golden replay is unaffected.

import { EPS, PLAYER_W, TILE } from '../physics/constants.ts'
import { moveBox, type Box } from '../physics/collision.ts'
import type { Echo } from '../echo/echo.ts'
import {
  CONVEYOR_LEFT,
  CONVEYOR_RIGHT,
  SAW_BLADE,
  WATER,
  WIND_LEFT,
  WIND_RIGHT,
  tileAt,
  type TileMap,
} from '../physics/tilemap.ts'

export type ForceKind = 'wind' | 'water' | 'conveyor' | 'saw-blade'

/** Wind pushes Pip this far along the wind, px/f. */
export const WIND_PIP_PX_F = 0.25
/** Wind drifts a static Echo this far, px/f. */
export const WIND_ECHO_DRIFT_PX_F = 0.25
/** Wind accelerates a momentum Echo by this much, px/f². */
export const WIND_ECHO_ACCEL_PX_F2 = 0.09375
/** Water floats Pip up at this speed, px/f. */
export const WATER_PIP_FLOAT_PX_F = 0.5
/** Water floats an Echo up at this speed, px/f. */
export const WATER_ECHO_FLOAT_PX_F = 0.5
/** A conveyor carries Pip at this speed, px/f. */
export const CONVEYOR_PIP_SPEED_PX_F = 1
/** A conveyor carries a static Echo at this speed, px/f. */
export const CONVEYOR_ECHO_SPEED_PX_F = 1
/** A conveyor accelerates a momentum Echo by this much, px/f². */
export const CONVEYOR_ECHO_ACCEL_PX_F2 = 1
/** A saw blade's contact is one hit, the same as an enemy's. */
export const SAW_DAMAGE = 1
/** One blade cycle: cutting for `SAW_CUT_F` frames, retracted for the rest. */
export const SAW_PERIOD_F = 90
export const SAW_CUT_F = 45

/** A rectangular field of one force, built from the level's tiles once at load. */
export interface ForceZone {
  readonly kind: ForceKind
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** +1 right, -1 left. Wind and conveyors read it; water and a blade do not. */
  readonly dir: 1 | -1
  /** A fixed per-zone phase in frames, so a row of blades or belts can be staggered. */
  readonly phase: number
}

export interface ForceField {
  readonly zones: readonly ForceZone[]
}

/** Every force character and what it is. The conveyor characters are solid — a belt is a floor. */
const CHARS: readonly (readonly [string, ForceKind, 1 | -1])[] = [
  [WIND_RIGHT, 'wind', 1],
  [WIND_LEFT, 'wind', -1],
  [WATER, 'water', 1],
  [CONVEYOR_RIGHT, 'conveyor', 1],
  [CONVEYOR_LEFT, 'conveyor', -1],
  [SAW_BLADE, 'saw-blade', 1],
]

/**
 * Read the level's force zones. Each row's run of one force character becomes one zone, so a flooded
 * room is one zone per row rather than one per tile. Called once at level load, never per frame.
 */
export function findForceZones(map: TileMap): ForceZone[] {
  const zones: ForceZone[] = []
  for (let row = 0; row < map.rows; row++) {
    let col = 0
    while (col < map.cols) {
      const ch = tileAt(map, col, row)
      const spec = CHARS.find(([c]) => c === ch)
      if (spec === undefined) {
        col += 1
        continue
      }
      let end = col + 1
      while (end < map.cols && tileAt(map, end, row) === ch) end += 1
      zones.push({
        kind: spec[1],
        dir: spec[2],
        phase: 0,
        x: col * TILE,
        y: row * TILE,
        w: (end - col) * TILE,
        h: TILE,
      })
      col = end
    }
  }
  return zones
}

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
function overlapsBox(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/** No platforms and no dynamic solids: the shape every force move that has nothing extra to read passes. */
const NO_BOXES: readonly Box[] = []

/** One bit per force kind, so a frame applies each kind at most once (zones are one per row). */
function kindBit(kind: ForceKind): number {
  switch (kind) {
    case 'wind':
      return 1
    case 'water':
      return 2
    case 'conveyor':
      return 4
    case 'saw-blade':
      return 8
  }
}

/** The first zone of one kind the box overlaps, or null. */
export function zoneOfKind(box: Box, zones: readonly ForceZone[], kind: ForceKind): ForceZone | null {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    if (z.kind === kind && overlapsBox(box, z)) return z
  }
  return null
}

/** True while a blade is in its cutting half of the cycle. */
export function sawCutting(zone: ForceZone, frame: number): boolean {
  const t = (((frame + zone.phase) % SAW_PERIOD_F) + SAW_PERIOD_F) % SAW_PERIOD_F
  return t < SAW_CUT_F
}

/**
 * Move an Echo by a force. A wall contact zeroes its speed, exactly as the momentum carry does, so a
 * forced Echo cannot tunnel a one-tile wall. `solids` are the frame's dynamic solids (shut doors,
 * extended pistons), so a force cannot push the Echo through one.
 */
function moveEcho(echo: Echo, dx: number, dy: number, map: TileMap, solids: readonly Box[]): void {
  if (dx === 0 && dy === 0) return
  const beforeX = echo.x
  const moved = moveBox(echo, dx, dy, map, NO_BOXES, solids)
  echo.prevX = beforeX
  echo.x = moved.x
  echo.y = moved.y
  if (echo.vx !== undefined && (moved.hitLeft || moved.hitRight)) echo.vx = 0
}

/**
 * Apply every zone the Echo overlaps this frame. A static Echo (no `vx`) is displaced by the force; a
 * momentum Echo (a `vx`, even 0) has its speed changed instead — that is the world 2 rule and the
 * reason the two states answer a force differently. A zone is one row of tiles, so an Echo spanning
 * two rows overlaps two zones of the same kind; each kind applies at most once a frame.
 *
 * Returns true when a saw blade destroyed the Echo this frame; the caller drops it from the field.
 */
export function applyForcesToEcho(
  echo: Echo,
  zones: readonly ForceZone[],
  map: TileMap,
  frame: number,
  solids: readonly Box[] = NO_BOXES,
): boolean {
  let applied = 0
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    const bit = kindBit(z.kind)
    if ((applied & bit) !== 0) continue
    // A belt carries what stands on it, so a touching Echo counts: its box ends exactly at the
    // belt's top and never overlaps it.
    const onBelt =
      z.kind === 'conveyor' &&
      Math.abs(echo.y + echo.h - z.y) <= 0.5 &&
      echo.x + echo.w > z.x + EPS &&
      echo.x < z.x + z.w - EPS
    if (!onBelt && !overlapsBox(echo, z)) continue
    applied |= bit
    switch (z.kind) {
      case 'wind':
        if (echo.vx === undefined) moveEcho(echo, WIND_ECHO_DRIFT_PX_F * z.dir, 0, map, solids)
        else echo.vx += WIND_ECHO_ACCEL_PX_F2 * z.dir
        break
      case 'conveyor':
        if (echo.vx === undefined) moveEcho(echo, CONVEYOR_ECHO_SPEED_PX_F * z.dir, 0, map, solids)
        else echo.vx += CONVEYOR_ECHO_ACCEL_PX_F2 * z.dir
        break
      case 'water':
        moveEcho(echo, 0, -WATER_ECHO_FLOAT_PX_F, map, solids)
        break
      case 'saw-blade':
        if (sawCutting(z, frame)) return true
        break
    }
  }
  return false
}

/** The player box the force pass moves. Reused, so the fixed step allocates nothing. */
const PIP_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/** What a force pass did to Pip this frame. */
export interface PipForceResult {
  /** A blade's cutting edge touched him. */
  readonly hit: boolean
  /** The player box ended inside water, so the caller suspends gravity next frame. */
  readonly inWater: boolean
}

/** The one result object `applyForcesToPip` writes and returns, so the fixed step allocates nothing. */
const PIP_RESULT = { hit: false, inWater: false }

/**
 * Where a warp to this Echo would land: the Echo's own top-left. A force moves the Echo, so it moves
 * the warp destination with it. The warp input itself is the world 3 task's.
 */
export function warpLanding(echo: { readonly x: number; readonly y: number }): { x: number; y: number } {
  return { x: echo.x, y: echo.y }
}

/**
 * Apply every zone the player overlaps, after his own step. Wind pushes, water lifts, a conveyor
 * carries a standing player and a blade hits. Each move goes through `moveBox`, so a force cannot
 * push him through a wall or a dynamic solid. A zone is one row of tiles, so a box spanning two rows
 * overlaps two zones of the same kind; each kind applies at most once a frame, at the spec's speed.
 *
 * The water lift is the whole of his vertical motion there: the caller suspends gravity in water and
 * this pass zeroes `vy`, so the 0.5 px/f displacement is not doubled by the next step's own move.
 */
export function applyForcesToPip(
  p: { x: number; y: number; vx: number; vy: number; h: number; grounded: boolean },
  zones: readonly ForceZone[],
  map: TileMap,
  frame: number,
  solids: readonly Box[] = NO_BOXES,
): PipForceResult {
  let hit = false
  let inWater = false
  let applied = 0
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    const bit = kindBit(z.kind)
    if ((applied & bit) !== 0) continue
    PIP_BOX.x = p.x
    PIP_BOX.y = p.y
    PIP_BOX.h = p.h
    // A belt carries only a player standing on its top, whose box never overlaps the solid belt.
    const onBelt =
      z.kind === 'conveyor' &&
      p.grounded &&
      Math.abs(p.y + p.h - z.y) <= 0.01 &&
      p.x + PLAYER_W > z.x + EPS &&
      p.x < z.x + z.w - EPS
    if (!onBelt && !overlapsBox(PIP_BOX, z)) continue
    applied |= bit
    switch (z.kind) {
      case 'wind': {
        const moved = moveBox(PIP_BOX, WIND_PIP_PX_F * z.dir, 0, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
      case 'water': {
        inWater = true
        const moved = moveBox(PIP_BOX, 0, -WATER_PIP_FLOAT_PX_F, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        // The displacement above is the whole float; zeroing vy keeps the next step's own move from
        // adding to it, and the caller's fall cap holds gravity off while he is in water.
        p.vy = 0
        break
      }
      case 'conveyor': {
        if (!onBelt) break
        const moved = moveBox(PIP_BOX, CONVEYOR_PIP_SPEED_PX_F * z.dir, 0, map, NO_BOXES, solids)
        p.x = moved.x
        p.y = moved.y
        break
      }
      case 'saw-blade':
        if (sawCutting(z, frame)) hit = true
        break
    }
  }
  PIP_RESULT.hit = hit
  PIP_RESULT.inWater = inWater
  return PIP_RESULT
}
