// Moving cargo: a container or a hanging pallet that goes back and forth on a fixed path. Where it is
// on a frame is a pure function of the frame counter, so a recorded run always meets it at the same
// place. What it does to Pip — carry, catch, and the speed he takes with him — is the sim's
// (`rideCargo` and `boardCargo` in `sim.ts`).
//
// A ship is the one piece without a clock of her own: she sails out while Pip is past her mark and sails
// home while he is behind it. A death puts her back in her berth at once, so the next try meets the same
// departure. If he only walks back, she needs as long to come home as she was out, and a try before she
// is home meets her that much further ahead.
//
// A ship may have several berths. Which one she lies in is not hers to decide: the level's boss sends her
// (`sendShip`), and on her way she passes behind everything and carries nobody.
//
// For level builders: every deck, a ship's included, is a launch point for a full new Echo. Standing on
// one refills the charge while fewer than two Echoes are alive, so whatever a jump and an Echo reach from
// anywhere along a deck's path is in reach of the player.

import type { Enemy } from './enemies.ts'
import type { Box } from '../physics/collision.ts'
import { EPS, PLAYER_W, TILE } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'

/** The paint of a container, one of the harbour kit's crate finishes. */
export type CargoFinish = 'timber' | 'teal' | 'navy' | 'ferry'

/**
 * There and back along one axis: it waits `holdF` frames at the start, travels `tiles` (negative is
 * left or up) at `speed` px per frame, waits `farHoldF` there (`holdF` when absent) and comes back.
 */
export interface CargoPath {
  readonly axis: 'x' | 'y'
  readonly tiles: number
  readonly speed: number
  readonly holdF: number
  readonly farHoldF?: number
  /** Frames the cycle is already into at load. */
  readonly phase?: number
}

/** A stretch at the start of a ship's way out that she sails at a speed of its own. */
export interface VoyageLeg {
  readonly px: number
  readonly speed: number
}

/** A ship's way out: `tiles` to the right at `speed` px per frame. */
export interface Voyage {
  readonly tiles: number
  /** Her speed; with `legs`, after the last of them. */
  readonly speed: number
  /** The column whose left edge is the mark: she sails while Pip's front is past it, at any height. */
  readonly markCol: number
  /** The first stretches of the way, in order, each at its own speed. */
  readonly legs?: readonly VoyageLeg[]
  /** How fast she sails home while he is behind the mark; as fast as she sailed out when absent. */
  readonly homeSpeed?: number
  /** Her speed from the frame Pip has stood on her: the chase is over, and a jump on her deck is his own again. */
  readonly boardedSpeed?: number
}

/** Another berth of a ship. She goes there only when she is sent (`sendShip`), never by herself. */
export interface Berth {
  readonly col: number
  /** Her speed on the way there from wherever she was, in px per frame. */
  readonly speed: number
  /** Her way out from there; without one she lies still. */
  readonly voyage?: Voyage
}

/** Where a piece starts, its top-left, and its size, all in tiles. */
interface CargoBox {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
}

/** A piece that waits at its start until Pip stands on it, then travels to its far end and stays while he stands there. */
export interface RiderCall {
  readonly by: 'rider'
  /** Frames he may be off it before it starts back home; 60 when absent. */
  readonly returnAfterF?: number
}

/** A piece that sets off `afterF` frames after Pip has left a rider-called piece at its far end. */
export interface LeavingCall {
  readonly by: 'leaving'
  /** The index of the rider-called piece whose leaving starts this one. */
  readonly cargo: number
  /** Frames after he left that piece at its far end before this one starts out. */
  readonly afterF: number
  /** Columns behind it, last one included: it starts out as well while Pip stands there on the floor it stands on, so that it never shuts him in. */
  readonly letsOut?: { readonly fromCol: number; readonly toCol: number }
}

/**
 * A piece that sets off `afterF` frames after Pip's front has passed a mark, and stays at its far end. It
 * comes home once he stands on something behind the mark again, so the next try finds it as it was.
 */
export interface MarkCall {
  readonly by: 'mark'
  /** The column whose left edge is the mark. Set it a body's width past an edge and he passes it only in the air. */
  readonly markCol: number
  readonly afterF: number
}

/**
 * A piece that answers the Royal Chaser's weight: once he has stood on it for `standF` frames it
 * travels to its far end, carrying him, and stays there until a restart puts it back (5-2 step 2b).
 * It never answers Pip, so nobody can sink himself into a shaft it opens.
 */
