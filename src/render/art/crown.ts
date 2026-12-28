// Crown of Hours' play layer as one grid of palette indices: dark blue lacquer inlaid with gold, under an ivory ledge,
// and the rooms of the palace behind it.
//
// The sky is light, so the solids are the darkest thing in the picture. Every surface Pip can stand on carries one bright
// line, `lip`, that nothing else is drawn in. Where a floor ends a gold bracket stands under its corner, and over a pit
// the gold runs out into a point that shows the way down.

import type { ArtKit, CrownDecor, CrownHall, CrownKit, TileRegion } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isRigging, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { airDistance } from './meadow.ts'
import { CROWN_DECOR, CROWN_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof CROWN_TERRAIN
type DecorInk = keyof typeof CROWN_DECOR
type SolidInk = 'outline' | TerrainInk
type CrownInk = SolidInk | `d-${DecorInk}`
type Pen = KitPen<CrownInk>

const TERRAIN_INKS = Object.keys(CROWN_TERRAIN) as TerrainInk[]
const DECOR_INKS = Object.keys(CROWN_DECOR) as DecorInk[]
const INKS: readonly CrownInk[] = ['outline', ...TERRAIN_INKS, ...DECOR_INKS.map((ink): CrownInk => `d-${ink}`)]
const INDEX = new Map<CrownInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = TERRAIN_INKS.length + 2

/** True for a kit of this look, so a painter can narrow a level's kit. */
export function isCrown(kit: ArtKit | undefined): kit is CrownKit {
  return kit?.name === 'crown-of-hours'
}

/** True when a grid value is a decoration colour, never a terrain one. */
export function isCrownDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value in the level's palette. Entry 0 is unused. */
export function crownColours(palette: Palette): readonly string[] {
  return ['#000000', palette.outline, ...Object.values(CROWN_TERRAIN), ...Object.values(CROWN_DECOR)]
}

// ---------------------------------------------------------------------------------------------------
// Solids
// ---------------------------------------------------------------------------------------------------

/** The ledge on a floor: an ivory board, a dark line, a gold rail. */
const LEDGE: readonly SolidInk[] = ['outline', 'lip', 'lip', 'lipShade', 'outline', 'goldLit', 'gold', 'goldDeep']
const LACQUER: readonly TerrainInk[] = ['body', 'bodyDark', 'bodyDeep', 'bodyNight']

/** Lacquered blocks in a running bond, the same for the whole level; the further from the air, the darker. */
function lacquer(x: number, y: number, depthAt: (x: number, y: number) => number): SolidInk {
  const row = Math.floor((y - LEDGE.length) / TILE)
  const v = y - LEDGE.length - row * TILE
  const sx = x + (row & 1) * 24
  const col = Math.floor(sx / 48)
  const u = sx - col * 48
  const id = hash(col, row)
  // Dark by the block, not by the pixel, so the light ends along the joints: a block is as deep as its middle.
  const depth = depthAt(col * 48 - (row & 1) * 24 + 24, y - v + 8) || depthAt(x, y)
  const n = depth > 46 + 14 * id ? 3 : depth > 28 + 12 * id ? 2 : depth > 14 + 12 * id ? 1 : 0
  if (u === 0 || v === 0) return n === 3 ? 'outline' : LACQUER[n + 1]
  if (v === 1) return n === 0 ? 'shine' : LACQUER[n - 1]
  if (n < 2 && id > 0.55 && u + v * 1.4 > 34 && u + v * 1.4 < 38) return n === 0 ? 'shine' : 'body'
  return LACQUER[n]
}

/** The gold trim along an open side or underside, from the edge in, `wide` px of it: null where the lacquer begins. */
function trim(edge: number, lit: boolean, wide = 3): SolidInk | null {
  if (edge === 0) return 'outline'
  if (edge > wide) return null
  return edge === wide ? 'goldDeep' : edge === 1 ? (lit ? 'goldLit' : 'gold') : lit ? 'gold' : 'goldDark'
}

/** True where a column has no ground from this row down: whoever falls there is lost. */
export function bottomless(map: TileMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols) return false
  for (let r = Math.max(0, row); r < map.rows; r++) if (isSolid(tileAt(map, col, r))) return false
  return true
}

