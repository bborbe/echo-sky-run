// The plain look's own pictures for a level's rooms, beyond the tiles: a ring on the floor where a
// Mirror-Slime's leap reaches (so where the first warp must be made), the slime's own mark on the
// plate it is to sit on, and the wire from a plate to the gate it opens. Drawing only: a room
// declares them as pictures (`roomPictures`) and the simulation never reads them.

import { TILE } from '../physics/constants.ts'
import type { Door } from '../game/switches.ts'
import { isThirteenthPalette, type Palette } from './art/palette.ts'
import { WIRE_DIM_ALPHA, WIRE_LIFT_PX } from './door-wire.ts'

/** A tile: a column and a row, as the level's own constants name them. */
export interface TilePoint {
  readonly col: number
  readonly row: number
}

/**
 * A ring lying on the floor over a run of columns (`col` .. `col + cols - 1`), its middle on the
 * floor row: the place where a slime's leap reaches, so where a warp must be made from.
 */
export interface SlimeRingPicture {
  readonly kind: 'slime-ring'
  readonly col: number
  readonly cols: number
  /** The floor row the ring lies on. */
  readonly row: number
}

/** The Mirror-Slime's own mark on the plate it has to land on: a rose blob on the plate's face inside a bright rose-light frame on the tile. */
export interface SlimeMarkPicture {
  readonly kind: 'slime-mark'
  readonly col: number
  readonly row: number
}

/** The wire from a plate to the gate it opens, run like the switch door's wire. */
export interface PlateWirePicture {
  readonly kind: 'wire'
  readonly plate: TilePoint
  /** The gate's bottom tile (the `D` cell): the wire leaves its foot. */
  readonly gate: TilePoint
}

/**
 * A faint outline of the Echo's plank (two tiles wide, 4 px high) lying on free ground at a column:
 * the paper's mark of where the Echo fits (B-4's shaft floor, the middle of step 3). Its middle is on
 * the column's centre, its underside on the floor row's top edge.
 */
export interface PlankOutlinePicture {
  readonly kind: 'plank-outline'
  /** The column whose centre is the outline's middle. */
  readonly col: number
  /** The floor row the outline lies on (its top surface). */
  readonly row: number
}

export type RoomPicture = SlimeRingPicture | SlimeMarkPicture | PlateWirePicture | PlankOutlinePicture

/** The slime's mark on its plate, 8 x 6 px: a rose blob with a light reflection, outlined like a sprite. */
const SLIME_MARK: readonly string[] = [
  '..oooo..',
  '.opRRro.',
  'orRRrrro',
  'orRrrrro',
  '.orrrro.',
  '..oooo..',
]

const SLIME_MARK_KEYS: Readonly<Record<string, keyof Palette>> = {
  o: 'outline',
  p: 'roseLight',
  R: 'rose',
  r: 'roseDark',
}

/** How flat the ring on the floor is: its half height in px, and its width inside its run of columns. */
const RING_RY = 6
const RING_INSET_PX = 2

/** One elliptical ring as whole pixel columns, so it stays on the plain look's grid. */
function ellipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ink: string,
): void {
  ctx.fillStyle = ink
  for (let dx = -rx; dx <= rx; dx++) {
    const t = dx / rx
    const y = Math.round(ry * Math.sqrt(Math.max(0, 1 - t * t)))
    ctx.fillRect(cx + dx, cy - y - 1, 1, 2)
    ctx.fillRect(cx + dx, cy + y - 1, 1, 2)
  }
}

/** The ring on the floor: a dark casing, the slime's rose ring, and a light glint along its upper left. */
function drawSlimeRing(ctx: CanvasRenderingContext2D, p: SlimeRingPicture, palette: Palette): void {
  const cx = Math.round((p.col + p.cols / 2) * TILE)
  const cy = p.row * TILE
  const rx = Math.round((p.cols * TILE) / 2) - RING_INSET_PX
  ellipseRing(ctx, cx, cy, rx + 1, RING_RY + 1, palette.outline)
  ellipseRing(ctx, cx, cy, rx, RING_RY, palette.rose)
  // A bright glint on the upper-left arc, so the ring reads as the slime's own glass.
  ctx.fillStyle = palette.roseLight
  for (let dx = -Math.round(rx * 0.8); dx <= -Math.round(rx * 0.3); dx++) {
    const t = dx / rx
    const y = Math.round(RING_RY * Math.sqrt(Math.max(0, 1 - t * t)))
    ctx.fillRect(cx + dx, cy - y - 1, 1, 1)
  }
}