export interface ChaserCall {
  readonly by: 'chaser'
  /** Frames the Royal Chaser must stand on it before it starts; 0 when absent. */
  readonly standF?: number
}

export type CargoCall = RiderCall | LeavingCall | MarkCall | ChaserCall

/** A container or a pallet on its path. */
export interface HungCargo extends CargoBox {
  readonly look: 'container' | 'pallet'
  readonly finish?: CargoFinish
  readonly path: CargoPath
  /**
   * Its body stops Pip and an Echo, so they pass under only once it has lifted clear. Without it only
   * the top counts. Vertical paths only: a body moving sideways would have to push Pip.
   */
  readonly solid?: boolean
  /**
   * What moves it instead of its path's own clock. With `calls` the path's holds and phase are ignored;
   * only its axis, travel and speed are read.
   */
  readonly calls?: CargoCall
}

/** A ship; `col`/`row` is her berth. Her deck carries Pip like any other cargo. */
export interface Ship extends CargoBox {
  readonly look: 'ship'
  /** Her way out from her first berth. */
  readonly voyage: Voyage
  /** Her other berths, on the same row. A ship that has some carries no crab. */
  readonly berths?: readonly Berth[]
}

/** One piece of moving cargo as a level declares it. */
export type CargoSpec = HungCargo | Ship

/** A live piece of cargo. It is its own collision box: `x`/`y` are where it is this frame. */
export interface Cargo extends Box {
  readonly spec: CargoSpec
  x: number
  y: number
  /** Where it was on the previous frame; the difference is this frame's motion. */
  prevX: number
  prevY: number
  /** A ship's distance out of her berth in px; 0 for cargo on a path. */
  sailed: number
  /** The berth a ship lies in or is on her way to: 0 her first, n the nth of `berths`. */
  berth: number
  /** A ship on her way from one berth to another. She passes behind everything: nobody can stand on her. */
  passing: boolean
  /** Pip has stood on her on this way out; only a ship with a `boardedSpeed` keeps count. */
  boarded: boolean
  /** 0 at home, 1 going out, 2 at the far end, 3 coming back. Unused without `calls`. */
  callState: number
  /**
   * Frames since Pip last left it, -1 while he stands on it or it has not been called; rider-called pieces.
   * Mark-called ones: frames since he passed the mark, up to `afterF`; -1 before.
   */
  callOffF: number
  /** Frames since he left it while it stood at its far end, -1 otherwise; rider-called pieces. */
  callLeftFarF: number
  /** Frames it has stood at its far end: lit frames while ridden (rider-called) or up to `MARK_LIT_F` (mark), or far-hold frames (leaving). */
  callFarF: number
  /** Frames a Royal Chaser has stood on it, for a piece called by his weight (`by: 'chaser'`). */
  callChaserF: number
}

export interface CargoField {
  cargo: Cargo[]
}

/**
 * Positions and speeds stay on the 1/32 px lattice the player's own physics uses. There every sum is
 * exact, so a rider's feet stay exactly on the deck and the solver's state key can encode him.
 */
const LATTICE = 32

function onLattice(value: number, what: string): number {
  if (!Number.isInteger(value * LATTICE)) throw new Error(`cargo: ${what} ${value} is not a multiple of 1/${LATTICE} px`)
  return value
}

/** Frames one way takes. */
function travelF(path: CargoPath): number {
  return Math.abs(path.tiles * TILE) / path.speed
}

/** Frames for one whole there-and-back, both waits included. */
export function cargoPeriodF(path: CargoPath): number {
  return 2 * travelF(path) + path.holdF + (path.farHoldF ?? path.holdF)
}

/** How far along its path the cargo is on `frame`, in px, signed. */
export function cargoOffset(path: CargoPath, frame: number): number {
  const travel = travelF(path)
  const period = cargoPeriodF(path)
  const t = (((frame + (path.phase ?? 0)) % period) + period) % period
  const back = t - (path.holdF + travel + (path.farHoldF ?? path.holdF))
  const run = back > 0 ? travel - back : Math.max(0, Math.min(travel, t - path.holdF))
  return Math.sign(path.tiles) * run * path.speed
}

/** How many frames the cargo has stood at the far end of its path on `frame`, 0 as it arrives; -1 while it is not there. */
export function cargoFarF(path: CargoPath, frame: number): number {
  const period = cargoPeriodF(path)
  const t = (((frame + (path.phase ?? 0)) % period) + period) % period
  const stood = t - (path.holdF + travelF(path))
  return stood >= 0 && stood < (path.farHoldF ?? path.holdF) ? stood : -1
}

