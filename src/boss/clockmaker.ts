// The Clockmaker: one clock of 8 beats, 60 f each, one cycle 8 s (480 f). Beat k's tick is at cycle
// frame 60(k-1). Beats 1 to 3 carry one blow at Pip each: the first 42 f are the wind-up (shown in his
// body and on the floor where it will land), the blow lands at frame 42 and lasts to frame 60. Beat 4 he
// shows the answer (frames 180 to 240); beats 5 to 7 the key stands out and turns (frames 240 to 420);
// beat 8 he laughs and pulls it in. The cycle never waits for Pip and never changes with what he does,
// in any room but one: in room 4, while a ghost holds the bellows' lever, the clock stands at frame 240
// (no blow, the key out) and runs on from 240 when the ghost goes. Everywhere else the clock never stops.
//
// Pure rules, no DOM, no randomness, nothing allocated per step. One room per level (the rooms are
// joined into one fight by the model's full run): every room's numbers are named constants, and every
// number the concept page calls a first guess (G) is marked (G) here.

import { PLAYER_W, SPRINT_MAX, SUPER_H, WALK_MAX, SMALL_H, TILE } from '../physics/constants.ts'
import type { Box } from '../physics/collision.ts'
import type { EchoMouthSpec } from '../echo/echo.ts'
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
/** The cart's and tray's top, and the ghost's place: the top of a normal jump, px above the floor. */
export const CM2_HEIGHT = 64
/** The gear roll, px/f (G). */
export const CM2_GEAR_SPEED = 2
/** The gear's box: 12 x 12 px on the bank. */
export const CM2_GEAR_SIZE = 12
/** The blow beats: 1, 2 and 3. */
export const CM2_BLOW_BEATS = [1, 2, 3] as const
/** Where the tray hangs still through beats 1 to 3, px: beat 4's 60 f at the cart's speed from the mark. */
export const CM2_WAIT_X = CM2_MARK_X + CM2_CART_SPEED * CM_BEAT_F
/** The tray's x at a cycle frame. Beats 1 to 3 it hangs still at the waiting place, in the picture from the
 * flag; beat 4 it comes to the mark (frame 240); beats 5 to 7 it glides out as the ghost will; beat 8 it is
 * pulled back to the waiting place. */
export function cm2TrayX(cycleF: number): number {
  const f = clockmakerCycleF(cycleF)
  if (f < CM_SHOW_FROM) return CM2_WAIT_X
  if (f < CM_KEY_FROM) return CM2_WAIT_X - (f - CM_SHOW_FROM) * CM2_CART_SPEED
  const out = CM2_MARK_X + (Math.min(f, CM_LAUGH_FROM) - CM_KEY_FROM) * CM2_CART_SPEED
  if (f <= CM_LAUGH_FROM) return out
  return out + ((CM2_WAIT_X - out) * (f - CM_LAUGH_FROM)) / (CM_CYCLE_F - CM_LAUGH_FROM)
}

/** The trolley's width, px: he stands on it, so it is his own box. */
export const CM2_TROLLEY_W = 32
/** He flees from the mark to the far end of the rail at this speed, px/f, clear of the key before Pip comes. */
export const CM2_FLEE_SPEED = 3
/** His trolley's left edge at a cycle frame. Through beat 4 he holds the tray at his left hand; from beat 5 he
 * lets it go and flees to the far end of the rail; beat 8 he comes back with it. */
