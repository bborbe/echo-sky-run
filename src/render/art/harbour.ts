// Brasswater Harbour's play layer: the docks, the cargo and the dockside, as one grid of palette indices.
//
// The same contract as the meadow's (`meadow.ts`), kept by the same kind of tests: every solid is drawn
// over its whole box and carries a dark edge; decoration carries none and shares no colour with a solid.
//
// What is under Pip's feet is read by depth below the walking surface, column by column: weathered
// boards, then the navy girder that carries them with its brass rivets, then timber sheet piling down
// to a weeded foot. A dock one tile thick is boards and girder alone, with open water under it.

import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit, CargoCrate, HarbourDecor, HarbourKit } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { ONEWAY, QUESTION, isOneWay, isRigging, isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { hash, Pen as KitPen, type KitGrid } from './kit-grid.ts'
import { CLEAR } from './mask.ts'
import { HARBOUR_PAINT, HARBOUR_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof HARBOUR_TERRAIN
type DecorInk = keyof typeof HARBOUR_PAINT
type HarbourInk = 'outline' | TerrainInk | DecorInk
type Pen = KitPen<HarbourInk>

const TERRAIN_INKS = Object.keys(HARBOUR_TERRAIN) as TerrainInk[]
const INKS: readonly HarbourInk[] = ['outline', ...TERRAIN_INKS, ...(Object.keys(HARBOUR_PAINT) as DecorInk[])]
const INDEX = new Map<HarbourInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = TERRAIN_INKS.length + 2

/** True when a grid value is a decoration colour — never a terrain one. */
export function isHarbourDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value, in the level's palette. Entry 0 is unused. */
export function harbourColours(palette: Palette): readonly string[] {
  const own: Readonly<Record<string, string>> = { ...HARBOUR_TERRAIN, ...HARBOUR_PAINT }
  return ['#000000', palette.outline, ...INKS.slice(1).map((name) => own[name])]
}

/** True for a kit of this look, so a painter can narrow a level's kit. */
export function isHarbour(kit: ArtKit | undefined): kit is HarbourKit {
  return kit?.name === 'brasswater-harbour'
}

// ---------------------------------------------------------------------------------------------------
// Docks and quays
// ---------------------------------------------------------------------------------------------------

/** Boards from the surface down to here, then the girder down to the next line, then sheet piling. */
const BOARDS = 7
const GIRDER = TILE
/** A riveted waler runs through the piling at this depth, once per this many px. */
const WALER = 36
const WALER_H = 6
const SHEET_W = 8
/** An iron strap stands down the piling this often, so a tall quay is never one blank wall. */
const STRAP = 72
const STRAP_W = 8

/** The boards, seen on their ends: uneven widths, a bleached top edge, a nail here and there. */
function board(x: number, depth: number): HarbourInk {
  const plank = Math.floor(x / 10)
  const start = plank * 10 + Math.floor(hash(plank, 5) * 3)
  const id = x < start ? plank - 1 : plank
  if (depth === 0) return 'outline'
  if (x === start) return depth === 1 ? 'boardShade' : 'seam'
  if (depth === 1) return 'boardLit'
  if (depth === BOARDS - 1) return 'seam'
  if (depth === BOARDS - 2) return 'boardShade'
  const tone = hash(id, 17)
  if (depth === 3 && x === start + 4) return 'seam'
  if (tone > 0.72) return 'boardLit'
  return tone < 0.22 && depth > 2 ? 'boardShade' : 'board'
}

/** Navy iron with a lit upper flange and a row of brass rivets. */
function girder(x: number, ly: number, h: number): HarbourInk {
  if (ly === 0) return 'girderLit'
  if (ly === h - 1) return 'girderDark'
  const mid = Math.floor(h / 2) - 1
  const rx = ((x % 8) + 8) % 8
  if ((rx === 3 || rx === 4) && (ly === mid || ly === mid + 1)) return rx === 3 && ly === mid ? 'rivetLit' : 'rivet'
  if ((rx === 4 || rx === 5) && ly === mid + 2) return 'girderDark'
  return 'girder'
}

/** Sheet piling: upright timbers with a lit left edge, butt joints, and weed where the tide reaches. */
function sheeting(x: number, y: number, fromFoot: number): HarbourInk {
  const post = Math.floor(x / SHEET_W)
  const lx = x - post * SHEET_W
  const tide = 3 + Math.floor(hash(post, 23) * 5)
  if (lx === SHEET_W - 1) return 'seam'
  if (fromFoot < tide) return fromFoot === tide - 1 && lx % 3 === 0 ? 'sheetDark' : 'weed'
  if (lx === 0) return 'sheetLit'
  const joint = Math.floor(hash(post, 41) * 40)
  if ((y + joint) % 40 === 0) return 'seam'
  if ((y + joint) % 40 === 1) return 'sheetLit'
  const tone = hash(post, 67)
  if (hash(x, y >> 2) > 0.94) return 'sheetDark'
  return tone > 0.75 ? 'sheetLit' : tone < 0.25 ? 'sheetDark' : 'sheet'
}

/** A riveted iron upright, dark at both edges. */
function strapInk(u: number, y: number): HarbourInk {
  if (u === 0 || u === STRAP_W - 1) return 'girderDark'
  if (u === 1) return 'girderLit'
  const v = y % 8
  return (u === 3 || u === 4) && (v === 2 || v === 3) ? (u === 3 && v === 2 ? 'rivetLit' : 'rivet') : 'girder'
}

function crateAt(cargo: readonly CargoCrate[], col: number, row: number): CargoCrate | undefined {
  return cargo.find((r) => col >= r.fromCol && col <= r.toCol && row >= r.fromRow && row <= r.toRow)
}

/** One solid cell of dock: every pixel by its depth below the surface of its own column. */
function drawDockCell(pen: Pen, map: TileMap, col: number, row: number, cargo: readonly CargoCrate[]): void {
  const dock = (c: number, r: number): boolean => {
    // A wall goes on above the top row without end (`tileAt`); a dock is drawn with its surface there.
    if (r < 0) return false
    // Past the map's sides the dock runs on, instead of ending in a cliff.
    const inside = Math.max(0, Math.min(map.cols - 1, c))
    return isSolid(tileAt(map, inside, r)) && crateAt(cargo, inside, r) === undefined
  }
  const surface = (c: number): number => {
    let top = row
    while (dock(c, top - 1)) top--
    return top
  }
  const top = surface(col)
  let foot = row
  while (dock(col, foot + 1)) foot++
  const up = row === top && (row === 0 || !isSolid(tileAt(map, col, row - 1)))
  const left = !dock(col - 1, row)
  const right = !dock(col + 1, row)
  // Beside a lower dock the wall still ends in an edge, down to its own foot.
  const leftEdge = left || surface(col - 1) > top
  const rightEdge = right || surface(col + 1) > top

  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const x = col * TILE + lx
      const y = row * TILE + ly
      const depth = y - top * TILE
      const fromFoot = (foot + 1) * TILE - 1 - y
      const side = Math.min(left ? lx : TILE, right ? TILE - 1 - lx : TILE)
      if (up && side + ly < 1) {
        pen.wipe(x, y)
        continue
      }
      const edge = (leftEdge && lx === 0) || (rightEdge && lx === TILE - 1)
      if (edge || fromFoot === 0) pen.dot(x, y, 'outline')
      // A brass shoe caps the open end of a dock.
      else if (side <= 3 && depth > 0 && depth < BOARDS) pen.dot(x, y, depth === 1 ? 'rivetLit' : side === 3 ? 'seam' : 'rivet')
      else if (depth < BOARDS) pen.dot(x, y, board(x, depth))
      else if (depth < GIRDER) pen.dot(x, y, girder(x, depth - BOARDS, GIRDER - BOARDS))
      else {
        const waler = (depth - WALER) % 48
        const strap = ((x % STRAP) + STRAP) % STRAP
        if (depth > GIRDER && strap < STRAP_W && !(depth >= WALER && waler < WALER_H)) pen.dot(x, y, strapInk(strap, y))
        else if (depth >= WALER && waler < WALER_H) pen.dot(x, y, girder(x, waler, WALER_H))
        else if (depth === GIRDER || (depth > WALER && waler === WALER_H)) pen.dot(x, y, 'seam')
        else pen.dot(x, y, sheeting(x, y, fromFoot))
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Cargo
// ---------------------------------------------------------------------------------------------------

interface Finish {
  readonly face: TerrainInk
  readonly lit: TerrainInk
  readonly dark: TerrainInk
}
const FINISHES: Readonly<Record<CargoCrate['finish'], Finish>> = {
  timber: { face: 'crate', lit: 'crateLit', dark: 'crateDark' },
  teal: { face: 'teal', lit: 'tealLit', dark: 'tealDark' },
  navy: { face: 'girder', lit: 'girderLit', dark: 'girderDark' },
}

/** One great crate: a framed box of boards with a cross brace, brass at its corners. */
function drawCrate(pen: Pen, r: CargoCrate): void {
  const { face, lit, dark } = FINISHES[r.finish]
  const x0 = r.fromCol * TILE
  const y0 = r.fromRow * TILE
  const w = (r.toCol - r.fromCol + 1) * TILE
  const h = (r.toRow - r.fromRow + 1) * TILE
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, w - 1 - u)
      const end = Math.min(v, h - 1 - v)
      const rim = Math.min(side, end)
      if (side + end === 0) continue
      let ink: HarbourInk
      if (rim === 0) ink = 'outline'
      else if (side <= 5 && end <= 5 && side + end <= 8) ink = side + end === 8 ? 'outline' : side === 3 && end === 3 ? 'seam' : v < h / 2 && end <= 2 ? 'rivetLit' : 'rivet'
      else if (rim <= 4) ink = v === 1 || (u === 1 && end > 4) ? lit : rim === 4 ? dark : r.finish === 'timber' ? lit : face
      else {
        // The brace runs corner to corner over upright boards.
        const across = Math.abs((u - 5) / (w - 11) - (h - 6 - v) / (h - 11)) * (w - 11)
        if (across < 3) ink = across < 1 ? lit : face
        else if (across < 4.2) ink = dark
        else ink = (u - 5) % 6 === 5 ? dark : r.finish === 'timber' ? face : v < 8 ? dark : face
      }
      pen.dot(x0 + u, y0 + v, ink)
    }
  }
}

/** A one-way tile: a slung pallet's boards, dark-edged like everything a player stands on. */
function drawPallet(pen: Pen, map: TileMap, col: number, row: number): void {
  const x = col * TILE
  const y = row * TILE
  pen.rect(x, y, TILE, 6, 'outline')
  pen.rect(x, y + 1, TILE, 1, 'boardLit')
  pen.rect(x, y + 2, TILE, 2, 'board')
  pen.rect(x, y + 4, TILE, 1, 'boardShade')
  pen.rect(x + 7, y + 1, 1, 4, 'seam')
  if (!isOneWay(tileAt(map, col - 1, row))) {
    pen.rect(x, y, 1, 6, 'outline')
    pen.rect(x + 1, y + 1, 3, 4, 'rivet')
    pen.rect(x + 1, y + 1, 3, 1, 'rivetLit')
  }
  if (!isOneWay(tileAt(map, col + 1, row))) {
    pen.rect(x + TILE - 1, y, 1, 6, 'outline')
    pen.rect(x + TILE - 4, y + 1, 3, 4, 'rivet')
    pen.rect(x + TILE - 4, y + 1, 3, 1, 'rivetLit')
  }
}


/**
 * A rope-net rigging tile: a diamond mesh of hemp between the net's side ropes, lashed to an iron
 * spar across its top. Drawn from global pixels so the mesh runs on across tiles, with the side ropes
 * only on the net's own outer edges so a wide net reads as one piece. It uses the dockside rope inks
 * (never a solid's) and stays sparse, so Pip's silhouette reads clearly in front of it.
 */
function drawRigging(pen: Pen, map: TileMap, col: number, row: number): void {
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
        pen.dot(gx, gy, v === 0 ? 'ironLit' : 'iron')
        continue
      }
      if ((leftOpen && u < 2) || (rightOpen && u >= TILE - 2)) {
        const edge = leftOpen && u < 2 ? u : TILE - 1 - u
        pen.dot(gx, gy, edge === 0 ? 'hemp' : 'hempShade')
        continue
      }
      const a = (gx + gy) % 8
      const b = (gx - gy + 8000) % 8
      if (a === 0 || b === 0) pen.dot(gx, gy, a === 0 && b === 0 ? 'hempShade' : 'hemp')
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Dockside decoration
// ---------------------------------------------------------------------------------------------------

/** A coil of hemp seen from a little above: laid turns, and the well in the middle of it. */
const ROPE: readonly string[] = [
  '.....hhhhhhhhh......',
  '...hhhssssssshhh....',
  '..hhsddddddddsshh...',
  '..hhhssdddddsshhh...',
  '..shhhhhhhhhhhhhs...',
  '...sssshhhsssssss...',
  '.hhhhhsshhhhsshhhh..',
  '.hhsshhhhsshhhhssh..',
  '..ssssssssssssssss..',
  'hhhhsshhhhsshhhhss..',
  'hsshhhhsshhhhsshhh.h',
  '.ssssssssssssssssss.',
]
const ROPE_KEYS: Readonly<Record<string, DecorInk>> = { h: 'hemp', s: 'hempShade', d: 'pileShade' }

function drawRope(pen: Pen, x: number, floor: number): void {
  ROPE.forEach((row, v) => {
    ;[...row].forEach((ch, u) => {
      if (ch !== CLEAR) pen.dot(x + u, floor - ROPE.length + v, ROPE_KEYS[ch])
    })
  })
}

/** Two iron horns on a waisted post, brass-capped. */
function drawBollard(pen: Pen, x: number, floor: number): void {
  pen.rect(x + 1, floor - 2, 10, 2, 'iron')
  pen.rect(x + 1, floor - 2, 10, 1, 'ironLit')
  pen.rect(x + 3, floor - 9, 6, 7, 'iron')
  pen.rect(x + 3, floor - 9, 2, 7, 'ironLit')
  pen.rect(x, floor - 12, 12, 4, 'iron')
  pen.rect(x + 1, floor - 12, 6, 2, 'ironLit')
  pen.rect(x + 2, floor - 14, 8, 2, 'gilt')
  pen.rect(x + 2, floor - 14, 5, 1, 'giltLit')
}

function drawLine(x0: number, y0: number, x1: number, y1: number, sag: number, at: (x: number, y: number, i: number) => void): void {
  const n = Math.round(x1 - x0)
  for (let i = 0; i <= n; i++) {
    const u = i / n
    at(x0 + i, Math.round(y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)), i)
  }
}