/** Build the level's cargo at frame 0. Throws on a declaration that could not move exactly. */
export function createCargoField(specs: readonly CargoSpec[] = []): CargoField {
  return { cargo: specs.map((spec, i) => createCargo(spec, i, specs)) }
}

function checkSpeed(speed: number): void {
  onLattice(speed, 'speed')
  if (speed <= 0) throw new Error('cargo: speed must be positive')
}

function checkVoyage(voyage: Voyage | undefined): void {
  if (voyage === undefined) return
  checkSpeed(voyage.speed)
  if (voyage.homeSpeed !== undefined) checkSpeed(voyage.homeSpeed)
  if (voyage.boardedSpeed !== undefined) checkSpeed(voyage.boardedSpeed)
  for (const leg of voyage.legs ?? []) {
    checkSpeed(leg.speed)
    if (!Number.isInteger(leg.px / leg.speed)) {
      throw new Error(`cargo: a leg of ${leg.px} px at ${leg.speed} px/f is not a whole number of frames`)
    }
  }
}

function createCargo(spec: CargoSpec, index: number, specs: readonly CargoSpec[]): Cargo {
  const x = onLattice(spec.col * TILE, 'x')
  const y = onLattice(spec.row * TILE, 'y')
  const c: Cargo = {
    spec,
    x,
    y,
    w: spec.cols * TILE,
    h: spec.rows * TILE,
    prevX: x,
    prevY: y,
    sailed: 0,
    berth: 0,
    passing: false,
    boarded: false,
    callState: 0,
    callOffF: -1,
    callLeftFarF: -1,
    callFarF: -1,
    callChaserF: 0,
  }
  if (spec.look === 'ship') {
    checkVoyage(spec.voyage)
    for (const berth of spec.berths ?? []) {
      onLattice(berth.col * TILE, 'x')
      checkSpeed(berth.speed)
      checkVoyage(berth.voyage)
    }
    return c
  }
  const { tiles, speed } = spec.path
  checkSpeed(speed)
  if (!Number.isInteger(travelF(spec.path))) {
    throw new Error(`cargo: ${tiles} tiles at ${speed} px/f is not a whole number of frames`)
  }
  if (spec.solid === true && spec.path.axis !== 'y') throw new Error('cargo: a solid piece moves up and down only')
  if (spec.calls !== undefined) {
    const call = spec.calls
    if (call.by === 'rider') {
      const wait = call.returnAfterF ?? 60
      if (!Number.isInteger(wait) || wait < 0) throw new Error('cargo: returnAfterF must be a whole number of frames')
    } else if (call.by === 'leaving') {
      if (!Number.isInteger(call.afterF) || call.afterF < 0) throw new Error('cargo: afterF must be a whole number of frames')
      if (call.cargo === index) throw new Error('cargo: a piece cannot be called by its own leaving')
      const from = specs[call.cargo]
      if (from === undefined || from.look === 'ship' || from.calls?.by !== 'rider') {
        throw new Error(`cargo: leaving call names cargo ${call.cargo}, which is not a rider-called piece`)
      }
    } else if (call.by === 'mark') {
      if (!Number.isInteger(call.afterF) || call.afterF < 0) throw new Error('cargo: afterF must be a whole number of frames')
    } else if (call.by === 'chaser') {
      if (call.standF !== undefined && (!Number.isInteger(call.standF) || call.standF < 0)) {
        throw new Error('cargo: standF must be a whole number of frames')
      }
    } else {
      throw new Error('cargo: unknown call')
    }
    return c
  }
  placeOnPath(c, spec.path, 0)
  c.prevX = c.x
  c.prevY = c.y
  return c
}

/** True for a piece moved by its calls rather than its path's own clock. */
export function isCalledCargo(c: Cargo): boolean {
  return c.spec.look !== 'ship' && c.spec.calls !== undefined
}

const RIDE_EPS = 0.01

/**
 * True while Pip's feet rest on this piece's top, whether it is above a tile or not. A climber on a net is not
 * grounded, so he neither calls a resting piece nor holds a raised one, which leaves after `returnAfterF`.
 */
