// The lift that sinks under the Royal Chaser (`calls: { by: 'chaser' }`), drawn plain: a steel plate on two chains
// from two wheels under the ceiling over it, and between them a board with a weight and an arrow down. The chains
// run out as it sinks. The board hangs high on purpose: from the deck above, the lane's floor is out of the picture.
// Drawing only.
import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { Palette } from './art/palette.ts'

const BOARD_W = 16
const BOARD_H = 20

/** The underside of the first solid tile over (`x`, `y`), or the map's top edge. */
export function ceilingOver(map: TileMap, x: number, y: number): number {
  const col = Math.floor(x / TILE)
  for (let row = Math.floor(y / TILE) - 1; row >= 0; row--) if (isSolid(tileAt(map, col, row))) return (row + 1) * TILE
  return 0
}

/** Draw it: its left edge `x`, its top `deck`, its width `w`, hung from `ceiling`. */
export function drawWeightLift(ctx: CanvasRenderingContext2D, x: number, deck: number, w: number, ceiling: number, palette: Palette): void {
  const rect = (ink: keyof Palette, px: number, py: number, pw: number, ph: number): void => {
    ctx.fillStyle = palette[ink]
    ctx.fillRect(px, py, pw, ph)
  }
  for (const cx of [x + 3, x + w - 3]) {
    // Links seen flat and edge on by turns, counted up from the plate, so they run out with it.
    for (let y = deck - 4, i = 0; y >= ceiling + 6; y -= 4, i++) {
      rect('outline', cx - 2, y, 4, 4)
      rect('steelPale', i % 2 === 0 ? cx - 1 : cx, y, i % 2 === 0 ? 2 : 1, 3)
    }
    rect('outline', cx - 4, ceiling, 8, 7)
    rect('steelMid', cx - 3, ceiling + 1, 6, 5)
    rect('outline', cx - 1, ceiling + 3, 2, 1)
  }
  // The plate: warning stripes on its edge.
  rect('outline', x, deck, w, 8)
  rect('steelPale', x + 1, deck, w - 2, 2)
  for (let i = 0; i < w - 2; i++) rect(Math.floor(i / 4) % 2 === 0 ? 'amber' : 'outline', x + 1 + i, deck + 3, 1, 4)
  // The board: a weight, and under it the way it goes.
  const bx = x + Math.round((w - BOARD_W) / 2)
  const by = ceiling + 1
  rect('outline', bx, by, BOARD_W, BOARD_H)
  rect('cream', bx + 1, by + 1, BOARD_W - 2, BOARD_H - 2)
  rect('outline', bx + 6, by + 2, 4, 1)
  rect('outline', bx + 6, by + 3, 1, 1)
  rect('outline', bx + 9, by + 3, 1, 1)
  for (let i = 0; i < 5; i++) rect('outline', bx + 5 - Math.floor(i / 2), by + 4 + i, 6 + 2 * Math.floor(i / 2), 1)
  rect('refuse', bx + 7, by + 11, 2, 3)
  for (let i = 0; i < 4; i++) rect('refuse', bx + 4 + i, by + 14 + i, 8 - 2 * i, 1)
}