const FLAG_INKS: readonly (readonly [DecorInk, DecorInk])[] = [
  ['flagNavy', 'flagWhite'],
  ['flagGilt', 'flagCoral'],
  ['flagWhite', 'flagTeal'],
  ['flagTeal', 'flagGilt'],
  ['flagCoral', 'flagWhite'],
]

/** A cargo code flag, hung from the line by its top edge: a square with a cross, a disc, or halves. */
function drawCodeFlag(pen: Pen, x: number, y: number, i: number): void {
  const [ground, mark] = FLAG_INKS[i % FLAG_INKS.length]
  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      const on = i % 3 === 0 ? u > 2 && u < 5 : i % 3 === 1 ? Math.hypot(u - 3.5, v - 3.5) < 2.4 : v > 3
      pen.dot(x + u, y + 1 + v, on ? mark : ground)
    }
  }
}

function drawPole(pen: Pen, x: number, floor: number, h: number): void {
  pen.rect(x, floor - h, 1, h, 'pileLit')
  pen.rect(x + 1, floor - h, 1, h, 'pileShade')
  pen.rect(x - 1, floor - h - 2, 4, 2, 'gilt')
  pen.rect(x - 1, floor - 2, 4, 2, 'iron')
}

function drawFlags(pen: Pen, x: number, floor: number, w: number, h: number): void {
  drawPole(pen, x, floor, h)
  drawPole(pen, x + w, floor, h)
  const flags: [number, number][] = []
  drawLine(x + 2, floor - h + 1, x + w, floor - h + 1, 4, (lx, ly, i) => {
    pen.dot(lx, ly, 'hempShade')
    if (i % 12 === 3 && i + 9 < w) flags.push([lx, ly])
  })
  flags.forEach(([fx, fy], i) => drawCodeFlag(pen, fx, fy, i + Math.round(x)))
}

