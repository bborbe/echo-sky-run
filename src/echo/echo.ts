import { groundUnder, overlapsSolid, type Box } from '../physics/collision.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import type { TileMap } from '../physics/tilemap.ts'

/** The Echo stays solid for 240 frames, then is removed. */
export const ECHO_LIFE_F = 240
/** The lifetime assist stretches the Echo to 360 frames. */
export const ECHO_LIFE_ASSIST_F = 360

/** The Echo's life for a run: 360 with the lifetime assist on, 240 otherwise. */
export function echoLifeFor(longEcho: boolean): number {
  return longEcho ? ECHO_LIFE_ASSIST_F : ECHO_LIFE_F
}
/** Frames at the end of its life during which it blinks. */
export const ECHO_BLINK_F = 60
/** One mid-air Echo per airtime; the charge refreshes only on solid ground. */
export const ECHO_AIR_CHARGES = 1
/** The Echo's collision shape: a thin one-way top at the player's feet. */
export const ECHO_W = 32
export const ECHO_H = 4

/**
 * The Echo's top edge sits exactly at the player's feet, and it is deliberately WIDER than he is.
 * At exactly PLAYER_W the player covers the platform edge to edge, so any residual landing velocity
 * — friction needs ~48 frames to bleed off a sprint — carries him off it within a few frames. That
 * is the "I slide off them" report, and the margin is the fix.
 */
export function echoBoxAt(player: Box): Box {
  return { x: player.x - (ECHO_W - PLAYER_W) / 2, y: player.y + player.h, w: ECHO_W, h: ECHO_H }
}

/**
 * An Echo is its own collision box, so the physics step can use the live list directly instead of
 * copying it into fresh platform objects every frame — the performance budget allows no per-frame
 * allocation.
 */
export interface Echo {
  /** Mutable, unlike `Box`: a momentum Echo moves, and the step writes its new position back. */
  x: number
  y: number
  /**
   * `x` at the previous fixed step. The painter blends it into `x` by the same `alpha` it blends
   * Pip's own position by, so a moving Echo is drawn on the cadence he is. Without it the platform
   * snaps once per fixed step while the rider glides, and the two shimmer against each other on any
   * display faster than the sim. `placeEcho` sets it and `stepSim` stamps it every frame before the
   * movers run, so an Echo that does not move this frame has `prevX === x`; the optional type only
   * covers a hand-built fixture, which the painter draws at `x`.
   */
  prevX?: number
  readonly w: number
  readonly h: number
  /** Frames of life left. Reaching 0 removes the Echo. */
  life: number
  /**
   * The life it was placed with. The renderer reads it for the spawn flash window, so a 360 f Echo
   * flashes for its first frames rather than for the first 120 of them. Absent on a fixture that
   * predates the assist, and then `ECHO_LIFE_F` is assumed.
   */
  readonly maxLife?: number
  /**
   * Horizontal speed in px/frame, set at placement from Pip's own speed when the level opts into the
   * momentum Echo (`SimRules.momentumEcho`). Absent on a static Echo — world 1's — and zeroed when it
   * hits a wall.
   */
  vx?: number
}

export interface EchoField {
  echoes: Echo[]
  /** Mid-air placements left. */
  airCharges: number
}

export function createEchoField(): EchoField {
  return { echoes: [], airCharges: ECHO_AIR_CHARGES }
}

/**
 * True when a placement from this player box would be accepted.
 *
 * `oneAtATime` is the one-Echo cap, and it is **off by default**. Enforcing it globally rewrites every
 * shipped route that places a second Echo while the first is still alive — 1-3's three-Echo climb, the
 * two-lift autopilot profile and 1-1's learned policy all stop clearing (21 tests, measured) — so it
 * ships as a rule a level opts into. The Echo gym's station 4 is the one that turns it on; adopting it
 * in world 1 needs those routes re-authored.
 */
