// World 5's Echo supply per room: a level declares one entry per room (level start to the first
// checkpoint, checkpoint to checkpoint, last checkpoint to the goal). Each entry says how many Echoes
// the room allows (or none), what picture its sign shows, where the sign stands, and the tile boxes
// where the room counts as won.
//
// A room without a lamp restarts after the grace once its supply is spent, no Echo is alive and Pip
// is outside a won place. A room may declare a ghost lamp (`lamp`) instead: it starts with no Echo in
// hand (supply 0); touching the lamp of this room or an earlier one gives the one ghost, leaving it
// as an Echo spends it, and when the Echo fades the ghost is home in the lamp again. There is one
// ghost for every lamp of the rooms reached so far: all those lamps stay dark while it is carried or
// out. Such a room never restarts automatically. Claiming a flag fades a living Echo at once and
// starts the next room with its own supply (a lamp room's lamp lit).
//
// Pure and DOM-free: the sim reads these rules, the renderer draws the sign and the lamps, and the
// toolkit checks the rooms against the level's geometry.

import { PLAYER_W, SPRINT_MAX, TILE } from '../physics/constants.ts'

/**
 * What the room's sign pictures the Echo doing. A picture only: the level's own rules decide behaviour.
 * `drifts` is the stream's sign (5-4 step 4); `throws` is the pendulum's two panels (5-3 step 3): the bob
 * throws Pip up, then he stands on the Echo beside the ledge. `lures` is 4b's two panels: the Echo above
 * the deck lures the Royal Chaser to it, then the bob throws Pip up. `carried` is two panels too: the bob
 * takes the ghost along, then Pip goes to the ghost behind the wall. `under` and `duct` are
 * the boss's passage under a low block and its slit. `movesSlow` is the slow Echo (one tick behind it, no
 * speed lines: 5-2 step 1b), `movesLeft` the Echo thrown to the left (5-2 step 4's throw), and `crates` the
 * crossing on two crates with no Echo in the room (5-2 step 2). `turns` is the gear: the Echo sits on a
 * gear and the gate it opens stands open (B-1's steps 1, 4, 5 and 6). `leaps` is the high jump to a gear
 * over the stream (B-2 step 5), `falls` the whole move over B-2 step 7's pit: the stream at its edge
 * with the arrow left, the dotted line over the edge and down, Pip on the ghost low in the gap, the
 * dotted line up to the far bank, and `overstone` the ghost on the stream at its left end drifting over
 * the stone to the platform beyond (B-2 step 6). `beltStands` is B-3 step 1's belt: Pip stands beside
 * a belt, a dotted line to the Echo on the gear at the belt's end; `beltRuns` is B-3 step 4's: Pip
 * running onto a belt, a long arrow with Pip on the Echo, the far wall with a gear. `thrownLeft` is
 * 5-3 3b's right chamber: the ball's left arrow throws Pip left through the window, with the held left
 * key and no ghost. `stompStep` is 5-4 step 1's wide sign, two pictures side by side at the board size
 * of the game's boards: Pip bounces off the Royal Beetle with Run and Jump held, then Pip high above
 * the ledge on the Echo he has just cast with Run and Jump held, the Echo key under the ghost, and an
 * arrow from the ghost up and over to the far bank. `leads` is 5-4 step 2's wide sign, two pictures
 * side by side too: Pip in a small hop, running, taps the Echo key and the ghost leaves just below his
 * feet; then the ghost at the king's head height flying ahead, the Royal Chaser close behind it past
 * the net, and Pip already on the net, climbing up. `leapStep` is 5-4 step 3's three-scene board: the
 * slime leaps to the place Pip has just left — first into the ring, then from the ring onto the gear
 * plate — a pale outline of Pip stands where he warped away and the real Pip at the Echo at the door,
 * and the slime on the gear opens the gate. `thrownStand` is 5-3 3b's left chamber: the ball on its
 * chain passes through the jumping Pip and nothing happens; standing on his Echo the ball throws him
 * through the window. Drawing only.
 */
