// The Clockmaker's joined fight: one map with the entrance, rooms 1 to 4 and the ways between them,
// run as ONE boss field. The single-room model (`clockmaker.ts`) is untouched: every room keeps its
// own `ClockmakerState`, and every rule is the model's own call — `stepClockmaker`, `clockmakerHit`,
// `clockmakerKeyStrike`, `clockmakerStomp`, `clockmakerView` — with the room's world x offset
// subtracted on the way in and added on the way out. Nothing of the model's timing, sizes, attacks or
// windows is copied here.
//
// Each room starts at its own flag (the checkpoint at the room's spawn cell) and its own lamp stands
// beside it. The room's clock starts at cycle frame 0 on the step after Pip's box reaches the flag's
// column, exactly as the single room starts at its spawn. A death or restart resets the active room
// to cycle frame 0 at that flag; a room already won stays won. When a key is stomped the room is won,
// its barrier opens and he flees to the next room (drawn there winding himself up until Pip arrives).
// The goal behind the last room ends the level; `defeated()` stays false so the goal tile is the end.
//
// Room 4 (the bellows duct) joins as the fourth entry of the layout: the field is generic over the
// layout's rooms, and its shutter (the barrier), duct fillers, lever, wire, streaks and wind are
// shifted by the room's own origin like every other. Its clock starts at the model's entry frame
// (CM4_ENTRY_CYCLE_F, 0), its barrier is the shutter (open while a ghost holds the lever), and its
// wind is the model's own (CM4_WIND, off while the lever is held or the room is won). The duct wind
// slides a ghost out from under Pip's feet here and nowhere else (windEchoSlipsPip).