function standingOn(c: Cargo, p: PlayerState): boolean {
  return (
    p.grounded &&
    Math.abs(p.y + p.h - c.y) <= RIDE_EPS &&
    p.x + PLAYER_W > c.x + EPS &&
    p.x < c.x + c.w - EPS
  )
}

/** Move `offset` toward `target` by at most `speed`, exactly on the lattice. */
function moveToward(offset: number, target: number, speed: number): number {
  if (offset < target) return Math.min(target, offset + speed)
  if (offset > target) return Math.max(target, offset - speed)
  return offset
}

function placeOnPath(c: Cargo, path: CargoPath, frame: number): void {
  const offset = cargoOffset(path, frame)
  c.x = c.spec.col * TILE + (path.axis === 'x' ? offset : 0)
  c.y = c.spec.row * TILE + (path.axis === 'y' ? offset : 0)
}

/** The voyage a ship makes from the berth she is in. */
function voyageOf(c: Cargo, spec: Ship): Voyage | undefined {
  return c.berth === 0 ? spec.voyage : spec.berths?.[c.berth - 1]?.voyage
}

/** The left edge of the berth a ship is in or on her way to, in px. */
function berthX(c: Cargo, spec: Ship): number {
  return (c.berth === 0 ? spec.col : (spec.berths?.[c.berth - 1]?.col ?? spec.col)) * TILE
}

/** Her speed `sailed` px out of her berth. */
export function voyageSpeed(voyage: Voyage, sailed: number): number {
  let end = 0
  for (const leg of voyage.legs ?? NO_LEGS) {
    end += leg.px
    if (sailed < end) return leg.speed
  }
  return voyage.speed
}

const NO_LEGS: readonly VoyageLeg[] = []

/** Send a ship to another of her berths; with `atOnce` she is there already. The boss that owns her calls it. */
export function sendShip(c: Cargo, berth: number, atOnce = false): void {
  const { spec } = c
  if (spec.look !== 'ship' || (berth !== 0 && spec.berths?.[berth - 1] === undefined)) throw new Error(`cargo: no berth ${berth}`)
  c.berth = berth
  c.sailed = 0
  c.boarded = false
  c.passing = !atOnce
  if (!atOnce) return
  c.x = berthX(c, spec)
  c.prevX = c.x
}

function stepShip(c: Cargo, spec: Ship, playerFront: number, player: PlayerState): void {
  if (c.passing) {
    const to = berthX(c, spec)
    c.x = moveToward(c.x, to, spec.berths?.[c.berth - 1]?.speed ?? spec.voyage.speed)
    if (c.x === to) c.passing = false
    return
  }
  const voyage = voyageOf(c, spec)
  if (voyage === undefined) return
  if (voyage.boardedSpeed !== undefined && standingOn(c, player)) c.boarded = true
  const speed = c.boarded ? (voyage.boardedSpeed ?? voyage.speed) : voyageSpeed(voyage, c.sailed)
  if (playerFront > voyage.markCol * TILE) c.sailed = Math.min(voyage.tiles * TILE, c.sailed + speed)
  // Home over the same stretches at the same speeds: the one that ends where she is now, not the next.
  else c.sailed = Math.max(0, c.sailed - (voyage.homeSpeed ?? voyageSpeed(voyage, c.sailed - 1 / LATTICE)))
  // Once she is home again nobody is aboard: the next cast-off starts at her own full speed.
  if (c.sailed === 0) c.boarded = false
  c.x = berthX(c, spec) + c.sailed
}

/**
 * True while a Royal Chaser rolls over this piece's top: the lift gives a little under his moving
 * weight, a hint that it feels him (5-2 step 2b). Drawing only; the sim moves nothing for this.
 */
export function cargoGives(c: Cargo, enemies: readonly Enemy[]): boolean {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'royal-chaser' || (e.chaserWay ?? 0) === 0) continue
    if (Math.abs(e.y + e.h - c.y) > RIDE_EPS) continue
    if (e.x + e.w > c.x + EPS && e.x < c.x + c.w - EPS) return true
  }
  return false
}

/** True for a piece whose body blocks. */
export function isSolidCargo(c: Cargo): boolean {
  return c.spec.look !== 'ship' && c.spec.solid === true
}

/**
 * Move every piece to this frame. `playerFront` is Pip's right edge, for the ships' marks. `player` is
 * read only by pieces with `calls`, to see whether Pip stands on one. `enemies` is read only by a
 * piece called by the Royal Chaser's weight (`by: 'chaser'`). Allocates nothing.
 */