export type EchoPicture = 'stands' | 'moves' | 'movesSlow' | 'movesLeft' | 'crates' | 'warps' | 'rises' | 'drifts' | 'throws' | 'lures' | 'under' | 'duct' | 'carried' | 'turns' | 'leaps' | 'falls' | 'overstone' | 'beltStands' | 'beltRuns' | 'thrownLeft' | 'stompStep' | 'leads' | 'leapStep' | 'thrownStand'

/**
 * The keycap a sign shows in its top row, in place of the small ghost row: `echo` is the Echo key alone (a
 * laid or slow Echo does the job), `run-echo` the run key held with the Echo key (only the flying Echo does
 * the job). Drawing only: the keys' own names come from the player's bindings.
 */
export type SignKey = 'echo' | 'run-echo'

/**
 * The short line a pendulum bob's air touch shows (5-3 3b): `'ghost'` — STAND ON YOUR GHOST, standing on
 * the Echo is the throw; `'ground'` — STAND ON THE GROUND, standing on the floor under the swing is
 * thrown up, holding the way out. Text only: the sim never reads it.
 */
export type AirTouchLine = 'ghost' | 'ground'

/**
 * A sign board a level draws in the world beside its steps without echo rooms (B-2): one picture on a
 * board on a post, with an optional keycap in its top row, as a room's sign has. Drawing only: the sim
 * never reads it, and no live level declares one.
 */
export interface LevelSign {
  /** The tile the sign stands on (bottom on the ground), as `EchoRoomRule.sign`. */
  readonly sign: { readonly col: number; readonly row: number }
  /** The picture on the sign. */
  readonly picture: EchoPicture
  /** The keycap in the sign's top row; absent, no keycap. */
  readonly key?: SignKey
}

/**
 * An in-room lure cue for a room whose sign only shows the second half: a faint ghost outline at the
 * exact spot where the Echo should stand, and the room's Royal Chaser looking up at it.
 */
export interface LureCue {
  /** The Echo's stand spot in level pixels: the Echo box's top-left (32 x 4 px). */
  readonly echo: { readonly x: number; readonly y: number }
  /** The room whose Royal Chaser wears the look-up mark. */
  readonly chaserRoom: number
}

/** A box of tiles: its top-left cell and its size in tiles. */
export interface EchoTileBox {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
}

/** A lamp's foot tile: the lamp stands on it, and its glass and ghost sit two tiles above it. */
export interface EchoLamp {
  readonly col: number
  readonly row: number
}