export function canPlaceEcho(
  field: EchoField,
  player: Box,
  map: TileMap,
  oneAtATime = false,
): boolean {
  if (field.airCharges <= 0) return false
  if (oneAtATime && field.echoes.length > 0) return false
  return !overlapsSolid(echoBoxAt(player), map)
}

/**
 * Place an Echo at the player's feet. False when refused: no charge, a live Echo when `oneAtATime` is
 * on, or the spot is inside a wall. `lifeFrames` is the lifetime assist's value — the caller passes
 * `echoLifeFor(...)`; the default is the shipped 240 f.
 *
 * `momentumVx` is the world 2 momentum rule: the level passes Pip's horizontal speed on this frame and
 * the Echo keeps it for its lifetime until a wall zeroes it. `null` (the default) places the static
 * Echo every world 1 level and golden replay expects.
 */
export function placeEcho(
  field: EchoField,
  player: Box,
  map: TileMap,
  lifeFrames: number = ECHO_LIFE_F,
  oneAtATime = false,
  momentumVx: number | null = null,
  maxEchoes: number = Infinity,
): boolean {
  if (!canPlaceEcho(field, player, map, oneAtATime)) return false
  // The Echo Goggles' budget: a placement past the cap is accepted and evicts the oldest live Echo
  // (FIFO), which is the game description's "2 Echoes, a third replaces the oldest". `oneAtATime` is
  // the *refusing* cap the Echo gym uses; the two are separate rules and no level sets both. `shift`
  // compacts in place, so this stays allocation-free like `tickEchoes`.
  if (field.echoes.length >= maxEchoes) field.echoes.shift()
  const box = echoBoxAt(player)
  const echo: Echo = { x: box.x, y: box.y, prevX: box.x, w: ECHO_W, h: ECHO_H, life: lifeFrames, maxLife: lifeFrames }
  if (momentumVx !== null && momentumVx !== 0) echo.vx = momentumVx
  field.echoes.push(echo)
  field.airCharges -= 1
  return true
}

/**
 * Age every Echo by one frame and drop the expired ones. Compacting in place rather than filtering
 * keeps the per-frame path allocation-free; `filter` would build a new array on every frame.
 */
export function tickEchoes(field: EchoField): void {
  const echoes = field.echoes
  let live = 0
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    e.life -= 1
    if (e.life > 0) echoes[live++] = e
  }
  echoes.length = live
}

/**
 * The Echoes as collision platforms, for the physics step. The live list is returned as-is: an Echo
 * carries its own box, so this is a view and not a copy.
 */
export function echoPlatforms(field: EchoField): readonly Box[] {
  return field.echoes
}

/** An Echo blinks for its last ECHO_BLINK_F frames. */
export function isBlinking(e: Echo): boolean {
  return e.life <= ECHO_BLINK_F
}

/** Frames the Echo key must be held before it warps instead of placing. Tuned at play gate 1. */
export const WARP_HOLD_F = 12

/**
 * The Echo a warp would return to: the most recently placed live Echo, or null when none is alive.
 *
 * "Newest" is placement order, not proximity — `placeEcho` pushes and `tickEchoes` compacts in place,
 * so the live list stays in placement order and the last entry is the newest. This is world 3's
 * `W1 — Newest Echo only`.
 */
export function warpTarget(field: EchoField): Echo | null {
  const echoes = field.echoes
  return echoes.length === 0 ? null : echoes[echoes.length - 1]
}

/**
 * True when any of `solids` overlaps `box`. A piston's rod and a closed door are the moving solids a
 * level supplies; they are not in the tile map, so the tile check alone cannot see them.
 */
function overlapsAny(box: Box, solids: readonly Box[]): boolean {
  for (const solid of solids) {
    if (
      box.x + box.w > solid.x &&
      box.x < solid.x + solid.w &&
      box.y + box.h > solid.y &&
      box.y < solid.y + solid.h
    ) {
      return true
    }
  }
  return false
}

/**
 * The point a world 3 tether is drawn to: the newest live Echo's top centre, or null when no warp is
 * available. It reads `canWarp`, the same predicate the warp itself reads, so a spot a rod or a door
 * has moved into draws nothing — the line never offers a warp the rule would refuse (`W5`).
 */
