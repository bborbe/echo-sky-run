// Test room "THE CLOCKMAKER" — the Clockmaker's four rooms as a model in the real engine, no picture:
// one clock of 8 beats, 60 f each (480 f a cycle), one blow on each of beats 1 to 3 (42 f wind-up,
// lands at frame 42, lasts to frame 60), the show on beat 4 (180-240), the key out on beats 5 to 7
// (240-420), the laugh on beat 8. Plain look, no scenery. Loaded from `?level=test-clockmaker`.
//
// The four rooms are modelled one at a time (the joined fight's full run chains them):
//   room 1 The stool    30 x 14, flat floor, hammer wave 4 px/f on beats 1 and 3, stool 56-72 px, key 120 px
//   room 2 The tray     to come
//   room 3 The parcel   to come
//   room 4 The bellows  30 x 14, flat floor, a drop at col 10, steady wind 3.25 px/f, gusts 3.5 px/f on
//                       beats 1 to 3, tin birds 4 px/f, the lever over the drop, key 64 px

import { CM3_PIVOT, CM_FLOOR_Y, CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4, type ClockmakerRoomId, type ClockmakerRoomSpec } from '../../boss/clockmaker.ts'

const COLS = 30
const ROWS = 14

/** A blank 30 x 14 room: solid walls at cols 0 and 29, floor rows 12 and 13. */
function blankRoom(floorFromCol = 1): string[][] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (let r = 0; r < ROWS; r++) {
    g[r]![0] = '#'
    g[r]![COLS - 1] = '#'
  }
  for (let c = floorFromCol; c < COLS; c++) {
    g[12]![c] = '#'
    g[13]![c] = '#'
  }
  return g
}

function room1Rows(): string[] {
  const g = blankRoom(1)
  g[11]![CM_ROOM1.spawn.col] = 'S'
  g[11]![CM_ROOM1.sign.col] = 'i'
  g[11]![CM_ROOM1.goal.col] = 'F'
  return g.map((r) => r.join(''))
}

function room2Rows(): string[] {
  // 34 columns: left bank cols 0..7 (wall col 0), pit cols 8..25, right bank cols 26..33 (wall col 33).
  const g = Array.from({ length: ROWS }, () => Array.from({ length: CM_ROOM2.cols }, () => '.'))
  for (let r = 0; r < ROWS; r++) {
    g[r]![0] = '#'
    g[r]![CM_ROOM2.cols - 1] = '#'
  }
  for (let c = 1; c <= 7; c++) {
    g[12]![c] = '#'
    g[13]![c] = '#'
  }
  for (let c = 26; c <= 32; c++) {
    g[12]![c] = '#'
    g[13]![c] = '#'
  }
  g[11]![CM_ROOM2.spawn.col] = 'S'
  g[11]![CM_ROOM2.sign.col] = 'i'
  g[11]![CM_ROOM2.goal.col] = 'F'
  return g.map((r) => r.join(''))
}

function room3Rows(): string[] {
  // 28 columns: flat floor rows 12-13, walls col 0 and col 27. The well's bar wall at col 21 (and the
  // room's right wall col 27) reach the ceiling; the hanging bars at cols 12 and 16 hang from the
  // ceiling to row 6; the pendulum's pivot o sits at (14,2).
  const g = Array.from({ length: ROWS }, () => Array.from({ length: CM_ROOM3.cols }, () => '.'))
  for (let r = 0; r < ROWS; r++) {
    g[r]![0] = '#'
    g[r]![CM_ROOM3.cols - 1] = '#'
    if (r < 12) {
      g[r]![20] = '#'
      if (r <= 6) {
        g[r]![12] = '#'
        g[r]![16] = '#'
      }
    }
  }
  for (let c = 0; c < CM_ROOM3.cols; c++) {
    g[12]![c] = '#'
    g[13]![c] = '#'
  }
  g[CM3_PIVOT.row]![CM3_PIVOT.col] = 'o'
  g[11]![CM_ROOM3.spawn.col] = 'S'
  g[11]![CM_ROOM3.sign.col] = 'i'
  g[11]![CM_ROOM3.goal.col] = 'F'
  return g.map((r) => r.join(''))
}

function room4Rows(): string[] {
  const g = blankRoom(10)
  g[11]![CM_ROOM4.spawn.col] = 'S'
  g[11]![CM_ROOM4.sign.col] = 'i'
  g[11]![CM_ROOM4.goal.col] = 'F'
  return g.map((r) => r.join(''))
}

export interface ClockmakerRoom {
  readonly id: ClockmakerRoomId
  readonly spec: ClockmakerRoomSpec
  readonly rows: readonly string[]
}

export const CLOCKMAKER_ROOMS: Readonly<Record<ClockmakerRoomId, ClockmakerRoom>> = {
  1: { id: 1, spec: CM_ROOM1, rows: room1Rows() },
  2: { id: 2, spec: CM_ROOM2, rows: room2Rows() },
  3: { id: 3, spec: CM_ROOM3, rows: room3Rows() },
  4: { id: 4, spec: CM_ROOM4, rows: room4Rows() },
} as unknown as Readonly<Record<ClockmakerRoomId, ClockmakerRoom>>

for (const room of Object.values(CLOCKMAKER_ROOMS)) {
  for (const row of room.rows) {
    if (row.length !== room.spec.cols) throw new Error(`test-clockmaker room ${room.id}: a row is ${row.length} wide, expected ${room.spec.cols}`)
  }
  if (room.rows.length !== room.spec.rows) throw new Error(`test-clockmaker room ${room.id}: ${room.rows.length} rows, expected ${room.spec.rows}`)
}

export const LEVEL_ROWS = CLOCKMAKER_ROOMS[1].rows

export const LEVEL_META = {
  id: 'test-clockmaker',
  name: 'THE CLOCKMAKER',
  // The model's own rooms carry the fight's rules in the test helpers; the room's meta stays plain.
} as const

export { CM_FLOOR_Y }