/** One room's Echo rule. */
export interface EchoRoomRule {
  /** Echoes the room allows, null for a room without a limit, or 0 for a room that gives no Echo at all and never restarts. */
  readonly echoes: number | null
  /** The picture on the room's sign for what the Echo does here. */
  readonly picture: EchoPicture
  /**
   * The keycap the room's sign shows in its top row, in place of the small ghost row (the corner counter
   * already shows the room's Echoes): `echo` is the Echo key alone (a laid or slow Echo does the job),
   * `run-echo` the run key held with the Echo key (only the flying Echo does the job). Drawing only: the
   * keys' own names come from the player's bindings.
   */
  readonly key?: SignKey
  /**
   * The room declares no warp: holding the Echo key (the warp hold) says NO WARP HERE instead of the
   * spent-supply line alone (5-4 step 5, after the rooms that warp). Drawing and text only.
   */
  readonly warpOffCue?: boolean
  /**
   * The short line a pendulum bob's air touch shows in this room's own place (5-3 3b): `'ghost'` —
   * STAND ON YOUR GHOST, an airborne Pip is only pushed sideways, never lifted, and standing on his
   * Echo is the throw (the left chamber, where the lamp is at hand); `'ground'` — STAND ON THE GROUND,
   * standing on the floor under the swing is thrown up, holding the way out (the right chamber, where
   * no Echo can be had). A touch inside another room's `won` place takes that room's line (the right
   * chamber is room 3's won place); outside the current room's own won place the next room's line
   * stands when that room names one (the left chamber on first arrival, still in room 3 before its
   * flag is claimed, takes room 4's `'ghost'`); else the current room's own. Text only: the sim never
   * reads it.
   */
  readonly airTouchLine?: AirTouchLine
  /**
   * This room shows no drop-point brackets of a carrier bob (5-3 3b's both chambers): the brackets
   * mark the turning points where a carried ghost is set down, and players read them as a place to
   * stand; the bob's carry itself is unchanged and still visible. Drawing only: the sim never reads it.
   */
  readonly dropMarksOff?: boolean
  /**
   * The tile the room's sign stands on (bottom on the ground). Put it two tiles before the checkpoint
   * that begins the room (or, for the first room, within the first screen), so the sign is read
   * before the room begins.
   */
  readonly sign: { readonly col: number; readonly row: number }
  /** Tile boxes where the room counts as won: with no Echoes left the room never restarts there. */
  readonly won: readonly EchoTileBox[]
  /**
   * The room's first column, when its Echo rules begin before its checkpoint flag (5-B room 4's
   * corridor, cols 0..13): a practice start and a player walking in both enter the room at this column.
   * Absent on every room that begins at its flag.
   */
  readonly startsAtCol?: number
  /**
   * The ghost lamp's foot tile. A room with a lamp starts with no ghost in hand (supply 0); touching
   * the lamp of this room or an earlier one gives the one ghost, leaving it as an Echo spends it, and
   * when the Echo fades the ghost is home in the lamp again. Every lamp of the rooms reached so far is
   * dark while the ghost is carried or out. Such a room never restarts automatically.
   */
  readonly lamp?: EchoLamp
  /**
   * The room's ghost lamps when it has more than one (one ghost each; no level declares more than one
   * lamp today). A room declares either `lamp` or `lamps`, never both; its `echoes` equals the number
   * of lamps.
   */
  readonly lamps?: readonly EchoLamp[]
  /**
   * The Echo lifetime per lamp, in frames, in lamp order: a lamp whose entry is a number gives that
   * many frames for the ghost it sends out, and an absent entry keeps the level's own life. Never
   * shorter than the run's own life (the lifetime assist still lengthens it). B-1 step 5's first lamp
   * (col 131) lives 330 f, so a player at the operator's pace has time for the second ghost. Read by
   * `roomLampLifeF`.
   */
  readonly lampLifeF?: readonly (number | undefined)[]
  /**
   * The column of the room's gate that shows the room's lamp faces (B-1 steps 4 and 5): one ghost
   * face per lamp, lit while that lamp's ghost is out as an Echo and an empty outline while it is in
   * its lamp or carried, so the rule — every ghost out at once — is seen at the gate. Drawing only:
   * the sim never reads it.
   */
  readonly gateFaces?: { readonly col: number }
  /**
   * The Royal Chaser of the room before lives in this room too (5-2 step 4: the ride, then the throw, over one
   * floor; each its own room with its own lamp): he is awake in both, and the flag between them neither puts him back nor turns him round. While
   * Pip is still in the room before, this room's lamp burns, so he hunts Pip there and looks at a ghost only here.
   */
  readonly keepsChaser?: boolean
  /**
   * World 2's momentum Echo in this room: a placed Echo keeps Pip's horizontal speed at placement and
   * moves by it. Declared per room so a level can change the ghost's behaviour at a flag (5-4: the
   * ghost stands in step 1, moves in step 2). Absent falls back to the level's `momentumEcho`.
   */
  readonly momentumEcho?: boolean
  /**
   * The run key picks the momentum Echo's speed in this room (held: Pip's speed, not held: a walk at
   * most). Absent falls back to the level's `echoByRunKey`.
   */
  readonly echoByRunKey?: boolean
  /**
   * The cap on a momentum Echo's speed in this room when the run key is held, in px per frame: a
   * slightly slower ghost (5-4 step 2: 2.25, three quarters of a sprint). Never more than `SPRINT_MAX`.
   * Absent keeps the shipped `SPRINT_MAX` cap. Read by `echoSpeed` together with `echoByRunKey`.
   */
  readonly echoRunSpeed?: number
  /**
   * World 3's warp in this room: holding the Echo key returns Pip to the newest live Echo and consumes
   * it. Absent falls back to the level's `warp`.
   */
  readonly warp?: boolean
  /**
   * The room's enemies come back at their start cells: at its restart and at a death, and — for a
   * stomped Royal Beetle — as soon as the room's lamp is lit again (a wasted ghost). Off unless
   * declared, so a level whose killed beetle stays dead (5-1) keeps its enemies as they were.
   */
  readonly enemiesReturn?: boolean
  /**
   * Show the miss mark after a death in this room: for a few seconds, where the ghost was when the
   * Chaser caught Pip (or where it faded), so the player sees where the ghost was when it was needed
   * (5-4 step 2). Drawing only — the sim never reads it.
   */
  readonly missMark?: boolean
}