/** A pit in px: from the lower of its two edges down to the foot of the map. */
export interface Pit {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Every pit of a level that lies between two edges, and how far down each goes. */
export function pitsOf(map: TileMap): readonly Pit[] {
  /** The top row of the ground that stands on the map's foot in a column. */
  const edge = (col: number): number => {
    let row = map.rows
    while (row > 0 && isSolid(tileAt(map, col, row - 1))) row--
    return row
  }
  const out: Pit[] = []
  for (let col = 1; col < map.cols; col++) {
    if (!bottomless(map, col, map.rows - 1) || bottomless(map, col - 1, map.rows - 1)) continue
    let to = col
    while (to + 1 < map.cols && bottomless(map, to + 1, map.rows - 1)) to++
    const y = Math.max(edge(col - 1), to + 1 < map.cols ? edge(to + 1) : 0)
    out.push({ x: col * TILE, y: y * TILE, w: (to - col + 1) * TILE, h: (map.rows - y) * TILE })
    col = to
  }
  return out
}

/** The gold on a pit's wall narrows by a pixel at each of these depths in px, until it ends in a point. */
const POINT = [26, 40, 54] as const

/** One solid cell. Past the map's edge counts as solid, so the ground runs off the view instead of ending. */
function drawSolidCell(pen: Pen, map: TileMap, col: number, row: number, air: Float32Array): void {
  const open = (c: number, r: number): boolean => c >= 0 && c < map.cols && r >= 0 && r < map.rows && !isSolid(tileAt(map, c, r))
  const [up, down, left, right] = [open(col, row - 1), open(col, row + 1), open(col - 1, row), open(col + 1, row)]
  const [pitL, pitR] = [left && bottomless(map, col - 1, row), right && bottomless(map, col + 1, row)]
  let above = 0
  if (pitL || pitR) while (row - above - 1 >= 0 && !open(col, row - above - 1)) above++
  const wide = map.cols * TILE
  const depthAt = (x: number, y: number): number => air[Math.min(map.rows * TILE - 1, y) * wide + Math.max(0, Math.min(wide - 1, x))]
  for (let ly = 0; ly < TILE; ly++) {
    const fall = above * TILE + ly
    const gold = POINT.reduce((n, at) => (fall >= at ? n - 1 : n), 3)
    for (let lx = 0; lx < TILE; lx++) {
      const [x, y] = [col * TILE + lx, row * TILE + ly]
      const [l, r] = [left ? lx : TILE, right ? TILE - 1 - lx : TILE]
      const side = Math.min(l, r)
      const under = down ? TILE - 1 - ly : TILE
      const corner = Math.hypot(9 - side, ly - LEDGE.length)
      if (up && ly < LEDGE.length) pen.dot(x, y, side === 0 ? 'outline' : LEDGE[ly])
      // A quarter round of gold under the end of a floor: here it stops.
      else if (up && side > 0 && side < 9 && corner < 8.6) pen.dot(x, y, corner > 7.4 ? 'goldDeep' : side + ly < 13 ? 'goldLit' : 'gold')
      else {
        const onSide = side <= under
        const point = onSide && (l <= r ? pitL : pitR)
        pen.dot(x, y, trim(Math.min(side, under), onSide && l <= r, point ? gold : 3) ?? lacquer(x, y, depthAt))
      }
    }
  }
}

/** A wall one tile wide is a pillar: gold lozenges run down its middle. */
function drawLozenges(pen: Pen, map: TileMap): void {
  const solid = (c: number, r: number): boolean => isSolid(tileAt(map, c, r))
  for (let col = 1; col < map.cols - 1; col++) {
    for (let row = 1; row < map.rows; row++) {
      if (row % 3 !== 0 || ![-1, 0].every((k) => solid(col, row + k) && !solid(col - 1, row + k) && !solid(col + 1, row + k))) continue
      const y = row * TILE + 2
      for (let v = -7; v <= 7; v++) for (let u = -3; u <= 2; u++) if (Math.abs(u + 0.5) * 2.6 + Math.abs(v) < 7.4) pen.dot(col * TILE + 8 + u, y + v, u + v < -1 ? 'goldLit' : 'gold')
    }
  }
}

/** A gold picture in the ground: half a dial with its hand, or a star. */
const DIAL_R = 27
function drawInlay(pen: Pen, cx: number, top: number, star: boolean): void {
  if (star) {
    for (let v = -9; v <= 9; v++) for (let u = -9; u <= 9; u++) if (Math.abs(u) * Math.abs(v) < 5 && Math.abs(u) + Math.abs(v) < 9.5) pen.dot(cx + u, top + 26 + v, Math.abs(u) + Math.abs(v) < 3 ? 'goldLit' : 'gold')
    return
  }
  const cy = top + 44
  for (let v = -DIAL_R; v <= 0; v++) {
    for (let u = -DIAL_R; u <= DIAL_R; u++) {
      const d = Math.hypot(u, v)
      const a = (Math.atan2(u, -v) / Math.PI) * 6
      if (Math.abs(d - DIAL_R) < 0.6 || Math.abs(d - 20) < 0.5) pen.dot(cx + u, cy + v, 'gold')
      else if (d > 21.4 && d < 25.6 && Math.abs(a - Math.round(a)) * d < 2.2) pen.dot(cx + u, cy + v, 'goldLit')
    }
  }
  // Its hand stands where the one in the sky does.
  for (let t = 0; t < 17; t += 0.5) for (const w of t > 9 && t < 14 ? [-1, 0, 1] : [0]) pen.dot(cx - t * 0.5 + w, cy - t * 0.86, 'goldLit')
  pen.rect(cx - 2, cy - 2, 5, 3, 'gold')
}

/** Every stretch of level floor that is three rows deep throughout. */
function floors(map: TileMap): readonly { readonly from: number; readonly to: number; readonly row: number }[] {
  const deep = (c: number, r: number): boolean => !isSolid(tileAt(map, c, r - 1)) && [0, 1, 2].every((k) => r + k < map.rows && tileAt(map, c, r + k) === '#')
  const out: { from: number; to: number; row: number }[] = []
  for (let row = 1; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (!deep(col, row)) continue
      let to = col
      while (to + 1 < map.cols && deep(to + 1, row)) to++
      out.push({ from: col, to, row })
      col = to
    }
  }
  return out
}

