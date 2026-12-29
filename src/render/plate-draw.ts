// A plate placed by its cell (`SimRules.plates`), and the wire to its gate: plain shapes until they have a picture
// of their own. The plate is a slab as wide as what it presses with, so it shows on both sides of whoever sits on
// it. It goes down and lights up under a weight, and so does the wire to a gate that stands right under it; a cued
// gate (`gateCued`: a wide low plate or a pair the level declares in `gateCues`) gets a cable at the plate's row.
// Drawing only: which gate is whose is `switchOf`, the sim's own rule.
import { TILE } from '../physics/constants.ts'
import { switchOf, type Door, type EchoSwitch, type SwitchField } from '../game/switches.ts'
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

/** Frames the cable flashes after its gate shuts. */
export const PLATE_CABLE_FLASH_F = 14

/**
 * A cable from a plate (or a declared gear-and-gate pair) to a gate it holds that is not straight under
 * it: a straight run at the plate's own row to the gate's nearer side. With `bend` (a pair that declares
 * `GateCue.bend`) a cable whose row misses the gate runs to the gate's column and turns along the wall,
 * ending at the gate's top or bottom edge. Lit while the plate is pressed; when the gate shuts it
 * flashes once, bright, then goes dark.
 */
function drawPlateCable(
  ctx: CanvasRenderingContext2D,
  sw: EchoSwitch,
  door: Door,
  lit: boolean,
  flashF: number | null,
  palette: Palette,
  bend: boolean,
  paleEdge = false,
): void {
  const y = sw.y + Math.floor(sw.h / 2)
  const flash = flashF !== null && flashF >= 0 && flashF <= PLATE_CABLE_FLASH_F
  const above = bend && y < door.y
  const below = bend && y > door.y + door.h
  const litInk = flash ? palette.white : lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanDeep
  // On a dark night ground a pale edge holds the unlit cable off the slate; lit and flash keep the dark outline.
  const edgeInk = paleEdge && !flash && !lit ? palette.steelLight : palette.outline
  if (!above && !below) {
    const fromX = door.x < sw.x ? sw.x : sw.x + sw.w
    const toX = door.x < sw.x ? door.x + door.w : door.x
    if (Math.abs(toX - fromX) <= 0) return
  }
  ctx.globalAlpha = flash || lit ? 1 : PLATE_WIRE_DIM
  if (above || below) {
    // The bend: the horizontal run at the gear's row to the gate's centre column, then along the wall
    // to the gate's edge (the lit line ends on the edge; the outline closes it).
    const cx = door.x + Math.floor(door.w / 2)
    const fromX = door.x < sw.x ? sw.x : sw.x + sw.w
    const hx0 = Math.min(fromX, cx - 1)
    const hx1 = Math.max(fromX, cx + 1)
    const hw = hx1 - hx0
    const vTop = above ? y - 1 : door.y + door.h
    const vEnd = above ? door.y : y + 1
    const vh = vEnd - vTop
    ctx.fillStyle = edgeInk
    ctx.fillRect(hx0 - 1, y - 2, hw + 2, 4)
    ctx.fillRect(cx - 2, vTop - 1, 4, vh + 2)
    ctx.fillStyle = litInk
    ctx.fillRect(hx0, y - 1, hw, 2)
    ctx.fillRect(cx - 1, vTop, 2, vh)
    if (flash) {
      ctx.fillRect(hx0, y - 2, hw, 4)
      ctx.fillRect(cx - 2, vTop, 4, vh)
    }
    ctx.globalAlpha = 1
    return
  }
  const fromX = door.x < sw.x ? sw.x : sw.x + sw.w
  const toX = door.x < sw.x ? door.x + door.w : door.x
  const x0 = Math.min(fromX, toX)
  const w = Math.abs(toX - fromX)
  if (w <= 0) return
  ctx.fillStyle = edgeInk
  ctx.fillRect(x0 - 1, y - 2, w + 2, 4)
  ctx.fillStyle = litInk
  ctx.fillRect(x0, y - 1, w, 2)
  if (flash) ctx.fillRect(x0, y - 2, w, 4)
  ctx.globalAlpha = 1
}

export function drawPlates(
  ctx: CanvasRenderingContext2D,
  field: SwitchField,
  pressed: (sw: EchoSwitch) => boolean,
  palette: Palette,
  flashSince?: (door: Door) => number | null,
  cabled?: (door: Door) => boolean,
  bent?: (door: Door) => boolean,
  paleEdge = false,
): void {
  for (const door of field.doors) {
    const sw = switchOf(field, door)
    if (sw === null) continue
    const plateDoor = sw.plate === true
    const x = door.x + door.w / 2
    const from = sw.y + sw.h
    // The vertical wire from a plate standing right over its gate: the old wire, for every plate.
    if (plateDoor && x >= sw.x && x <= sw.x + sw.w && door.y >= from) {
      const lit = pressed(sw)
      ctx.globalAlpha = lit ? 1 : PLATE_WIRE_DIM
      ctx.fillStyle = paleEdge && !lit ? palette.steelLight : palette.outline
      ctx.fillRect(x - 3, from, 6, door.y - from)
      ctx.fillStyle = lit ? PRISM_PAINT.waterLit : PRISM_PAINT.cyanDeep
      ctx.fillRect(x - 1, from, 2, door.y - from)
      continue
    }
    // The horizontal cable and its one flash: only for a cued gate (`gateCued` — a wide low plate or a
    // pair the level declares in `gateCues`, B-1's gear 171 and gate 178). Every other plate or gear
    // draws no cable, as before.
    if (cabled?.(door) !== true) continue
    drawPlateCable(ctx, sw, door, pressed(sw), flashSince?.(door) ?? null, palette, bent?.(door) === true, paleEdge)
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