function drawLamp(pen: Pen, x: number, floor: number, h: number): void {
  pen.rect(x + 3, floor - h + 10, 1, h - 10, 'ironLit')
  pen.rect(x + 4, floor - h + 10, 1, h - 10, 'iron')
  pen.rect(x + 1, floor - 3, 6, 3, 'iron')
  pen.rect(x + 1, floor - 3, 6, 1, 'ironLit')
  // The lantern: a brass cage round a warm pane.
  pen.rect(x + 1, floor - h + 9, 6, 1, 'giltShade')
  pen.rect(x, floor - h + 2, 8, 7, 'gilt')
  pen.rect(x + 1, floor - h + 3, 6, 5, 'pane')
  pen.rect(x + 2, floor - h + 4, 3, 3, 'flagWhite')
  pen.rect(x + 1, floor - h + 1, 6, 1, 'giltLit')
  pen.rect(x + 2, floor - h, 4, 1, 'gilt')
  pen.rect(x + 3, floor - h - 1, 2, 1, 'giltShade')
}

/** A sling from the pallet's ends to a brass hook, and the cable it hangs on, up out of the view. */
function drawHoist(pen: Pen, x: number, y: number, w: number): void {
  const mid = x + Math.round(w / 2)
  const hook = y - 34
  for (let j = 0; j <= 24; j++) {
    const u = j / 24
    const reach = Math.round((w / 2 - 4) * u)
    for (const side of [-1, 1]) {
      const lx = mid + side * reach
      pen.rect(side < 0 ? lx - 1 : lx, hook + 9 + j, 2, 1, j % 3 === 0 ? 'hempShade' : 'hemp')
    }
  }
  pen.rect(mid - 1, 0, 2, Math.max(0, hook), 'iron')
  pen.rect(mid - 4, hook, 8, 7, 'gilt')
  pen.rect(mid - 4, hook, 8, 1, 'giltLit')
  pen.rect(mid - 1, hook + 2, 2, 2, 'giltShade')
  pen.rect(mid - 2, hook + 7, 4, 3, 'giltShade')
}

