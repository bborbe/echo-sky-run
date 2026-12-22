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
// For level builders: every deck, a ship's included, is a launch point for a full new Echo. Standing on
// one refills the charge while fewer than two Echoes are alive, so whatever a jump and an Echo reach from
// anywhere along a deck's path is in reach of the player.

import type { Enemy } from './enemies.ts'
import type { Box } from '../physics/collision.ts'
import { TILE } from '../physics/constants.ts'

/** The paint of a container, one of the harbour kit's crate finishes. */
export type CargoFinish = 'timber' | 'teal' | 'navy'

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

/** A ship's way out: `tiles` to the right at `speed` px per frame. */
export interface Voyage {
  readonly tiles: number
  readonly speed: number
  /** The column whose left edge is the mark: she sails while Pip's front is past it, at any height. */
  readonly markCol: number
}

/** Where a piece starts, its top-left, and its size, all in tiles. */
interface CargoBox {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
}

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
}

/** A ship; `col`/`row` is her berth. Her deck carries Pip like any other cargo. */
export interface Ship extends CargoBox {
  readonly look: 'ship'
  readonly voyage: Voyage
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
  return { cargo: specs.map(createCargo) }
}

function createCargo(spec: CargoSpec): Cargo {
  const x = onLattice(spec.col * TILE, 'x')
  const y = onLattice(spec.row * TILE, 'y')
  const c: Cargo = { spec, x, y, w: spec.cols * TILE, h: spec.rows * TILE, prevX: x, prevY: y, sailed: 0 }
  const { tiles, speed } = spec.look === 'ship' ? spec.voyage : spec.path
  onLattice(speed, 'speed')
  if (speed <= 0) throw new Error('cargo: speed must be positive')
  if (spec.look === 'ship') return c
  if (!Number.isInteger(travelF(spec.path))) {
    throw new Error(`cargo: ${tiles} tiles at ${speed} px/f is not a whole number of frames`)
  }
  if (spec.solid === true && spec.path.axis !== 'y') throw new Error('cargo: a solid piece moves up and down only')
  placeOnPath(c, spec.path, 0)
  c.prevX = c.x
  c.prevY = c.y
  return c
}

function placeOnPath(c: Cargo, path: CargoPath, frame: number): void {
  const offset = cargoOffset(path, frame)
  c.x = c.spec.col * TILE + (path.axis === 'x' ? offset : 0)
  c.y = c.spec.row * TILE + (path.axis === 'y' ? offset : 0)
}

/** True for a piece whose body blocks. */
export function isSolidCargo(c: Cargo): boolean {
  return c.spec.look !== 'ship' && c.spec.solid === true
}

/** Move every piece to this frame. `playerFront` is Pip's right edge, for the ships' marks. Allocates nothing. */
export function stepCargo(field: CargoField, frame: number, playerFront: number): void {
  for (let i = 0; i < field.cargo.length; i++) {
    const c = field.cargo[i]
    c.prevX = c.x
    c.prevY = c.y
    const { spec } = c
    if (spec.look !== 'ship') {
      placeOnPath(c, spec.path, frame)
      continue
    }
    const { tiles, speed, markCol } = spec.voyage
    c.sailed =
      playerFront > markCol * TILE ? Math.min(tiles * TILE, c.sailed + speed) : Math.max(0, c.sailed - speed)
    c.x = spec.col * TILE + c.sailed
  }
}

/** Put every ship back in her berth at once, crew and all: a death must not wait for her to sail home. */
export function berthShips(field: CargoField, enemies: readonly Enemy[]): void {
  field.cargo.forEach((c, i) => {
    if (c.spec.look !== 'ship') return
    for (const e of enemies) if (e.home === i) e.x -= c.sailed
    c.sailed = 0
    c.x = c.spec.col * TILE
    c.prevX = c.x
  })
}
