// A plate placed by its cell (`SimRules.plates`), and the wire to its gate: plain shapes until they have a picture
// of their own. The plate is a slab as wide as what it presses with, so it shows on both sides of whoever sits on
// it. It goes down and lights up under a weight, and so does the wire to a gate that stands right under it.
// Drawing only: which gate is whose is `switchOf`, the sim's own rule.
import { switchOf, type EchoSwitch, type SwitchField } from '../game/switches.ts'
import { PRISM_PAINT, type Palette } from './art/palette.ts'

/** How high the slab stands over the floor, free and pressed, in px. */
export const PLATE_UP_PX = 6
export const PLATE_DOWN_PX = 3
/** How faint the wire is while nothing presses its plate. */
export const PLATE_WIRE_DIM = 0.6

export function drawPlates(
  ctx: CanvasRenderingContext2D,
  field: SwitchField,
  pressed: (sw: EchoSwitch) => boolean,
  palette: Palette,
): void {
  for (const door of field.doors) {
    const sw = switchOf(field, door)
    if (sw?.plate !== true) continue
    const x = door.x + door.w / 2
    const from = sw.y + sw.h
    if (x < sw.x || x > sw.x + sw.w || door.y < from) continue
    const lit = pressed(sw)
    ctx.globalAlpha = lit ? 1 : PLATE_WIRE_DIM
    ctx.fillStyle = palette.outline
    ctx.fillRect(x - 3, from, 6, door.y - from)
    ctx.fillStyle = lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanDeep
    ctx.fillRect(x - 1, from, 2, door.y - from)
  }
  ctx.globalAlpha = 1
  for (const sw of field.switches) {
    if (sw.plate !== true) continue
    const lit = pressed(sw)
    const h = lit ? PLATE_DOWN_PX : PLATE_UP_PX
    const top = sw.y + sw.h - h
    ctx.fillStyle = palette.outline
    ctx.fillRect(sw.x, top - 1, sw.w, h + 1)
    ctx.fillStyle = lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanLit
    ctx.fillRect(sw.x + 1, top, sw.w - 2, 2)
    ctx.fillStyle = lit ? PRISM_PAINT.water : PRISM_PAINT.cyan
    ctx.fillRect(sw.x + 1, top + 2, sw.w - 2, h - 2)
  }
}