/** The plate mark's four dark corners on its tile, fixed once: the draw path builds no arrays per frame. */
const MARK_CORNERS: readonly (readonly [number, number])[] = [[1, 1], [TILE - 2, 1], [1, TILE - 2], [TILE - 2, TILE - 2]]

/**
 * The slime's mark on the plate: the rose blob on the gear, inside a bright rose-light frame on the
 * tile — the strongest mark in the room, so the gear reads from across it as the place the slime
 * lands on its second leap.
 */
function drawSlimeMark(ctx: CanvasRenderingContext2D, p: SlimeMarkPicture, palette: Palette): void {
  const x0 = p.col * TILE
  const y0 = p.row * TILE
  // The frame just inside the tile: dark corners, a bright rose-light line between them.
  ctx.fillStyle = palette.outline
  for (let i = 0; i < MARK_CORNERS.length; i++) {
    const c = MARK_CORNERS[i]!
    ctx.fillRect(x0 + c[0], y0 + c[1], 1, 1)
  }
  ctx.fillStyle = palette.roseLight
  ctx.fillRect(x0 + 2, y0 + 1, TILE - 4, 1)
  ctx.fillRect(x0 + 2, y0 + TILE - 2, TILE - 4, 1)
  ctx.fillRect(x0 + 1, y0 + 2, 1, TILE - 4)
  ctx.fillRect(x0 + TILE - 2, y0 + 2, 1, TILE - 4)
  const left = x0 + Math.floor((TILE - SLIME_MARK[0]!.length) / 2)
  const top = y0 + Math.floor((TILE - SLIME_MARK.length) / 2)
  for (let row = 0; row < SLIME_MARK.length; row++) {
    const line = SLIME_MARK[row]!
    for (let col = 0; col < line.length; col++) {
      const ch = line[col]!
      if (ch === '.') continue
      ctx.fillStyle = palette[SLIME_MARK_KEYS[ch]!]
      ctx.fillRect(left + col, top + row, 1, 1)
    }
  }
}

/** The Echo's plank outline: 32 x 4 px, dashed in the Echo's pale blue over a dark edge. */
function drawPlankOutline(ctx: CanvasRenderingContext2D, p: PlankOutlinePicture, palette: Palette): void {
  const cx = p.col * TILE + TILE / 2
  const left = Math.round(cx) - 16
  const top = p.row * TILE - 4
  // The night look's snow is white: the pale dashes alone would vanish, so the dark ink is the dash
  // and the pale ink its edge (the plain look keeps the dark edge under pale dashes).
  const night = isThirteenthPalette(palette)
  const edgeInk = night ? palette.echo : palette.echoEdge
  const dashInk = night ? palette.echoEdge : palette.echo
  ctx.globalAlpha = 0.65
  // A dark edge under the dashes so the outline holds on stone and on the sky.
  ctx.fillStyle = edgeInk
  for (let x = 0; x < 32; x += 4) {
    ctx.fillRect(left + x, top - 1, 2, 1)
    ctx.fillRect(left + x, top + 4, 2, 1)
  }
  ctx.fillRect(left - 1, top, 1, 4)
  ctx.fillRect(left + 32, top, 1, 4)
  ctx.fillStyle = dashInk
  for (let x = 0; x < 32; x += 4) {
    ctx.fillRect(left + x, top, 2, 1)
    ctx.fillRect(left + x, top + 3, 2, 1)
  }
  ctx.fillRect(left, top + 1, 1, 2)
  ctx.fillRect(left + 31, top + 1, 1, 2)
  ctx.globalAlpha = 1
}

/** True when the gate tile's door stands open in the simulation's own door list. */
function gateOpen(doors: readonly Door[], gate: TilePoint): boolean {
  for (const door of doors) {
    if (door.x === gate.col * TILE && door.y + door.h === (gate.row + 1) * TILE && door.open) return true
  }
  return false
}