/** Gold pictures in the ground, one to so many tiles, spread evenly over each floor that has room for them. */
const INLAY_EVERY = 7
function drawInlays(pen: Pen, map: TileMap): void {
  for (const { from, to, row } of floors(map)) {
    const wide = to - from + 1
    const n = Math.floor(wide / INLAY_EVERY)
    for (let i = 0; i < n; i++) drawInlay(pen, Math.round((from + ((i + 0.5) * wide) / n) * TILE), row * TILE, i % 2 === 1)
  }
}

/** An ivory board one can jump up through, on a gold bracket at each end. */
export const BOARD_H = 7
/** The height under a board that its brackets fill: they carry no bright line and cannot be stood on. */
export const BRACKET_H = 7
const BOARD: readonly SolidInk[] = ['outline', 'lip', 'lip', 'lipShade', 'goldLit', 'goldDark', 'outline']
function drawBoard(pen: Pen, map: TileMap, col: number, row: number): void {
  const [x, y] = [col * TILE, row * TILE]
  BOARD.forEach((ink, j) => pen.rect(x, y + j, TILE, 1, ink))
  const bracket = (at: number, dir: 1 | -1): void => {
    for (let j = 0; j < BRACKET_H; j++) {
      const reach = Math.round(8 - (j * j) / 7)
      for (let i = 0; i <= reach; i++) pen.dot(at + dir * i, y + BOARD_H + j, i === reach || j === BRACKET_H - 1 || i === 0 ? 'outline' : i < 3 ? 'goldLit' : 'gold')
    }
  }
  if (!isOneWay(tileAt(map, col - 1, row))) {
    pen.rect(x, y, 1, BOARD_H, 'outline')
    bracket(x + 3, 1)
  }
  if (!isOneWay(tileAt(map, col + 1, row))) {
    pen.rect(x + TILE - 1, y, 1, BOARD_H, 'outline')
    bracket(x + TILE - 4, -1)
  }
}