export function stepCargo(
  field: CargoField,
  frame: number,
  playerFront: number,
  player: PlayerState,
  enemies: readonly Enemy[] = NO_ENEMIES,
): void {
  const cargo = field.cargo
  // Pass one: the clock-driven pieces, the ships, and the rider-called pieces they can start.
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    c.prevX = c.x
    c.prevY = c.y
    const { spec } = c
    if (spec.look === 'ship') {
      stepShip(c, spec, playerFront, player)
      continue
    }
    if (spec.calls === undefined) {
      placeOnPath(c, spec.path, frame)
      continue
    }
    if (spec.calls.by === 'leaving') continue
    if (spec.calls.by === 'mark') {
      stepMarkCall(c, spec, spec.calls, playerFront, player)
      continue
    }
    if (spec.calls.by === 'chaser') {
      stepChaserCall(c, spec, spec.calls, enemies)
      continue
    }
    stepRiderCall(c, spec, player)
  }
  // Pass two: the leaving-called pieces read the rider-called pieces' state from this frame.
  for (let i = 0; i < cargo.length; i++) {
    const c = cargo[i]
    const spec = c.spec
    if (spec.look === 'ship' || spec.calls?.by !== 'leaving') continue
    c.prevX = c.x
    c.prevY = c.y
    stepLeavingCall(c, spec, spec.calls, cargo, player)
  }
}

function setOffset(c: Cargo, spec: HungCargo, offset: number): void {
  c.x = spec.col * TILE + (spec.path.axis === 'x' ? offset : 0)
  c.y = spec.row * TILE + (spec.path.axis === 'y' ? offset : 0)
}

function offsetOf(c: Cargo, spec: HungCargo): number {
  return spec.path.axis === 'x' ? c.x - spec.col * TILE : c.y - spec.row * TILE
}

function stepRiderCall(c: Cargo, spec: HungCargo, player: PlayerState): void {
  const { tiles, speed } = spec.path
  const far = Math.sign(tiles) * Math.abs(tiles * TILE)
  const ridden = standingOn(c, player)
  const returnAfterF = spec.calls?.by === 'rider' ? (spec.calls.returnAfterF ?? 60) : 60
  if (ridden) {
    c.callOffF = -1
    c.callLeftFarF = -1
  } else if (c.callOffF < 0) {
    // The first frame off it after he stood on it.
    if (c.callState !== 0) {
      c.callOffF = 0
      c.callLeftFarF = c.callState === 2 ? 0 : -1
    }
  } else {
    c.callOffF += 1
    if (c.callLeftFarF >= 0) c.callLeftFarF += 1
  }
  const target = !ridden && (c.callState === 0 || c.callOffF >= returnAfterF) ? 0 : far
  const off = offsetOf(c, spec)
  const next = moveToward(off, target, speed)
  setOffset(c, spec, next)
  if (next === 0) {
    c.callState = 0
    c.callOffF = -1
    c.callLeftFarF = -1
    c.callFarF = -1
    return
  }
  c.callState = next === far && target === far ? 2 : target === far ? 1 : 3
  if (c.callState === 2 && ridden) c.callFarF = c.callFarF >= 0 ? c.callFarF + 1 : 0
  else c.callFarF = -1
}

/** The default enemy list, so the hot path allocates nothing. */
const NO_ENEMIES: readonly Enemy[] = []

/** True while a Royal Chaser's feet rest on this piece's top. */
function chaserOn(c: Cargo, enemies: readonly Enemy[]): boolean {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (e.kind !== 'royal-chaser') continue
    if (Math.abs(e.y + e.h - c.y) > RIDE_EPS) continue
    if (e.x + e.w > c.x + EPS && e.x < c.x + c.w - EPS) return true
  }
  return false
}

/**
 * A piece called by the Royal Chaser's weight: it counts him as rider, waits until he has stood on
 * it for `standF` frames, sinks to its far end carrying him, and stays down until a restart
 * (`berthShips`) puts it back. Pip's weight does nothing to it.
 */
function stepChaserCall(c: Cargo, spec: HungCargo, call: ChaserCall, enemies: readonly Enemy[]): void {
  const { tiles, speed } = spec.path
  const far = Math.sign(tiles) * Math.abs(tiles * TILE)
  const standF = call.standF ?? 0
  if (c.callState === 0) {
    if (chaserOn(c, enemies)) {
      c.callChaserF += 1
      if (c.callChaserF >= standF) c.callState = 1
    } else {
      c.callChaserF = 0
    }
  }
  if (c.callState === 1) {
    const next = moveToward(offsetOf(c, spec), far, speed)
    setOffset(c, spec, next)
    if (next === far) c.callState = 2
  }
}

