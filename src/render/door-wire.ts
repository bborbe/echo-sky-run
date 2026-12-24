// The wire from a switch-started door (`K`) to its switch: a plain line until it has a picture of its own.
// It runs from the foot of the door along the floor to the switch's column, then straight up or down to the
// switch, so a player can follow it from the door to what opens it. When the floor under that run has a
// hole, the wire goes down through the hole to the floor below and along it to the switch instead, so it
// never crosses open air. Dim while the door is shut, bright while its clock runs. Drawing only: the
// pairing is `switchOf`, the sim's own nearest-column rule, and nothing here is read back.
import { switchOf, type SwitchField } from '../game/switches.ts'
import { timedDoorOpen, type TimedDoor } from '../game/timed-door.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { Palette } from './art/palette.ts'

/** The floor run's height above the door's foot, so it lies clear of the floor's own bright line. */
export const WIRE_LIFT_PX = 6
/** How faint a wire is while its door is shut. */
export const WIRE_DIM_ALPHA = 0.6

/** One straight run of the wire, its 2 px core; the dark casing lies one px outside it. */
interface WireRun {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A horizontal run at `y` from `xa` to `xb`, its core reaching one px past each end like the straight L. */
function across(xa: number, xb: number, y: number): WireRun {
  return { x: Math.min(xa, xb) - 1, y: y - 1, w: Math.abs(xb - xa) + 2, h: 2 }
}

/** A vertical run at `x` from `ya` to `yb`, its core reaching one px past each end like the straight L. */
function down(x: number, ya: number, yb: number): WireRun {
  return { x: x - 1, y: Math.min(ya, yb) - 1, w: 2, h: Math.abs(yb - ya) + 2 }
}

/**
 * The way round a hole: when the floor under the straight run has a gap, the wire goes down through
 * the gap to the first floor below it, along that floor to the switch's column and up to the switch.
 * Null when there is no gap under the run, no floor below the gap, or no clear floor to the switch,
 * so the straight L is drawn exactly as before.
 */
function holeRuns(map: TileMap, x0: number, x1: number, y0: number, y1: number, footY: number): WireRun[] | null {
  // Only a drop that has to go through rock: when the switch's own column is open below the run (a
  // shaft the straight line already falls down), the straight L is the right picture.
  const dropCol = Math.floor(x1 / TILE)
  let blocked = false
  for (let row = Math.floor(Math.min(y0, y1) / TILE); row <= Math.floor(Math.max(y0, y1) / TILE); row++) {
    if (isSolid(tileAt(map, dropCol, row))) {
      blocked = true
      break
    }
  }
  if (!blocked) return null
  const footRow = Math.floor(footY / TILE)
  const fromCol = Math.floor(Math.min(x0, x1) / TILE)
  const toCol = Math.floor(Math.max(x0, x1) / TILE)
  // The gap nearest the door: the column under the run that is not floor.
  let gapCol = -1
  let best = Infinity
  for (let col = fromCol; col <= toCol; col++) {
    if (isSolid(tileAt(map, col, footRow))) continue
    const distance = Math.abs((col + 0.5) * TILE - x0)
    if (distance < best) {
      best = distance
      gapCol = col
    }
  }
  if (gapCol < 0) return null
  // The first floor below the gap.
  let floorRow = footRow + 1
  for (; floorRow < map.rows; floorRow++) if (isSolid(tileAt(map, gapCol, floorRow))) break
  if (floorRow >= map.rows) return null
  const floorY = floorRow * TILE - WIRE_LIFT_PX
  if (floorY <= y0) return null
  // The drop sits 4 px inside the gap's edge on the door's side, so the line stays in open air.
  const descentX = x0 > (gapCol + 0.5) * TILE ? (gapCol + 1) * TILE - 4 : gapCol * TILE + 4
  const x1Col = Math.floor(x1 / TILE)
  const descentCol = Math.floor(descentX / TILE)
  // The floor run has to be open all the way to the switch's column, or the old line is kept.
  for (let col = Math.min(descentCol, x1Col); col <= Math.max(descentCol, x1Col); col++) {
    if (isSolid(tileAt(map, col, floorRow - 1))) return null
  }
  return [across(x0, descentX, y0), down(descentX, y0, floorY), across(descentX, x1, floorY), down(x1, floorY, y1)]
}

/** Draw the wire of every switch-started door. Four filled boxes a door (more when it goes round a hole); a cycling door gets none. `dim` is how faint it is while its door is shut. */
export function drawDoorWires(
  ctx: CanvasRenderingContext2D,
  doors: readonly TimedDoor[],
  switches: SwitchField,
  frames: number,
  palette: Palette,
  dim = WIRE_DIM_ALPHA,
  map?: TileMap,
): void {
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]
    if (door.switched !== true) continue
    const sw = switchOf(switches, door)
    if (sw === null) continue
    const running = timedDoorOpen(door, frames)
    const x0 = door.x + door.w / 2
    const x1 = sw.x + sw.w / 2
    const y0 = door.y + door.h - WIRE_LIFT_PX
    const y1 = sw.y + sw.h / 2
    const runs = (map !== undefined ? holeRuns(map, x0, x1, y0, y1, door.y + door.h) : null) ?? [
      across(x0, x1, y0),
      down(x1, y0, y1),
    ]
    ctx.globalAlpha = running ? 1 : dim
    // A dark casing first, so the line reads against the cavern behind it.
    ctx.fillStyle = palette.outline
    for (const run of runs) ctx.fillRect(run.x - 1, run.y - 1, run.w + 2, run.h + 2)
    ctx.fillStyle = running ? palette.white : palette.brass
    for (const run of runs) ctx.fillRect(run.x, run.y, run.w, run.h)
  }
  ctx.globalAlpha = 1
}