/**
 * The wire from a gate's foot along the floor to its plate's column, then straight to the plate: the
 * same path and the same dim-shut, bright-open read as the switch door's wire.
 */
function drawPlateWire(ctx: CanvasRenderingContext2D, p: PlateWirePicture, open: boolean, palette: Palette): void {
  const x0 = p.gate.col * TILE + TILE / 2
  const x1 = p.plate.col * TILE + TILE / 2
  const y0 = (p.gate.row + 1) * TILE - WIRE_LIFT_PX
  const y1 = p.plate.row * TILE + TILE / 2
  const left = Math.min(x0, x1)
  const span = Math.abs(x1 - x0)
  const top = Math.min(y0, y1)
  const rise = Math.abs(y1 - y0)
  ctx.globalAlpha = open ? 1 : WIRE_DIM_ALPHA
  ctx.fillStyle = palette.outline
  ctx.fillRect(left - 2, y0 - 2, span + 4, 4)
  ctx.fillRect(x1 - 2, top - 2, 4, rise + 4)
  ctx.fillStyle = open ? palette.white : palette.brass
  ctx.fillRect(left - 1, y0 - 1, span + 2, 2)
  ctx.fillRect(x1 - 1, top - 1, 2, rise + 2)
  ctx.globalAlpha = 1
}

/** The part of the world the camera shows, in world pixels: the cull box. */
export interface PictureView {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** True when the box (x, y, w, h) meets the view at all. */
function inView(view: PictureView, x: number, y: number, w: number, h: number): boolean {
  return x + w > view.x && x < view.x + view.w && y + h > view.y && y < view.y + view.h
}

/** The picture's world bounds: the box it can paint in (a little wider than its marks). */
function pictureBounds(p: RoomPicture): readonly [x: number, y: number, w: number, h: number] {
  if (p.kind === 'slime-ring') {
    return [p.col * TILE - 2, p.row * TILE - RING_RY - 2, p.cols * TILE + 4, RING_RY * 2 + 4]
  }
  if (p.kind === 'slime-mark') return [p.col * TILE, p.row * TILE, TILE, TILE]
  // The outline is two tiles wide (32 px, drawn from col*TILE - 9 to col*TILE + 25): its bounds are two
  // tiles, not one, so the left half is never culled while on screen.
  if (p.kind === 'plank-outline') return [p.col * TILE - 10, p.row * TILE - 6, TILE * 2 + 4, 8]
  const x0 = p.gate.col * TILE + TILE / 2
  const x1 = p.plate.col * TILE + TILE / 2
  const y0 = (p.gate.row + 1) * TILE - WIRE_LIFT_PX
  const y1 = p.plate.row * TILE + TILE / 2
  return [Math.min(x0, x1) - 2, Math.min(y0, y1) - 2, Math.abs(x1 - x0) + 4, Math.abs(y1 - y0) + 4]
}

/**
 * Draw the pictures that lie behind the play's props: the floor rings and the plate wires. Only the
 * pictures that meet the view are drawn, and a wire's gate is looked up in the door list only then.
 */
export function drawRoomPicturesBehind(
  ctx: CanvasRenderingContext2D,
  pictures: readonly RoomPicture[],
  doors: readonly Door[],
  palette: Palette,
  view: PictureView,
): void {
  for (const p of pictures) {
    const [x, y, w, h] = pictureBounds(p)
    if (!inView(view, x, y, w, h)) continue
    if (p.kind === 'wire') drawPlateWire(ctx, p, gateOpen(doors, p.gate), palette)
    else if (p.kind === 'slime-ring') drawSlimeRing(ctx, p, palette)
    else if (p.kind === 'plank-outline') drawPlankOutline(ctx, p, palette)
  }
}

/** Draw the pictures that lie over the props: the slime's mark on its plate (only what meets the view). */
export function drawRoomPicturesOver(
  ctx: CanvasRenderingContext2D,
  pictures: readonly RoomPicture[],
  palette: Palette,
  view: PictureView,
): void {
  for (const p of pictures) {
    if (p.kind !== 'slime-mark') continue
    const [x, y, w, h] = pictureBounds(p)
    if (!inView(view, x, y, w, h)) continue
    drawSlimeMark(ctx, p, palette)
  }
}