export function cm2CartX(cycleF: number): number {
  const f = clockmakerCycleF(cycleF)
  if (f <= CM_KEY_FROM) return cm2TrayX(f) + CM2_TROLLEY_W
  const end = CM2_FAR_X - CM2_TROLLEY_W - 2
  if (f <= CM_LAUGH_FROM) return Math.min(end, CM2_MARK_X + CM2_TROLLEY_W + (f - CM_KEY_FROM) * CM2_FLEE_SPEED)
  const wait = CM2_WAIT_X + CM2_TROLLEY_W
  return end + ((wait - end) * (f - CM_LAUGH_FROM)) / (CM_CYCLE_F - CM_LAUGH_FROM)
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
  // lamp stands right of the flag (col 9, its box 144..160: 48 px left of the mark's left edge 208, so
  // the way between the waiting spot (x 161) and the mark never touches it): the room starts before
  // the lamp's ghost can be taken (the lamp's box begins 20.5 px past the start line). The sign stands
  // at col 12, clear of the lamp and the mark.
  spawn: { col: 7, row: 11 },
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

/** Room 4's duct mouth in room px: the real reach of the pull (condition 2): from the lever's right edge
 * x 112 to 24 px in front of the wall face x 144, and 16 px above the slit top y 124 down to 16 px
 * below the slit bottom y 137 (the ghost box is 4 px high, so its top runs 108..149). */
export const CM4_MOUTH_ZONE: Box = { x: 112, y: 108, w: 56, h: 41 }

/** Room 4, The bellows duct: 27 columns, flat floor from col 9, the duct in the left end wall. */
export const CM_ROOM4: ClockmakerRoomSpec = {
  room: 4,
  cols: 27,
  rows: 14,
  // The flag and the lamp stand on a small ledge above the way (cols 14..18, top y 64); Pip starts
  // there and runs back underneath it, so the way to the key never touches the lamp. The flag is at
  // the ledge's left end (col 14) and the lamp right of it (col 15): whoever lands on the ledge has
  // claimed the flag and started the room before he can take the lamp's ghost (the lamp's box begins
  // 5.5 px past the start line).
  spawn: { col: 14, row: 3 },
  lamp: { col: 15, row: 4 },
  sign: { col: 18, row: 3 },
  bossX: 25 * TILE + 8,
  key: { x: 23 * TILE, y: CM_FLOOR_Y - 40, w: 32, h: 12 },
  keyHeight: 40,
  // The outline marks the real duct mouth: where leaving the ghost works.
  mark: CM4_MOUTH_ZONE,
  barrier: { x: 336, y: -192, w: 16, h: 384 },
  goal: { col: 25, row: 11 },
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

// --- Room 4: The bellows duct ---------------------------------------------------------------------

/**
 * The duct cut into the left end wall: a 13 px slit at y 124..137 from x 16 to its mouth at the wall
 * face x 144. The wall tiles above and below the cavity are solid, and two boss solids (the top and
 * bottom fillers) narrow the cavity to the slit. The wind blows left inside the duct only (cols 1..8,
 * rows 7..8) at 2.25 px/f; it stops while the lever is held. 13 < 14 < 26: the 4 px Echo and the
 * 12 px tin bird fit the slit, neither small (14 px) nor big (26 px) Pip does.
 */
export const CM4_WIND = 2.25
/** The wind zone in the duct: cols 1..8 (x 16..144), rows 7..8 (y 112..144), leftward. */
export const CM4_WIND_ZONE = { col: 1, row: 7, cols: 8, rows: 2, dir: -1 as const }
/** The slit in the wall: x 16..144, y 124..137 (13 px high). */
export const CM4_SLIT: Box = { x: 16, y: 124, w: 128, h: 13 }
/** The wall fillers above and below the slit: boss solids, so the slit is a real 13 px gap. */
export const CM4_TOP_FILLER: Box = { x: 16, y: 112, w: 128, h: 12 }
export const CM4_BOTTOM_FILLER: Box = { x: 16, y: 137, w: 128, h: 7 }
/** The lever spans the slit at x 96..112: a live Echo overlapping it holds it down. */
export const CM4_LEVER: Box = { x: 96, y: 124, w: 16, h: 13 }
/** The full-height shutter in front of the key: solid while the lever is not held. Its top lies 85 px
 * above the highest feet anyone can reach in the room with a ghost and the lamp (feet -106.6: a
 * sprint jump from the ledge to a ghost at the apex, then a sprint jump from that ghost), so no
 * jump clears it; the visible part is y 0..192 (the picture runs it out at the top edge). */
export const CM4_SHUTTER: Box = { x: 21 * TILE, y: -192, w: 16, h: 384 }
/** The ledge above the way: cols 14..18 (x 224..304), top at row 4 (y 64). */
export const CM4_LEDGE: Box = { x: 14 * TILE, y: 4 * TILE, w: 5 * TILE, h: TILE }
/** The tin bird of the beat 4 show: launched at the duct mouth, it flies left to the lever and taps it. */
export const CM4_BIRD_SPEED = 4
export const CM4_BIRD_W = 16
export const CM4_BIRD_H = 12
export const CM4_BIRD_Y = 125
/** The duct mouth, where the bird is fed in on beat 4 (cycle frame 180). */
export const CM4_BIRD_FROM_X = 144
/** Where the bird stops: its left edge on the lever's right edge (x 112); it taps it at cycle 188. */
export const CM4_BIRD_STOP_X = 112
/** The cycle frames the bird presses the lever: the wire glows and the shutter hangs a little raised, so the
 * player sees that a held lever lifts it. Drawing only: its solid stays shut. */
export const CM4_TAP_F = 188
export const CM4_TAP_TO = 236
/** How far the shutter hangs raised under the bird's weight, px: a gap lower than the small fox (14). */
export const CM4_SHOW_LIFT = 10
/** The glowing wire's path: up the wall from the lever (x 104, y 124) to the ceiling line (y 6), along
 * it to the shutter's middle (x 344), then 8 px down (to y 14). Drawing only. */
export const CM4_WIRE_X0 = 104
export const CM4_WIRE_X1 = 344
export const CM4_WIRE_Y = 6
/** Room 4's clock starts at cycle frame 0 on entry and on respawn: the first blow lands 42 f later. */
export const CM4_ENTRY_CYCLE_F = 0
/** The blow beats: 1, 2 and 3. */
export const CM4_BLOW_BEATS = [1, 2, 3] as const
/** Each blow's reach above the floor it sweeps, px: beat 1, 2, 3. The ledge is spared: no blow reaches it. */
export const CM4_BLOW_H = [8, 10, 14] as const
/** The mouth's reach above the slit's top and below its bottom, px: the pull takes a ghost this close. */
export const CM4_MOUTH_REACH_Y = 16
/** How far in front of the mouth face (the wall face, x 144) the pull reaches, px. */
export const CM4_MOUTH_FRONT = 24
/** How far inside the mouth the pulled ghost is set, px (10 px of its 32 px box is inside the slit). */
export const CM4_MOUTH_INSET = 10
/** Frames the wind streaks show after the mouth captures a ghost, from where it was pressed. */
export const CM4_PULL_STREAK_F = 24

/**
 * A shut shutter never holds Pip inside its column: a Pip inside the red column when it shuts (the
 * tick the ghost runs out) is put through to the key's side (the column's right edge). A Pip not yet
 * in the column is simply stopped by the shut shutter.
 */
export function cm4ShutterPush(player: { x: number; y: number; h: number }, originX = 0): boolean {
  const left = originX + CM4_SHUTTER.x
  const right = left + CM4_SHUTTER.w
  const inside = player.x + 12 > left + 0.01 && player.x < right - 0.01
  if (!inside) return false
  if (player.y + player.h <= 0 || player.y >= CM_FLOOR_Y) return false
  player.x = right
  return true
}

/** Room 4's duct mouth, in level px for the room at `originX`: the slit's pull on a ghost left near it. */
export function cm4EchoMouth(originX = 0): EchoMouthSpec {
  return {
    slit: { x: originX + CM4_SLIT.x, y: CM4_SLIT.y, w: CM4_SLIT.w, h: CM4_SLIT.h },
    minX: originX + CM4_LEVER.x + CM4_LEVER.w,
    frontPx: CM4_MOUTH_FRONT,
    reachY: CM4_MOUTH_REACH_Y,
    inset: CM4_MOUTH_INSET,
  }
}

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
  /** Room 4: the suction streaks' drift, px (0..15); advances while the wind blows, stops while held. */
  streakShift: number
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
  /**
   * Room 4: a living Echo hangs beside the duct mouth and has missed (it is not on the lever, not flying in,
   * not in its last frame): the dashed outline marks the lever, where the Echo belongs. Drawing only.
   */
  echoMiss: boolean
  /** Room 4: what the missed Echo needs to move — 'higher', 'lower' or 'closer' — or null. Drawing only. */
  echoMissHint: 'higher' | 'lower' | 'closer' | null
  /**
   * Room 4: the entry hint (the bird's dashed outline at the slit's mouth) before the first blow after
   * coming in. Separate from `outlineShown` so it stays out of the boss's search key. Drawing only.
   */
  entryHint: boolean
  /** The last frame's feet y, for the key stomp's crossing test. */
  prevFeet: number
  /** A blow that hurt on the step just run (for the tests and the picture). */
  hitBy: string | null
  /** Every hit landed on Pip so far; survives a respawn (the probes count it). */
  hitCount: number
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
    streakShift: 0,
    birds: [],
    gears: [],
    lastGearF: -1,
    pipX: clockmakerRoomSpec(room).spawn.col * TILE,
    sweepLateHurts: true,
    lastLaunchF: -1,
    outlineShown: false,
    echoMiss: false,
    echoMissHint: null,
    entryHint: room === 4,
    prevFeet: Number.NaN,
    hitBy: null,
    hitCount: 0,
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
  s.streakShift = 0
  s.birds.length = 0
  s.lastLaunchF = -1
  s.gears.length = 0
  s.lastGearF = -1
  s.prevFeet = Number.NaN
  s.hitBy = null
  s.stompedNow = false
  s.outlineShown = false
  s.echoMiss = false
  s.echoMissHint = null
  s.entryHint = s.room === 4
  s.pipX = clockmakerRoomSpec(s.room).spawn.col * TILE
}

// --- Room 4: the wind and the lever ----------------------------------------------------------------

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

/** How far around the mouth's capture bounds a missed ghost still gets advice, px. */
export const CM4_MISS_BAND = 24

/**
 * The band around the duct mouth where an Echo that has missed gets advice: the capture bounds
 * (`CM4_MOUTH_ZONE`) grown by `CM4_MISS_BAND` on every side.
 */
export const CM4_MISS_ZONE: Box = {
  x: CM4_MOUTH_ZONE.x - CM4_MISS_BAND,
  y: CM4_MOUTH_ZONE.y - CM4_MISS_BAND,
  w: CM4_MOUTH_ZONE.w + 2 * CM4_MISS_BAND,
  h: CM4_MOUTH_ZONE.h + 2 * CM4_MISS_BAND,
}

/**
 * True when a living Echo hangs beside the duct mouth and has missed: it is not on the lever, it is not
 * moving this step (the wind blowing it in along the duct, or its own momentum: `prevX` differs from `x`, or
 * `vx` is not 0), and it is not in its last frame — the same expiry convention as the lever (`life <= 1` is
 * gone after the step's ageing). An Echo on its way in or on the lever is not a miss.
 */
export function cm4EchoMisses(echoes: readonly CmEchoLike[]): boolean {
  return cm4EchoMissHint(echoes) !== null
}

/**
 * What a missed Echo beside the duct mouth needs to move, read from the ghost's top-left against the
 * mouth's capture bounds and the nearest edge of them: 'higher' below the capture bounds, 'lower' above
 * them, 'closer' when the horizontal edge is the nearest one. The advice covers a band
 * `CM4_MISS_BAND` px around the capture bounds, so a ghost just outside the pull still hears it.
 */
export function cm4EchoMissHint(echoes: readonly CmEchoLike[]): 'higher' | 'lower' | 'closer' | null {
  const left = CM4_MOUTH_ZONE.x
  const right = CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w
  const top = CM4_MOUTH_ZONE.y
  const bottom = CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]!
    if (e.life !== undefined && e.life <= 1) continue
    if ((e.vx ?? 0) !== 0) continue
    if (e.prevX !== undefined && e.prevX !== e.x) continue
    // On the lever is the lever's own job, never a miss.
    if (e.x + e.w > CM4_LEVER.x && e.x < CM4_LEVER.x + CM4_LEVER.w && e.y + e.h > CM4_LEVER.y && e.y < CM4_LEVER.y + CM4_LEVER.h) continue
    if (e.x < left - CM4_MISS_BAND || e.x > right + CM4_MISS_BAND || e.y < top - CM4_MISS_BAND || e.y > bottom + CM4_MISS_BAND) continue
    const dx = e.x < left ? left - e.x : e.x > right ? e.x - right : 0
    const dy = e.y < top ? top - e.y : e.y > bottom ? e.y - bottom : 0
    if (dx === 0 && dy === 0) continue
    if (dy > 0 && (dx === 0 || dy <= dx)) return e.y < top ? 'lower' : 'higher'
    return 'closer'
  }
  return null
}

