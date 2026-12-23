// Crown of Hours' play layer as one grid of palette indices: dark blue lacquer inlaid with gold, under an ivory ledge.
//
// The sky behind it is light, so the solids are the darkest thing in the picture, and every surface Pip can stand on
// carries one bright line, `lip`, over a line of gold.

import type { ArtKit, CrownKit } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { CROWN_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof CROWN_TERRAIN
type CrownInk = 'outline' | TerrainInk
type Pen = KitPen<CrownInk>

const TERRAIN_INKS = Object.keys(CROWN_TERRAIN) as TerrainInk[]
const INKS: readonly CrownInk[] = ['outline', ...TERRAIN_INKS]
const INDEX = new Map<CrownInk, number>(INKS.map((name, i) => [name, i + 1]))

/** True for a kit of this look, so a painter can narrow a level's kit. */
export function isCrown(kit: ArtKit | undefined): kit is CrownKit {
  return kit?.name === 'crown-of-hours'
}

/** The hex of every grid value in the level's palette. Entry 0 is unused. */
export function crownColours(palette: Palette): readonly string[] {
  const own: Readonly<Record<string, string>> = CROWN_TERRAIN
  return ['#000000', palette.outline, ...INKS.slice(1).map((name) => own[name])]
}

/** The ledge on a floor: an ivory board, a dark line, a gold rail. */
const LEDGE: readonly CrownInk[] = ['outline', 'lip', 'lip', 'lipShade', 'outline', 'goldLit', 'gold', 'goldDeep']
const LACQUER: readonly CrownInk[] = ['body', 'bodyDark', 'bodyDeep', 'bodyNight']

/** Lacquered blocks in a running bond, darker with every row down. */
function lacquer(x: number, y: number, top: number): CrownInk {
  const v0 = top - LEDGE.length
  const row = Math.floor(v0 / 14)
  const sx = x + (row & 1) * 24
  const col = Math.floor(sx / 48)
  const u = sx - col * 48
  const v = v0 - row * 14
  const n = Math.min(3, row + (hash(col, Math.floor(y / 14)) > 0.74 ? 1 : 0))
  if (u === 0 || v === 0) return n === 3 ? 'outline' : LACQUER[n + 1]
  if (v === 1) return n === 0 ? 'shine' : LACQUER[n - 1]
  if (n === 0 && u + v * 1.4 > 30 && u + v * 1.4 < 34) return 'shine'
  return LACQUER[n]
}

/** One solid cell. Past the map's edge counts as solid, so the ground runs off the view instead of ending. */
function drawSolidCell(pen: Pen, map: TileMap, col: number, row: number): void {
  const open = (c: number, r: number): boolean => c >= 0 && c < map.cols && r >= 0 && r < map.rows && !isSolid(tileAt(map, c, r))
  let up = 0
  while (up < 5 && !open(col, row - up - 1)) up++
  const left = open(col - 1, row)
  const right = open(col + 1, row)
  const down = open(col, row + 1)
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const [x, y] = [col * TILE + lx, row * TILE + ly]
      const top = up * TILE + ly
      const side = Math.min(left ? lx : TILE, right ? TILE - 1 - lx : TILE)
      const edge = Math.min(side, down ? TILE - 1 - ly : TILE)
      if (edge === 0) pen.dot(x, y, 'outline')
      else if (top < LEDGE.length) pen.dot(x, y, LEDGE[top])
      else if (edge < 4) pen.dot(x, y, edge === 3 ? 'goldDeep' : left && lx < 4 ? 'goldLit' : 'gold')
      else pen.dot(x, y, lacquer(x, y, top))
    }
  }
}

/** An ivory board one can jump up through. */
export const BOARD_H = 7
const BOARD: readonly CrownInk[] = ['outline', 'lip', 'lip', 'lipShade', 'goldLit', 'goldDark', 'outline']
function drawBoard(pen: Pen, map: TileMap, col: number, row: number): void {
  const [x, y] = [col * TILE, row * TILE]
  BOARD.forEach((ink, j) => pen.rect(x, y + j, TILE, 1, ink))
  if (!isOneWay(tileAt(map, col - 1, row))) pen.rect(x, y, 1, BOARD_H, 'outline')
  if (!isOneWay(tileAt(map, col + 1, row))) pen.rect(x + TILE - 1, y, 1, BOARD_H, 'outline')
}

/** The level's whole static play layer. */
export function crownGrid(map: TileMap, _kit: CrownKit, pad: Pad = NO_PAD): KitGrid {
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      if (ch !== QUESTION && isSolid(ch)) drawSolidCell(pen, map, col, row)
      else if (isOneWay(ch)) drawBoard(pen, map, col, row)
    }
  }
  return pen.grid
}
