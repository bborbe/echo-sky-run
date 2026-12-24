// The wire from a switch-started door (`K`) to its switch: a plain line until it has a picture of its own.
// It runs from the foot of the door along the floor to the switch's column, then straight up or down to the
// switch, so a player can follow it from the door to what opens it. Dim while the door is shut, bright while
// its clock runs. Drawing only: the pairing is `switchOf`, the sim's own nearest-column rule, and nothing
// here is read back.
import { switchOf, type SwitchField } from '../game/switches.ts'
import { timedDoorOpen, type TimedDoor } from '../game/timed-door.ts'
import type { Palette } from './art/palette.ts'

/** The floor run's height above the door's foot, so it lies clear of the floor's own bright line. */
export const WIRE_LIFT_PX = 6
/** How faint a wire is while its door is shut. */
export const WIRE_DIM_ALPHA = 0.6

/** Draw the wire of every switch-started door. Four filled boxes a door; a cycling door gets none. `dim` is how faint it is while its door is shut. */
export function drawDoorWires(
  ctx: CanvasRenderingContext2D,
  doors: readonly TimedDoor[],
  switches: SwitchField,
  frames: number,
  palette: Palette,
  dim = WIRE_DIM_ALPHA,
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
    const left = Math.min(x0, x1)
    const span = Math.abs(x1 - x0)
    const top = Math.min(y0, y1)
    const rise = Math.abs(y1 - y0)
    ctx.globalAlpha = running ? 1 : dim
    // A dark casing first, so the line reads against the cavern behind it.
    ctx.fillStyle = palette.outline
    ctx.fillRect(left - 2, y0 - 2, span + 4, 4)
    ctx.fillRect(x1 - 2, top - 2, 4, rise + 4)
    ctx.fillStyle = running ? palette.white : palette.brass
    ctx.fillRect(left - 1, y0 - 1, span + 2, 2)
    ctx.fillRect(x1 - 1, top - 1, 2, rise + 2)
  }
  ctx.globalAlpha = 1
}