/** How far below a dock its piles meet the water. */
export const PILE_WATERLINE = 21
const PILE_W = 8
const PILE_GAP = 44

/** Round piles in pairs with a cross brace, their feet in the water and a ring of foam at each. */
function drawPiles(pen: Pen, map: TileMap, x0: number, top: number, w: number): void {
  const n = Math.max(1, Math.round((w - PILE_W) / PILE_GAP))
  const step = (w - PILE_W - 6) / n
  const water = top + PILE_WATERLINE
  const bottom = map.rows * TILE
  for (let i = 0; i < n; i++) {
    const from = Math.round(x0 + 3 + i * step + PILE_W)
    const to = Math.round(x0 + 3 + (i + 1) * step)
    for (let x = from; x < to; x++) {
      const u = (x - from) / (to - from)
      const y = top + 2 + Math.round((i % 2 === 0 ? u : 1 - u) * (PILE_WATERLINE - 7))
      pen.rect(x, y, 1, 2, 'pile')
      pen.dot(x, y + 2, 'pileShade')
    }
  }
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + 3 + i * step)
    for (let y = top; y < bottom; y++) {
      const under = y > water
      for (let u = 0; u < PILE_W; u++) {
        if (under) {
          // Its reflection: broken by the ripples, never a solid column.
          if ((y - water) % 3 !== 0 && u > 0 && u < PILE_W - 1) pen.dot(x + u + ((y >> 1) & 1), y, 'waterNear')
          continue
        }
        pen.dot(x + u, y, y < top + 2 ? 'pileShade' : u < 2 ? 'pileLit' : u > PILE_W - 3 ? 'pileShade' : 'pile')
      }
    }
    pen.rect(x - 1, top + 6, PILE_W + 2, 2, 'iron')
    pen.rect(x - 1, top + 6, 4, 1, 'ironLit')
    pen.rect(x - 3, water, PILE_W + 6, 1, 'foam')
    pen.rect(x - 1, water + 1, PILE_W + 3, 1, 'waterLit')
  }
}