import type { BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { Box } from '../physics/collision.ts'
import type { ForceControl } from '../game/forces.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { ECHO_W } from '../echo/echo.ts'
import {
  CM1_STOOL_TOP,
  CM2_HEIGHT,
  CM2_MARK_X,
  CM2_PASSAGE,
  CM3_RIGHT_DROP,
  CM3_SWEEP_WINDOWS,
  CM3_WELL_FIRST,
  CM4_BOTTOM_FILLER,
  CM4_LEDGE,
  CM4_SHUTTER,
  CM4_SLIT,
  CM4_TOP_FILLER,
  CM4_WIND,
  CM_CYCLE_F,
  CM_FLOOR_ROW,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_LAUGH_FROM,
  CM_SHOW_FROM,
  cm3ThrowAt,
  cm4ShutterPush,
  clockmakerBeat,
  clockmakerBodyBox,
  clockmakerHit,
  clockmakerKeyOpen,
  clockmakerKeyStrike,
  clockmakerRoomSpec,
  clockmakerStomp,
  clockmakerTells,
  clockmakerView,
  createClockmakerState,
  respawnClockmaker,
  stepClockmaker,
  type ClockmakerRoomId,
  type ClockmakerRoomSpec,
  type ClockmakerState,
  type ClockmakerView,
  type CmBird,
  type CmEchoLike,
  type CmGear,
  type CmMark,
  type CmWave,
} from './clockmaker.ts'

// --- The joined map's layout ----------------------------------------------------------------------

/**
 * Room 2's bridge in room px: once the room is won, planks lie over the pit's 18 tiles, level with both banks. The winning
 * hit throws Pip up over the pit; he comes down on them and walks off either way, or back again.
 */
export const CM2_BRIDGE: Box = { x: 8 * TILE, y: CM_FLOOR_Y, w: 18 * TILE, h: 6 }

/** His hit is shown this long: he reels, then he hops off to the next room. The next room does not wait for it. */
export const CM_REEL_F = 32
export const CM_FAREWELL_F = 64

/** Rows of the joined map: the single rooms' own rows (the model's spec). */
export const CM_JOINED_ROWS = clockmakerRoomSpec(1).rows
/** The short entrance before room 1: long enough for the Clockmaker to be fully in view for 60 f of running. */
export const CM_JOINED_ENTRANCE_COLS = 12
/** The entrance's spawn column (the level's 'S' tile). */
export const CM_JOINED_ENTRANCE_SPAWN_COL = 2
/** The entrance's own sign column (the level's 'i' tile): its board stands on the entrance floor. */
export const CM_JOINED_ENTRANCE_SIGN_COL = 4
/** The way between two rooms (a short floor with a one-tile step to jump). */
export const CM_JOINED_WAY_COLS = 5
/** The way into room 4: a floor out of room 3, then three 2-tile steps up to the corridor floor at the ledge's height. */
export const CM_JOINED_STAIR_COLS = 8
/** The goal area behind the last room. */
export const CM_JOINED_GOAL_COLS = 8
/** The big clock face's quarters: one goes out for each room won (room 4 included when it joins). */
export const CM_QUARTERS = 4
/** The parcel's drawn box, px. */
const PARCEL_SIZE = 14

export interface ClockmakerJoinedRoom {
  readonly room: ClockmakerRoomId
  /** The room's first column in the joined map. */
  readonly col: number
  /** The room's width in tiles (the width of its own map). */
  readonly cols: number
}

export interface ClockmakerJoinedLayout {
  readonly rows: number
  readonly entranceCols: number
  readonly wayCols: number
  readonly goalCols: number
  /** The rooms in play order, each at its own column. Room 4 joins as the fourth entry. */
  readonly rooms: readonly ClockmakerJoinedRoom[]
  /** The first column of the goal area behind the last room. */
  readonly goalCol: number
  /** The map's full width in tiles. */
  readonly cols: number
}

/** The width of the way that leads into `room` (the stair for room 4, the short floor for the rest). */
export function joinedWayWidthBefore(room: ClockmakerRoomId): number {
  return room === 4 ? CM_JOINED_STAIR_COLS : CM_JOINED_WAY_COLS
}

/** The joined layout for a list of rooms: entrance, room, way, room, …, last room, goal area. */
export function clockmakerJoinedLayout(roomIds: readonly ClockmakerRoomId[]): ClockmakerJoinedLayout {
  const rooms: ClockmakerJoinedRoom[] = []
  let col = CM_JOINED_ENTRANCE_COLS
  for (let i = 0; i < roomIds.length; i++) {
    const room = roomIds[i]!
    const cols = clockmakerRoomSpec(room).cols
    rooms.push({ room, col, cols })
    col += cols
    if (i < roomIds.length - 1) col += joinedWayWidthBefore(roomIds[i + 1]!)
  }
  return {
    rows: CM_JOINED_ROWS,
    entranceCols: CM_JOINED_ENTRANCE_COLS,
    wayCols: CM_JOINED_WAY_COLS,
    goalCols: CM_JOINED_GOAL_COLS,
    rooms,
    goalCol: col,
    cols: col + CM_JOINED_GOAL_COLS,
  }
}

/** The rooms joined today (the plain room test-5-B): the stool, the tray, the parcel and the duct. */
export const CM_JOINED_ROOM_IDS: readonly ClockmakerRoomId[] = [1, 2, 3, 4]

/** The plain room's layout: entrance, room 1, way, room 2, way, room 3, the stair way, room 4, goal. */
export const CM_JOINED_LAYOUT: ClockmakerJoinedLayout = clockmakerJoinedLayout(CM_JOINED_ROOM_IDS)

/** The way's step block (one tile high, two tiles wide) in the way after room `i`: the way's cols 2..3. */
export function joinedWayStepCols(layout: ClockmakerJoinedLayout, index: number): { readonly first: number; readonly last: number } {
  const room = layout.rooms[index]
  const first = (room?.col ?? 0) + (room?.cols ?? 0)
  return { first: first + 2, last: first + 3 }
}

/** The way's first column after room `index`. */
export function joinedWayFirstCol(layout: ClockmakerJoinedLayout, index: number): number {
  const room = layout.rooms[index]
  return (room?.col ?? 0) + (room?.cols ?? 0)
}

/** The way's own width after room `index` (the stair way before room 4 is wider). */
export function joinedWayCols(layout: ClockmakerJoinedLayout, index: number): number {
  const next = layout.rooms[index + 1]
  return next === undefined ? 0 : joinedWayWidthBefore(next.room)
}

/** One step of the stair way before room 4: its first column and the row of its top surface. */
export interface JoinedStairStep {
  readonly col: number
  readonly row: number
}

/** The stair way's steps after room `index` (empty for a plain way): three 2-tile steps up to the corridor floor. */
export function joinedStairSteps(layout: ClockmakerJoinedLayout, index: number): readonly JoinedStairStep[] {
  const next = layout.rooms[index + 1]
  if (next === undefined || next.room !== 4) return []
  const first = joinedWayFirstCol(layout, index)
  const steps: JoinedStairStep[] = []
  // The way's first two columns are the floor out of room 3; then 2-tile steps climb to the corridor
  // floor at the ledge's own row (the top of room 4's left wall block, the model's CM4_LEDGE.y):
  // three steps of two columns each, the corridor floor being the fourth landing.
  const ledgeRow = CM4_LEDGE.y / TILE
  const jumps = (CM_FLOOR_ROW - ledgeRow) / 2
  for (let k = 0; k < jumps - 1; k++) steps.push({ col: first + 2 + 2 * k, row: ledgeRow + 2 * (jumps - 1 - k) })
  return steps
}

/**
 * The gate behind room 4, shut until its key is hit: the shutter opens for a held lever, so without this gate a
 * player could run past the Clockmaker to the goal and leave the boss unbeaten.
 */
export function joinedLastGate(layout: ClockmakerJoinedLayout): Box {
  return { x: layout.goalCol * TILE, y: 0, w: TILE, h: CM_FLOOR_Y }
}

/** The room's origin x in level px. */
export function joinedRoomOriginX(layout: ClockmakerJoinedLayout, room: ClockmakerRoomId): number {
  const r = layout.rooms.find((q) => q.room === room)
  return r === undefined ? 0 : r.col * TILE
}

// --- The view the drawing reads -------------------------------------------------------------------

/**
 * Everything the plain drawing needs for one frame, all in level px. One object, written anew each
 * call; nothing of the fight reads it.
 */
export interface ClockmakerDraw {
  /** The room he is drawn in: the fight's room, or the room he has fled to. */
  readonly room: ClockmakerRoomId
  readonly originX: number
  /** True in the entrance and in the ways: he only winds himself up (the dial turns, nothing hurts). */
  readonly preview: boolean
  /** Cycle frame on his chest dial: the fight's cycle, or the winding preview's. */
  readonly cycleF: number
  readonly beat: number
  readonly keyOpen: boolean
  /** Pip is in the open key without having come down on it (a ride through it): it rattles. Drawing only. */
  readonly keyTouched: boolean
  readonly showing: boolean
  readonly roomWon: boolean
  /** Rooms won so far (a quarter of the big clock face goes out for each). */
  readonly roomsWon: number
  /** The four quarters of the big clock face. */
  readonly quarters: number
  /** His body box: the figure stands here. Touching it never hurts. */
  readonly body: Box
  /** The winding key's box (dark closed, open target look when open). */
  readonly key: Box
  /** Where he showed the ghost (the tool's place): the stool, tray or parcel outline. */
  readonly mark: Box
  readonly outline: Box | null
  /** Room 4: what a missed Echo needs to move ('higher', 'lower', 'closer'), or null. */
  readonly echoMissHint: 'higher' | 'lower' | 'closer' | null
  /** The barrier of the room he is in, or null once won. */
  readonly barrier: Box | null
  /** Every unwon room's barrier (the way past each of them is shut). */
  readonly barriers: readonly Box[]
  /** The 42 f warning marks of the blows. */
  readonly tells: readonly CmMark[]
  /** Room 1: the hammer waves running along the floor. */
  readonly waves: readonly CmWave[]
  /** Room 2: the gears rolling along the banks. */
  readonly gears: readonly CmGear[]
  /** Room 3: the floor sweep strips while the sweep is live. */
  readonly sweeps: readonly Box[]
  /** Room 3: the bob's box this frame (the engine's pendulum draws the same box). */
  readonly bob: Box | null
  /** Room 3: the parcel (riding the bob on beat 4, then set down above his head). */
  readonly parcel: Box | null
  /** Room 2: the cart's and the tray's left edge this frame. */
  readonly cartX: number
  readonly trayX: number
  /** Room 1: the stool's top y while it stands on beat 4, or -1. */
  readonly stoolTop: number
  /** Room 4: the glowing wire from the lever up the wall and along the ceiling to the shutter. */
  readonly wire: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly lit: boolean } | null
  /** Room 4: the lever in the slit. */
  readonly lever: Box | null
  /** Room 4: the lever is clicked half down by the bird on beat 4 (drawing only). */
  readonly leverClick: boolean
  /** Room 4: the shutter in front of the key (its solid runs above the picture; open while the lever is held). */
  readonly shutter: { readonly box: Box; readonly open: boolean; readonly liftPx: number } | null
  /** Room 4: the duct streaks' drift, 0..15 px (stops while the lever is held). */
  readonly streakShift: number
  /** Room 4: the tin birds in the duct. */
  readonly birds: readonly CmBird[]
  /** Room 4's origin in level px (its static duct walls and streaks are drawn at this offset), or null without room 4. */
  readonly ductOriginX: number | null
  /** Room 2: the hanging low passage over the pit (a solid; drawn like room 3's hanging walls). */
  readonly passage: Box | null
  /** Room 2's origin in level px (its rail is drawn at this offset), or null without room 2. */
  readonly railOriginX: number | null
  /** Room 2: the tray's plate (the room's own mark box), level px. */
  readonly railMark: Box | null
  /** Every room's key, level px (each is drawn as soon as it is in the picture). */
  readonly keys: readonly Box[]
  /** Room 2's key after its win: a firm step, solid from above (drawn bright, no ring); null before. */
  readonly keyStep: Box | null
  /** Room 2's bridge over the pit after its win; null before. */
  readonly bridge: Box | null
  /** His hit, shown where it happened: the room, his body there and the frames since; null once he is gone. Drawing only. */
  readonly farewell: { readonly room: ClockmakerRoomId; readonly body: Box; readonly f: number } | null
  /** The field's own frame counter (the target ring's pulse). */
  readonly frames: number
}