/** A fence of gilded bars: round bars on dark edges, held by a rail at every third tile and at both ends. */
function drawFence(pen: Pen, map: TileMap, f: TileRegion): void {
  const [x0, y0, x1, y1] = [f.fromCol * TILE, f.fromRow * TILE, (f.toCol + 1) * TILE, (f.toRow + 1) * TILE]
  const top = f.fromRow > 0 && !isSolid(tileAt(map, f.fromCol, f.fromRow - 1))
  const RAIL: readonly SolidInk[] = ['outline', 'goldLit', 'gold', 'gold', 'goldDark', 'outline']
  const BAR: readonly (SolidInk | null)[] = [null, 'outline', 'goldLit', 'gold', 'goldDark', 'outline', null, null]
  for (let y = y0; y < y1; y++) {
    const v = y - y0
    const rail = y1 - y <= RAIL.length ? RAIL.length - (y1 - y) : v > TILE && y1 - y > 2 * TILE && v % (3 * TILE) < RAIL.length ? v % (3 * TILE) : -1
    for (let x = x0; x < x1; x++) {
      const ink = top && v < LEDGE.length ? LEDGE[v] : rail >= 0 ? RAIL[rail] : BAR[(x - x0) % BAR.length]
      if (ink !== null) pen.dot(x, y, ink)
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Halls and what hangs in them
// ---------------------------------------------------------------------------------------------------

const LIGHTER: Partial<Record<DecorInk, DecorInk>> = { wall: 'wallLit', wallSeam: 'wall', panel: 'panelLit', panelSeam: 'panel', post: 'postLit', postShade: 'post' }

/** The height in px of the panelling along a hall's foot. */
const PANEL_H = 30
/** The back wall: large blocks of rose stone, close in tone, over a panelled foot. `foot` is the px over the floor below. */
function stone(x: number, y: number, foot: number): DecorInk {
  if (foot < PANEL_H) {
    const v = PANEL_H - 1 - foot
    if (v === 0) return 'frame'
    if (v === 1) return 'frameShade'
    const u = ((x % 28) + 28) % 28
    if (u < 4 || u > 24 || v < 6 || v > PANEL_H - 5) return v > PANEL_H - 3 ? 'panelSeam' : 'panel'
    return u === 4 || v === 6 ? 'panelSeam' : u === 24 || v === PANEL_H - 5 ? 'panelLit' : 'panel'
  }
  const row = Math.floor(y / TILE)
  const sx = x + (row & 1) * 16
  if (sx % 32 === 0 || y % TILE === 0) return 'wallSeam'
  return hash(Math.floor(sx / 32) + 5, row * 3) > 0.86 && y % TILE > 1 ? 'wallLit' : 'wall'
}

const POST: readonly DecorInk[] = ['postShade', 'postLit', 'postLit', 'post', 'postLit', 'post', 'postLit', 'post', 'postLit', 'post', 'post', 'postShade', 'postShade']

/** The cornice along a hall's open top edge: a gilt line over the pillar's own stone, then its shadow. */
const CORNICE: readonly DecorInk[] = ['giltLit', 'gilt', 'postLit', 'post', 'postShade', 'wallSeam']

/** How many px a pixel lies outside a window, 0 in its opening. An arch rounds its top. */
function outside(w: number, h: number, arch: boolean, u: number, v: number): number {
  const r = w / 2
  if (arch && v < r) return Math.max(0, Math.hypot(u + 0.5 - r, v + 0.5 - r) - r)
  return Math.hypot(Math.max(-u, u - w + 1, 0), Math.max(-v, v - h + 1, 0))
}

interface Opening { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly arch: boolean; readonly open: boolean }

function drawHall(pen: Pen, map: TileMap, hall: CrownHall): void {
  const [x0, y0, x1, y1] = [hall.fromCol * TILE, hall.fromRow * TILE, (hall.toCol + 1) * TILE, (hall.toRow + 1) * TILE]
  const inOpen = (x: number, y: number): boolean => x >= x0 && x < x1 && y >= y0 && y < y1 && !isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)))
  const pits = pitsOf(map)
  /** The px row of the first floor at or under a cell, for the panelling; over a pit it is the row of the pit's edge. */
  const floorUnder = (col: number, row: number): number => {
    for (let r = row; r <= Math.min(map.rows - 1, hall.toRow + 1); r++) if (isSolid(tileAt(map, col, r))) return r * TILE
    return pits.find((p) => col * TILE >= p.x && col * TILE < p.x + p.w)?.y ?? 1e6
  }
  const windows: readonly Opening[] = (hall.windows ?? []).map((w) => ({ x: Math.round(w.col * TILE), y: Math.round(w.row * TILE), w: Math.round(w.tiles * TILE), h: Math.round(w.height * TILE), arch: w.arch === true, open: w.open === true }))
  /** True where the evening sun falls through a window onto the wall: a slanting patch to its lower right. */
  const sunny = (x: number, y: number): boolean => windows.some((w) => {
    const fall = y - (w.y + w.h) - 8
    const u = x - w.x - 10 - fall * 0.5
    return fall > 0 && u > 0 && u < w.w && Math.abs(u - w.w / 2) > 1.5
  })
  const posts = (hall.posts ?? []).map((col) => Math.round(col * TILE) - (POST.length >> 1))
  for (let row = hall.fromRow; row <= hall.toRow; row++) {
    for (let col = hall.fromCol; col <= hall.toCol; col++) {
      if (isSolid(tileAt(map, col, row))) continue
      const floor = floorUnder(col, row)
      // A hole in a hall's floor opens on the dusk under the palace.
      if (row * TILE >= floor) continue
      for (let y = row * TILE; y < (row + 1) * TILE; y++) {
        for (let x = col * TILE; x < (col + 1) * TILE; x++) {
          const foot = floor - 1 - y
          let ink = stone(x, y, foot)
          if (hall.cornice === true && row === hall.fromRow && y - y0 < CORNICE.length && (hall.fromRow === 0 || !isSolid(tileAt(map, col, hall.fromRow - 1)))) {
            ink = CORNICE[y - y0]!
          }
          const post = posts.find((p) => x >= p - 2 && x < p + POST.length + 2)
          if (post !== undefined) {
            const u = x - post
            if (y - y0 < 9 || foot < 7) ink = foot === 6 || y === y0 ? 'giltLit' : foot === 5 || y - y0 === 8 ? 'giltShade' : u < 4 ? 'postLit' : u > 11 ? 'postShade' : 'post'
            else if (u >= 0 && u < POST.length) ink = POST[u]
          }
          pen.dot(x, y, `d-${sunny(x, y) ? (LIGHTER[ink] ?? ink) : ink}`)
        }
      }
    }
  }
  for (const w of windows) drawWindow(pen, inOpen, w)
}