function drawDecor(pen: Pen, map: TileMap, d: HarbourDecor): void {
  const x = Math.round(d.col * TILE)
  if (d.kind === 'piles') return drawPiles(pen, map, x, (d.row + 1) * TILE, Math.round(d.tiles * TILE))
  if (d.kind === 'hoist') return drawHoist(pen, x, d.row * TILE, Math.round(d.tiles * TILE))
  const floor = d.floorRow * TILE
  if (d.kind === 'rope') drawRope(pen, x, floor)
  else if (d.kind === 'flags') drawFlags(pen, x, floor, Math.round(d.tiles * TILE), d.height)
  else if (d.kind === 'lamp') drawLamp(pen, x, floor, d.height)
  else if (d.kind === 'flagpole') drawPole(pen, x, floor, d.height)
  else {
    if (d.tiles !== undefined) {
      const to = x + Math.round(d.tiles * TILE)
      drawLine(x + 8, floor - 8, to + 4, floor - 8, 5, (lx, ly, i) => {
        pen.dot(lx, ly, 'hemp')
        pen.dot(lx, ly + 1, i % 3 === 0 ? 'hemp' : 'hempShade')
      })
      drawBollard(pen, to, floor)
    }
    drawBollard(pen, x, floor)
  }
}

/** The level's whole static play layer: decoration first, so a solid's own edge is always on top. */
export function harbourGrid(map: TileMap, kit: HarbourKit): KitGrid {
  const pen: Pen = new KitPen(map.cols * TILE, map.rows * TILE, INDEX)
  const cargo = kit.cargo ?? []
  for (const d of kit.decor ?? []) drawDecor(pen, map, d)
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (ch === QUESTION) continue
      if (isOneWay(ch)) drawPallet(pen, map, col, row)
      else if (isRigging(ch)) drawRigging(pen, map, col, row)
      else if (isSolid(ch) && crateAt(cargo, col, row) === undefined) drawDockCell(pen, map, col, row, cargo)
    }
  }
  for (const r of cargo) drawCrate(pen, r)
  return pen.grid
}

