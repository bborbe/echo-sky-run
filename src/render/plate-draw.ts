// A plate placed by its cell (`SimRules.plates`), and the wire to its gate: plain shapes until they have a picture
// of their own. The plate is a slab as wide as what it presses with, so it shows on both sides of whoever sits on
// it. It goes down and lights up under a weight, and so does the wire to a gate that stands right under it.
// Drawing only: which gate is whose is `switchOf`, the sim's own rule.
import { TILE } from '../physics/constants.ts'
import { switchOf, type EchoSwitch, type SwitchField } from '../game/switches.ts'
import { PRISM_PAINT, type Palette } from './art/palette.ts'

/** How high the slab stands over the floor, free and pressed, in px. */
export const PLATE_UP_PX = 6
export const PLATE_DOWN_PX = 3
/** How faint the wire is while nothing presses its plate. */
export const PLATE_WIRE_DIM = 0.6

/** A hanging plate: how high its pad is, free and pushed, in px. */
export const PLATE_HANG_PX = 8
export const PLATE_PUSHED_PX = 4

/** The ghost's outline that waits under a hanging plate: he stands in the air there, on his plank. */
export const WAITING_GHOST = [
  '.oo......oo.',
  'o..o....o..o',
  'o...oooo...o',
  'o..........o',
  'o..oo..oo..o',
  'o..oo..oo..o',
  'o..........o',
  '.o........o.',
  '..oooooooo..',
  '..o......o..',
  '..o......o..',
  '..o......o..',
  '..o..oo..o..',
  '..ooo..ooo..',
] as const
export const PLANK_W = 32

/** A plate on its two rods, its wire along the ceiling and down to its gate, and who has to hold it. */
function drawHanging(ctx: CanvasRenderingContext2D, field: SwitchField, sw: EchoSwitch, lit: boolean, palette: Palette): void {
  for (const door of field.doors) {
    if (switchOf(field, door) !== sw) continue
    const x = door.x + door.w / 2
    const from = Math.min(sw.x + sw.w / 2, x)
    const to = Math.max(sw.x + sw.w / 2, x)
    ctx.globalAlpha = lit ? 1 : PLATE_WIRE_DIM
    ctx.fillStyle = palette.outline
    ctx.fillRect(from, sw.y - TILE - 5, to - from + 3, 6)
    ctx.fillRect(x - 3, sw.y - TILE - 5, 6, door.y - sw.y + TILE + 5)
    ctx.fillStyle = lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanDeep
    ctx.fillRect(from, sw.y - TILE - 3, to - from + 1, 2)
    ctx.fillRect(x - 1, sw.y - TILE - 3, 2, door.y - sw.y + TILE + 3)
  }
  ctx.globalAlpha = 1
  const h = lit ? PLATE_PUSHED_PX : PLATE_HANG_PX
  ctx.fillStyle = palette.outline
  for (const rod of [sw.x + 8, sw.x + sw.w - 12]) ctx.fillRect(rod, sw.y - TILE, 4, TILE)
  ctx.fillRect(sw.x, sw.y - 1, sw.w, h + 2)
  ctx.fillStyle = lit ? PRISM_PAINT.water : PRISM_PAINT.cyan
  ctx.fillRect(sw.x + 1, sw.y, sw.w - 2, h)
  ctx.fillStyle = lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanLit
  ctx.fillRect(sw.x + 1, sw.y + h - 2, sw.w - 2, 2)
  if (lit) return
  const left = sw.x + sw.w / 2 - WAITING_GHOST[0].length / 2
  const top = sw.y + PLATE_HANG_PX + 3
  ctx.fillStyle = palette.echoRim
  ctx.globalAlpha = 0.85
  WAITING_GHOST.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'o') ctx.fillRect(left + x, top + y, 1, 1)
  })
  // His plank, dashed.
  for (let x = 0; x < PLANK_W; x += 6) ctx.fillRect(sw.x + sw.w / 2 - PLANK_W / 2 + x, top + WAITING_GHOST.length, 4, 2)
  ctx.globalAlpha = 1
}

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
    if (sw.hangs === true) {
      drawHanging(ctx, field, sw, lit, palette)
      continue
    }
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
