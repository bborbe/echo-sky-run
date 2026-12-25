// Test room "THE CLOCKMAKER" (the plain boss room, test-5-B): the short entrance, rooms 1 to 3 (the
// stool, the tray, the parcel) and the ways between them in ONE map, with a goal behind room 3.
// Loaded from `?level=test-5-B`. Plain look, no scenery, no music.
//
//   entrance  cols 0..7    spawn, a sign; the Clockmaker winds himself up in room 1, safe, the way past
//                          him is shut.
//   room 1    cols 8..37   The stool: 30 columns, flat floor, hammer wave, stool, key 120 px.
//   way       cols 38..42  a short floor with a one-tile step to jump.
//   room 2    cols 43..76  The tray: 34 columns, the pit of 18 tiles between two banks of 8, cart and
//                          tray at 1.25 px/f, gears, the glide and the hop.
//   way       cols 77..81  a short floor with a one-tile step to jump.
//   room 3    cols 82..109 The parcel: 28 columns, the pendulum, the well and the key; its flag is the
//                          map's midpoint and makes Pip big.
//   goal      cols 110..117 the goal flag behind room 3.
//
// Each room is copied tile for tile from its own single-room map (`test-clockmaker.level.ts`); the
// only changes are its doorway tiles (the side walls open two tiles above the floor), its spawn cell
// becoming its checkpoint flag ('C') and its inner goal cell becoming empty. Every room starts with
// its flag and one lamp right beside it, at the single room's own places. The fight is the joined
// field (`src/boss/clockmaker-joined.ts`), which runs the single-room model at each room's offset.

import { clockmakerRoomSpec, CM_FLOOR_ROW, type ClockmakerRoomId } from '../../boss/clockmaker.ts'
import { TILE } from '../../physics/constants.ts'
import { CM_JOINED_LAYOUT, joinedWayStepCols, type ClockmakerJoinedRoom } from '../../boss/clockmaker-joined.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

export const TEST_5_B_ID = 'test-5-B'

/**
 * The boards' own columns in each room: the single rooms' sign cells stay as they are, and the joined
 * map moves each board to a free place where neither its lamp, its flag nor a machine at rest covers it.
 * Room 1 and 2: the lamp stands at col 3 (48..64) beside the flag at col 2; the board at col 5 (66..110)
 * clears it. Room 3: the flag is at col 11, the lamp at col 9 and the bob sweeps 164..300; the board at
 * col 3 (34..78) clears them all.
 */
const BOARD_COL: Readonly<Partial<Record<ClockmakerRoomId, number>>> = { 1: 5, 2: 5, 3: 3 }

/** The room's board column in its own room px (the single room's sign column unless moved). */
function boardCol(room: ClockmakerRoomId): number {
  return BOARD_COL[room] ?? clockmakerRoomSpec(room).sign.col
}

/** The room's entry in the joined layout, by room id. */
function entry(room: ClockmakerRoomId): ClockmakerJoinedRoom {
  const e = CM_JOINED_LAYOUT.rooms.find((r) => r.room === room)
  if (e === undefined) throw new Error(`test-5-B: the joined layout has no room ${room}`)
  return e
}

function buildRows(): string[] {
  const L = CM_JOINED_LAYOUT
  const F = CM_FLOOR_ROW // the rooms' floor row, from the model
  const g = Array.from({ length: L.rows }, () => Array.from({ length: L.cols }, () => '.'))

  // The entrance: left wall, floor, spawn and sign.
  for (let r = 0; r < L.rows; r++) g[r]![0] = '#'
  for (let c = 0; c < L.entranceCols; c++) {
    g[F]![c] = '#'
    g[F + 1]![c] = '#'
  }
  g[F - 1]![2] = 'S'
  g[F - 1]![4] = 'i'

  // Each room: its own single-room tiles, then the doorway cells, its flag and the goal cell cleared.
  for (const e of L.rooms) {
    const rows = CLOCKMAKER_ROOMS[e.room].rows
    for (let r = 0; r < L.rows; r++) {
      for (let c = 0; c < e.cols; c++) g[r]![e.col + c] = rows[r]![c]!
    }
    const spec = clockmakerRoomSpec(e.room)
    g[spec.spawn.row]![e.col + spec.spawn.col] = 'C'
    g[spec.goal.row]![e.col + spec.goal.col] = '.'
    const bc = boardCol(e.room)
    if (bc !== spec.sign.col) {
      g[spec.sign.row]![e.col + spec.sign.col] = '.'
      g[spec.sign.row]![e.col + bc] = 'i'
    }
    for (const row of [F - 2, F - 1]) {
      g[row]![e.col] = '.'
      g[row]![e.col + e.cols - 1] = '.'
    }
  }

  // The ways: floor, then a one-tile step two tiles wide to jump.
  for (let i = 0; i < L.rooms.length - 1; i++) {
    const first = L.rooms[i]!.col + L.rooms[i]!.cols
    for (let c = first; c < first + L.wayCols; c++) {
      g[F]![c] = '#'
      g[F + 1]![c] = '#'
    }
    const step = joinedWayStepCols(L, i)
    for (let c = step.first; c <= step.last; c++) g[F - 1]![c] = '#'
  }

  // The goal area behind the last room: floor, the right wall and the goal flag.
  for (let c = L.goalCol; c < L.cols; c++) {
    g[F]![c] = '#'
    g[F + 1]![c] = '#'
  }
  for (let r = 0; r < L.rows; r++) g[r]![L.cols - 1] = '#'
  g[F - 1]![L.goalCol + 3] = 'F'

  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

/** The room's own echo-room rule (one lamp beside its flag, its sign, its won place and its Echo kind). */
function roomRule(room: 1 | 2 | 3) {
  const e = entry(room)
  const spec = clockmakerRoomSpec(room)
  return {
    echoes: 1,
    picture: room === 2 ? ('moves' as const) : room === 3 ? ('warps' as const) : ('stands' as const),
    sign: { col: e.col + boardCol(room), row: spec.sign.row },
    won: [{ col: e.col, row: 0, cols: e.cols, rows: CM_JOINED_LAYOUT.rows }],
    lamp: { col: e.col + spec.lamp.col, row: spec.lamp.row },
    ...(room === 2 ? { momentumEcho: true, echoByRunKey: true, echoRunSpeed: 3.0 } : {}),
    ...(room === 3 ? { warp: true } : {}),
  }
}

export const LEVEL_META = {
  id: TEST_5_B_ID,
  name: 'THE CLOCKMAKER',
  boss: true,
  bossId: 'clockmaker',
  // From the entrance on the view is held over so the player sees room 1 ahead — the key, the barrier
  // and the Clockmaker winding himself up — before he reaches the room's flag. The look ends at the
  // right edge of room 1's barrier (the model's own box).
  looks: [
    {
      fromCol: 0,
      showCol: entry(1).col + Math.ceil((clockmakerRoomSpec(1).barrier.x + clockmakerRoomSpec(1).barrier.w) / TILE),
      // The view sits at Pip's own left edge: room 1's Clockmaker is 394 px in, so only so much of the
      // 398 px view can show him at the start line.
      margin: 0,
    },
  ],
  echoRooms: [
    // The entrance before room 1: no lamp and no Echo.
    {
      echoes: 0,
      picture: 'stands' as const,
      sign: { col: 4, row: CM_FLOOR_ROW - 1 },
      won: [{ col: 0, row: 0, cols: CM_JOINED_LAYOUT.entranceCols, rows: CM_JOINED_LAYOUT.rows }],
    },
    roomRule(1),
    roomRule(2),
    roomRule(3),
  ],
} as const

export { CM_JOINED_LAYOUT }