// ---------------------------------------------------------------------------------------------------
// Moving cargo
// ---------------------------------------------------------------------------------------------------

/** The height kept above a piece's deck: the sling and hook, or a ship's mast. */
export const SLING_H = 34

/**
 * A lighter seen from the side: the dock's own boards for a deck, a riveted navy hull that runs in to
 * the keel, foam at her waterline, and a mast with a code flag streaming aft.
 */
function drawShip(pen: Pen, w: number, h: number): void {
  const deck = SLING_H
  const mast = w - 34
  pen.rect(mast, 2, 2, deck - 2, 'pileLit')
  pen.rect(mast - 1, 0, 4, 2, 'gilt')
  drawCodeFlag(pen, mast - 9, 2, 1)
  drawBollard(pen, 10, deck)
  for (let v = 0; v < h; v++) {
    // The stern stands nearly upright; the bow rakes from the deck's own corner back to the keel.
    const from = Math.floor(Math.max(0, v - BOARDS) / 4)
    const to = w - 1 - Math.floor(Math.max(0, v - BOARDS) * 0.9)
    for (let u = from; u <= to; u++) {
      const edge = v === 0 || v === h - 1 || u === from || u === to
      const ink = edge ? 'outline' : v < BOARDS ? board(u, v) : v < BOARDS + 9 ? girder(u, v - BOARDS, 9) : v === BOARDS + 9 ? 'rivetLit' : v === BOARDS + 10 ? 'rivet' : 'tealDark'
      pen.dot(u, deck + v, ink)
    }
  }
  pen.rect(0, deck + 24, w - 8, 1, 'foam')
  pen.rect(3, deck + 26, w - 18, 1, 'waterLit')
}