// --- The field -------------------------------------------------------------------------------------

interface JoinedRoomState {
  readonly room: ClockmakerRoomId
  readonly originX: number
  readonly cols: number
  readonly spec: ClockmakerRoomSpec
  readonly state: ClockmakerState
  /** The barrier box in level px (the way past him while the room is not won). */
  readonly barrier: Box
  /** The key's box in level px. */
  readonly key: Box
  /** The mark's box in level px (the tool's place, where the outline stays). */
  readonly mark: Box
  /** The body box in level px: where the figure is drawn and, in rooms 1 and 2, what hurts. */
  readonly body: Box
  /** The room's flag column x in level px: the room's clock starts when Pip's box reaches it. */
  readonly flagX: number
  /** Room 4 only: the lever post and the windbreak roof in level px. */
  readonly extraSolids: readonly Box[]
}

interface JoinedSnapshot {
  readonly rooms: readonly { readonly room: ClockmakerRoomId; readonly state: ClockmakerState }[]
  readonly active: ClockmakerRoomId | null
  readonly lastWon: ClockmakerRoomId | null
  readonly feetNow: number
  readonly feetBefore: number
  readonly pendulumFrame: number
  readonly wonAt?: number
  readonly frames: number
  readonly lastPipX: number
}

export interface ClockmakerJoinedField extends BossHook {
  readonly layout: ClockmakerJoinedLayout
  /** The room whose fight is running, or null in the entrance, in a way, or after a win. */
  readonly active: ClockmakerRoomId | null
  /** The room he is in this frame: the fight's room, or the room he has fled to (preview). */
  readonly bossRoom: ClockmakerRoomId | null
  /** The boss room's view in level px (boxes shifted by its origin). */
  readonly view: ClockmakerView
  /** The fight's state: the active room's, else the room just won, else the boss room's. */
  readonly state: ClockmakerState
  /** What the plain drawing needs this frame, or undefined after the last room is won. */
  readonly draw: ClockmakerDraw | undefined
  /** Frames the field has stepped (the winding preview's clock). */
  readonly frames: number
  /** The room's state by id (undefined when the layout has no such room). */
  stateOf(room: ClockmakerRoomId): ClockmakerState | undefined
  /** The room's origin x in level px. */
  originOf(room: ClockmakerRoomId): number
  /** The room's barrier box this frame in level px, or null once won. */
  barrier(): Box | null
  /** Start a room's clock at cycle frame 0 now (a debug start or a test). */
  startRoom(room: ClockmakerRoomId): void
  /** Start the boss room's clock at a cycle frame (the room arrived mid-cycle). */
  startAtPhase(cycleF: number): void
  /** Jump the active room's cycle to a cycle frame (the `?phase=` capture; 0 to 479). */
  setPhase(cycleF: number): void
  /** True when the room's key is out this frame (the room's own view). */
  roomKeyOpen(room: ClockmakerRoomId): boolean
  /** True once the room's key was stomped. */
  roomWon(room: ClockmakerRoomId): boolean
}