/**
 * The plain look's jump picture for a moving-Echo room (5-4 step 2): the worn strip on the floor at
 * the columns to jump from, and one clear arrow above its middle showing which way the ghost will
 * travel. Drawing only — the sim never reads it.
 */
export interface JumpStrip {
  /** The strip's first and last column on the floor. */
  readonly firstCol: number
  readonly lastCol: number
  /** The floor row the strip lies on (its top surface). */
  readonly floorRow: number
  /** Which way the arrow points: the ghost's travel direction (the run key's way). */
  readonly dir: 'right' | 'left'
  /** The echo room the picture belongs to: the arrow is bright while Pip is in it with the ghost in hand. */
  readonly room: number
}

/**
 * The room's momentum Echo rule: the room's own value when it declares one, else the level's. A room
 * that declares `false` turns the rule off in a level that has it, and one that declares `true` turns
 * it on from the frame its flag is claimed.
 */
export function roomMomentumEcho(
  rooms: readonly EchoRoomRule[] | undefined,
  index: number,
  level: boolean | undefined,
): boolean {
  return rooms?.[index]?.momentumEcho ?? level === true
}

/**
 * The room's run-key Echo speed cap, in px per frame: its `echoRunSpeed` when it declares one, else
 * `SPRINT_MAX`; never above `SPRINT_MAX`.
 */
export function roomEchoRunSpeed(rooms: readonly EchoRoomRule[] | undefined, index: number): number {
  const cap = rooms?.[index]?.echoRunSpeed
  return cap !== undefined && cap > 0 ? Math.min(cap, SPRINT_MAX) : SPRINT_MAX
}

/** The room's run-key rule for the momentum Echo: the room's own value when declared, else the level's. */
export function roomEchoByRunKey(
  rooms: readonly EchoRoomRule[] | undefined,
  index: number,
  level: boolean | undefined,
): boolean {
  return rooms?.[index]?.echoByRunKey ?? level === true
}

/** The room's warp rule: the room's own value when declared, else the level's. */
export function roomWarp(rooms: readonly EchoRoomRule[] | undefined, index: number, level: boolean | undefined): boolean {
  return rooms?.[index]?.warp ?? level === true
}

/**
 * True when the level or any of its rooms declares the warp: readers that decide what a recorded run
 * or a share link carries (held Echo frames) must carry them for a level whose warp starts at a flag.
 */
export function anyRoomWarp(rooms: readonly EchoRoomRule[] | undefined, level: boolean | undefined): boolean {
  return level === true || (rooms?.some((room) => room.warp === true) ?? false)
}

