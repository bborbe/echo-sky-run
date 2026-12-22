// Physics tuning, from the Echo Sky Run game description § 5 (Super Mario World derived).
// Every value is per frame at the fixed 60 Hz step: time enters the simulation only as DT, and no
// module under src/physics/ may read a clock, a random source or the DOM.

/** The fixed simulation step, in seconds. */
export const DT = 1 / 60

/** Tile edge in logical pixels. The canvas is 256x224, i.e. 16x14 tiles. */
export const TILE = 16

/** Player hitbox in logical pixels. The default is the tierless box the physics tests use. */
export const PLAYER_W = 12
export const PLAYER_H = 16

/** Pip's hitbox by power tier, from the game description § 4. */
export const SMALL_W = 12
export const SMALL_H = 14
export const SUPER_W = 12
export const SUPER_H = 26

export const WALK_MAX = 1.25
export const RUN_MAX = 2.25
export const SPRINT_MAX = 3.0

/** The P-meter: 0..112, +2 per frame while running at max speed. */
export const METER_MAX = 112
export const METER_GAIN = 2

export const ACCEL = 0.09375
export const FRICTION = 0.0625

/**
 * Friction while standing on a ghost Echo. A landing carries its speed onto the platform, and at the
 * ground value a sprint needs ~72 px to stop — far more than a foothold has. The Echo grips instead,
 * which is both the fix and the fiction: it is a solid copy of Pip, not ice.
 *
 * At 1.5 a release from RUN_MAX (2.25) stops in 2 frames, travelling 0.75 px, and from a sprint (3.0)
 * in 2 frames, 1.5 px, so a runner who lets go on the 32 px top stays on it — and nothing has to pin
 * him there.
 */
export const PLATFORM_FRICTION = 1.5

/** Gravity while rising with jump held, and in every other case. The pair is the variable jump. */
export const GRAVITY_HELD = 0.1875
export const GRAVITY_FALL = 0.375
export const MAX_FALL = 4

export const JUMP_V = 5.0
export const JUMP_V_SPRINT = 5.75

/** Frames after leaving the ground in which a jump still counts. */
export const COYOTE_F = 6
/** Frames a jump press is remembered while airborne, waiting for the ground. */
export const JUMP_BUFFER_F = 6

/**
 * How far a rising Pip may be nudged sideways to slip past a ceiling corner. Clipping a block by a
 * pixel or two should not stop a jump; the platformer guide's budget is 4 px, and going further
 * would let a player pass through gaps the level meant to be solid.
 */
export const CORNER_CORRECTION_PX = 4

/**
 * Rigging (the rope-net tile `R`): how fast Pip climbs in any direction while holding on, and the
 * sideways speed a jump off the net leaves with. Both are dyadic so a climbing position stays on the
 * exact-search lattice (`reachability.ts`).
 */
export const CLIMB_SPEED = 1.25
export const JUMP_OFF_VX = 2.0

/** Float tolerance for tile-edge comparisons. */
export const EPS = 1e-9
