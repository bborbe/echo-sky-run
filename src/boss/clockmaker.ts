// The Clockmaker: one clock of 8 beats, 60 f each, one cycle 8 s (480 f). Beat k's tick is at cycle
// frame 60(k-1). Beats 1 to 3 carry one blow at Pip each: the first 42 f are the wind-up (shown in his
// body and on the floor where it will land), the blow lands at frame 42 and lasts to frame 60. Beat 4 he
// shows the answer (frames 180 to 240); beats 5 to 7 the key stands out and turns (frames 240 to 420);
// beat 8 he laughs and pulls it in. The cycle never waits for Pip and never changes with what he does,
// with one exception (room 4): the ghost holds the bellows' lever; while it holds and the key is out,
// his clock stands still and the key stays out (the ghost's own 240 f keep ticking).
//
// Pure rules, no DOM, no randomness, nothing allocated per step. One room per level (the rooms are
// joined into one fight by the model's full run): every room's numbers are named constants, and every
// number the concept page calls a first guess (G) is marked (G) here.

import { PLAYER_W, SPRINT_MAX, SUPER_H, WALK_MAX, SMALL_H, TILE } from '../physics/constants.ts'
import type { Box } from '../physics/collision.ts'
import { pendulumBob, pendulumDropPoints, PENDULUM, type PendulumBox } from '../game/pendulum.ts'

// --- The clock -------------------------------------------------------------------------------------

/** One beat, f. */
export const CM_BEAT_F = 60
/** Beats in one cycle. */
export const CM_BEATS = 8
/** One whole cycle, f: 8 s. */
export const CM_CYCLE_F = CM_BEAT_F * CM_BEATS
/** The wind-up: the first 42 f of an attacking beat, f (G). */
export const CM_WINDUP_F = 42
/** The blow lands at this frame of its beat and lasts to the beat's end (frame 60). */
export const CM_BLOW_AT = 42
/** Beat 4 begins: he shows the answer (frames 180 to 240). */
export const CM_SHOW_FROM = 180
/** Beats 5 to 7: the key stands out and turns (frames 240 to 420, 180 f). */
export const CM_KEY_FROM = 240
export const CM_KEY_TO = 420
/** Beat 8 begins: he laughs and pulls the key in (frames 420 to 480). */
export const CM_LAUGH_FROM = 420
/** The floor surface, row 12 of the 14-row room. */
export const CM_FLOOR_ROW = 12
export const CM_FLOOR_Y = CM_FLOOR_ROW * TILE

