// The pass board: how a warp takes Pip past the moving wall and the slime out of his way, in three pictures from top
// to bottom. It hangs on the rock over the wall's lane, at a cell the level names (`CathedralArt.passBoards`).
//
// Every picture is the lane seen from the side: the pocket on the left with the mark Pip stands on, the floor, the
// lamp over its right half, and on the right the gap with the slime in it.
//
//   1  under the lamp he taps the Echo key, leaves his ghost there, and walks back before the wall;
//   2  the wall has gone over the ghost: on the mark he holds the key;
//   3  he is back where the ghost was, the slime flies over him to the mark, and the gap is free.
import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { PRISM_PAINT, PRISM_TERRAIN } from './art/palette.ts'
import { leapBoardKeys, type LeapBoardArt } from './leap-board.ts'

export const PASS_BOARD_W = 126
export const PASS_BOARD_H = 74
const PICTURE_W = PASS_BOARD_W - 6
const PICTURE_H = 22
const FLOOR = PICTURE_H - 2
const MARK = 12
const GHOST = 72
const SLIME = 110
const GAP = 100

export interface PassBoardSpec {
  readonly col: number
  readonly row: number
}
interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
export function passBoardBox(spec: PassBoardSpec): Box {
  return { x: Math.round(spec.col * TILE), y: Math.round(spec.row * TILE), w: PASS_BOARD_W, h: PASS_BOARD_H }
}

export function drawPassBoard(ctx: CanvasRenderingContext2D, spec: PassBoardSpec, art: LeapBoardArt, key: string, frame: number | null): void {
  const board = passBoardBox(spec)
  const P = PRISM_PAINT
  const T = PRISM_TERRAIN
  const keys = leapBoardKeys(frame)
  let left = 0
  let top = 0
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(left + x, top + y, w, h)
  }
  const stand = (img: HTMLCanvasElement, cx: number, feet: number): void => {
    ctx.drawImage(img, left + cx - Math.round(img.width / 2), top + feet - img.height)
  }
  const arrow = (colour: string, from: number, to: number, y: number): void => {
    const dir = Math.sign(to - from)
    rect(colour, dir > 0 ? from : to + 4, y - 1, Math.abs(to - from) - 4, 2)
    for (let i = 0; i < 4; i++) rect(colour, dir > 0 ? to - 1 - i : to + i, y - 1 - i, 1, 2 * i + 2)
  }
  const keycap = (x: number, y: number, down: boolean, full: number): void => {
    const w = Math.max(15, textWidth(key) + 6)
    const h = 14
    const sink = down ? 2 : 0
    rect('#4A5878', x, y + sink, w, h - sink)
    rect('#FFFFFF', x + 1, y + 1 + sink, w - 2, h - 5)
    if (full > 0) rect(P.cyanLit, x + 1, y + 1 + sink, Math.round((w - 2) * full), h - 5)
    if (!down) rect(P.violet, x + 1, y + h - 3, w - 2, 2)
    let gx = x + Math.floor((w - textWidth(key)) / 2)
    for (const ch of key) {
      ctx.drawImage(art.glyph(ch), left + gx, top + y + sink + 2)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
  /** The moving wall, cut crystal between two irons, and the way it goes. */
  const wall = (x: number, way: -1 | 1): void => {
    rect(T.crack, x, 0, 9, FLOOR)
    rect(T.slab, x + 1, 0, 7, FLOOR)
    rect(T.slabLit, x + 1, 3, 3, FLOOR - 6)
    rect(P.chainLit, x + 1, 0, 7, 3)
    rect(P.chainLit, x + 1, FLOOR - 3, 7, 3)
    // The way it goes, cut into it.
    for (let i = 0; i < 4; i++) for (const up of [-1, 1]) rect(T.lip, x + 4 + way * (2 - i), 9 + up * i, 2, 1)
  }

  left = board.x
  top = board.y
  rect(P.chainShade, 0, 0, board.w, board.h)
  rect(P.chainLit, 0, 0, board.w, 1)
  for (const [x, y] of [[0, 0], [board.w - 3, 0], [0, board.h - 3], [board.w - 3, board.h - 3]] as const) rect(P.chainLit, x, y, 3, 3)
  for (let picture = 0; picture < 3; picture++) {
    left = board.x + 3
    top = board.y + 3 + picture * (PICTURE_H + 1)
    rect(P.stem, 0, 0, PICTURE_W, PICTURE_H)
    // The light under the lamp, the rock on the left, the floor, and the rock over the gap.
    rect(P.gill, GHOST - 13, 0, 27, FLOOR)
    rect(T.basaltLit, 0, 0, 3, PICTURE_H)
    rect(T.basaltLit, 0, FLOOR, PICTURE_W, 2)
    rect(P.amber, GHOST - 13, FLOOR, 27, 2)
    rect(T.basaltLit, GAP, 0, PICTURE_W - GAP, 3)
    if (picture > 0) rect(P.roseDeep, MARK - 9, FLOOR - 1, 18, 2)
    if (picture < 2) {
      stand(art.slime, SLIME, FLOOR)
      stand(art.platform, GHOST, FLOOR)
      stand(art.ghost, GHOST, FLOOR - 3)
    }
  }

  top = board.y + 3
  wall(90, -1)
  keycap(38, 2, keys.tapped, 0)
  stand(art.walk, 27, FLOOR)
  arrow(P.roseDeep, 17, 5, FLOOR - 7)

  top += PICTURE_H + 1
  stand(art.stand, MARK, FLOOR)
  keycap(24, 6, keys.held, keys.full)
  wall(45, -1)
  arrow(P.cyanDeep, 20, 62, 3)

  top += PICTURE_H + 1
  // Where he stood only his outline is left; the slime comes down on it.
  ctx.globalAlpha = 0.35
  stand(art.stand, MARK, FLOOR)
  ctx.globalAlpha = 1
  rect(P.roseDeep, MARK - 1, 1, GAP + 8 - MARK, 2)
  rect(P.roseDeep, GAP + 7, 1, 2, 6)
  rect(P.roseDeep, MARK - 1, 1, 2, 4)
  for (let i = 0; i < 4; i++) rect(P.roseDeep, MARK - 3 + i, 5 + i, 7 - 2 * i, 1)
  stand(art.leap, 40, 18)
  stand(art.stand, GHOST, FLOOR)
  arrow(P.roseDeep, 86, 117, FLOOR - 6)
}