export function warpTargetPoint(
  field: EchoField,
  map: TileMap,
  solids: readonly Box[] = [],
  playerH: number = PLAYER_H,
): { x: number; y: number } | null {
  if (!canWarp(field, map, solids, playerH)) return null
  const target = warpTarget(field)
  return target === null ? null : { x: target.x + target.w / 2, y: target.y }
}

/**
 * The player box a warp to this Echo arrives in: its feet on the Echo's top edge, its body the
 * `playerH` tall box standing there. The Echo's own box is only the 4 px platform under the feet, so
 * the box that must be free is this one — a solid in the body space above the platform would leave
 * Pip inside it.
 */
function arrivalBox(echo: Echo, playerH: number): Box {
  return {
    x: echo.x + (ECHO_W - PLAYER_W) / 2,
    y: echo.y - playerH,
    w: PLAYER_W,
    h: playerH,
  }
}

/** True when the spot a warp would arrive in is free: the Echo's platform and Pip's body box both. */
function warpSpotFree(target: Echo, map: TileMap, solids: readonly Box[], playerH: number): boolean {
  if (overlapsSolid(target, map) || overlapsAny(target, solids)) return false
  const arrival = arrivalBox(target, playerH)
  return !overlapsSolid(arrival, map) && !overlapsAny(arrival, solids)
}

/**
 * True when a warp would be accepted: an Echo is alive and its box is still free.
 *
 * A piston, door or one-way tile that has moved into the Echo's box since it was placed refuses the
 * warp (`W4`), and so does a hold with no Echo alive. The tether is drawn on exactly this predicate
 * (`W5`), so what the player sees and what the rule allows cannot disagree.
 *
 * `solids` carries the frame's dynamic solids — a rod that has risen into the box, a door that has
 * closed — which the tile map cannot express. The caller passes every dynamic solid, including one
 * its own player collision has stepped aside for, so a closed door or wall always refuses a warp
 * into it. The arrival box (Pip standing on the Echo) is tested too, so a warp can never seat him
 * inside something solid above the platform.
 */
export function canWarp(
  field: EchoField,
  map: TileMap,
  solids: readonly Box[] = [],
  playerH: number = PLAYER_H,
): boolean {
  const target = warpTarget(field)
  return target !== null && warpSpotFree(target, map, solids, playerH)
}

/**
 * Consume the warp's target and return the player box Pip arrives in; null when the warp is refused.
 *
 * A refused warp consumes nothing — an attempt at a blocked Echo must not eat it. The arrival box
 * inverts `echoBoxAt`: Pip's feet sit on the Echo's top edge, the spot he stood on to place it.
 *
 * Zeroing the arrival velocity is the caller's job (`W3 — Zero velocity on arrival`): the sim owns
 * Pip's state, and a helper that wrote it would be a second owner of the same rule.
 */
export function consumeWarp(field: EchoField, map: TileMap, playerH: number, solids: readonly Box[] = []): Box | null {
  if (!canWarp(field, map, solids, playerH)) return null
  const target = field.echoes.pop()
  if (target === undefined) return null
  return arrivalBox(target, playerH)
}

/**
 * Refill the mid-air charge — on solid ground only. Standing on an Echo is `platform` ground and does
 * not refresh it, which is what stops an Echo staircase from being self-sustaining.
 *
 * The recharge assist lifts that: with it on, Echo-platform ground refills the charge too. The rule
 * stays here, not in storage — the caller passes the assist in.
 */
export function refreshAirCharges(
  field: EchoField,
  player: Box,
  map: TileMap,
  platforms: readonly Box[],
  rechargeOnPlatform = false,
): void {
  const ground = groundUnder(player, map, platforms)
  if (ground === 'tile' || (rechargeOnPlatform && ground === 'platform')) {
    field.airCharges = ECHO_AIR_CHARGES
  }
}