/** The glazing bars of a window. An arch has its bars fan out from its middle. */
function onBar({ w, arch, open }: Opening, u: number, v: number): boolean {
  if (open) return false
  const r = w / 2
  if (arch && v < r) {
    const d = Math.hypot(u + 0.5 - r, r - v)
    const a = (Math.atan2(r - v, u + 0.5 - r) / Math.PI) * 6
    return Math.abs(d - r * 0.4) < 0.8 || (d > r * 0.4 && Math.abs(a - Math.round(a)) * d * 0.52 < 0.6)
  }
  const bays = Math.max(2, Math.round(w / 22))
  const k = Math.round((u / w) * bays)
  const down = v - (arch ? r : 0)
  return (k > 0 && k < bays && Math.abs(u - (k * w) / bays) < 1) || (arch && down < 1.5) || Math.floor(down) % 30 === 29
}

function drawWindow(pen: Pen, inOpen: (x: number, y: number) => boolean, win: Opening): void {
  const { x, y, w, h, arch } = win
  for (let v = -7; v < h + 6; v++) {
    for (let u = -9; u < w + 9; u++) {
      const [px, py] = [x + u, y + v]
      if (!inOpen(px, py)) continue
      const off = outside(w, h, arch, u, v)
      // The sill, the opening with its bars, and the ivory frame.
      if (v >= h) pen.dot(px, py, v === h ? 'd-ivory' : v < h + 3 ? 'd-frame' : v === h + 5 ? 'd-panelSeam' : 'd-frameShade')
      else if (off === 0 && !onBar(win, u, v)) pen.wipe(px, py)
      else if (off < 1.1) pen.dot(px, py, 'd-mullion')
      else if (off < 5) pen.dot(px, py, u + v < w * 0.6 ? 'd-frame' : 'd-wallLit')
      else if (off < 6) pen.dot(px, py, 'd-frameShade')
    }
  }
}