/** Which beat a cycle frame is on, 1 to 8. */
export function clockmakerBeat(cycleF: number): number {
  return Math.floor((((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F) / CM_BEAT_F) + 1
}

/** The cycle frame, 0 to 479. */
export function clockmakerCycleF(frame: number): number {
  return ((frame % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
}

/** True on the frames the key stands out and turns: cycle frames 240 to 419. */
export function clockmakerKeyOpen(cycleF: number): boolean {
  const f = clockmakerCycleF(cycleF)
  return f >= CM_KEY_FROM && f < CM_KEY_TO
}

// --- The rooms -------------------------------------------------------------------------------------

export type ClockmakerRoomId = 1 | 2 | 3 | 4

/** A room's fixed places, in level px. */
export interface ClockmakerRoomSpec {
  readonly room: ClockmakerRoomId
  /** The room's width and height in tiles. */
  readonly cols: number
  readonly rows: number
  /** Spawn and flag: where a death starts the room again. */
  readonly spawn: { readonly col: number; readonly row: number }
  /** The lamp's foot tile, right beside the flag. */
  readonly lamp: { readonly col: number; readonly row: number }
  /** The sign's tile. */
  readonly sign: { readonly col: number; readonly row: number }
  /** The Clockmaker's own place (his feet), x. */
  readonly bossX: number
  /** The winding key's box, top at its height above the floor. */
  readonly key: Box
  /** The height of the key's top above the floor, px. */
  readonly keyHeight: number
  /** Where the ghost goes: the place he shows on beat 4. */
  readonly mark: Box
  /** The way past him stays shut until the key is stomped: this box blocks it. */
  readonly barrier: Box
  /** The goal tile beyond the barrier (the flag of the next room in the joined fight). */
  readonly goal: { readonly col: number; readonly row: number }
  /** The beat that rests (room 1's beat 2), or 0 for none. */
  readonly restBeat: number
}

/** Room 1, The stool: 30 columns, flat floor. Hammer floor wave 4 px/f, stool at 56-72 px, key 120 px. */
export const CM_ROOM1: ClockmakerRoomSpec = {
  room: 1,
  cols: 30,
  rows: 14,
  spawn: { col: 2, row: 11 },
  lamp: { col: 3, row: 12 },
  sign: { col: 4, row: 11 },
  bossX: 25 * TILE + 8,
  key: { x: 21 * TILE + 8 - 12, y: CM_FLOOR_Y - 120, w: 24, h: 12 },
  keyHeight: 120,
  mark: { x: 21 * TILE + 8 - 16, y: CM_FLOOR_Y - 72, w: 32, h: 16 },
  barrier: { x: 27 * TILE, y: 0, w: TILE, h: CM_FLOOR_Y },
  goal: { col: 28, row: 11 },
  restBeat: 2,
}

/** Room 2, The tray: 34 columns, a pit of 18 tiles between two banks of 8. Cart and tray 1.25 px/f. */
export const CM_ROOM2: ClockmakerRoomSpec = {
  room: 2,
  cols: 34,
  rows: 14,
  spawn: { col: 2, row: 11 },
  lamp: { col: 3, row: 12 },
  sign: { col: 4, row: 11 },
  // The cart is not a fixed place: bossX is the near bank's mark (its x at frame 240).
  bossX: 8 * TILE,
  // 8 px further right than the first model: a braking ghost left over the pit (vx 0.19, the farthest
  // x 214.1 at height 25.9) could be jumped from to the key at 280..325 on 6 key frames; at 288..333
  // its stomp (x 269.7..281.7) misses the key.
  key: { x: 8 * TILE + 160, y: CM_FLOOR_Y - 64, w: 45, h: 12 },
  keyHeight: 64,
  mark: { x: 8 * TILE, y: CM_FLOOR_Y - 64, w: 32, h: 4 },
  barrier: { x: 32 * TILE, y: 0, w: TILE, h: CM_FLOOR_Y },
  goal: { col: 32, row: 11 },
  restBeat: 0,
}

/** Room 2: the cart and the tray glide at this speed, px/f (rule: the ghost's walk speed). */
export const CM2_CART_SPEED = 1.25
/** The near bank's mark: the pit's near edge (col 8), where the cart passes at frame 240. */
export const CM2_MARK_X = 8 * TILE
/** The pit's far edge: the far bank begins at col 26. */
export const CM2_FAR_X = 26 * TILE
/** Where he stands in room 2: on the far bank, clear of the pit's edge and of the key. */
export const CM2_BODY_X = 28 * TILE + 8
/** The cart's and tray's top, and the ghost's place: the top of a normal jump, px above the floor. */
export const CM2_HEIGHT = 64
/** The gear roll, px/f (G). */
export const CM2_GEAR_SPEED = 2
/** The gear's box: 12 x 12 px on the bank. */
export const CM2_GEAR_SIZE = 12
/** The blow beats: 1, 2 and 3. */
export const CM2_BLOW_BEATS = [1, 2, 3] as const
/** The cart's x at a cycle frame: on beat 4 it rolls back toward the near bank, reaches the mark at
 * frame 240, turns, and glides out beside the ghost. One cycle 480 f. */
export function cm2CartX(cycleF: number): number {
  const f = clockmakerCycleF(cycleF)
  const leg = (CM2_FAR_X - CM2_MARK_X) / CM2_CART_SPEED // 230.4 f
  if (f >= 240) {
    const u = f - 240
    return u <= leg ? CM2_MARK_X + u * CM2_CART_SPEED : CM2_FAR_X
  }
  // Left leg: pauses 9.6 f at the far bank, then rolls back to the mark at frame 240.
  const u = f - 9.6
  return u <= 0 ? CM2_FAR_X : CM2_FAR_X - Math.min(leg, u) * CM2_CART_SPEED
}

/** Where a gear is dropped for a Pip whose left edge is at `pipLeft`: the bank he stands on (any part
 * of him on it) and the launch x, or null when no part of him is on a bank (over the pit). */
export function cm2GearAim(pipLeft: number): { readonly dir: -1 | 1; readonly x: number } | null {
  if (pipLeft < CM2_MARK_X && pipLeft + 12 > 16) {
    return { dir: -1, x: Math.min(CM2_MARK_X - CM2_GEAR_SIZE, pipLeft + 24) }
  }
  if (pipLeft + 12 > CM2_FAR_X && pipLeft < 33 * TILE) {
    return { dir: 1, x: Math.max(CM2_FAR_X - CM2_GEAR_SIZE, pipLeft - 24) }
  }
  return null
}

/** The tray's x: beside the cart, at its height and speed. */
export function cm2TrayX(cycleF: number): number {
  return cm2CartX(cycleF)
}

/** Room 3: the 5-3 pendulum's pivot (col 14, row 2) and its phase: the bob's low passes fall at
 * cycle frames 2, 82, 162, 242, 322, 402 (internal frame = cycle frame + 38). */
export const CM3_PIVOT = { col: 14, row: 2, x: 14 * TILE + 8, y: 2 * TILE + 8 } as const
export const CM3_PHASE = 38
/** The pendulum's internal frame for a cycle frame: cycle frame + 38. */
export function cm3PendulumFrame(cycleF: number): number {
  return cycleF + CM3_PHASE
}
/** The low passes of the bob, every 80 f: 2, 82, 162, 242, 322, 402. */
export const CM3_LOW_PASSES = [2, 82, 162, 242, 322, 402] as const
/** The sweep blow at beat 3 (162) and the late sweep (322, the room's exception to rule 1). */
export const CM3_SWEEPS = [162, 322] as const
/** The explicit attack windows of room 3, [from, to) in cycle frames: the bob's touch and throw on
 * beats 1 and 2 (the low passes at 2 and 82), the beat 3 sweep (162 to 180, like every blow) and the
 * late sweep (322, the exception; 18 f like a blow). Nothing else hurts or throws, and nothing hurts
 * or throws while the key is out except the late sweep. */
export const CM3_TOUCH_WINDOWS: readonly (readonly [number, number])[] = [
  [0, 12],
  [73, 92],
]
/** The engine's pendulum throw: the same windows plus beat 3's blow (162 to 180); never while the
 * key is out (the late sweep at 322 is a floor sweep, not a throw). */
export const CM3_THROW_WINDOWS: readonly (readonly [number, number])[] = [
  [0, 12],
  [73, 92],
  [162, 180],
]
export const CM3_SWEEP_WINDOWS: readonly (readonly [number, number])[] = [
  [162, 180],
  [322, 340],
]
/** True when the bob may touch (hurt) Pip at this cycle frame: beats 1 and 2's low passes. */
export function cm3TouchAt(cycleF: number): boolean {
  const f = clockmakerCycleF(cycleF)
  for (const [a, b] of CM3_TOUCH_WINDOWS) if (f >= a && f < b) return true
  return false
}
/** True when the engine's pendulum may throw Pip at this cycle frame (the explicit throw windows). */
export function cm3ThrowAt(cycleF: number): boolean {
  const f = clockmakerCycleF(cycleF)
  for (const [a, b] of CM3_THROW_WINDOWS) if (f >= a && f < b) return true
  return false
}
/** True when the floor sweep is on at this cycle frame: 162 to 180 (beat 3's blow), and 322 to 340
 * (the late sweep, the room's exception) when `lateHurts` is true. */
export function cm3SweepAt(cycleF: number, lateHurts: boolean): boolean {
  const f = clockmakerCycleF(cycleF)
  if (f >= 162 && f < 180) return true
  return lateHurts && f >= 322 && f < 340
}
/** The strip the bob sweeps: cols 13 to 15 under the pivot. */
export const CM3_STRIP = { x: 13 * TILE, y: CM_FLOOR_Y - 8, w: 3 * TILE, h: 8 } as const
/** The set-down places: a ghost hanging left goes to the left end; one hanging right to the right end. */
export const CM3_LEFT_DROP = pendulumDropPoints({ x: CM3_PIVOT.x, y: CM3_PIVOT.y }).left
export const CM3_RIGHT_DROP = pendulumDropPoints({ x: CM3_PIVOT.x, y: CM3_PIVOT.y }).right
/** The key hangs 1 tile (16 px) under the set-down place (the right end), so a late warp still lands before 420. */
export const CM3_KEY_Y = CM3_RIGHT_DROP.y + 16
/** The well's bar walls: col 21 and the room's right wall col 27, full height, so no jump can climb in. */
export const CM3_WELL_FIRST = 20
export const CM3_WELL_LAST = 27
/** The mark: the strip under the pivot, where the bob's low pass takes the ghost (8-40 px up). */
export const CM3_MARK_LOW = 8
export const CM3_MARK_HIGH = 40

/** Room 3, The parcel: 28 columns, the 5-3 pendulum with its phase chosen for the 162 and 322 sweeps. */
/**
 * Room 2's low passage (Plan C): a solid block hangs from the ceiling over the pit, x 176..280 down to
 * y 97. The rider glides under it at the mark's height (head 17 px below the block small, 5 px big);
 * the full-jump tops hit it (small head 90, big 52). A jump from a standing ghost bumps it and falls
 * short of the key: at y 73..93 a one-frame tap jump (rise 22) from the braked ghost (108.1,128.3)
 * still glides under and lands on the key (f 280); at 97 the head (93.7) bumps. Key stays 288..333.
 */
export const CM2_PASSAGE = { x: 176, y: 0, w: 104, h: 97 } as const

export const CM_ROOM3: ClockmakerRoomSpec = {
  room: 3,
  cols: 28,
  rows: 14,
  // The flag stands left of the strip, in the bob's low zone: standing still is hit on beat 2. The
  // lamp is further left (col 9), so the way between the waiting spot (x 161) and the strip never
  // crosses it.
  spawn: { col: 11, row: 11 },
  lamp: { col: 9, row: 12 },
  sign: { col: 12, row: 11 },
  // The boss stands in the well under the right set-down place's middle.
  bossX: CM3_RIGHT_DROP.x + 16,
  // The key hangs 3 tiles (48 px) under the ghost's set-down place, in the well, centred on where the
  // warping player lands (the ghost's middle, 16 px in from its left edge).
  key: { x: CM3_RIGHT_DROP.x + 4, y: CM3_KEY_Y, w: 24, h: 12 },
  keyHeight: CM_FLOOR_Y - CM3_KEY_Y,
  // The mark: the strip under the pivot, where the bob's low pass takes the ghost.
  mark: { x: 13 * TILE, y: CM_FLOOR_Y - CM3_MARK_HIGH, w: 3 * TILE, h: CM3_MARK_HIGH - CM3_MARK_LOW },
  barrier: { x: 26 * TILE, y: 0, w: TILE, h: CM_FLOOR_Y },
  goal: { col: 26, row: 11 },
  restBeat: 0,
}

/** The bob's box at a cycle frame (the room 3 pendulum runs on the boss's clock, cycle + 38). */
const CM3_BOB: PendulumBox = { x: 0, y: 0, w: 0, h: 0 }
export function cm3Bob(cycleF: number): Box {
  pendulumBobInto3(cycleF, CM3_BOB)
  return { x: CM3_BOB.x, y: CM3_BOB.y, w: CM3_BOB.w, h: CM3_BOB.h }
}
function pendulumBobInto3(cycleF: number, out: PendulumBox): void {
  const at = pendulumBob({ x: CM3_PIVOT.x, y: CM3_PIVOT.y }, cm3PendulumFrame(cycleF))
  out.x = at.x
  out.y = at.y
  out.w = at.w
  out.h = at.h
}
void PENDULUM

/** Room 4, The bellows: 30 columns, flat floor, the near edge a drop 48 px behind the standing line. */
export const CM_ROOM4: ClockmakerRoomSpec = {
  room: 4,
  cols: 30,
  rows: 14,
  // The flag stands at the standing line (x 208, 48 px from the near edge); the lamp is BEHIND the
  // standing line (col 11, x 176..192), away from the way to the key, so a run to the key never
  // crosses it.
  spawn: { col: 13, row: 11 },
  lamp: { col: 11, row: 12 },
  sign: { col: 14, row: 11 },
  bossX: 28 * TILE + 8,
  key: { x: 26 * TILE, y: CM_FLOOR_Y - 64, w: 24, h: 12 },
  keyHeight: 64,
  // The outline stands where leaving the ghost really works: the release point at the standing line.
  mark: { x: 196, y: CM_FLOOR_Y - 36, w: 32, h: 20 },
  barrier: { x: 28 * TILE, y: 0, w: TILE, h: CM_FLOOR_Y },
  goal: { col: 28, row: 11 },
  restBeat: 0,
}

// --- Room 1: The stool -----------------------------------------------------------------------------

/** The hammer wave's speed along the floor, px/f (G). */
export const CM1_WAVE_SPEED = 4
/** The wave's height above the floor, px: a grounded Pip is hit, a jump clears it. */
export const CM1_WAVE_H = 10
/** The stool's top, px above the floor (G): the ghost goes between 56 and 72 px. */
export const CM1_STOOL_TOP = 64
/** The stool's height band the ghost must be left in, px above the floor (G). */
export const CM1_MARK_LOW = 56
export const CM1_MARK_HIGH = 72
/** The beats that carry the hammer blow: 1 and 3; beat 2 rests (the hammer rises again, no blow). */
export const CM1_BLOW_BEATS = [1, 3] as const

// --- Room 4: The bellows ---------------------------------------------------------------------------

/**
 * The two wind zones (G):
 * - the weak zone, x 16..352 (cols 1..21), blows at a run (2.25 px/f = RUN_MAX), so a Pip holding
 *   right without the run key holds his place there and a sprinting Pip gains 0.75 px/f;
 * - the strong zone, x 352..464 (cols 22..28), just before the key (col 26), blows at 3.05 px/f, just
 *   above a sprint (3.0), so no run, no jump and no running start out of the weak zone gets through it.
 * The gusts on beats 1 to 3 are 3.5 px/f in both zones. Standing still at the flag is carried off the
 * near edge by the weak wind (48 px in 38 f, beat 1).
 */
export const CM4_WEAK_WIND = 2.25
export const CM4_STEADY_WIND = 3.05
/** The strong zone begins here, x (col 22): four tiles before the key. */
export const CM4_STRONG_FROM_X = 22 * TILE
/** The weak wind zone's first column (the standing line): the wind blows only from here to the right. */
export const CM4_WIND_FROM_COL = 13
/** The gust on beats 1 to 3, px/f (G): the page's 3.5, stronger than the steady wind. */
export const CM4_GUST_WIND = 3.5
/** The tin birds' speed with the wind, px/f (G). */
export const CM4_BIRD_SPEED = 4
/** The birds' box: 16 x 12 px, at body height so a standing Pip is hit and a jump clears it. */
export const CM4_BIRD_W = 16
export const CM4_BIRD_H = 12
export const CM4_BIRD_Y = CM_FLOOR_Y - 14
/** Where the birds start: the mark near the standing line (the place the boss shows). */
/**
 * The tin birds start beyond the roof's open edge (right of x 224) and fly left through the whole
 * entrance, past the edge, the flag and the lamp.
 */
export const CM4_BIRD_START_X = 232
/** Room 4's clock starts at this cycle frame on entry and on respawn: the first blow lands 60 f later. */
export const CM4_ENTRY_CYCLE_F = 480 - (60 - CM_BLOW_AT)
/** The blow beats: 1, 2 and 3. */
export const CM4_BLOW_BEATS = [1, 2, 3] as const
/** The lever's box at the near side, over the drop: a ghost blown left into it holds it down. */
export const CM4_LEVER: Box = { x: 64, y: 96, w: 24, h: 96 }
/**
 * The windbreak roof over the entrance: a thin solid over the lamp and the flag (x 160..224), its
 * underside at y 144 (9 tiles up) and its top at 136. The weak wind blows left of the platform and
 * right of the roof at full height and only ABOVE the roof over it, so a ghost left under the roof
 * stays where it is and a ghost left above the roof in a jump beyond its open right edge rides over
 * it to the lever.
 */
export const CM4_ROOF: Box = { x: 160, y: 136, w: 64, h: 8 }
/** The roof's first and last columns (10..13), the wind zone's split. */
export const CM4_ROOF_COL0 = 10
export const CM4_ROOF_COL1 = 14
/** The rows the wind blows above the roof: rows 0..8, down to the roof's underside at y 144. */
export const CM4_ABOVE_ROOF_ROWS = 9
/** The lever's post (solid, over the drop): the ghost stops against it and holds the lever. */
export const CM4_LEVER_POST: Box = { x: 64, y: 96, w: 16, h: 96 }
/** The near edge: the floor starts at col 10 (x 160); 48 px behind the standing line at x 208. */
export const CM4_NEAR_EDGE_X = 10 * TILE
/** The standing line, x: 48 px in front of the near edge. */
export const CM4_STANDING_LINE_X = CM4_NEAR_EDGE_X + 48
/** The show's stutter on beat 4: the wind stops for these frames and comes back (G). */
export const CM4_STUTTER_FROM = 196
export const CM4_STUTTER_TO = 205
/** The lever's click pose on the show: the bird clicks it half down at this cycle frame. */
export const CM4_CLICK_F = 207

// --- State -----------------------------------------------------------------------------------------

export interface CmBird {
  x: number
  y: number
  alive: boolean
}

/** A gear rolling along a bank (room 2): its left edge, its direction, and whether it lives. */
export interface CmGear {
  x: number
  dir: -1 | 1
  alive: boolean
}

export interface ClockmakerState {
  readonly room: ClockmakerRoomId
  /** The current step's cycle frame, 0 to 479. */
  cycleF: number
  /** True once the room's first step has run. */
  stepped: boolean
  /** True once the key has been stomped: the room is won. */
  roomWon: boolean
  /** The cycle frame the key was stomped at, -1 before. */
  wonF: number
  /** Room 4: true while a ghost holds the bellows' lever. */
  leverHeld: boolean
  /** Room 4: frames the lever has been held, 0 when not held. */
  leverHeldF: number
  /** Room 4: the wind speed this frame, px/f, 0 when it is off. */
  windSpeed: number
  /** Room 4: the tin birds in the air. */
  birds: CmBird[]
  /** Room 2: the gears rolling along the banks. */
  gears: CmGear[]
  /** Room 2: the cycle frame the last gear was launched at, -1 when none this cycle. */
  lastGearF: number
  /** The player's x at the last step (aims the room 2 gears and the tells that follow him). */
  pipX: number
  /** Room 3: true while the late sweep at 322 hurts (the room's exception; toggled for the measurement). */
  sweepLateHurts: boolean
  /** Room 4: the cycle frame the last bird was launched at, -1 when none this cycle. */
  lastLaunchF: number
  /** Room 1: true once he has shown the stool on beat 4; stays until the key goes in. */
  outlineShown: boolean
  /** The last frame's feet y, for the key stomp's crossing test. */
  prevFeet: number
  /** A blow that hurt on the step just run (for the tests and the picture). */
  hitBy: string | null
  /** True on the step the key was stomped. */
  stompedNow: boolean
}

export function createClockmakerState(room: ClockmakerRoomId): ClockmakerState {
  return {
    room,
    cycleF: room === 4 ? CM4_ENTRY_CYCLE_F : 0,
    stepped: false,
    roomWon: false,
    wonF: -1,
    leverHeld: false,
    leverHeldF: 0,
    windSpeed: 0,
    birds: [],
    gears: [],
    lastGearF: -1,
    pipX: clockmakerRoomSpec(room).spawn.col * TILE,
    sweepLateHurts: true,
    lastLaunchF: -1,
    outlineShown: false,
    prevFeet: Number.NaN,
    hitBy: null,
    stompedNow: false,
  }
}

/** A death restarts the room at its flag: the cycle goes back to beat 1, the room is not won. */
export function respawnClockmaker(s: ClockmakerState): void {
  s.cycleF = s.room === 4 ? CM4_ENTRY_CYCLE_F : 0
  s.stepped = false
  s.roomWon = false
  s.wonF = -1
  s.leverHeld = false
  s.leverHeldF = 0
  s.windSpeed = 0
  s.birds.length = 0
  s.lastLaunchF = -1
  s.gears.length = 0
  s.lastGearF = -1
  s.prevFeet = Number.NaN
  s.hitBy = null
  s.stompedNow = false
  s.outlineShown = false
  s.pipX = clockmakerRoomSpec(s.room).spawn.col * TILE
}

// --- Room 4: the wind and the lever ----------------------------------------------------------------

/** True on the frames the gust blows: beats 1 to 3, frames 42 to 59 of the beat. */
export function cm4GustAt(cycleF: number): boolean {
  const f = clockmakerCycleF(cycleF)
  const beat = clockmakerBeat(f)
  if (beat < 1 || beat > 3) return false
  const inBeat = f % CM_BEAT_F
  return inBeat >= CM_BLOW_AT && inBeat < CM_BEAT_F
}

/** The room 4 wind speed in one zone at a cycle frame, px/f, before the lever is considered. */
export function cm4ZoneWindAt(cycleF: number, strong: boolean): number {
  const f = clockmakerCycleF(cycleF)
  if (f >= CM4_STUTTER_FROM && f < CM4_STUTTER_TO) return 0
  if (cm4GustAt(f)) return CM4_GUST_WIND
  return strong ? CM4_STEADY_WIND : CM4_WEAK_WIND
}

/** The room 4 strong-zone wind speed at a cycle frame, px/f (the view's `windSpeed`). */
export function cm4WindAt(cycleF: number): number {
  return cm4ZoneWindAt(cycleF, true)
}

/** True when an Echo's box overlaps the lever's box: the ghost holds the lever down. */
export function cm4EchoHoldsLever(
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly life?: number }[],
): boolean {
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]!
    // A ghost whose last frame is this one is gone after the step's ageing: it does not hold.
    if (e.life !== undefined && e.life <= 1) continue
    if (e.x + e.w > CM4_LEVER.x && e.x < CM4_LEVER.x + CM4_LEVER.w && e.y + e.h > CM4_LEVER.y && e.y < CM4_LEVER.y + CM4_LEVER.h) return true
  }
  return false
}

// --- The step --------------------------------------------------------------------------------------

/** What the room's step needs from the field: the Echoes as the boss sees them. */
export interface CmEchoLike {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** One fixed step of the fight's clock and room state. `echoes` are the live Echoes this step. */
export function stepClockmaker(s: ClockmakerState, echoes: readonly CmEchoLike[]): void {
  s.hitBy = null
  s.stompedNow = false
  // Room 4: the lever is held while a ghost overlaps it. The wind is off then; the clock stands still
  // only while the key is out; before that only the wind stops.
  if (s.room === 4) {
    s.leverHeld = !s.roomWon && cm4EchoHoldsLever(echoes)
    if (s.leverHeld) s.leverHeldF += 1
    else s.leverHeldF = 0
  }
  // Advance the cycle first: the room's first step is cycle frame 0 (beat 1's tick), every later step
  // one more frame, unless the clock stands still.
  if (!s.stepped) {
    s.stepped = true
  } else {
    const frozen = s.room === 4 && s.leverHeld && clockmakerKeyOpen(s.cycleF)
    if (!frozen) {
      const before = s.cycleF
      s.cycleF = (s.cycleF + 1) % CM_CYCLE_F
      if (s.cycleF === 0 || s.cycleF < before) {
        // A new cycle: the tin birds and the gears of the last one are gone.
        s.birds.length = 0
        s.lastLaunchF = -1
        s.gears.length = 0
        s.lastGearF = -1
      }
    }
  }
  // The show leaves its outline on beat 4; it stays until the key goes in or retracts (420), and a
  // death and a room entry clear it.
  if ((s.room === 1 || s.room === 2 || s.room === 3 || s.room === 4) && s.cycleF >= CM_SHOW_FROM && s.cycleF < CM_KEY_FROM) s.outlineShown = true
  if (s.cycleF === CM_LAUGH_FROM) s.outlineShown = false
  // Room 4: the wind, the birds and the lever. At retraction (420) the hold clears.
  if (s.room === 4) {
    if (s.cycleF === CM_LAUGH_FROM) {
      s.leverHeld = false
      s.leverHeldF = 0
    }
    const wind = s.leverHeld ? 0 : cm4WindAt(s.cycleF)
    s.windSpeed = wind
    const beat = clockmakerBeat(s.cycleF)
    const inBeat = s.cycleF % CM_BEAT_F
    // A bird is launched at frame 42 of each of beats 1 to 3, while the wind blows.
    if (wind > 0 && inBeat === CM_BLOW_AT && beat >= 1 && beat <= 3 && s.lastLaunchF !== s.cycleF) {
      s.lastLaunchF = s.cycleF
      s.birds.push({ x: CM4_BIRD_START_X, y: CM4_BIRD_Y, alive: true })
    }
    // The birds ride the wind at 4 px/f; with the wind off they hang still.
    if (wind > 0) {
      for (let i = 0; i < s.birds.length; i++) {
        const b = s.birds[i]!
        if (!b.alive) continue
        b.x -= CM4_BIRD_SPEED
        if (b.x + CM4_BIRD_W < 0) b.alive = false
      }
    }
    let live = 0
    for (let i = 0; i < s.birds.length; i++) if (s.birds[i]!.alive) s.birds[live++] = s.birds[i]!
    s.birds.length = live
  }
  // Room 2: a gear is launched at frame 42 of each of beats 1 to 3, aimed at the lane in front of Pip
  // on the bank he stands on; it rolls at him at 2 px/f. Over the pit no gear is dropped.
  if (s.room === 2) {
    const beat = clockmakerBeat(s.cycleF)
    const inBeat = s.cycleF % CM_BEAT_F
    // Move the gears already rolling first, then launch this frame's gear: the new gear lands at its
    // aim x and is tested against Pip on the launch frame.
    for (let i = 0; i < s.gears.length; i++) {
      const g = s.gears[i]!
      if (!g.alive) continue
      g.x += g.dir * CM2_GEAR_SPEED
      // Off the bank: it reaches the wall or falls into the pit.
      if (g.dir < 0 && g.x < 16) g.alive = false
      if (g.dir > 0 && g.x > 33 * TILE - 16) g.alive = false
    }
    if (inBeat === CM_BLOW_AT && beat >= 1 && beat <= 3 && s.lastGearF !== s.cycleF) {
      s.lastGearF = s.cycleF
      const aim = cm2GearAim(s.pipX)
      if (aim !== null) s.gears.push({ x: aim.x, dir: aim.dir, alive: true })
    }
    let live = 0
    for (let i = 0; i < s.gears.length; i++) if (s.gears[i]!.alive) s.gears[live++] = s.gears[i]!
    s.gears.length = live
  }
}

// --- The blows, their tells and the hazards --------------------------------------------------------

/** A blow's window: the beat, the cycle frame it lands at, and the frame its tell starts. */
export interface CmBlowWindow {
  readonly beat: number
  readonly landF: number
  readonly endF: number
  readonly tellFrom: number
  readonly tellTo: number
}

/** The blow beats of a room: every attacking beat that does not rest. */
export function clockmakerBlowBeats(room: ClockmakerRoomId): readonly number[] {
  if (room === 1) return CM1_BLOW_BEATS
  if (room === 2) return [1, 2, 3]
  if (room === 3) return [1, 2, 3]
  return CM4_BLOW_BEATS
}

/** Every blow of one cycle, in order, with its 42 f tell window. */
export function clockmakerBlowWindows(room: ClockmakerRoomId): readonly CmBlowWindow[] {
  const out: CmBlowWindow[] = []
  for (const beat of clockmakerBlowBeats(room)) {
    const landF = (beat - 1) * CM_BEAT_F + CM_BLOW_AT
    out.push({ beat, landF, endF: beat * CM_BEAT_F, tellFrom: landF - CM_WINDUP_F, tellTo: landF - 1 })
  }
  return out
}

/** A mark on the floor: the tell of one blow, or the echo outline. */
export interface CmMark {
  readonly kind: 'tell' | 'outline'
  readonly box: Box
  /** The beat the tell belongs to (0 for the outline). */
  readonly beat: number
}

/** The tells present at a cycle frame: one per blow whose 42 f wind-up covers that frame. */
export function clockmakerTells(room: ClockmakerRoomId, cycleF: number, pipX = 0): CmMark[] {
  const f = clockmakerCycleF(cycleF)
  const out: CmMark[] = []
  if (room === 2) {
    // A gear-shaped shadow on the bank where the gear will really land: the launch x of the aim.
    const aim = cm2GearAim(pipX)
    if (aim !== null) {
      for (const w of clockmakerBlowWindows(2)) {
        if (f >= w.tellFrom && f <= w.tellTo) {
          out.push({ kind: 'tell', box: { x: aim.x, y: CM_FLOOR_Y - 6, w: CM2_GEAR_SIZE, h: 6 }, beat: w.beat })
        }
      }
    }
  }
  if (room === 3) {
    // The bob's touch windows are [0, 12) and [73, 92): each gets its pale arc at Pip's side for the
    // full 42 f before its first hit frame, so the beat 1 arc starts at 438 (the previous cycle) and
    // the beat 2 arc at 31. The beat 3 blow and the late sweep (322, the room's exception) show the
    // strip on the floor where it will sweep, from 120 and 280.
    const arcX = Math.max(16, Math.min(26 * TILE, pipX - 8))
    const arc = (from: number, to: number, beat: number): void => {
      if (from <= to ? f >= from && f <= to : f >= from || f <= to) {
        out.push({ kind: 'tell', box: { x: arcX, y: CM_FLOOR_Y - 140, w: 32, h: 140 }, beat })
      }
    }
    arc(438, 41, 1)
    arc(31, 101, 2)
    if (f >= 120 && f <= 161) out.push({ kind: 'tell', box: { x: TILE, y: CM_FLOOR_Y - 8, w: 26 * TILE, h: 8 }, beat: 3 })
    if (f >= 280 && f <= 321) out.push({ kind: 'tell', box: { x: TILE, y: CM_FLOOR_Y - 8, w: 26 * TILE, h: 8 }, beat: 6 })
  }
  if (room === 1) {
    for (const w of clockmakerBlowWindows(1)) {
      if (f >= w.tellFrom && f <= w.tellTo) {
        // A pale dust line along the floor from his feet to both walls.
        out.push({ kind: 'tell', box: { x: 0, y: CM_FLOOR_Y - 8, w: CM_ROOM1.cols * TILE, h: 8 }, beat: w.beat })
      }
    }
  } else if (room === 4) {
    const streaks = (beat: number): void => {
      // The streaks are drawn exactly where the wind zones reach the floor: left of the platform
      // (cols 1..9) and right of the roof (cols 14..28); under the roof there is no wind, no streak.
      out.push({ kind: 'tell', box: { x: 1 * TILE, y: CM_FLOOR_Y - 8, w: (CM4_ROOF_COL0 - 1) * TILE, h: 8 }, beat })
      out.push({ kind: 'tell', box: { x: CM4_ROOF_COL1 * TILE, y: CM_FLOOR_Y - 8, w: (CM_ROOM4.cols - CM4_ROOF_COL1) * TILE, h: 8 }, beat })
    }
    for (const w of clockmakerBlowWindows(4)) {
      if (f >= w.tellFrom && f <= w.tellTo) streaks(w.beat)
    }
    // The steady wind that blows a Pip off the roof resumes at 206 after the beat 4 stutter (196..205):
    // its streaks show for the 42 f before it, 164..205.
    if (f >= 164 && f <= 205) streaks(4)
  }
  return out
}

/** The echo outline that stays until the key goes in, or null before he has shown it. */
export function clockmakerOutline(s: ClockmakerState): CmMark | null {
  if (!s.outlineShown || s.roomWon) return null
  if (s.room === 1) return { kind: 'outline', box: CM_ROOM1.mark, beat: 0 }
  if (s.room === 2) return { kind: 'outline', box: CM_ROOM2.mark, beat: 0 }
  if (s.room === 3) return { kind: 'outline', box: CM_ROOM3.mark, beat: 0 }
  if (s.room === 4) return { kind: 'outline', box: CM_ROOM4.mark, beat: 0 }
  return null
}

/** The stool's drawn top (room 1) while it shows on beat 4, or -1. */
export function cm1StoolTop(s: ClockmakerState): number {
  if (s.room !== 1) return -1
  if (s.cycleF < CM_SHOW_FROM || s.cycleF >= CM_KEY_FROM) return -1
  return CM_FLOOR_Y - CM1_STOOL_TOP
}

/** The room 1 hammer wave fronts at a cycle frame: the x of each active front, and the blow's beat. */
export interface CmWave {
  readonly beat: number
  readonly dir: -1 | 1
  readonly x: number
}

export function cm1Waves(cycleF: number): CmWave[] {
  const f = clockmakerCycleF(cycleF)
  const out: CmWave[] = []
  const w = CM_ROOM1.cols * TILE
  for (const beat of CM1_BLOW_BEATS) {
    const start = (beat - 1) * CM_BEAT_F + CM_BLOW_AT
    if (f < start) continue
    const t = f - start
    const reach = t * CM1_WAVE_SPEED
    // The wave runs out to both sides until it reaches the walls.
    if (CM_ROOM1.bossX - reach > 0) out.push({ beat, dir: -1, x: CM_ROOM1.bossX - reach })
    if (CM_ROOM1.bossX + reach < w) out.push({ beat, dir: 1, x: CM_ROOM1.bossX + reach })
  }
  return out
}

/**
 * The Clockmaker's own body, which hurts by touch on beats 1 to 4 (room 3: only the bob hurts). Each room names its own
 * place: room 2's is on the far bank and must not follow room 4's when that room changes its size.
 */
export function clockmakerBodyBox(room: ClockmakerRoomId): Box {
  const h = 44
  const y = CM_FLOOR_Y - h
  if (room === 1) return { x: CM_ROOM1.bossX - 14, y, w: 28, h }
  if (room === 2) return { x: CM2_BODY_X - 16, y, w: 32, h }
  if (room === 3) return { x: CM_ROOM3.bossX - 16, y, w: 32, h }
  return { x: CM_ROOM4.bossX - 16, y, w: 32, h }
}

/** What hit Pip on this step, or null. Called from the field's hits with Pip's box and feet. */
export function clockmakerHit(
  s: ClockmakerState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  grounded: boolean,
): string | null {
  const feet = py + ph
  // His body hurts by touch only on beats 1 to 4.
  const beat = clockmakerBeat(s.cycleF)
  const bodyBox = clockmakerBodyBox(s.room)
  if (s.room !== 3 && beat <= 4 && px + pw > bodyBox.x && px < bodyBox.x + bodyBox.w && py + ph > bodyBox.y && py < bodyBox.y + bodyBox.h) return 'body'
  if (s.room === 1) {
    // The hammer wave: a grounded Pip is hit when a front crosses him; a jump clears it.
    if (!grounded) return null
    if (feet <= CM_FLOOR_Y - CM1_WAVE_H) return null
    for (const wave of cm1Waves(s.cycleF)) {
      if (px + pw > wave.x - 8 && px < wave.x + 8) return 'wave'
    }
    return null
  }
  if (s.room === 3) {
    // The explicit attack windows: the bob's touch on beats 1 and 2 (and the beat 3 blow), and the
    // floor sweeps at 162 to 180 and 322 to 340 (the exception). Nothing else hurts.
    if (cm3TouchAt(s.cycleF)) {
      const bob = cm3Bob(s.cycleF)
      if (px + pw > bob.x && px < bob.x + bob.w && py + ph > bob.y && py < bob.y + bob.h) return 'bob'
    }
    const onFloor = grounded && feet > CM_FLOOR_Y - 14 && px + pw > TILE && px < 27 * TILE
    if (onFloor && s.cycleF >= 162 && s.cycleF < 180) return 'sweep'
    if (onFloor && s.sweepLateHurts && s.cycleF >= 322 && s.cycleF < 340) return 'sweep-late'
    return null
  }
  if (s.room === 2) {
    // A gear rolling along the bank.
    for (const g of s.gears) {
      if (!g.alive) continue
      if (px + pw > g.x && px < g.x + CM2_GEAR_SIZE && feet > CM_FLOOR_Y - CM2_GEAR_SIZE && py < CM_FLOOR_Y) return 'gear'
    }
    return null
  }
  if (s.room === 4) {
    // A tin bird riding the wind; with the wind off (the lever held) the birds hang harmless.
    if (s.windSpeed === 0) return null
    for (const b of s.birds) {
      if (!b.alive) continue
      if (px + pw > b.x && px < b.x + CM4_BIRD_W && py + ph > b.y && py < b.y + CM4_BIRD_H) return 'bird'
    }
    return null
  }
  return null
}

/** True when the falling player's feet cross the key's top and his box overlaps the key. */
/** The room's spec, for the places the rules read (the key, the barrier, the mark). */
export function clockmakerRoomSpec(room: ClockmakerRoomId): ClockmakerRoomSpec {
  if (room === 1) return CM_ROOM1
  if (room === 2) return CM_ROOM2
  if (room === 4) return CM_ROOM4
  return CM_ROOM3
}

export function clockmakerKeyStrike(
  s: ClockmakerState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeet: number,
  keyOverride?: Box,
): boolean {
  if (s.roomWon || !clockmakerKeyOpen(s.cycleF)) return false
  if (!falling) return false
  const key = keyOverride ?? clockmakerRoomSpec(s.room).key
  const feet = py + ph
  if (!(prevFeet <= key.y + 4 && feet >= key.y)) return false
  return px + pw > key.x && px < key.x + key.w
}

/** The stomp lands: the room is won and the key goes in. */
export function clockmakerStomp(s: ClockmakerState): void {
  if (s.roomWon) return
  s.roomWon = true
  s.wonF = s.cycleF
  s.stompedNow = true
  s.leverHeld = false
  s.leverHeldF = 0
  s.outlineShown = false
}

// --- The view --------------------------------------------------------------------------------------

export interface ClockmakerView {
  readonly room: ClockmakerRoomId
  readonly cycleF: number
  readonly beat: number
  readonly keyOpen: boolean
  readonly roomWon: boolean
  readonly wonF: number
  readonly windOn: boolean
  readonly windSpeed: number
  readonly leverHeld: boolean
  readonly frozen: boolean
  readonly outline: CmMark | null
  readonly stoolTop: number
  readonly waves: readonly CmWave[]
  readonly birds: readonly CmBird[]
  /** Room 2: the cart's and tray's x this frame, and the gears rolling on the banks. */
  readonly cartX: number
  readonly trayX: number
  readonly gears: readonly CmGear[]
  /** Room 3: the bob's box this frame. */
  readonly bob: Box | null
  readonly barrier: Box | null
  readonly tellMarks: readonly CmMark[]
  /** True on the show frames of beat 4. */
  readonly showing: boolean
  /** Room 4: the lever is shown clicking half down by the bird on beat 4. */
  readonly leverClick: boolean
}

export function clockmakerView(s: ClockmakerState): ClockmakerView {
  const beat = clockmakerBeat(s.cycleF)
  const spec = clockmakerRoomSpec(s.room)
  return {
    room: s.room,
    cycleF: s.cycleF,
    beat,
    keyOpen: !s.roomWon && clockmakerKeyOpen(s.cycleF),
    roomWon: s.roomWon,
    wonF: s.wonF,
    windOn: !s.roomWon && s.room === 4 && s.windSpeed > 0,
    windSpeed: s.roomWon ? 0 : s.windSpeed,
    leverHeld: !s.roomWon && s.leverHeld,
    frozen: !s.roomWon && s.room === 4 && s.leverHeld && clockmakerKeyOpen(s.cycleF),
    outline: clockmakerOutline(s),
    stoolTop: cm1StoolTop(s),
    waves: s.room === 1 ? cm1Waves(s.cycleF) : [],
    birds: s.birds,
    cartX: s.room === 2 ? cm2CartX(s.cycleF) : 0,
    trayX: s.room === 2 ? cm2TrayX(s.cycleF) : 0,
    gears: s.gears,
    bob: s.room === 3 ? cm3Bob(s.cycleF) : null,
    barrier: s.roomWon ? null : spec.barrier,
    tellMarks: clockmakerTells(s.room, s.cycleF, s.pipX),
    showing: s.cycleF >= CM_SHOW_FROM && s.cycleF < CM_KEY_FROM,
    leverClick: s.room === 4 && s.cycleF >= CM4_CLICK_F && s.cycleF < CM_KEY_FROM,
  }
}

// --- Re-exports the tests and the player read ------------------------------------------------------

export { PLAYER_W, SPRINT_MAX, SUPER_H, SMALL_H, WALK_MAX }