/** True when the level or any of its rooms declares the momentum Echo (for the toolkit's own readers). */
export function anyRoomMomentumEcho(rooms: readonly EchoRoomRule[] | undefined, level: boolean | undefined): boolean {
  return level === true || (rooms?.some((room) => room.momentumEcho === true) ?? false)
}

/** True when the level or any of its rooms declares the run key's rule for the momentum Echo. */
export function anyRoomEchoByRunKey(rooms: readonly EchoRoomRule[] | undefined, level: boolean | undefined): boolean {
  return level === true || (rooms?.some((room) => room.echoByRunKey === true) ?? false)
}

/** The lamp's box in pixels: one tile wide, two tiles high above its foot. */
export function lampBox(lamp: EchoLamp): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  return { x: lamp.col * TILE, y: (lamp.row - 2) * TILE, w: TILE, h: 2 * TILE }
}

/** The room's lamp, or undefined when the room has none or more than one (`roomLamps` for those). */
export function roomLamp(rooms: readonly EchoRoomRule[] | undefined, index: number): EchoLamp | undefined {
  return rooms?.[index]?.lamp
}

/** Every lamp of the room, in order: its `lamps`, or its single `lamp`, or none. */
export function roomLamps(rooms: readonly EchoRoomRule[] | undefined, index: number): readonly EchoLamp[] {
  const room = rooms?.[index]
  if (room === undefined) return NO_LAMPS
  if (room.lamps !== undefined) return room.lamps
  if (room.lamp === undefined) return NO_LAMPS
  // A single-lamp room hands out the same one-element list every time: the per-step path reads this
  // for the current room, and a fresh array each call would allocate on every fixed step.
  let cached = SINGLE_LAMP.get(room)
  if (cached === undefined) {
    cached = [room.lamp]
    SINGLE_LAMP.set(room, cached)
  }
  return cached
}

const NO_LAMPS: readonly EchoLamp[] = []
const SINGLE_LAMP = new WeakMap<EchoRoomRule, readonly EchoLamp[]>()

/**
 * The Echo lifetime a lamp of the room gives, in frames, or undefined when the room declares none for
 * that lamp (the level's own life then applies). A non-positive entry counts as absent.
 */
export function roomLampLifeF(rooms: readonly EchoRoomRule[] | undefined, index: number, lamp: number): number | undefined {
  const life = rooms?.[index]?.lampLifeF?.[lamp]
  return life !== undefined && life > 0 ? life : undefined
}

/** The supply a room starts with: 0 for a room with a lamp (its ghost sits in the lamp), else its limit. */
export function roomStartSupply(rooms: readonly EchoRoomRule[] | undefined, index: number): number {
  return roomLamps(rooms, index).length > 0 ? 0 : roomEchoSupply(rooms, index)
}

/** True when a player's box occupies any tile of `box` (the tile under his feet counts). */
export function inTileBox(box: EchoTileBox, x: number, y: number, h: number): boolean {
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + PLAYER_W - 0.01) / TILE)
  const r0 = Math.floor(y / TILE)
  // The tile under his feet counts: standing on a floor inside a box is standing in the box.
  const r1 = Math.floor((y + h + 0.01) / TILE)
  return c1 >= box.col && c0 < box.col + box.cols && r1 >= box.row && r0 < box.row + box.rows
}

/**
 * True when Pip stands in one of the room's won places. Only his lowest 14 px count, whatever his
 * height: a grown Pip's head reaching into a won box above him does not put him in it.
 */
export function inWonPlace(room: EchoRoomRule, x: number, y: number, h: number): boolean {
  const top = y + h - 14
  for (let i = 0; i < room.won.length; i++) if (inTileBox(room.won[i], x, top, 14)) return true
  return false
}

