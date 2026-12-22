// World 4's timed doors: a door that is solid while shut and passes Pip while open, on a fixed
// cycle. The game description's world 4 section states the cycle; this module is the whole of it.
//
// Pure and DOM-free. A door's state is a function of the frame and its own phase, so the fixed step
// stays deterministic and two runs of the same input see the same door.

import { EPS } from '../physics/constants.ts'
import type { Box } from '../physics/collision.ts'

/** A door is three tiles tall — the art is 16×48 — so its collision box matches what is drawn. */
export const TIMED_DOOR_W = 16
export const TIMED_DOOR_H = 48

/** One full cycle: open for `TIMED_DOOR_OPEN_F`, shut for the rest. */
export const TIMED_DOOR_PERIOD_F = 240
export const TIMED_DOOR_OPEN_F = 60

export interface TimedDoor {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** A fixed per-door phase offset, in frames, so a row of doors can be staggered. */
  readonly phase: number
}

export function createTimedDoor(x: number, y: number, phase = 0): TimedDoor {
  return { x, y, w: TIMED_DOOR_W, h: TIMED_DOOR_H, phase }
}

/** The frame's position in the door's own cycle, always in [0, period). */
export function timedDoorCycle(door: TimedDoor, frame: number): number {
  return (((frame + door.phase) % TIMED_DOOR_PERIOD_F) + TIMED_DOOR_PERIOD_F) % TIMED_DOOR_PERIOD_F
}

/** True while the door is open and a player may pass. */
export function timedDoorOpen(door: TimedDoor, frame: number): boolean {
  return timedDoorCycle(door, frame) < TIMED_DOOR_OPEN_F
}

/** True when the two boxes overlap on both axes. Touching exactly does not count. */
function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/**
 * Append every shut door to the solid list the player's collision reads. A shut door the player
 * already overlaps is left open: a door that shut on him would be resolved by `moveBox` snapping him
 * to its far edge, which is the eject the Echo doors already guard against.
 */
export function fillTimedDoors(
  doors: readonly TimedDoor[],
  frame: number,
  player: Box,
  out: Box[],
): void {
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]
    if (timedDoorOpen(door, frame)) continue
    if (overlaps(player, door)) continue
    out.push(door)
  }
}