/** One piece of moving cargo: a pallet or a container under its sling, or a ship with her mast. */
export function cargoGrid(spec: CargoSpec): KitGrid {
  const w = spec.cols * TILE
  const h = spec.rows * TILE
  const pen: Pen = new KitPen(w, SLING_H + h, INDEX)
  const box: Pen = new KitPen(w, h, INDEX)
  if (spec.look === 'ship') {
    drawShip(pen, w, h)
    return pen.grid
  }
  drawHoist(pen, 0, SLING_H, w)
  if (spec.look === 'pallet') {
    const boards = parseLevel([ONEWAY.repeat(spec.cols)])
    for (let col = 0; col < spec.cols; col++) drawPallet(box, boards, col, 0)
  } else {
    // A tall load is a stack of crates about as high as they are wide.
    const crates = Math.max(1, Math.round(spec.rows / spec.cols))
    for (let i = 0; i < crates; i++) {
      const fromRow = Math.round((spec.rows * i) / crates)
      const toRow = Math.round((spec.rows * (i + 1)) / crates) - 1
      drawCrate(box, { fromCol: 0, toCol: spec.cols - 1, fromRow, toRow, finish: spec.finish ?? 'timber' })
    }
  }
  pen.grid.data.set(box.grid.data, SLING_H * w)
  return pen.grid
}

// ---------------------------------------------------------------------------------------------------
// The flying cargo flag
// ---------------------------------------------------------------------------------------------------

/** The flag's box, wide enough for its ripple, and the steps of one ripple. */
export const FLAG_W = 26
export const FLAG_H = 20
export const FLAG_FRAMES = 8
const CLOTH_H = 15
const FLAG_KEYS: Readonly<Record<string, DecorInk>> = {
  t: 'flagTeal',
  T: 'waterDeep',
  g: 'flagGilt',
  G: 'gilt',
}

/** One frame of the flag: a quartered, swallow-tailed cloth with a ripple running to its fly. */
export function flagMask(step: number): readonly string[] {
  const rows = Array.from({ length: FLAG_H }, () => Array.from({ length: FLAG_W }, () => CLEAR))
  for (let u = 0; u < FLAG_W; u++) {
    const phase = (u / 15 - step / FLAG_FRAMES) * Math.PI * 2
    const drop = 2 + Math.round(Math.sin(phase) * 1.9 * Math.min(1, u / 8))
    for (let v = 0; v < CLOTH_H; v++) {
      const cut = FLAG_W - 7 + Math.abs(v - (CLOTH_H - 1) / 2)
      if (u > cut) continue
      const teal = u < 11 === v < CLOTH_H / 2
      const fold = Math.cos(phase) < -0.4 && u > 3
      rows[v + drop][u] = teal ? (fold ? 'T' : 't') : fold ? 'G' : 'g'
    }
  }
  return rows.map((row) => row.join(''))
}

export function flagColour(ch: string): string {
  return HARBOUR_PAINT[FLAG_KEYS[ch]]
}