/**
 * The line an air touch shows (5-3 3b): the line of the room whose won place Pip is in when that room
 * names one; else, when the current room's own line belongs to its won place and Pip stands outside
 * it, the next room's line when that room names one; else the current room's own line.
 *
 * The right chamber is room 3's won place and names `'ground'`; the left chamber lies in no room's
 * won place — its lamp is at hand (col 78) and it names `'ghost'`, room 4's line. On first arrival
 * from the ceiling, before the left-chamber flag (col 77) is claimed, Pip is still in room 3: the
 * left chamber takes room 4's line, the next room's, not room 3's `'ground'`. A fresh start at the
 * left-chamber flag is room 4 through both chambers.
 */
export function airTouchLineAt(
  rooms: readonly EchoRoomRule[] | undefined,
  room: number,
  x: number,
  y: number,
  h: number,
): AirTouchLine | undefined {
  if (rooms === undefined) return undefined
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i]!
    if (r.airTouchLine !== undefined && inWonPlace(r, x, y, h)) return r.airTouchLine
  }
  const current = rooms[room]
  if (current?.airTouchLine === undefined) return undefined
  // The current room's line belongs to its own won place: standing outside it, the next room's line
  // stands when that room names one (room 3 in the left chamber takes room 4's 'ghost').
  if (current.won.length > 0 && !inWonPlace(current, x, y, h)) {
    const next = rooms[room + 1]
    if (next?.airTouchLine !== undefined) return next.airTouchLine
  }
  return current.airTouchLine
}

/** The Echo limit of room `index`, or undefined for a room without one (and for any other rule set). */
export function roomEchoLimit(rooms: readonly EchoRoomRule[] | undefined, index: number): number | undefined {
  const room = rooms?.[index]
  return room === undefined || room.echoes === null ? undefined : room.echoes
}

/** The room's supply as the sim stores it: its limit, or 0 for a room without one. */
export function roomEchoSupply(rooms: readonly EchoRoomRule[] | undefined, index: number): number {
  return roomEchoLimit(rooms, index) ?? 0
}

/**
 * The room a debug start at `x` belongs to: every checkpoint flag at or left of `x` counts as passed.
 * Used by the debug spawn URL so a start in a later room plays by that room's rule.
 */
export function echoRoomAtColumn(
  rooms: readonly EchoRoomRule[],
  checkpoints: readonly { readonly x: number }[],
  x: number,
): number {
  let passed = 0
  for (const flag of checkpoints) if (flag.x <= x + PLAYER_W) passed += 1
  // A room that declares its own first column begins there, before its flag (5-B room 4's corridor).
  while (passed + 1 < rooms.length) {
    const next = rooms[passed + 1]!
    if (next.startsAtCol === undefined || x + PLAYER_W < next.startsAtCol * TILE) break
    passed += 1
  }
  return Math.min(passed, rooms.length - 1)
}

/** Frames the just-spent lamp stays lit as a flash. */
export const ECHO_LAMP_FLASH_F = 20
/** Frames the room restart's lamps take to light up again, one after the other. */
export const ECHO_LAMP_RELIGHT_F = 30

/**
 * How many lamps are lit `relightF` frames after a room restart: they light one after the other and
 * all are lit by frame `ECHO_LAMP_RELIGHT_F`.
 */
export function lampsLitWhileRelighting(limit: number, relightF: number): number {
  if (relightF < 0 || relightF >= ECHO_LAMP_RELIGHT_F) return limit
  if (relightF <= 0) return 0
  return Math.min(limit, Math.ceil((relightF * limit) / ECHO_LAMP_RELIGHT_F))
}

/** True when the lamp's ghost comes home in this step and the ghost's flight should be drawn and heard:
 * it was out and is home again in the same room. A flag claim fades the Echo and lights the next
 * room's lamp, so it is not a return to the lamp the Echo was left in. */
export function ghostCameHome(
  lampBefore: 'home' | 'carried' | 'out',
  lampAfter: 'home' | 'carried' | 'out',
  roomBefore: number,
  roomAfter: number,
): boolean {
  return lampBefore === 'out' && lampAfter === 'home' && roomBefore === roomAfter
}