/** A shifted copy of a box (the model's boxes are room-local). */
function shifted(b: Box, dx: number): Box {
  return { x: b.x + dx, y: b.y, w: b.w, h: b.h }
}

/** The model's view with every box and x moved to level px by the room's origin. */
export function shiftClockmakerView(v: ClockmakerView, dx: number): ClockmakerView {
  return {
    ...v,
    outline: v.outline === null ? null : { ...v.outline, box: shifted(v.outline.box, dx) },
    waves: v.waves.map((w) => ({ ...w, x: w.x + dx })),
    birds: v.birds.map((b) => ({ ...b, x: b.x + dx })),
    cartX: v.room === 2 ? v.cartX + dx : 0,
    trayX: v.room === 2 ? v.trayX + dx : 0,
    gears: v.gears.map((g) => ({ ...g, x: g.x + dx })),
    bob: v.bob === null ? null : shifted(v.bob, dx),
    barrier: v.barrier === null ? null : shifted(v.barrier, dx),
    tellMarks: v.tellMarks.map((t) => ({ ...t, box: shifted(t.box, dx) })),
    lever: v.lever === null ? null : shifted(v.lever, dx),
    shutter: v.shutter === null ? null : { ...v.shutter, box: shifted(v.shutter.box, dx) },
    wire: v.wire === null ? null : { ...v.wire, x0: v.wire.x0 + dx, x1: v.wire.x1 + dx },
  }
}

function makeJoinedRoom(entry: ClockmakerJoinedRoom, from?: ClockmakerState): JoinedRoomState {
  const originX = entry.col * TILE
  const spec = clockmakerRoomSpec(entry.room)
  const state = from !== undefined ? from : createClockmakerState(entry.room)
  const bodyLocal = clockmakerBodyBox(entry.room)
  return {
    room: entry.room,
    originX,
    cols: entry.cols,
    spec,
    state,
    barrier: shifted(spec.barrier, originX),
    key: shifted(spec.key, originX),
    mark: shifted(spec.mark, originX),
    body: shifted(bodyLocal, originX),
    flagX: originX + spec.spawn.col * TILE,
    extraSolids:
      entry.room === 4
        ? [shifted(CM4_TOP_FILLER, originX), shifted(CM4_BOTTOM_FILLER, originX)]
        : entry.room === 2
          ? [shifted(CM2_PASSAGE, originX)]
          : [],
  }
}

function cloneState(s: ClockmakerState): ClockmakerState {
  return { ...s, birds: s.birds.map((b) => ({ ...b })), gears: s.gears.map((g) => ({ ...g })) }
}

