// The FISTS entrance: he drops in, stamps down, and his name goes up on a ribbon. Pure presentation
// — the fight's rules (`fists.ts`) are untouched by it, and the shell holds the fight until it ends.
//
// Once per visit: the field is built when the room loads, so a fresh field always starts with the
// entrance open, and a death's `respawn()` closes it for good — after a death the fight starts at once.

/** Frames the entrance lasts, unsloped. */
export const FISTS_ENTRANCE_F = 96
/** The frame his feet and fists reach the floor: the drop is over and the dust comes up. */
export const FISTS_ENTRANCE_LAND_F = 12
/** How far above his standing spot he starts the drop, in px. */
export const FISTS_ENTRANCE_DROP_PX = 96

/** How far below his standing spot he is drawn `frame` frames into the entrance (0 once landed). */
export function fistsEntranceDropDy(frame: number): number {
  if (frame >= FISTS_ENTRANCE_LAND_F) return 0
  const t = (FISTS_ENTRANCE_LAND_F - frame) / FISTS_ENTRANCE_LAND_F
  return -Math.round(FISTS_ENTRANCE_DROP_PX * t * t)
}

/** True once the entrance has run its whole length. */
export function fistsEntranceDone(frame: number): boolean {
  return frame >= FISTS_ENTRANCE_F
}
