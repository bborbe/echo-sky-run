// The Prism Keeper's entrance: the floor at his home place shakes and dust rises, he comes up out of the
// floor, settles, his crystal wall grows in front of him and his name goes up on a ribbon. Pure presentation
// — the fight's rules (`keeper.ts`) are untouched by it, and the shell holds the fight until it ends.
//
// Once per visit: the field is built when the room loads, so a fresh field always starts with the entrance
// open; a death's `respawn()` and the `?phase=` links close it for good — after a death the fight starts at
// once. Whoever steps the fight without the shell (a test, a tool) plays without the entrance (`stepWall`).

import { KEEPER_CAGE_RISE_F } from './keeper.ts'

/** Frames the entrance lasts. */
export const KEEPER_ENTRANCE_F = 96
/** The floor at his home place shakes and dust rises until here. */
export const KEEPER_ENTRANCE_SHAKE_F = 30
/** He is up out of the floor by here: 30 to 45 he rises. */
export const KEEPER_ENTRANCE_RISE_F = 45
/** He has settled by here: 45 to 60 he settles. */
export const KEEPER_ENTRANCE_SETTLE_F = 60
/** The first frame his crystal wall is at full height (the wall's rise window is 60 to 75). */
export const KEEPER_ENTRANCE_WALL_F = 71
/** The ribbon with his name goes up here, and stays to the end of the entrance: 60 to 96. */
export const KEEPER_ENTRANCE_RIBBON_F = 60
/** How far below his standing place he is drawn while he is wholly under the floor (the sink the dive uses). */
export const KEEPER_ENTRANCE_DEEP = 104

/** True once the entrance has run its whole length. */
export function keeperEntranceDone(frame: number): boolean {
  return frame >= KEEPER_ENTRANCE_F
}

/** How far below standing he is drawn `frame` frames into the entrance: under the floor until 30, rising out by 45. */
export function keeperEntranceSink(frame: number): number {
  if (frame < KEEPER_ENTRANCE_SHAKE_F) return KEEPER_ENTRANCE_DEEP
  if (frame >= KEEPER_ENTRANCE_RISE_F) return 0
  const t = (frame - KEEPER_ENTRANCE_SHAKE_F) / (KEEPER_ENTRANCE_RISE_F - KEEPER_ENTRANCE_SHAKE_F)
  return Math.round(KEEPER_ENTRANCE_DEEP * (1 - t) ** 1.8)
}

/**
 * The wall's own rise step: 0 before it grows, 1..12 while it grows — the cage walls' twelve frames, one step
 * a frame from 60 to 71 — and 12 once it stands, from 72 on (inside the entrance's 60 to 75 window).
 */
export function keeperEntranceWallStep(frame: number): number {
  if (frame < KEEPER_ENTRANCE_SETTLE_F) return 0
  return Math.min(KEEPER_CAGE_RISE_F, frame - KEEPER_ENTRANCE_SETTLE_F + 1)
}

/** The entrance's sounds, at the frames they happen; all of them the game's existing ones. */
export function keeperEntranceCue(
  frame: number,
): 'fists-wall' | 'fists-slam' | 'fists-step' | 'slab-turn' | 'fists-change' | null {
  // 1 is the first frame the entrance is drawn (frame 0 is before the first step): the floor starts to shake.
  if (frame === 1) return 'fists-wall'
  // He breaks up out of the floor.
  if (frame === KEEPER_ENTRANCE_SHAKE_F) return 'fists-slam'
  // His feet come down as he settles.
  if (frame === KEEPER_ENTRANCE_RISE_F) return 'fists-step'
  // Tons of crystal come up in front of him.
  if (frame === KEEPER_ENTRANCE_SETTLE_F) return 'slab-turn'
  // His name on the ribbon, a beat after the wall.
  if (frame === KEEPER_ENTRANCE_SETTLE_F + 12) return 'fists-change'
  return null
}
