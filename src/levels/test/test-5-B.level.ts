// Test room "THE CLOCKMAKER" (the plain boss room, test-5-B): the short entrance, rooms 1 to 4 (the
// stool, the tray, the parcel, the bellows duct) and the ways between them in ONE map, with a goal
// behind room 4. Loaded from `?level=test-5-B`. Plain look, no scenery, no music of its own (World 1's plays).
//
//   entrance  cols 0..11    spawn, a sign; the Clockmaker winds himself up in room 1, safe, the way past
//                           him is shut.
//   room 1    cols 12..41   The stool: 30 columns, flat floor, hammer wave, stool, key 120 px.
//   way       cols 42..46   a short floor with a one-tile step to jump.
//   room 2    cols 47..80   The tray: 34 columns, the pit of 18 tiles between two banks of 8, cart and
//                           tray at 1.25 px/f, gears, the glide and the hop.
//   way       cols 81..85   a short floor with a one-tile step to jump.
//   room 3    cols 86..113  The parcel: 28 columns, the pendulum, the well and the key; its flag is the
//                           map's midpoint and makes Pip big.
//   way       cols 114..121 the stair way into room 4: a floor out of room 3, then three 2-tile steps
//                           up to the corridor floor at the ledge's height.
//   room 4    cols 122..148 The bellows duct: 27 columns, the duct cut into the left end wall (slit
//                           y 124..137), the duct wind, the lever in the slit, the shutter in front of
//                           the key, the ledge with the lamp and the flag, the floor blows.
//   goal      cols 149..156 the goal flag behind room 4.
//
// Each room is copied tile for tile from its own single-room map (`test-clockmaker.level.ts`); the
// only changes are its doorway tiles (the side walls open two tiles above the floor), its spawn cell
// becoming its checkpoint flag ('C') and its inner goal cell becoming empty. Room 4 is the one
// exception on its left: the way in is the corridor its stair leads to — the top of its left wall
// block (the wall's rows above the ledge) is opened, its floor being the wall block's own row at the
// ledge's height (CM4_LEDGE.y); the model's tiles below that row are untouched. Every room starts
// with its flag and one lamp right beside it, at the single room's own places. The fight is the
// joined field (`src/boss/clockmaker-joined.ts`), which runs the single-room model at each room's
// offset.

import { CM2_TROLLEY_W, CM2_WAIT_X, CM4_LEDGE, CM4_SLIT, CM4_WIND_ZONE, clockmakerRoomSpec, cm4EchoMouth, CM_FLOOR_ROW, type ClockmakerRoomId } from '../../boss/clockmaker.ts'
import { TILE } from '../../physics/constants.ts'
import {
  CM_JOINED_ENTRANCE_SIGN_COL,
  CM_JOINED_ENTRANCE_SPAWN_COL,
  CM_JOINED_LAYOUT,
  joinedStairSteps,
  joinedWayCols,
  joinedWayFirstCol,
  joinedWayStepCols,
  type ClockmakerJoinedRoom,
} from '../../boss/clockmaker-joined.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

export const TEST_5_B_ID = 'test-5-B'

/**
 * The boards' own columns in each room: the single rooms' sign cells stay as they are, and the joined
 * map moves each board to a free place where neither its lamp, its flag nor a machine at rest covers it.
 * Room 1 and 2: the lamp stands at col 3 (48..64) beside the flag at col 2; the board at col 5 (66..110)
 * clears it. Room 3: the flag is at col 7, the lamp at col 9 and the bob's 32 px box sweeps 118..346;
 * the board at col 3 (34..78) clears them all. Room 4: the ledge holds the lamp (col 15) and the flag
 * (col 14) and no 44 px board fits beside them; the board stands on the floor at col 19 (290..334), free
 * of the lamp, the flag, the wire along the ceiling (x 104..344), the shutter (336..352) and the key (368..400).
 */
const BOARD_COL: Readonly<Partial<Record<ClockmakerRoomId, number>>> = { 1: 5, 2: 5, 3: 3, 4: 19 }
/** Room 4's board stands on the floor (row 11), not on the single room's ledge sign cell (row 3). */
const BOARD_ROW: Readonly<Partial<Record<ClockmakerRoomId, number>>> = { 4: 11 }

/** The room's board column in its own room px (the single room's sign column unless moved). */
function boardCol(room: ClockmakerRoomId): number {
  return BOARD_COL[room] ?? clockmakerRoomSpec(room).sign.col
}

/** The room's board row in its own room px (the single room's sign row unless moved). */
function boardRow(room: ClockmakerRoomId): number {
  return BOARD_ROW[room] ?? clockmakerRoomSpec(room).sign.row
}