/** One joined field over the model. `layout` is the joined map's layout (the plain room's by default). */
export function createClockmakerJoinedField(
  layout: ClockmakerJoinedLayout = CM_JOINED_LAYOUT,
  from?: JoinedSnapshot,
): ClockmakerJoinedField {
  const rooms: JoinedRoomState[] = layout.rooms.map((entry) => {
    const prev = from?.rooms.find((r) => r.room === entry.room)
    return makeJoinedRoom(entry, prev === undefined ? undefined : cloneState(prev.state))
  })
  let active: ClockmakerRoomId | null = from?.active ?? null
  let lastWon: ClockmakerRoomId | null = from?.lastWon ?? null
  let feetNow = from?.feetNow ?? Number.NaN
  let feetBefore = from?.feetBefore ?? Number.NaN
  let frames = from?.frames ?? 0
  let wonAt = from?.wonAt ?? -1
  let lastPipX = from?.lastPipX ?? Number.NaN
  const lastGate = joinedLastGate(layout)
  // Room 3: a ghost lies where the bob sets it down behind the wall. Read by the HOLD C label only.
  let ghostDelivered = false
  let keyTouched = false
  const hasRoom3 = rooms.some((r) => r.room === 3)
  const pendulumClock = { frame: from?.pendulumFrame ?? (hasRoom3 ? 38 : 0) }
  const echoScratch: { x: number; y: number; w: number; h: number; life?: number; vx?: number; prevX?: number }[] = []
  const noEchoes: readonly CmEchoLike[] = []
  // Room 3's floor sweep strip: the model's own tell box for the sweep (its last tell frame), so the
  // drawn live sweep covers exactly the floor the model's sweep hits.
  let sweepBox: Box | null = null
  if (rooms.some((r) => r.room === 3)) {
    const lastTell = CM3_SWEEP_WINDOWS[0]![0] - 1
    const tell = clockmakerTells(3, lastTell, 0).find((t) => t.box.h === 8 && t.box.w > TILE * 4)
    sweepBox = tell === undefined ? null : tell.box
  }

  const roomOf = (room: ClockmakerRoomId): JoinedRoomState | undefined => rooms.find((r) => r.room === room)
  const bridge = shifted(CM2_BRIDGE, roomOf(2)?.originX ?? 0)
  const roomAt = (x: number): JoinedRoomState | undefined =>
    rooms.find((r) => x >= r.originX && x < r.originX + r.cols * TILE)

  /** The Echoes as the room's model sees them (only room 4 reads them: the lever's hold). */
  function localEchoes(r: JoinedRoomState, echoes: readonly BossEcho[] | readonly CmEchoLike[]): readonly CmEchoLike[] {
    if (r.room !== 4) return echoes
    echoScratch.length = echoes.length
    for (let i = 0; i < echoes.length; i++) {
      const e = echoes[i]!
      const o = echoScratch[i] ?? (echoScratch[i] = { x: 0, y: 0, w: 0, h: 0 })
      o.x = e.x - r.originX
      o.y = e.y
      o.w = e.w
      o.h = e.h
      o.life = (e as { readonly life?: number }).life
      // A moving Echo is no miss: the room's own miss check reads `vx` and `prevX` (room coordinates).
      const vx = (e as { readonly vx?: number }).vx
      const prevX = (e as { readonly prevX?: number }).prevX
      o.vx = vx
      o.prevX = prevX === undefined ? undefined : prevX - r.originX
    }
    return echoScratch
  }

  /** The room's clock starts at cycle frame 0 (the model's own first step: beat 1's tick). */
  function startRoomWith(r: JoinedRoomState, echoes: readonly BossEcho[] | readonly CmEchoLike[]): void {
    if (r.state.roomWon) return
    if (!r.state.stepped) stepClockmaker(r.state, localEchoes(r, echoes))
    active = r.room
    if (r.room === 3) pendulumClock.frame = r.state.cycleF + 1 + 38
  }

  function bossRoomOf(): JoinedRoomState | undefined {
    if (active !== null) return roomOf(active)
    // Between fights: the unwon room Pip is in (a debug start or a respawn there), else the next unwon room.
    if (!Number.isNaN(lastPipX)) {
      const here = roomAt(lastPipX + PLAYER_W / 2)
      if (here !== undefined && !here.state.roomWon) return here
    }
    return rooms.find((r) => !r.state.roomWon)
  }

  function stateGetter(): ClockmakerState {
    if (active !== null) return roomOf(active)!.state
    if (lastWon !== null) {
      const won = roomOf(lastWon)
      if (won !== undefined) return won.state
    }
    const boss = bossRoomOf()
    return (boss ?? rooms[rooms.length - 1]!).state
  }

  function viewGetter(): ClockmakerView {
    const r = bossRoomOf() ?? rooms[rooms.length - 1]!
    return shiftClockmakerView(clockmakerView(r.state), r.originX)
  }

  function farewell(): ClockmakerDraw['farewell'] {
    const r = lastWon === null || wonAt < 0 ? undefined : roomOf(lastWon)
    const f = frames - wonAt
    if (r === undefined || f >= CM_FAREWELL_F) return null
    return { room: r.room, body: r.room === 2 ? shifted(clockmakerBodyBox(2, r.state.cycleF), r.originX) : r.body, f }
  }

  function buildDraw(): ClockmakerDraw | undefined {
    // After the last win the last room stays drawn (its open shutter and duct) on the way to the goal.
    const r = bossRoomOf() ?? (lastWon === null ? undefined : roomOf(lastWon))
    if (r === undefined) return undefined
    const preview = active !== r.room && !r.state.roomWon
    const state = r.state
    const cycleF = preview ? frames % CM_CYCLE_F : state.cycleF
    const beat = clockmakerBeat(cycleF)
    const sv = shiftClockmakerView(clockmakerView(state), r.originX)
    const v = preview ? null : sv
    const won = state.roomWon
    const showing = v !== null && !won && v.showing
    const bob = v !== null && !won ? v.bob : null
    const sweeps: Box[] = []
    if (r.room === 3 && v !== null && !won && sweepBox !== null) {
      const f = state.cycleF
      for (const [from, to] of CM3_SWEEP_WINDOWS) if (f >= from && f < to) sweeps.push(shifted(sweepBox, r.originX))
    }
    let parcel: Box | null = null
    if (r.room === 3 && v !== null && !won) {
      if (showing && bob !== null) parcel = { x: bob.x + bob.w / 2 - PARCEL_SIZE / 2, y: bob.y + bob.h - 6, w: PARCEL_SIZE, h: PARCEL_SIZE }
      else if (state.cycleF >= CM_KEY_FROM && state.cycleF < CM_KEY_TO) {
        // Set down on the ghost's own drop point above his head (the model's right set-down place).
        parcel = { x: r.originX + CM3_RIGHT_DROP.x + (ECHO_W - PARCEL_SIZE) / 2, y: CM3_RIGHT_DROP.y - PARCEL_SIZE - 4, w: PARCEL_SIZE, h: PARCEL_SIZE }
      }
    }
    // The machines of every room are drawn as soon as they are in the picture, whether the room has
    // started or not: the duct (room 4), the rail, cart and tray (room 2) and the keys.
    const r4 = roomOf(4)
    const r2 = roomOf(2)
    const v4 = r4 === undefined ? null : shiftClockmakerView(clockmakerView(r4.state), r4.originX)
    const v2 = r2 === undefined ? null : shiftClockmakerView(clockmakerView(r2.state), r2.originX)
    const cartX = v2 !== null ? v2.cartX : 0
    const trayX = v2 !== null ? v2.trayX : 0
    // The entrance look: before room 1 starts he is drawn closer (fully in view) and draws back in
    // front of the walking fox, reaching his real place exactly at the start line with no jump.
    // His first drawn place is two tiles past the entrance's own sign column: clear of that 44 px
    // board, of the fox, and of room 1's wall, flag, lamp and board. The slope is set so the straight
    // line lands on his real place exactly at the start line.
    let body = r.room === 2 ? shifted(clockmakerBodyBox(2, state.cycleF), r.originX) : r.body
    if (preview && r.room === 1 && !Number.isNaN(lastPipX)) {
      const startLine = r.flagX - 0.5
      const spawnX = CM_JOINED_ENTRANCE_SPAWN_COL * TILE
      const firstDrawnX = (CM_JOINED_ENTRANCE_SIGN_COL + 2) * TILE
      const slope = (r.body.x - firstDrawnX) / (startLine - spawnX)
      if (lastPipX < startLine) body = { x: r.body.x - slope * (startLine - lastPipX), y: r.body.y, w: r.body.w, h: r.body.h }
    }
    return {
      room: r.room,
      originX: r.originX,
      preview,
      cycleF,
      beat,
      keyOpen: v !== null && !won && v.keyOpen,
      keyTouched: v !== null && !won && v.keyOpen && keyTouched,
      showing,
      roomWon: won,
      roomsWon: rooms.filter((q) => q.state.roomWon).length,
      quarters: CM_QUARTERS,
      body,
      key: r.key,
      mark: r.mark,
      outline: v !== null && !won && v.outline !== null ? v.outline.box : null,
      echoMissHint: v !== null && !won ? v.echoMissHint : null,
      // Room 4's barrier is its shutter: open (null) while a ghost holds the lever, as the model's
      // own field answers it; the other rooms' barriers stand until the room is won.
      barrier: won || (r.room === 4 && state.leverHeld) ? null : r.barrier,
      barriers: [
        ...rooms.filter((q) => !q.state.roomWon && !(q.room === 4 && q.state.leverHeld)).map((q) => q.barrier),
        ...(r4 !== undefined && !r4.state.roomWon ? [lastGate] : []),
      ],
      tells: v !== null && !won ? v.tellMarks : [],
      waves: v !== null && !won ? v.waves : [],
      gears: v !== null && !won ? v.gears : [],
      sweeps,
      bob,
      parcel,
      cartX,
      trayX,
      stoolTop: v !== null && !won ? v.stoolTop : -1,
      // Room 4's own picture: the wire, the lever, the shutter, the streaks and the birds, always from
      // room 4's own state (in a preview the state is untouched: the shutter shut, the wire dark).
      wire: v4?.wire ?? null,
      lever: v4?.lever ?? null,
      leverClick: v4?.leverClick ?? false,
      shutter: v4?.shutter ?? null,
      streakShift: v4?.streakShift ?? 0,
      birds: v4?.birds ?? [],
      ductOriginX: r4?.originX ?? null,
      passage: r2 === undefined ? null : shifted(CM2_PASSAGE, r2.originX),
      railOriginX: r2?.originX ?? null,
      railMark: r2 === undefined ? null : shifted(r2.spec.mark, r2.originX),
      keys: rooms.map((q) => q.key),
      keyStep: r2 !== undefined && r2.state.roomWon ? r2.key : null,
      bridge: r2 !== undefined && r2.state.roomWon ? bridge : null,
      farewell: farewell(),
      frames,
    }
  }

  const field: ClockmakerJoinedField = {
    layout,
    get active(): ClockmakerRoomId | null {
      return active
    },
    get bossRoom(): ClockmakerRoomId | null {
      return bossRoomOf()?.room ?? null
    },
    get view(): ClockmakerView {
      return viewGetter()
    },
    get state(): ClockmakerState {
      return stateGetter()
    },
    get draw(): ClockmakerDraw | undefined {
      return buildDraw()
    },
    get frames(): number {
      return frames
    },
    stateOf(room: ClockmakerRoomId): ClockmakerState | undefined {
      return roomOf(room)?.state
    },
    originOf(room: ClockmakerRoomId): number {
      return roomOf(room)?.originX ?? 0
    },
    roomWon(room: ClockmakerRoomId): boolean {
      return roomOf(room)?.state.roomWon === true
    },
    roomKeyOpen(room: ClockmakerRoomId): boolean {
      const r = roomOf(room)
      return r !== undefined && !r.state.roomWon && r.state.stepped && clockmakerKeyOpen(r.state.cycleF)
    },
    barrier(): Box | null {
      const r = bossRoomOf()
      if (r === undefined || r.state.roomWon) return null
      if (r.room === 4 && r.state.leverHeld) return null
      return r.barrier
    },
    startRoom(room: ClockmakerRoomId): void {
      const r = roomOf(room)
      if (r !== undefined) startRoomWith(r, noEchoes)
    },
    startAtPhase(cycleF: number): void {
      const r = bossRoomOf()
      if (r === undefined) return
      if (!r.state.stepped) startRoomWith(r, noEchoes)
      r.state.cycleF = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
      r.state.stepped = true
      if (r.room === 3) pendulumClock.frame = r.state.cycleF + 1 + 38
    },
    setPhase(cycleF: number): void {
      const r = active !== null ? roomOf(active) : bossRoomOf()
      if (r === undefined) return
      r.state.cycleF = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
      r.state.stepped = true
      // The show's outline is latched by the step; a jumped-to cycle frame shows it as the clock would.
      r.state.outlineShown = r.state.cycleF >= CM_SHOW_FROM && r.state.cycleF < CM_LAUGH_FROM
      if (r.room === 3) pendulumClock.frame = r.state.cycleF + 1 + 38
      active = r.room
    },
    prime(_cargo, playerX: number): void {
      lastPipX = playerX
      const r = roomAt(playerX + PLAYER_W / 2) ?? roomAt(playerX)
      if (r !== undefined && !r.state.roomWon && !r.state.stepped) startRoomWith(r, noEchoes)
    },
    forceControl:
      roomOf(4) === undefined
        ? undefined
        : ({
            // Room 4's duct wind: the model's own rule (CM4_WIND, off while the lever is held or the room
            // is won); the level declares the zone.
            windPipSpeed: () => {
              const r4 = roomOf(4)!
              return r4.state.roomWon || r4.state.leverHeld ? 0 : CM4_WIND
            },
            windEchoSpeed: () => {
              const r4 = roomOf(4)!
              return r4.state.roomWon || r4.state.leverHeld ? 0 : CM4_WIND
            },
            // Room 4 only: the duct wind slides the ghost out from under Pip's feet.
            windEchoSlipsPip: () => true,
          } satisfies ForceControl),
    pendulumClock,
    // Room 4's lamp and lever are out of reach from its floor: a grounded Pip on the floor before the
    // shutter is stranded. The sim asks here when he has no ghost left: without the invincible assist a
    // blow sends him back to the flag and the lamp's ghost is handed back to him; with the invincible
    // assist no blow would, so the room restarts at its flag.
    stranded(player): boolean {
      const r4 = roomOf(4)
      if (active !== 4 || r4 === undefined) return false
      // Only before the shutter: whoever is past it stands under the key and needs no ghost any more.
      return player.grounded && player.x + PLAYER_W > r4.originX + CM4_SLIT.x + CM4_SLIT.w && player.x < r4.originX + CM4_SHUTTER.x && Math.abs(player.y + player.h - CM_FLOOR_Y) < 0.01
    },
    pushOut(player): void {
      const r4 = roomOf(4)
      if (active !== 4 || r4 === undefined || r4.state.roomWon || r4.state.leverHeld) return
      cm4ShutterPush(player, r4.originX)
    },
    pendulumBlow(): boolean {
      const r3 = roomOf(3)
      if (r3 === undefined) return true
      return active === 3 || active === null ? cm3ThrowAt(r3.state.cycleF) : true
    },
    // The HOLD C label in room 3: up while the key is out and the ghost lies behind the wall with Pip
    // still before it, and never earlier, so it says what to do when it can be done. Elsewhere the
    // warp's own first hint decides.
    cageHint(): boolean | null {
      if (active !== 3) return null
      const r = roomOf(3)!
      return ghostDelivered && clockmakerKeyOpen(r.state.cycleF) && lastPipX + PLAYER_W <= r.originX + CM3_WELL_FIRST * TILE
    },
    step(echoes: readonly BossEcho[]): void {
      const r3 = active === 3 ? roomOf(3) : undefined
      ghostDelivered = r3 !== undefined
        && echoes.some((e) => Math.abs(e.x - r3.originX - CM3_RIGHT_DROP.x) <= 2 && Math.abs(e.y - CM3_RIGHT_DROP.y) <= 2)
      if (active !== null) {
        const r = roomOf(active)
        if (r !== undefined) {
          stepClockmaker(r.state, localEchoes(r, echoes))
          if (r.room === 3) pendulumClock.frame = r.state.cycleF + 1 + 38
        }
      }
      frames += 1
    },
    hits(px: number, py: number, pw: number, ph: number, echoes?: readonly BossEcho[]): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      lastPipX = px
      const k = active === null ? undefined : roomOf(active)?.key
      keyTouched = k !== undefined && px + pw > k.x && px < k.x + k.w && py + ph > k.y && py < k.y + k.h
      if (active === null) {
        // The room starts at its flag: once Pip's left edge is at the flag cell's own x (the room's
        // spawn x), inside the room's span — the same place a death puts him back. The checkpoint
        // itself was claimed a little earlier, on its column, so the lamp is already the room's.
        const r = roomAt(px + pw / 2)
        if (r !== undefined && !r.state.roomWon && !r.state.stepped && px >= r.flagX - 0.5 && px < r.originX + r.cols * TILE) {
          startRoomWith(r, echoes ?? noEchoes)
        }
      }
      if (active !== null) {
        const r = roomOf(active)
        if (r !== undefined) {
          const localX = px - r.originX
          r.state.pipX = localX
          const hit = clockmakerHit(r.state, localX, py, pw, ph, Math.abs(py + ph - CM_FLOOR_Y) < 0.01)
          r.state.hitBy = hit
          return hit !== null
        }
      }
      return false
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      if (active === null) return false
      const r = roomOf(active)
      if (r === undefined) return false
      if (!clockmakerKeyStrike(r.state, px - r.originX, py, pw, ph, falling, feetBefore)) return false
      clockmakerStomp(r.state)
      active = null
      lastWon = r.room
      wonAt = frames
      return true
    },
    respawn(): void {
      if (active !== null) {
        const r = roomOf(active)
        if (r !== undefined) respawnClockmaker(r.state)
        active = null
      }
      feetNow = Number.NaN
      feetBefore = Number.NaN
      pendulumClock.frame = hasRoom3 ? 38 : 0
    },
    solidsFor(_player, out: Box[]): void {
      // The single room's own rule: an unwon room's barrier blocks the way past it; room 4's barrier
      // is its shutter, which is open while a ghost holds the lever (and still drawn shut after the
      // win, as the model's own solidsFor has it); the duct's fillers are always solid.
      for (const r of rooms) {
        if (r.room !== 4 && !r.state.roomWon) out.push(r.barrier)
        for (const extra of r.extraSolids) out.push(extra)
        if (r.room === 4 && !r.state.leverHeld) out.push(r.barrier)
        if (r.room === 4 && !r.state.roomWon) out.push(lastGate)
      }
    },
    solidTops(out: Box[]): void {
      // Room 2's won key stays out (288..333, top 128) as a firm one-way step, also after a death in a
      // later room: the boss's own one-way top hook.
      const r2 = roomOf(2)
      if (r2 !== undefined && r2.state.roomWon) out.push(r2.key, bridge)
    },
    defeated(): boolean {
      // The goal tile behind the last room ends the level, not the last stomp.
      return false
    },
    copy(): BossHook {
      return createClockmakerJoinedField(layout, {
        rooms: rooms.map((r) => ({ room: r.room, state: cloneState(r.state) })),
        active,
        lastWon,
        feetNow,
        feetBefore,
        pendulumFrame: pendulumClock.frame,
        frames,
        wonAt,
        lastPipX,
      })
    },
    key(): string {
      const r = active !== null ? roomOf(active) : bossRoomOf()
      if (r === undefined) return ''
      const s = r.state
      return [
        s.room,
        s.cycleF,
        s.stepped ? 1 : 0,
        s.roomWon ? 1 : 0,
        s.wonF,
        s.leverHeld ? 1 : 0,
        s.leverHeldF,
        s.windSpeed,
        s.birds.map((b) => `${Math.round(b.x)}`).join(','),
        s.outlineShown ? 1 : 0,
        Number.isNaN(feetNow) ? 'n' : Math.round(feetNow),
        Number.isNaN(feetBefore) ? 'n' : Math.round(feetBefore),
        Math.round(pendulumClock.frame),
      ].join(':')
    },
    status(): BossStatus {
      const r = active === null ? undefined : roomOf(active)
      const v = r === undefined ? null : shiftClockmakerView(clockmakerView(r.state), r.originX)
      const won = rooms.filter((q) => q.state.roomWon).length
      return {
        phase: won,
        hp: Math.max(0, rooms.length - won),
        telegraph: v !== null && v.tellMarks.length > 0 ? 'windup' : null,
        frames: v !== null ? v.cycleF : frames % CM_CYCLE_F,
        hitsLanded: won,
        damageTaken: 0,
        intro: false,
        invulnFrames: 0,
        window: v !== null && v.tellMarks.length > 0 ? 'windup' : v !== null && v.showing ? 'recovery' : null,
        sprites: [],
        ownHitSound: true,
        clockmaker: buildDraw(),
      }
    },
  }
  return field
}

// Constants re-exported for the drawing and the level tests.
export { CM1_STOOL_TOP, CM2_HEIGHT, CM2_MARK_X, CM_FLOOR_Y, CM_KEY_FROM, CM_KEY_TO, CM_LAUGH_FROM, CM_SHOW_FROM, clockmakerBodyBox }
export type { CmGear, CmMark, CmWave }