/** A mark-called piece at its far end counts this many frames and no further, so that its state comes to rest. */
export const MARK_LIT_F = 120

function stepMarkCall(c: Cargo, spec: HungCargo, call: MarkCall, playerFront: number, player: PlayerState): void {
  const far = spec.path.tiles * TILE
  if (playerFront > call.markCol * TILE) c.callOffF = Math.min(call.afterF, c.callOffF + 1)
  else if (player.grounded) c.callOffF = -1
  else if (c.callOffF >= 0) c.callOffF = Math.min(call.afterF, c.callOffF + 1)
  const target = c.callOffF >= call.afterF ? far : 0
  const next = moveToward(offsetOf(c, spec), target, spec.path.speed)
  setOffset(c, spec, next)
  c.callState = next === target ? (target === 0 ? 0 : 2) : target === 0 ? 3 : 1
  c.callFarF = c.callState === 2 ? Math.min(MARK_LIT_F, c.callFarF + 1) : -1
}

/** True while Pip stands in the columns behind a leaving-called piece, on the floor it stands on at home. */
function shutInBehind(spec: HungCargo, call: LeavingCall, p: PlayerState): boolean {
  const out = call.letsOut
  return (
    out !== undefined &&
    p.grounded &&
    Math.abs(p.y + p.h - (spec.row + spec.rows) * TILE) <= RIDE_EPS &&
    p.x + PLAYER_W > out.fromCol * TILE &&
    p.x < (out.toCol + 1) * TILE
  )
}

function stepLeavingCall(c: Cargo, spec: HungCargo, call: LeavingCall, cargo: readonly Cargo[], player: PlayerState): void {
  const { tiles, speed } = spec.path
  const far = Math.sign(tiles) * Math.abs(tiles * TILE)
  const holdF = spec.path.farHoldF ?? spec.path.holdF
  let off = offsetOf(c, spec)
  if (c.callState === 0) {
    const from = cargo[call.cargo]
    // Exactly on the frame the count reaches afterF: one leaving opens it once, even if the lift is
    // still away when this piece is home again.
    if (from.callLeftFarF !== call.afterF && !shutInBehind(spec, call, player)) return
    c.callState = 1
    off = moveToward(off, far, speed)
  } else if (c.callState === 1) {
    off = moveToward(off, far, speed)
  } else if (cargo[call.cargo].callLeftFarF === call.afterF) {
    // Called again while it is up or on its way home: it goes back up and holds its whole time once more,
    // so a second launch finds it as open as the first one did.
    c.callState = 1
    off = moveToward(off, far, speed)
  } else if (c.callState === 2) {
    if (c.callFarF < holdF) {
      c.callFarF += 1
      return
    }
    c.callState = 3
    off = moveToward(off, 0, speed)
  } else {
    off = moveToward(off, 0, speed)
  }
  setOffset(c, spec, off)
  if (c.callState === 1 && off === far) {
    c.callState = 2
    c.callFarF = 1
  } else if (c.callState === 3 && off === 0) {
    c.callState = 0
    c.callFarF = -1
  }
}

/**
 * Put every ship back in her berth and every called piece back at its start at once, crew and all: a
 * death must not wait for any of them to come home.
 */
export function berthShips(field: CargoField, enemies: readonly Enemy[]): void {
  field.cargo.forEach((c, i) => {
    if (c.spec.look === 'ship') {
      for (const e of enemies) if (e.home === i) e.x -= c.sailed
      c.sailed = 0
      c.passing = false
      c.boarded = false
      c.x = berthX(c, c.spec)
      c.prevX = c.x
      return
    }
    if (c.spec.calls === undefined) return
    const startX = c.spec.col * TILE
    const startY = c.spec.row * TILE
    const dx = c.x - startX
    const dy = c.y - startY
    for (const e of enemies) {
      if (e.home !== i) continue
      e.x -= dx
      e.y -= dy
    }
    c.x = startX
    c.y = startY
    c.prevX = startX
    c.prevY = startY
    c.callState = 0
    c.callOffF = -1
    c.callLeftFarF = -1
    c.callFarF = -1
    c.callChaserF = 0
  })
}