function drawClock(pen: Pen, cx: number, cy: number, r: number): void {
  for (let v = -r; v <= r; v++) {
    for (let u = -r; u <= r; u++) {
      const q = Math.hypot(u, v)
      if (q > r + 0.3) continue
      const a = (Math.atan2(v, u) / Math.PI) * 6
      const mark = q > r * 0.62 && q < r * 0.8 && Math.abs(a - Math.round(a)) * q < (r > 14 ? 2.2 : 1.4)
      pen.dot(cx + u, cy + v, q > r - 1.2 ? 'd-giltShade' : q > r - 3.4 ? (u + v < 0 ? 'd-giltLit' : 'd-gilt') : q > r - 4.4 ? 'd-giltShade' : mark ? 'd-ink' : 'd-ivory')
    }
  }
  for (const [turn, long, wide] of [[-Math.PI / 6, 0.6, 1], [-0.04, 0.4, 2]] as const) {
    for (let t = 0; t < r * long; t += 0.5) pen.rect(cx + Math.round(Math.sin(turn) * t), cy - Math.round(Math.cos(turn) * t), wide, 1, 'd-ink')
  }
}

const SMALL_CROWN = ['g..gg..g', 'gg.gg.gg', 'gggggggg', 'gggggggg']
function drawBanner(pen: Pen, x: number, y: number, height: number): void {
  pen.rect(x - 11, y, 22, 1, 'd-giltLit')
  pen.rect(x - 11, y + 1, 22, 1, 'd-gilt')
  for (const u of [-12, 11]) pen.rect(x + u, y - 1, 2, 4, 'd-gilt')
  for (let v = 2; v < height; v++) {
    for (let u = -8; u < 8; u++) {
      const cut = height - 1 - (8 - Math.abs(u + 0.5)) * 0.9
      if (v > cut) continue
      const fold = Math.sin(u * 0.95 + 0.4)
      pen.dot(x + u, y + v, v > cut - 2 || u === -8 || u === 7 ? 'd-gilt' : fold > 0.55 ? 'd-velvetLit' : fold < -0.5 ? 'd-velvetShade' : 'd-velvet')
    }
  }
  SMALL_CROWN.forEach((row, j) => [...row].forEach((ch, i) => ch === 'g' && pen.dot(x - 4 + i, y + 12 + j, j === 3 ? 'd-gilt' : 'd-giltLit')))
}

