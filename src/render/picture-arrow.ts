// One clear picture arrow for the plain look's floor pictures: a thick shaft and a wide head, drawn on
// the 1 px grid (not a thin diagonal line that reads like a blade). Two shapes, the same drawing:
//   right     — the moving ghost's travel direction on 5-4 step 2's jump strip (16 x 12: a 4-px shaft,
//               a head 12 px wide at its base and 9 px long);
//   up-right  — the pendulum's throw on 5-3's throw strips (16 x 16: a 4-px diagonal shaft, a head
//               12 px wide at its base and 11 px long, the tip at the top-right corner).
// Bright while the picture applies (the head in white, the shaft in the Echo's rim colour) or dim
// (steelLight), always with a dark shadow one pixel down-right so it reads on the pale sky.

import type { Palette } from './art/palette.ts'

export type PictureArrowDir = 'right' | 'left' | 'up-right'

/** One cell of an arrow: its offset in the arrow's box and whether it is part of the head. */
export type PictureArrowCell = readonly [x: number, y: number, head: boolean]

export interface PictureArrow {
  readonly w: number
  readonly h: number
  readonly cells: readonly PictureArrowCell[]
}

/** `H` is the wide head, `S` the shaft, `.` nothing. */
const RIGHT: readonly string[] = [
  '.......H........',
  '.......HH.......',
  '.......HHH......',
  '.......HHHH.....',
  'SSSSSSSHHHHH....',
  'SSSSSSSHHHHHHHHH',
  'SSSSSSSHHHHHHHHH',
  'SSSSSSSHHHHH....',
  '.......HHHH.....',
  '.......HHH......',
  '.......HH.......',
  '.......H........',
]

const UP_RIGHT: readonly string[] = [
  '...............H',
  '............HHH.',
  '.........HHHHHH.',
  '......HHHHHHHHH.',
  '...HHHHHHHHHHH..',
  '....HHHHHHHHHH..',
  '.....HHHHHHHHH..',
  '.....SHHHHHHH...',
  '....SSSHHHHHH...',
  '...SSSSSHHHHH...',
  '..SSSSSSSHHH....',
  '.SSSSSSS..HH....',
  'SSSSSSS....H....',
  'SSSSSS..........',
  'SSSSS...........',
  'SSSS............',
]

function toCells(mask: readonly string[], mirror: boolean): PictureArrowCell[] {
  const cells: PictureArrowCell[] = []
  const w = mask[0]!.length
  for (let y = 0; y < mask.length; y++) {
    const line = mask[y]!
    for (let x = 0; x < w; x++) {
      const ch = line[x]!
      if (ch === '.') continue
      cells.push([mirror ? w - 1 - x : x, y, ch === 'H'])
    }
  }
  return cells
}

const ARROWS: Readonly<Record<PictureArrowDir, PictureArrow>> = {
  right: { w: RIGHT[0]!.length, h: RIGHT.length, cells: toCells(RIGHT, false) },
  left: { w: RIGHT[0]!.length, h: RIGHT.length, cells: toCells(RIGHT, true) },
  'up-right': { w: UP_RIGHT[0]!.length, h: UP_RIGHT.length, cells: toCells(UP_RIGHT, false) },
}

/** The arrow's box size and cells for one direction. */
export function pictureArrow(dir: PictureArrowDir): PictureArrow {
  return ARROWS[dir]
}

/** Where the arrow is drawn: its top-left corner, from the centre of the picture and the floor row's top. */
export function pictureArrowAt(dir: PictureArrowDir, centreX: number, floorY: number): { readonly ax: number; readonly ay: number } {
  const shape = pictureArrow(dir)
  return { ax: centreX - Math.floor(shape.w / 2), ay: floorY - shape.h - 5 }
}

/**
 * Draw one picture arrow centred on `centreX`, its bottom five pixels above `floorY`: all shadows
 * first, then all bright pixels (so no later shadow darkens an earlier one). `lit` paints the head
 * white and the shaft the Echo's rim colour; unlit is steelLight.
 */
export function drawPictureArrow(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  dir: PictureArrowDir,
  centreX: number,
  floorY: number,
  lit: boolean,
  ring = false,
): void {
  const shape = pictureArrow(dir)
  const { ax, ay } = pictureArrowAt(dir, centreX, floorY)
  ctx.fillStyle = palette.outline
  if (ring) {
    // A dark edge all round the arrow, for a picture on a bright ground (the crown's launch mark over the sun).
    const cells = new Set(shape.cells.map(([x, y]) => `${x},${y}`))
    for (const [x, y] of shape.cells) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx !== 0 || dy !== 0) && !cells.has(`${x + dx},${y + dy}`)) ctx.fillRect(ax + x + dx, ay + y + dy, 1, 1)
        }
      }
    }
  } else {
    for (const [x, y] of shape.cells) ctx.fillRect(ax + x + 1, ay + y + 1, 1, 1)
  }
  for (const [x, y, head] of shape.cells) {
    ctx.fillStyle = lit ? (head ? palette.white : palette.echoRim) : palette.steelLight
    ctx.fillRect(ax + x, ay + y, 1, 1)
  }
}