// --- The step --------------------------------------------------------------------------------------

/** What the room's step needs from the field: the Echoes as the boss sees them. */
export interface CmEchoLike {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** Frames of life left (the real Echo's own); `<= 1` is gone after the step's ageing. */
  readonly life?: number
  /** The Echo's own momentum, if any (0 for a laid Echo; the wind moves it by position instead). */
  readonly vx?: number
  /** Its x at the start of the step, so a ghost the wind is blowing in reads as moving. */
  readonly prevX?: number
}

/** One fixed step of the fight's clock and room state. `echoes` are the live Echoes this step. */
export function stepClockmaker(s: ClockmakerState, echoes: readonly CmEchoLike[]): void {
  s.hitBy = null
  s.stompedNow = false
  // Room 4: the lever is held while a ghost overlaps it. The wind is off then and the clock stands.
  if (s.room === 4) {
    s.leverHeld = !s.roomWon && cm4EchoHoldsLever(echoes)
    if (s.leverHeld) s.leverHeldF += 1
    else s.leverHeldF = 0
  }
  // Advance the cycle first: the room's first step is cycle frame 0 (beat 1's tick), every later step
  // one more frame, unless the clock stands still. Room 4's exception: while the ghost holds the lever
  // the clock stands at frame 240 (beat 5, no blow, the key out), also when the ghost arrived during the
  // waves; when the ghost goes it runs on from 240.
  if (!s.stepped) {
    s.stepped = true
    // A practice start with the ghost already on the lever: the clock is at 240 on the first tick too.
    if (s.room === 4 && s.leverHeld) s.cycleF = CM_KEY_FROM
  } else if (s.room === 4 && s.leverHeld) {
    s.cycleF = CM_KEY_FROM
    s.birds.length = 0
    s.lastLaunchF = -1
    s.gears.length = 0
    s.lastGearF = -1
  } else {
    const before = s.cycleF
    s.cycleF = (s.cycleF + 1) % CM_CYCLE_F
    if (s.cycleF === 0 || s.cycleF < before) {
      // A new cycle: the tin bird and the gears of the last one are gone.
      s.birds.length = 0
      s.lastLaunchF = -1
      s.gears.length = 0
      s.lastGearF = -1
    }
  }
  // The show leaves its outline on beat 4; it stays until the key goes in or retracts (420), and a
  // death and a room entry clear it.
  if ((s.room === 1 || s.room === 2 || s.room === 3 || s.room === 4) && s.cycleF >= CM_SHOW_FROM && s.cycleF < CM_KEY_FROM) s.outlineShown = true
  if (s.cycleF === CM_LAUGH_FROM) s.outlineShown = false
  // Room 4, presentation only (neither enters the boss's search key, which reads `outlineShown` alone):
  // - the entry hint (the bird's dashed outline at the slit's mouth) shows only before the first blow after
  //   coming in: the room enters at cycle frame 0 and the first blow lands at 42;
  // - the lever outline shows only for a living Echo that hangs beside the duct mouth and has missed: not
  //   while the wind blows it in, not in its last frame, and not on the lever.
  if (s.room === 4) {
    if (s.cycleF === CM_BLOW_AT) s.entryHint = false
    s.echoMissHint = !s.roomWon && !s.leverHeld ? cm4EchoMissHint(echoes) : null
    s.echoMiss = s.echoMissHint !== null
  }
  // Room 4: the duct wind, the beat 4 show's bird and the lever. The wind is off while the lever is
  // held; the streaks' drift stops with it.
  if (s.room === 4) {
    if (s.cycleF === CM_LAUGH_FROM) {
      s.leverHeld = false
      s.leverHeldF = 0
    }
    const wind = s.roomWon || s.leverHeld ? 0 : CM4_WIND
    s.windSpeed = wind
    if (wind > 0) s.streakShift = (s.streakShift + wind) % 16
    // Beat 4's show: a tin bird is fed into the duct mouth at 180, flies left at 4 px/f and stops on
    // the lever's right edge at 188 (it presses it; the wire glows and the shutter lifts a little, drawing only). It never
    // holds the lever and never hurts.
    if (s.cycleF === CM_SHOW_FROM) {
      s.birds.length = 0
      s.birds.push({ x: CM4_BIRD_FROM_X, y: CM4_BIRD_Y, alive: true })
      s.lastLaunchF = s.cycleF
    }
    if (s.cycleF >= CM_SHOW_FROM && s.cycleF < CM_KEY_FROM) {
      for (let i = 0; i < s.birds.length; i++) {
        const b = s.birds[i]!
        if (b.x > CM4_BIRD_STOP_X) b.x = Math.max(CM4_BIRD_STOP_X, b.x - CM4_BIRD_SPEED)
      }
    } else if (s.birds.length > 0) {
      s.birds.length = 0
    }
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
    // Each blow's 42 f warning: the floor from the wall (x 144) to the right wall. The ledge is spared,
    // so no band is drawn there: the wave ends before the ledge.
    for (const w of clockmakerBlowWindows(4)) {
      if (f >= w.tellFrom && f <= w.tellTo) {
        out.push({ kind: 'tell', box: { x: 9 * TILE, y: CM_FLOOR_Y - 8, w: (CM_ROOM4.cols - 1 - 9) * TILE, h: 8 }, beat: w.beat })
      }
    }
  }
  return out
}

/** The echo outline that stays until the key goes in, or null before he has shown it. */
export function clockmakerOutline(s: ClockmakerState): CmMark | null {
  if (s.roomWon) return null
  if (s.room === 4) {
    // The outline always marks the duct mouth, also when an Echo has missed: the advice says which way
    // to move it, and the box stays where C works.
    return s.echoMiss || s.outlineShown || s.entryHint ? { kind: 'outline', box: CM_ROOM4.mark, beat: 0 } : null
  }
  if (!s.outlineShown) return null
  if (s.room === 1) return { kind: 'outline', box: CM_ROOM1.mark, beat: 0 }
  if (s.room === 2) return { kind: 'outline', box: CM_ROOM2.mark, beat: 0 }
  if (s.room === 3) return { kind: 'outline', box: CM_ROOM3.mark, beat: 0 }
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
 * The Clockmaker's own body: where he is drawn. Touching him never hurts. In room 2 he
 * rides his trolley under the hanging passage, so his place there depends on the cycle frame.
 */
export function clockmakerBodyBox(room: ClockmakerRoomId, cycleF = 0): Box {
  const h = 44
  const y = CM_FLOOR_Y - h
  if (room === 1) return { x: CM_ROOM1.bossX - 14, y, w: 28, h }
  if (room === 2) return { x: cm2CartX(cycleF), y: CM2_PASSAGE.h, w: CM2_TROLLEY_W, h }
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
  // Touching him never hurts, in any room: only his machines do.
  const beat = clockmakerBeat(s.cycleF)
  if (s.room === 1) {
    // The hammer wave: a grounded Pip is hit when a front crosses him; a jump clears it.
    if (!grounded) return null
    if (feet <= CM_FLOOR_Y - CM1_WAVE_H) return null
    // The same fronts as `cm1Waves`, as plain numbers: this runs on every step and makes no objects.
    const cycle = clockmakerCycleF(s.cycleF)
    for (const blow of CM1_BLOW_BEATS) {
      const reach = (cycle - ((blow - 1) * CM_BEAT_F + CM_BLOW_AT)) * CM1_WAVE_SPEED
      if (reach < 0) continue
      const left = CM_ROOM1.bossX - reach
      const right = CM_ROOM1.bossX + reach
      if (left > 0 && px + pw > left - 8 && px < left + 8) return 'wave'
      if (right < CM_ROOM1.cols * TILE && px + pw > right - 8 && px < right + 8) return 'wave'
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
    // The floor blow sweeps the floor (top 192) with the beat's own reach (8, 10, 14 px); a jump clears
    // it. The ledge is spared (the balcony to watch from): a Pip on it, half over its edge or jumping
    // down from it is never hit by the ledge. Left of the room (the stair back to room 3 in the joined
    // map) nothing reaches him.
    if (beat >= 1 && beat <= 3 && px + pw > 0) {
      const inBeat = s.cycleF % CM_BEAT_F
      if (inBeat >= CM_BLOW_AT) {
        if (feet > CM_FLOOR_Y - CM4_BLOW_H[beat - 1]!) return 'blow'
      }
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
  void falling
  const key = keyOverride ?? clockmakerRoomSpec(s.room).key
  const feet = py + ph
  // A landing counts when the feet came down onto the key's top this step: above it before, or at most
  // 4 px under it (a small kindness at the top of a jump), at or below it now, and lower than before. A ride along at a constant height never counts (the feet
  // equal), and a ghost or the floor that stopped the fall in the same step (the falling flag is
  // false then) does not stop the landing counting.
  if (!(prevFeet <= key.y + 4 && feet >= key.y && feet > prevFeet)) return false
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
  s.echoMiss = false
  s.echoMissHint = null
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
  /** Room 4: what the missed Echo needs to move, or null. */
  readonly echoMissHint: 'higher' | 'lower' | 'closer' | null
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
  /** Room 4: the duct wind's streaks: drift px 0..15 (advances while the wind blows, stops while held). */
  readonly streakShift: number
  /** Room 4: the lever in the slit. */
  readonly lever: Box | null
  /** Room 4: the shutter in front of the key; open while the lever is held, lifted a little under the bird. */
  readonly shutter: { readonly box: Box; readonly open: boolean; readonly liftPx: number } | null
  /** Room 4: the wire from the lever along the ceiling to the shutter; lit while the lever is held. */
  readonly wire: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly lit: boolean } | null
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
    echoMissHint: s.echoMissHint,
    frozen: false,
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
    leverClick: s.room === 4 && s.cycleF >= CM4_TAP_F && s.cycleF < CM4_TAP_TO,
    streakShift: s.room === 4 ? s.streakShift : 0,
    lever: s.room === 4 ? CM4_LEVER : null,
    shutter: s.room === 4 ? { box: CM4_SHUTTER, open: !s.roomWon && s.leverHeld, liftPx: cm4LiftPx(s) } : null,
    wire: s.room === 4 ? { x0: CM4_WIRE_X0, y0: CM4_LEVER.y, x1: CM4_WIRE_X1, y1: CM4_WIRE_Y, lit: !s.roomWon && (s.leverHeld || cm4LiftPx(s) > 0) } : null,
  }
}

/** How far the shutter hangs raised on beat 4, px (drawing only; its solid never changes with it): 2 px a frame up, 2 down. */
function cm4LiftPx(s: ClockmakerState): number {
  if (s.roomWon || s.cycleF < CM4_TAP_F || s.cycleF >= CM4_TAP_TO) return 0
  return Math.min(CM4_SHOW_LIFT, 2 * (s.cycleF - CM4_TAP_F + 1), 2 * (CM4_TAP_TO - s.cycleF))
}

// --- Re-exports the tests and the player read ------------------------------------------------------

export { PLAYER_W, SPRINT_MAX, SUPER_H, SMALL_H, WALK_MAX }