/** A crown between two lines, engraved: a picture, no letters. */
const ENGRAVED = ['k....k....k', 'kk..kkk..kk', 'k.kkk.kkk.k', 'k..k...k..k', 'kkkkkkkkkkk', '...........', 'kkkkkkkkkkk']
function drawPlaque(pen: Pen, x: number, y: number): void {
  pen.rect(x - 16, y - 9, 32, 18, 'd-giltShade')
  pen.rect(x - 16, y - 9, 31, 17, 'd-giltLit')
  pen.rect(x - 15, y - 8, 30, 16, 'd-gilt')
  pen.rect(x - 13, y - 6, 26, 12, 'd-ivory')
  for (const u of [-11, 7]) for (const v of [-2, 1]) pen.rect(x + u, y + v, 4, 1, 'd-frameShade')
  ENGRAVED.forEach((row, j) => [...row].forEach((ch, i) => ch === 'k' && pen.dot(x - 6 + i, y - 4 + j, 'd-ink')))
}

/** An hourglass on its foot, as high as two tiles: a quiet relief in the clouds' own middle tones, never gilt. */
function drawHourglass(pen: Pen, x: number, floor: number): void {
  for (const v of [floor - 32, floor - 4]) {
    pen.rect(x - 9, v, 18, 1, 'd-post')
    pen.rect(x - 9, v + 1, 18, 2, 'd-postShade')
    pen.rect(x - 9, v + 3, 18, 1, 'd-postShade')
  }
  for (const u of [-8, 6]) {
    pen.rect(x + u, floor - 28, 1, 24, 'd-post')
    pen.rect(x + u + 1, floor - 28, 1, 24, 'd-postShade')
  }
  for (let v = 0; v < 24; v++) {
    const half = Math.max(1, Math.round(5.4 * Math.sqrt(Math.abs(v - 11.5) / 11.5)))
    for (let u = -half; u < half; u++) {
      const sand = v < 11 ? v > 5 : v > 23 - (5 - Math.abs(u + 0.5)) * 1.1
      // The grains that fall have stopped on their way.
      const grain = (u === -1 || u === 0) && v > 11 && v < 19 && (v + u) % 3 === 0
      pen.dot(x + u, floor - 28 + v, sand || grain ? 'd-panelSeam' : u === -half ? 'd-wallSeam' : u === half - 1 ? 'd-panel' : 'd-wall')
    }
  }
}

/**
 * A great crown round the goal: a gilt band whose foot lies on `bottom` (the plank's row) and five points rising to
 * `height`, `tiles` wide, a ball on each tip. No dark edge, as every decoration: the gold alone marks it.
 */
function drawCrownShape(pen: Pen, cx: number, bottom: number, tiles: number, height: number): void {
  const half = Math.round((tiles * TILE) / 2)
  const bandH = 16
  const bandTop = bottom - bandH
  const top = bottom - height
  const pointH = Math.max(1, bandTop - top)
  // The five points: the outer two end on the crown's own edge.
  const tips = [-half + 6, -Math.round(half / 2), 0, Math.round(half / 2), half - 6]
  for (const tip of tips) {
    for (let dy = 0; dy < pointH; dy++) {
      const w = Math.round(14 * (dy / pointH))
      for (let u = -w; u <= w; u++) {
        const x = tip + u
        if (x < -half || x > half) continue
        pen.dot(cx + x, top + dy, u < -w + 2 ? 'd-giltLit' : u > w - 2 ? 'd-giltShade' : 'd-gilt')
      }
    }
    // A ball on each tip.
    for (let v = -3; v <= 1; v++) {
      for (let u = -3; u <= 3; u++) {
        if (Math.hypot(u, v + 1) > 3.2) continue
        pen.dot(cx + tip + u, top + v, u + v < -2 ? 'd-giltLit' : u > 1 ? 'd-giltShade' : 'd-gilt')
      }
    }
  }
  // The band: a lit top edge, gilt studs of ivory, a shaded foot.
  pen.rect(cx - half, bandTop, half * 2, 1, 'd-giltLit')
  pen.rect(cx - half, bandTop + 1, half * 2, 2, 'd-gilt')
  for (let u = -half; u < half; u++) {
    const edge = u === -half || u === half - 1
    for (let v = 3; v < bandH; v++) {
      const stud = v >= 6 && v <= 9 && ((u + half) % 16 === 7 || (u + half) % 16 === 8)
      pen.dot(cx + u, bandTop + v, edge || v >= bandH - 2 ? 'd-giltShade' : stud ? 'd-ivory' : 'd-gilt')
    }
  }
}