/** The corridor cut into room 4's left wall block: the wall's columns up to the duct mouth (the model's slit). */
const ROOM4_CORRIDOR_LAST_COL = (CM4_SLIT.x + CM4_SLIT.w) / TILE - 1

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
  g[F - 1]![CM_JOINED_ENTRANCE_SPAWN_COL] = 'S'
  g[F - 1]![CM_JOINED_ENTRANCE_SIGN_COL] = 'i'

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
    const br = boardRow(e.room)
    if (bc !== spec.sign.col || br !== spec.sign.row) {
      g[spec.sign.row]![e.col + spec.sign.col] = '.'
      g[br]![e.col + bc] = 'i'
    }
    if (e.room === 4) {
      // The way in: the top of the left wall block is open as the corridor the stair leads to, its
      // floor the wall block's own row at the ledge's height (CM4_LEDGE.y). The way out is the right
      // doorway, as in every room.
      const ledgeRow = CM4_LEDGE.y / TILE
      for (let r = 0; r < ledgeRow; r++) for (let c = 0; c <= ROOM4_CORRIDOR_LAST_COL; c++) g[r]![e.col + c] = '.'
      for (const row of [F - 2, F - 1]) g[row]![e.col + e.cols - 1] = '.'
    } else {
      for (const row of [F - 2, F - 1]) {
        g[row]![e.col] = '.'
        g[row]![e.col + e.cols - 1] = '.'
      }
    }
  }

  // The ways: floor, then a one-tile step two tiles wide to jump; the way into room 4 is a floor out
  // of room 3 and three 2-tile steps up to room 4's corridor floor (the wall block's row at the ledge).
  for (let i = 0; i < L.rooms.length - 1; i++) {
    const first = joinedWayFirstCol(L, i)
    const width = joinedWayCols(L, i)
    const next = L.rooms[i + 1]!
    if (next.room === 4) {
      // The floor out of room 3 (its first two columns), then the stair's 2-tile steps down to the
      // bottom row; the corridor floor is room 4's own wall block row at the ledge's height.
      for (let c = first; c < first + 2; c++) {
        g[F]![c] = '#'
        g[F + 1]![c] = '#'
      }
      const steps = joinedStairSteps(L, i)
      for (let c = first + 2; c < first + width; c++) {
        const step = steps.find((st) => c >= st.col && c < st.col + 2)
        if (step === undefined) throw new Error(`test-5-B: no stair step covers way col ${c}`)
        for (let r = step.row; r < L.rows; r++) g[r]![c] = '#'
      }
    } else {
      for (let c = first; c < first + width; c++) {
        g[F]![c] = '#'
        g[F + 1]![c] = '#'
      }
      const step = joinedWayStepCols(L, i)
      for (let c = step.first; c <= step.last; c++) g[F - 1]![c] = '#'
    }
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
function roomRule(room: 1 | 2 | 3 | 4) {
  const e = entry(room)
  const spec = clockmakerRoomSpec(room)
  return {
    echoes: 1,
    picture: room === 2 ? ('under' as const) : room === 3 ? ('carried' as const) : room === 4 ? ('duct' as const) : ('stands' as const),
    sign: { col: e.col + boardCol(room), row: boardRow(room) },
    won: [{ col: e.col, row: 0, cols: e.cols, rows: CM_JOINED_LAYOUT.rows }],
    ...(room === 4 ? { startsAtCol: e.col } : {}),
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
  // On the last part of the entrance the view moves over (ordinary 16 px margin) so the player sees
  // room 1 ahead — the key, the barrier and the Clockmaker winding himself up — before the room's
  // flag; the look ends at the right edge of room 1's barrier (the model's own box).
  looks: [
    {
      fromCol: 6,
      showCol: entry(1).col + Math.ceil((clockmakerRoomSpec(1).barrier.x + clockmakerRoomSpec(1).barrier.w) / TILE),
    },
    // Room 2: from the doorway on, the Clockmaker on his trolley and the tray are in the picture, at every view width.
    {
      fromCol: entry(2).col,
      showCol: entry(2).col + Math.ceil((CM2_WAIT_X + 2 * CM2_TROLLEY_W) / TILE),
    },
    // Room 3: from past its board on, the Clockmaker, his key and the whole swing are in the picture.
    {
      fromCol: entry(3).col + BOARD_COL[3]! + 2,
      showCol: entry(3).col + Math.ceil((clockmakerRoomSpec(3).bossX + TILE) / TILE),
    },
  ],
  // Room 4's duct wind: the model's own zone (cols 1..8, rows 7..8, leftward), moved to the room's
  // place in the joined map. The joined field's force control is the model's own speed rule.
  windZones: [
    {
      col: entry(4).col + CM4_WIND_ZONE.col,
      row: CM4_WIND_ZONE.row,
      cols: CM4_WIND_ZONE.cols,
      rows: CM4_WIND_ZONE.rows,
      dir: CM4_WIND_ZONE.dir,
    },
  ],
  // Room 4's duct mouth, in level px: a ghost left within 16 px above or below the slit and up to
  // 24 px in front of it is pulled into the slit. Only this level (and its plain test room) declares it.
  echoMouths: [cm4EchoMouth(entry(4).col * TILE)],
  echoRooms: [
    // The entrance before room 1: no lamp and no Echo.
    {
      echoes: 0,
      picture: 'stands' as const,
      sign: { col: CM_JOINED_ENTRANCE_SIGN_COL, row: CM_FLOOR_ROW - 1 },
      won: [{ col: 0, row: 0, cols: CM_JOINED_LAYOUT.entranceCols, rows: CM_JOINED_LAYOUT.rows }],
    },
    roomRule(1),
    roomRule(2),
    roomRule(3),
    roomRule(4),
  ],
} as const

export { CM_JOINED_LAYOUT }