function drawDecor(pen: Pen, d: CrownDecor): void {
  const x = Math.round(d.col * TILE)
  if (d.kind === 'clock') drawClock(pen, x, Math.round(d.row * TILE), d.reach)
  else if (d.kind === 'banner') drawBanner(pen, x, Math.round(d.row * TILE), d.height)
  else if (d.kind === 'plaque') drawPlaque(pen, x, Math.round(d.row * TILE))
  else if (d.kind === 'crown') drawCrownShape(pen, x, Math.round(d.row * TILE), d.tiles, d.height)
  else drawHourglass(pen, x, d.floorRow * TILE)
}

/**
 * A rope-net rigging tile in the palace's gold: a diamond mesh between the net's side ropes, lashed to a gilt spar
 * across its top. Drawn from global pixels so the mesh runs on across tiles, the side ropes only on the net's own
 * outer edges. It uses the decor's gold inks (never a solid's) and stays sparse, so Pip reads in front of it.
 */
function drawNet(pen: Pen, map: TileMap, col: number, row: number): void {
  const x0 = col * TILE
  const y0 = row * TILE
  const leftOpen = !isRigging(tileAt(map, col - 1, row))
  const rightOpen = !isRigging(tileAt(map, col + 1, row))
  const topOpen = !isRigging(tileAt(map, col, row - 1))
  for (let v = 0; v < TILE; v++) {
    for (let u = 0; u < TILE; u++) {
      const gx = x0 + u
      const gy = y0 + v
      if (topOpen && v < 2) {
        pen.dot(gx, gy, v === 0 ? 'd-giltLit' : 'd-gilt')
        continue
      }
      if ((leftOpen && u < 2) || (rightOpen && u >= TILE - 2)) {
        const edge = leftOpen && u < 2 ? u : TILE - 1 - u
        pen.dot(gx, gy, edge === 0 ? 'd-gilt' : 'd-giltShade')
        continue
      }
      const a = (gx + gy) % 8
      const b = (gx - gy + 8000) % 8
      if (a === 0 || b === 0) pen.dot(gx, gy, a === 0 && b === 0 ? 'd-giltShade' : 'd-gilt')
    }
  }
}

/** The level's whole static play layer: halls and decoration first, so a solid's own edge is always on top. */
export function crownGrid(map: TileMap, kit: CrownKit, pad: Pad = NO_PAD): KitGrid {
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  const fences = kit.fences ?? []
  const fenced = (col: number, row: number): boolean => fences.some((f) => col >= f.fromCol && col <= f.toCol && row >= f.fromRow && row <= f.toRow)
  // A hall's wall goes on behind a fence.
  const clear: TileMap = fences.length === 0 ? map : { ...map, tiles: map.tiles.map((row, r) => [...row].map((ch, c) => (fenced(c, r) ? '.' : ch)).join('')) }
  for (const hall of kit.halls ?? []) drawHall(pen, clear, hall)
  for (const d of kit.decor ?? []) drawDecor(pen, d)
  const air = airDistance(clear)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      if (fenced(col, row)) continue
      if (ch !== QUESTION && isSolid(ch)) drawSolidCell(pen, clear, col, row, air)
      else if (isOneWay(ch)) drawBoard(pen, map, col, row)
      else if (isRigging(ch)) drawNet(pen, map, col, row)
    }
  }
  drawInlays(pen, clear)
  drawLozenges(pen, clear)
  for (const f of fences) drawFence(pen, map, f)
  return pen.grid
}
