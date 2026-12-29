// Windmill Meadows' play layer: the terrain and the decoration, as one grid of palette indices.
//
// The base tileset stamps a 16 px mask per cell. This kit draws the ground as one continuous picture
// instead — a grass fringe, terracotta soil that darkens with depth, clods and chalk nodules that run
// across cell borders — because a repeating stamp is what made large earth areas read as blank. It is
// a pure function of the map and the kit, so the rules below are unit tests:
//
//   - every solid cell is drawn over its whole box (rounded by at most a corner pixel or two), so the
//     edge a player sees is the edge the physics has;
//   - solids carry a dark edge, decoration never does. That one difference is what tells a player what
//     he can stand on, so no decoration colour is a terrain colour.

import type { ArchSpan, ChainRun, Decor, MeadowKit, TileRegion, Watercourse, WaterWheel } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { CLEAR } from './mask.ts'
import { brickInk, drawMillDecor, isMillDecor } from './mill.ts'
import { MEADOW_PAINT, MEADOW_TERRAIN, type InkName, type Palette } from './palette.ts'
import { drawAwning, drawChimney, drawClock, drawConservatory, drawDormer, drawDryingLine, drawEchoBay, drawFront, drawLaundry, drawPlanter, glassInk, roofInk } from './town.ts'
import { drawDial, drawRoundWindow, drawVaultDecor, isVaultDecor } from './vault.ts'

const GROUND_INKS = [
  'outline',
  'grassLip',
  'grass',
  'grassLit',
  'earth',
  'earthDark',
  'earthLight',
  'earthPale',
  'pebble',
] as const satisfies readonly InkName[]

type GroundInk = (typeof GROUND_INKS)[number]
type TerrainInk = keyof typeof MEADOW_TERRAIN
type DecorInk = keyof typeof MEADOW_PAINT
export type MeadowInk = GroundInk | TerrainInk | DecorInk

/** Index 0 is transparent; every other index names an ink. */
const INKS: readonly MeadowInk[] = [
  ...GROUND_INKS,
  ...(Object.keys(MEADOW_TERRAIN) as TerrainInk[]),
  ...(Object.keys(MEADOW_PAINT) as DecorInk[]),
]
const INDEX = new Map<MeadowInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = GROUND_INKS.length + Object.keys(MEADOW_TERRAIN).length + 1

/** True when a grid value is a decoration colour — never a terrain one. */
export function isDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value, in the level's palette. Entry 0 is unused. */
export function meadowColours(palette: Palette): readonly string[] {
  const extra: Readonly<Record<string, string>> = { ...MEADOW_TERRAIN, ...MEADOW_PAINT }
  return ['#000000', ...INKS.map((name) => extra[name] ?? palette[name as InkName])]
}

export type MeadowGrid = KitGrid
type Pen = KitPen<MeadowInk>

// ---------------------------------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------------------------------

/** How far each scallop of the grass fringe hangs, and how wide a scallop is. */
const FRINGE_MIN = 5
const FRINGE_DROP = 5
const FRINGE_W = 9

/** The grass's thickness at a world column: rounded scallops of uneven length. */
function fringe(x: number): number {
  const i = Math.floor(x / FRINGE_W)
  const u = ((x - i * FRINGE_W + 0.5) / FRINGE_W) * 2 - 1
  return FRINGE_MIN + Math.round(Math.sqrt(1 - u * u) * FRINGE_DROP * (0.45 + 0.75 * hash(i, 7)))
}

/** Soil is packed clods: the nearest two of a jittered lattice give a clod's centre and its seams. */
const CLOD_W = 15
const CLOD_H = 10
interface Clod {
  readonly seam: number
  readonly dx: number
  readonly dy: number
  readonly id: number
}

function clodAt(x: number, y: number): Clod {
  const cx = Math.floor(x / CLOD_W)
  const cy = Math.floor(y / CLOD_H)
  let best = Infinity
  let second = Infinity
  let dx = 0
  let dy = 0
  let id = 0
  for (let j = -1; j <= 1; j++) {
    // Odd courses are shifted half a clod right, so the search reaches one further left.
    for (let i = -2; i <= 1; i++) {
      const gx = cx + i
      const gy = cy + j
      const px = (gx + 0.15 + 0.7 * hash(gx, gy * 2 + 1) + (gy & 1) * 0.5) * CLOD_W
      const py = (gy + 0.15 + 0.7 * hash(gx * 2 + 1, gy)) * CLOD_H
      const ex = (x - px) / CLOD_W
      const ey = (y - py) / CLOD_H
      const d = Math.sqrt(ex * ex + ey * ey)
      if (d < best) {
        second = best
        best = d
        dx = ex
        dy = ey
        id = hash(gx + 911, gy + 77)
      } else if (d < second) second = d
    }
  }
  return { seam: second - best, dx, dy, id }
}

/**
 * How far every solid pixel is from open air, in any direction, as a two-pass chamfer distance. Depth
 * is measured this way rather than straight up, so a tall terrace and the low ground beside it share
 * one continuous body of earth instead of meeting at a vertical seam.
 */
export function airDistance(map: TileMap): Float32Array {
  const w = map.cols * TILE
  const h = map.rows * TILE
  const d = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) d[y * w + x] = isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE))) ? 1e6 : 0
  }
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 1e6 : d[y * w + x])
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[y * w + x] === 0) continue
      d[y * w + x] = Math.min(at(x, y), at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4)
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      if (d[y * w + x] === 0) continue
      d[y * w + x] = Math.min(at(x, y), at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4)
    }
  }
  return d
}

/** Terracotta soil at a distance from the open air. */
function soil(x: number, y: number, depth: number): MeadowInk {
  const clod = clodAt(x, y)
  // Dark by the clod, not by the pixel: the deep earth begins along seams, with strays either side.
  const reach = depth - (clod.dx * CLOD_W + clod.dy * CLOD_H) * 0.7
  const deep = reach > 52 + 14 * clod.id
  // The top band is loose soil: plain, with a few crumbs, so the grass has something quiet to sit on.
  if (depth < 14 + 2 * Math.sin(x / 7) + 2 * Math.sin(y / 5)) {
    const crumb = hash(x >> 1, y >> 1)
    return crumb > 0.975 ? 'earthLight' : crumb < 0.02 ? 'earthDark' : 'earth'
  }
  // Quiet on purpose: the soil is the largest thing on most screens and Pip is the smallest, so it
  // keeps to two close tones, a few crumbs and thin seams, with a lit edge only on the odd clod.
  if (clod.seam < 0.07) return deep ? 'earthDark' : 'earthSeam'
  const lit = clod.dx * 0.6 + clod.dy < -0.36
  if (deep) return lit && clod.id > 0.6 ? 'earth' : 'earthSeam'
  if (lit && clod.id > 0.66) return 'earthLight'
  return hash(x >> 1, y >> 1) > 0.982 ? 'earthDark' : 'earth'
}

/** Mill stone: courses of blocks with a lit top edge and mortar between. */
function masonry(x: number, y: number): MeadowInk {
  const course = Math.floor(y / 8)
  const ly = y - course * 8
  const shifted = x + (course & 1) * 8 + Math.floor(hash(course, 3) * 4)
  const block = Math.floor(shifted / 16)
  const lx = shifted - block * 16
  if (ly === 7 || lx === 15) return 'mortar'
  if (ly === 0 || lx === 0) return 'stoneLit'
  if (ly === 6 || lx === 14) return 'stoneShade'
  const tone = hash(block, course)
  if (hash(x, y) > 0.96) return 'stoneShade'
  return tone > 0.8 ? 'stoneLit' : tone < 0.18 ? 'stoneShade' : 'stone'
}

function inRegion(regions: readonly TileRegion[], col: number, row: number): boolean {
  return regions.some((r) => col >= r.fromCol && col <= r.toCol && row >= r.fromRow && row <= r.toRow)
}

/** One solid cell, its edges read from the eight cells around it. */
function drawSolidCell(
  pen: Pen,
  map: TileMap,
  col: number,
  row: number,
  kit: MeadowKit,
  air: Float32Array,
): void {
  // Past the map's edge counts as solid: the ground runs off the view instead of ending in a cliff.
  const open = (c: number, r: number): boolean =>
    c >= 0 && c < map.cols && r >= 0 && r < map.rows && !isSolid(tileAt(map, c, r))
  const up = open(col, row - 1)
  const down = open(col, row + 1)
  const left = open(col - 1, row)
  const right = open(col + 1, row)
  const upLeft = !up && !left && open(col - 1, row - 1)
  const upRight = !up && !right && open(col + 1, row - 1)
  // A column outside the map continues the edge column's material; its own pixels keep their
  // coordinates, so the masonry runs on instead of repeating the edge column.
  const material = edgeColOf(col, map.cols)
  const roof = kit.roofs?.find((r) => inRegion([r], material, row))
  const isGlass = inRegion(kit.glass ?? [], material, row)
  const isBrick = inRegion(kit.brick ?? [], material, row)
  const isStone = !isBrick && inRegion(kit.stone ?? [], material, row)

  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const x = col * TILE + lx
      const y = row * TILE + ly
      const fromLeft = left ? lx : TILE
      const fromRight = right ? TILE - 1 - lx : TILE
      const side = Math.min(fromLeft, fromRight)
      const bottom = down ? TILE - 1 - ly : TILE
      // An outer corner loses its corner pixels, no more: the drawn edge stays the solid edge.
      if (up && side + ly < 2) {
        pen.wipe(x, y)
        continue
      }
      if (down && side + bottom < 2) {
        pen.wipe(x, y)
        continue
      }

      if (roof !== undefined || isGlass) {
        const rim = (up && ly === 0) || side === 0 || bottom === 0 || (up && side + ly === 2)
        pen.dot(x, y, rim ? 'outline' : roof !== undefined ? roofInk(x, y - roof.fromRow * TILE, roof.colour) : glassInk(x, y))
        continue
      }

      if (isBrick) {
        const rim = (up && ly === 0) || side === 0 || bottom === 0 || (up && side + ly === 2)
        // A course of pale coping where he walks: the floor stands out from the wall.
        pen.dot(x, y, rim ? 'outline' : up && ly <= 3 ? (ly === 3 ? 'stoneShade' : x % 16 === 15 ? 'mortar' : 'stoneLit') : brickInk(x, y))
        continue
      }

      if (isStone) {
        const rim = (up && ly === 0) || side === 0 || bottom === 0 || (up && side + ly === 2)
        if (rim) pen.dot(x, y, 'outline')
        else if (up && ly <= 2) pen.dot(x, y, hash(x >> 2, row) > 0.72 ? (ly === 1 ? 'grassLit' : 'grass') : 'stoneLit')
        else if (bottom <= 2) pen.dot(x, y, 'stoneShade')
        else pen.dot(x, y, masonry(x, y))
        continue
      }

      // The grass: a dark lip, two lit rows, the body, and a scalloped fringe that hangs further over
      // an open side.
      const hang = side < 4 ? 5 - side : 0
      const grass = up ? fringe(x) + hang : 0
      if (ly < grass) {
        if (ly === 0 || side === 0 || (side + ly === 2 && side < 2)) pen.dot(x, y, 'grassLip')
        else if (ly <= 2) pen.dot(x, y, 'grassLit')
        else if (ly === grass - 1) pen.dot(x, y, 'grassLip')
        else if (ly === 3 && hash(x >> 1, row) > 0.45) pen.dot(x, y, 'grassLit')
        else pen.dot(x, y, 'grass')
        continue
      }
      if (up && ly < grass + 2) {
        pen.dot(x, y, 'earthDark')
        continue
      }
      // Inner corners: turf tucks under the wall it meets, in a quarter round.
      const inner = Math.min(
        upLeft ? Math.hypot(lx + 1, ly + 1) : Infinity,
        upRight ? Math.hypot(TILE - lx, ly + 1) : Infinity,
      )
      if (inner < 5) {
        pen.dot(x, y, inner < 3.4 ? 'grassLip' : 'earthDark')
        continue
      }
      if (side === 0 || bottom === 0) pen.dot(x, y, 'earthDeep')
      else if (fromLeft <= 2) pen.dot(x, y, 'earthLight')
      else if (fromRight <= 2 || bottom <= 3) pen.dot(x, y, 'earthDark')
      else pen.dot(x, y, soil(x, y, air[y * map.cols * TILE + Math.max(0, Math.min(map.cols * TILE - 1, x))]))
    }
  }
  if (up && !isStone && !isBrick && !isGlass && roof === undefined) drawBlades(pen, col, row, left, right)
}

/** Grass blades standing over the lip: two or three pixels, never enough to change the surface read. */
function drawBlades(pen: Pen, col: number, row: number, left: boolean, right: boolean): void {
  const y = row * TILE
  for (let lx = left ? 3 : 0; lx < TILE - (right ? 3 : 0); lx++) {
    const x = col * TILE + lx
    const h = hash(x, row * 31)
    if (h < 0.66) continue
    const tall = h > 0.93 ? 3 : h > 0.82 ? 2 : 1
    for (let j = 1; j <= tall; j++) pen.dot(x, y - j, j === tall && tall > 1 ? 'grassLit' : 'grass')
  }
}

/** A one-way tile: a mill plank, dark-edged like everything a player stands on. */
function drawPlank(pen: Pen, col: number, row: number): void {
  const x = col * TILE
  const y = row * TILE
  pen.rect(x, y, TILE, 5, 'outline')
  pen.rect(x, y + 1, TILE, 1, 'stoneLit')
  pen.rect(x, y + 2, TILE, 2, 'stone')
  pen.rect(x + 7, y + 1, 1, 3, 'mortar')
}

// ---------------------------------------------------------------------------------------------------
// Decoration
// ---------------------------------------------------------------------------------------------------

function flowerStem(pen: Pen, x: number, floor: number, h: number, lean: number): number {
  for (let j = 0; j < h; j++) pen.dot(x + Math.round((lean * j) / h), floor - 1 - j, 'stem')
  pen.dot(x + (lean > 0 ? -1 : 1), floor - 2, 'stem')
  return x + lean
}

function drawPoppy(pen: Pen, x: number, floor: number, h: number, lean: number): void {
  const tx = flowerStem(pen, x, floor, h, lean)
  const top = floor - h - 3
  if (h >= 8) {
    // The tall ones open wide: a full bloom of four petals.
    pen.rect(tx - 2, top - 1, 5, 1, 'poppyLit')
    pen.rect(tx - 3, top, 7, 3, 'poppy')
    pen.rect(tx - 3, top, 2, 1, 'poppyLit')
    pen.rect(tx - 2, top + 3, 5, 1, 'poppy')
    pen.rect(tx - 1, top + 1, 3, 1, 'poppyHeart')
    pen.dot(tx, top + 2, 'poppyHeart')
    pen.dot(x + 1, floor - 3, 'stem')
    pen.dot(x + 2, floor - 4, 'stem')
    return
  }
  // A cup of petals, lit from the left, with a soft heart.
  pen.rect(tx - 1, top, 3, 1, 'poppyLit')
  pen.rect(tx - 2, top + 1, 5, 2, 'poppy')
  pen.dot(tx - 2, top + 1, 'poppyLit')
  pen.rect(tx - 1, top + 3, 3, 1, 'poppy')
  pen.dot(tx, top + 2, 'poppyHeart')
}

function drawButtercup(pen: Pen, x: number, floor: number, h: number): void {
  flowerStem(pen, x, floor, h, 0)
  pen.rect(x - 1, floor - h - 2, 3, 2, 'butter')
  pen.dot(x, floor - h - 1, 'butterShade')
}

function drawFence(pen: Pen, x0: number, floor: number, w: number): void {
  // Pointed pickets with sky between them. Pointed on purpose: a flat rail on top reads as a ledge.
  pen.rect(x0, floor - 9, w, 1, 'fence')
  pen.rect(x0, floor - 8, w, 1, 'fenceShade')
  pen.rect(x0, floor - 4, w, 1, 'fence')
  pen.rect(x0, floor - 3, w, 1, 'fenceShade')
  for (let i = 0; i * 7 + 4 <= w; i++) {
    const x = x0 + i * 7
    const tall = 12 + (hash(x, floor) > 0.6 ? 1 : 0)
    pen.rect(x, floor - tall, 3, tall, 'fence')
    pen.rect(x + 3, floor - tall + 1, 1, tall - 1, 'fenceShade')
    pen.dot(x + 1, floor - tall - 1, 'fence')
  }
}

/** Arch bays are three tiles wide, so a landing's length in tiles says how many it stands on. */
const BAY_W = 3 * TILE
const PIER_W = 9

/**
 * A chalk arcade: the pale, slender arches a stone landing stands on. It reaches exactly up to the
 * solid above it and is drawn without an edge, so it reads as the landing's far support and never
 * offers a top of its own.
 */
function drawArcade(pen: Pen, x0: number, floor: number, w: number, h: number): void {
  const half = (BAY_W - PIER_W) / 2
  for (let i = 0; i < w; i++) {
    const x = x0 + i
    const inBay = i % BAY_W
    const u = (inBay - PIER_W + 0.5) / half - 1
    const pier = inBay < PIER_W || i >= w - PIER_W
    for (let j = 0; j < h; j++) {
      const y = floor - 1 - j
      const crown = h - 14 - half + Math.sqrt(Math.max(0, 1 - u * u)) * half
      if (!pier && j < crown) continue
      if (pier && j < h - 14 - half) {
        // The pier: lit on its left, cooler on its right, a wider foot.
        const px = Math.min(inBay, PIER_W - 1)
        const joint = y % 9 === 0 && px > 1 && px < PIER_W - 2
        pen.dot(x, y, px < 2 ? 'ruinLit' : px > PIER_W - 3 ? 'ruinShade' : joint ? 'ruinShade' : 'ruin')
      } else if (!pier && j < crown + 2) pen.dot(x, y, u < 0 ? 'ruinShade' : 'ruinLit')
      else if (j >= h - 4) pen.dot(x, y, 'ruinShade')
      else pen.dot(x, y, y % 7 === 0 && hash(x >> 2, y) > 0.4 ? 'ruinLit' : 'ruin')
    }
  }
}

/** An aqueduct arch's pier, and how deep its crown hangs below the span. */
const ARCH_PIER = 9
const ARCH_CROWN = 5

/**
 * One great arch under a stone span, in the arcade's pale chalk and, like it, without a dark edge: the
 * span above is what Pip stands on, the arch only says what holds it up. Its curve is a flat ellipse,
 * so a wide bay keeps its view.
 */
function drawArch(pen: Pen, d: ArchSpan): void {
  const x0 = Math.round(d.col * TILE)
  const w = Math.round(d.tiles * TILE)
  const top = (d.row + 1) * TILE
  const from = d.leftFloor === undefined ? 0 : ARCH_PIER
  const to = w - (d.rightFloor === undefined ? 0 : ARCH_PIER)
  const half = (to - from) / 2
  const rise = Math.min(half, 46)
  for (let i = 0; i < w; i++) {
    const x = x0 + i
    const u = (i + 0.5 - from) / half - 1
    if (i >= from && i < to) {
      const depth = ARCH_CROWN + Math.round((1 - Math.sqrt(Math.max(0, 1 - u * u))) * rise)
      for (let j = 0; j < depth; j++) {
        const rim = j >= depth - 2
        const course = (top + j) % 8 === 0 && hash(x >> 2, j) > 0.4
        pen.dot(x, top + j, rim ? (u < 0 ? 'ruinShade' : 'ruinLit') : j < 2 ? 'ruinShade' : course ? 'ruinLit' : 'ruin')
      }
      continue
    }
    const left = i < from
    const floor = ((left ? d.leftFloor : d.rightFloor) ?? 0) * TILE
    const px = left ? i : i - to
    for (let y = top; y < floor; y++) {
      const joint = y % 11 === 0 && px > 1
      pen.dot(x, y, px < 2 ? 'ruinLit' : px > ARCH_PIER - 3 || joint || y < top + 2 ? 'ruinShade' : 'ruin')
    }
  }
}

/** The pinwheel's hub, in level pixels: the head is drawn turning by the painter, over its baked stick. */
export function pinwheelHub(d: { readonly col: number; readonly floorRow: number; readonly height: number }): {
  readonly x: number
  readonly y: number
} {
  return { x: Math.round(d.col * TILE), y: d.floorRow * TILE - d.height }
}

/** A cottage of the mill village, seen behind the street: plaster, timber frame, a pitched roof. */
function drawCottage(pen: Pen, x0: number, floor: number, w: number, h: number, red: boolean): void {
  const top = floor - h
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const y = top + j
      const x = x0 + i
      const footing = floor - y <= 9
      if (footing) pen.dot(x, y, y % 5 === 0 || (x + (Math.floor(y / 5) & 1) * 5) % 10 === 0 ? 'ruinShade' : 'brick')
      else pen.dot(x, y, i > w - 6 ? 'plasterShade' : hash(x >> 1, y >> 1) > 0.965 ? 'plasterShade' : 'plaster')
    }
  }
  // The frame: posts, two rails and a brace in each outer bay.
  const post = (x: number): void => {
    pen.rect(x, top, 3, h - 9, 'timber')
    pen.rect(x, top, 1, h - 9, 'timberLit')
  }
  const bays = Math.max(2, Math.round(w / 26))
  for (let b = 0; b <= bays; b++) post(x0 + Math.round((b * (w - 3)) / bays))
  const rail = floor - 9 - Math.round((h - 9) * 0.5)
  pen.rect(x0, rail, w, 2, 'timber')
  pen.rect(x0, top, w, 3, 'timber')
  const bay = (w - 3) / bays
  for (let b = 0; b < bays; b++) {
    const bx = Math.round(x0 + b * bay) + 3
    const bw = Math.round(bay) - 3
    const mid = bx + Math.floor(bw / 2)
    if (b === Math.floor(bays / 2)) {
      // The door, arched, with a lit edge.
      pen.rect(mid - 7, floor - 24, 14, 24, 'chalk')
      pen.rect(mid - 5, floor - 22, 10, 22, 'sailShade')
      pen.rect(mid - 5, floor - 22, 2, 22, 'sail')
      pen.rect(mid + 2, floor - 11, 2, 2, 'butter')
    } else {
      const n = floor - 9 - rail - 2
      for (let k = 0; k < n; k++) pen.rect(bx + Math.round((k * (bw - 2)) / n), rail + 2 + k, 2, 1, 'timberLit')
    }
    // A window over the rail, with shutters and a box of flowers.
    const wy = top + 7
    const wh = Math.max(8, rail - wy - 6)
    pen.rect(mid - 5, wy - 1, 10, wh + 2, 'chalk')
    pen.rect(mid - 4, wy, 8, wh, 'window')
    pen.rect(mid - 1, wy, 1, wh, 'chalk')
    pen.rect(mid - 8, wy, 3, wh, red ? 'slate' : 'sail')
    pen.rect(mid + 5, wy, 3, wh, red ? 'slate' : 'sail')
    pen.rect(mid - 5, wy + wh + 1, 10, 2, 'timber')
    for (let k = 0; k < 5; k++) pen.rect(mid - 5 + k * 2, wy + wh - 1 + (k & 1), 2, 2, k % 2 ? 'stem' : 'poppy')
  }
  // The roof: courses of tiles between two raked edges, and a chimney.
  const rise = Math.round(w * 0.42)
  const eave = 6
  pen.rect(x0 + w - 18, top - rise - 1, 8, rise, 'brick')
  pen.rect(x0 + w - 18, top - rise - 1, 2, rise, 'brickShade')
  pen.rect(x0 + w - 20, top - rise - 3, 12, 3, 'chalk')
  for (let j = 0; j < rise; j++) {
    const inset = Math.round((j * (w / 2 + eave - 10)) / rise)
    const y = top - 1 - j
    for (let x = x0 - eave + inset; x < x0 + w + eave - inset; x++) {
      const course = j % 5 === 0 || (x + (Math.floor(j / 5) & 1) * 4) % 8 === 0
      const lit = x < x0 + w * 0.4
      pen.dot(x, y, red ? (course ? 'sailShade' : lit ? 'sailLit' : 'sail') : course ? 'chalkDeep' : 'slate')
    }
  }
  pen.rect(x0 - eave, top - 1, w + eave * 2, 2, 'timberLit')
}

/** The inside of a house, cut open: a plastered back wall with its beams, or a cellar's vaulted stone. */
function drawRoom(pen: Pen, x0: number, floor: number, w: number, h: number, style: 'plaster' | 'calm' | 'vault'): void {
  const top = floor - h
  if (style === 'calm') {
    // Nothing on it but a skirting, a beam and a post at either end.
    pen.rect(x0, top, w, h, 'limewash')
    pen.rect(x0, floor - 8, w, 8, 'fence')
    pen.rect(x0, floor - 9, w, 1, 'timberLit')
    pen.rect(x0, top, w, 4, 'timber')
    pen.rect(x0, top + 4, w, 1, 'timberLit')
    for (const x of [x0, x0 + w - 4]) {
      pen.rect(x, top, 4, h, 'timber')
      pen.rect(x, top, 1, h, 'timberLit')
    }
    return
  }
  if (style === 'vault') {
    // An undercroft cut into the chalk: tall open arches on slender piers, the valley behind them.
    const span = 6 * TILE
    const half = span / 2 - 9
    const crown = h - 26
    for (let i = 0; i < w; i++) {
      const x = x0 + i
      const inBay = ((x % span) + span) % span
      const u = (inBay - span / 2 + 0.5) / half
      const arch = Math.abs(u) < 1 ? crown - half + Math.sqrt(1 - u * u) * half : -1
      for (let up = 1; up <= h; up++) {
        const y = floor - up
        if (up <= arch) {
          // A low parapet closes the foot of the arch.
          if (up <= 11) pen.dot(x, y, up >= 10 ? 'ruinLit' : (x + (up > 5 ? 6 : 0)) % 12 === 0 || up === 5 ? 'cellarShade' : 'cellarLit')
          continue
        }
        const pier = arch < 0
        const near = pier ? Math.min(inBay, span - inBay) : 99
        if (arch > 0 && up <= arch + 4) pen.dot(x, y, u < 0 ? 'cellarShade' : 'ruinLit')
        else if (pier && up < crown - half) pen.dot(x, y, y % 12 === 0 ? 'cellarShade' : near > 6 ? (inBay < span / 2 ? 'cellarShade' : 'ruinLit') : 'ruin')
        else if (pier && up < crown - half + 5) pen.dot(x, y, 'cellarShade')
        else {
          const seam = y % 8 === 0 || (x + (Math.floor(y / 8) & 1) * 9) % 18 === 0
          pen.dot(x, y, h - up < 5 ? 'cellarShade' : seam && hash(x >> 3, y >> 3) > 0.45 ? 'cellarLit' : 'ruin')
        }
      }
    }
    return
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + i
      const y = top + j
      const wains = floor - y <= 14
      if (wains) pen.dot(x, y, x % 8 === 0 || floor - y === 14 ? 'timberLit' : 'fence')
      else pen.dot(x, y, hash(x >> 2, y >> 2) > 0.95 ? 'fenceShade' : 'plaster')
    }
  }
  pen.rect(x0, top, w, 4, 'timber')
  pen.rect(x0, top + 4, w, 1, 'timberLit')
  const bays = Math.max(1, Math.round(w / 56))
  for (let b = 0; b <= bays; b++) {
    const x = x0 + Math.round((b * (w - 4)) / bays)
    pen.rect(x, top, 4, h, 'timber')
    pen.rect(x, top, 1, h, 'timberLit')
    for (let k = 0; k < 12; k++) {
      if (b < bays) pen.rect(x + 4 + k, top + 15 - k, 2, 2, 'timber')
      if (b > 0) pen.rect(x - 2 - k, top + 15 - k, 2, 2, 'timber')
    }
    if (b === bays || h < 60) continue
    // A tall window per bay, open to the morning.
    const mid = x + Math.round(w / bays / 2)
    const wh = Math.min(34, h - 46)
    const wy = top + 18
    pen.rect(mid - 11, wy - 2, 23, wh + 4, 'timberLit')
    for (let k = 0; k < wh; k++) for (let i = -9; i <= 9; i++) if (i !== 0 && k !== Math.floor(wh / 2)) pen.wipe(mid + i, wy + k)
    pen.rect(mid - 13, wy + wh + 2, 27, 2, 'timber')
  }
}

function drawBarrel(pen: Pen, x: number, floor: number): void {
  for (let j = 0; j < 17; j++) {
    const bulge = j < 3 || j > 13 ? 0 : 1
    for (let i = -bulge; i < 12 + bulge; i++) {
      const hoop = j === 3 || j === 13
      pen.dot(x + i, floor - 1 - j, hoop ? 'chalkDeep' : i < 3 ? 'timberLit' : i % 4 === 3 ? 'brickShade' : 'timber')
    }
  }
}

function drawSack(pen: Pen, x: number, floor: number): void {
  for (let j = 0; j < 13; j++) {
    const half = j > 9 ? 3 : j > 7 ? 4 : 6
    for (let i = -half; i <= half; i++) pen.dot(x + 6 + i, floor - 1 - j, i > half - 2 || j === 9 ? 'fenceShade' : 'fence')
  }
  pen.rect(x + 4, floor - 7, 5, 2, 'sail')
}

/** A finger post, taller than Pip twice over: the way on, without a word. */
function drawSignpost(pen: Pen, x: number, floor: number, left: boolean): void {
  pen.rect(x - 1, floor - 50, 4, 50, 'timber')
  pen.rect(x - 1, floor - 50, 1, 50, 'timberLit')
  const dir = left ? -1 : 1
  const mid = floor - 38
  for (let j = -9; j <= 9; j++) {
    const tip = 9 - Math.abs(j)
    for (let i = -15; i < 15 + tip; i++) pen.dot(x + 1 + dir * i, mid + j, Math.abs(j) === 9 || i === -15 ? 'timber' : 'chalk')
  }
  // The arrow on it: a shaft and a broad head.
  for (let i = -11; i < 6; i++) pen.rect(x + 1 + dir * i, mid - 2, 1, 5, 'poppy')
  for (let k = 0; k < 13; k++) pen.rect(x + 1 + dir * (18 - k), mid - Math.floor(k * 0.55), 1, 1 + 2 * Math.floor(k * 0.55), 'poppy')
}

/** The frame a sluice's leaf runs up in: two grooved posts and a windlass between them, all of it pale. */
function drawWinch(pen: Pen, x: number, floor: number): void {
  for (const px of [x - 28, x + 24]) {
    pen.rect(px, floor - 58, 5, 58, 'timber')
    pen.rect(px, floor - 58, 1, 58, 'timberLit')
  }
  pen.rect(x - 30, floor - 62, 61, 5, 'timber')
  pen.rect(x - 30, floor - 62, 61, 1, 'timberLit')
  for (let dy = -7; dy <= 7; dy++) {
    for (let dx = -7; dx <= 7; dx++) {
      const r = Math.hypot(dx, dy)
      if (r < 7.4) pen.dot(x + dx, floor - 59 + dy, r < 2 ? 'timber' : r > 5 ? 'brick' : 'timberLit')
    }
  }
}

/** Every pixel step of a chain, corner to corner, in level pixels. */
export function chainPath(chain: ChainRun): readonly (readonly [x: number, y: number])[] {
  const path: (readonly [number, number])[] = []
  const at = chain.points.map(([c, r]) => [Math.round(c * TILE), Math.round(r * TILE)] as const)
  for (let i = 1; i < at.length; i++) {
    const [x0, y0] = at[i - 1]
    const [x1, y1] = at[i]
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let k = 0; k < n; k++) path.push([Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n)])
  }
  return path
}

/** The flume that feeds a water wheel: a timber trough with a lip of water along its top. */
function drawFlume(pen: Pen, wheel: WaterWheel): void {
  const x0 = Math.round(wheel.col * TILE) + 4
  if (wheel.flumeTo === undefined) return
  const x1 = Math.round(wheel.flumeTo * TILE)
  const y = Math.round(wheel.row * TILE) - WHEEL_R - 9
  pen.rect(x0, y + 1, x1 - x0, 3, 'water')
  pen.rect(x0, y + 1, x1 - x0, 1, 'waterLit')
  pen.rect(x0, y + 4, x1 - x0, 3, 'timber')
  pen.rect(x0, y + 4, x1 - x0, 1, 'timberLit')
  for (let x = x0 + 10; x < x1; x += 16) pen.rect(x, y, 2, 8, 'timber')
}

/** How deep a flume's trough is, in px. */
const FLUME_H = 9

/**
 * A long flume: the water standing in small waves inside a boarded trough, on corbels at the vault's piers.
 * The trough's rim is two plain timber rows with no bright lip line, and the water's surface sits two to
 * three px below it, so the rim is not a walkable plank edge: the water is clearly inside the trough. The
 * marks that travel with the flow are drawn per frame by the world painter (`drawWater`), as short wave
 * crests inside the water band — the same shapes World 4's streams use.
 */
function drawWatercourse(pen: Pen, d: Watercourse): void {
  if (d.kind !== 'flume') return
  const x0 = Math.round(d.col * TILE)
  const w = Math.round(d.tiles * TILE)
  const top = Math.round(d.row * TILE)
  for (let i = 0; i < w; i++) {
    const x = x0 + i
    // The trough's rim, plain timber: no bright top line to read as footing.
    pen.rect(x, top, 1, 2, 'timber')
    // The water, inside the trough: a wavy surface two to three px below the rim, then the body.
    const wave = Math.max(0, Math.min(1, Math.round(0.5 + 0.7 * Math.sin(x / 5) + 0.5 * Math.sin(x / 2.3 + 1))))
    const surface = top + 2 + wave
    if (surface > top + 2) pen.dot(x, top + 2, 'waterShade')
    pen.dot(x, surface, 'waterLit')
    pen.dot(x, surface + 1, 'water')
    if (surface + 2 <= top + 5) pen.rect(x, surface + 2, 1, top + 5 - (surface + 2) + 1, 'waterShade')
    // The front board of the trough, below the water: plain timber, a grain dot here and there.
    pen.rect(x, top + 6, 1, FLUME_H - 6, 'timber')
    if (hash(x >> 3, 33) > 0.5) pen.dot(x, top + 7, 'timberLit')
    if (i % 16 < 2) pen.rect(x, top + 6, 1, FLUME_H - 6, 'timberLit')
    if (i % 80 === 40) pen.rect(x, top + FLUME_H, 1, 3 + Math.floor(hash(x, 3) * 6), 'water')
    // A corbel on every pier of the undercroft.
    const pier = x % (6 * TILE)
    if (pier < 10 || pier > 6 * TILE - 11) pen.rect(x, top + FLUME_H + 1, 1, 7 - Math.floor((pier < 10 ? pier : 6 * TILE - pier) * 0.6), 'timber')
  }
}

/** What holds a plank to its wall: a raking strut under it, `reach` px long, rising towards the plank's end. */
function drawStrut(pen: Pen, x: number, top: number, reach: number, left: boolean): void {
  const dir = left ? -1 : 1
  for (let i = 0; i < reach; i++) {
    const y = top + 5 + Math.round((reach - i) * 0.8)
    pen.rect(x + dir * i, y, 1, 4, 'timber')
    pen.dot(x + dir * i, y, 'timberLit')
  }
  pen.rect(left ? x - 3 : x, top + 5, 3, Math.round(reach * 0.8) + 6, 'timber')
}

function drawDecor(pen: Pen, d: Decor): void {
  if (d.kind === 'arch') {
    drawArch(pen, d)
    return
  }
  if (d.kind === 'conservatory') return drawConservatory(pen, d)
  if (isMillDecor(d)) return drawMillDecor(pen, d)
  if (isVaultDecor(d)) return drawVaultDecor(pen, d)
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  if (d.kind === 'chimney') return drawChimney(pen, x, floor, d.height)
  if (d.kind === 'dormer') return drawDormer(pen, x, floor, d.roof === 'red')
  if (d.kind === 'dryingline') return drawDryingLine(pen, x, floor, Math.round(d.tiles * TILE))
  if (d.kind === 'planter') return drawPlanter(pen, x, floor, Math.round(d.tiles * TILE))
  if (d.kind === 'echobay') return drawEchoBay(pen, x, floor, Math.round(d.tiles * TILE), d.height)
  if (d.kind === 'poppies' || d.kind === 'buttercups') {
    let at = x + 2
    for (let i = 0; i < d.count; i++) {
      const r = hash(at, d.floorRow + 13)
      if (d.kind === 'poppies') drawPoppy(pen, at, floor, 3 + Math.floor(r * 9), r > 0.6 ? 1 : r < 0.3 ? -1 : 0)
      else drawButtercup(pen, at, floor, 2 + Math.floor(r * 4))
      at += (d.kind === 'poppies' && r > 0.55 ? 8 : 5) + Math.floor(hash(at, 91) * 4)
    }
  } else if (d.kind === 'fence') {
    drawFence(pen, x, floor, Math.round(d.tiles * TILE))
  } else if (d.kind === 'arcade') {
    drawArcade(pen, x, floor, Math.round(d.tiles * TILE), d.height)
  } else if (d.kind === 'cottage') {
    drawCottage(pen, x, floor, Math.round(d.tiles * TILE), d.height, d.roof === 'red')
  } else if (d.kind === 'room') {
    drawRoom(pen, x, floor, Math.round(d.tiles * TILE), d.height, d.style)
  } else if (d.kind === 'barrels') {
    for (let i = 0; i < d.count; i++) drawBarrel(pen, x + 2 + i * 15, floor)
  } else if (d.kind === 'sacks') {
    for (let i = 0; i < d.count; i++) drawSack(pen, x + i * 12, floor)
  } else if (d.kind === 'signpost') {
    drawSignpost(pen, x, floor, d.points === 'left')
  } else if (d.kind === 'winch') {
    drawWinch(pen, x, floor)
  } else {
    const hub = pinwheelHub(d)
    pen.rect(hub.x, hub.y, 1, d.height, 'fence')
    pen.rect(hub.x + 1, hub.y, 1, d.height, 'fenceShade')
  }
}

/** The level's whole static play layer: decoration first, so the ground's own edge is always on top. */
export function meadowGrid(map: TileMap, kit: MeadowKit, pad: Pad = NO_PAD): MeadowGrid {
  const pen = new KitPen<MeadowInk>((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  for (const f of kit.fronts ?? []) drawFront(pen, f)
  for (const l of kit.laundry ?? []) drawLaundry(pen, l)
  for (const d of kit.decor ?? []) drawDecor(pen, d)
  for (const w of kit.windows ?? []) drawRoundWindow(pen, w)
  for (const d of kit.dials ?? []) drawDial(pen, d)
  for (const wheel of kit.wheels ?? []) drawFlume(pen, wheel)
  for (const f of kit.struts ?? []) drawStrut(pen, Math.round(f.col * TILE), f.row * TILE, f.reach, f.towards === 'left')
  for (const course of kit.water ?? []) drawWatercourse(pen, course)
  const air = airDistance(map)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      if (ch === QUESTION) continue
      if (isSolid(ch)) drawSolidCell(pen, map, col, row, kit, air)
      else if (isOneWay(ch)) drawPlank(pen, col, row)
    }
  }
  for (const a of kit.awnings ?? []) drawAwning(pen, a)
  for (const c of kit.clocks ?? []) drawClock(pen, c)
  return pen.grid
}

// ---------------------------------------------------------------------------------------------------
// Pinwheel heads
// ---------------------------------------------------------------------------------------------------

/** The head's box, an odd size so it has a centre pixel, and the steps of its quarter turn. */
export const PINWHEEL_SIZE = 15
export const PINWHEEL_FRAMES = 6
const PINWHEEL_KEYS: Readonly<Record<string, DecorInk>> = { r: 'poppy', b: 'butter', w: 'petalWhite', c: 'petalBlue', y: 'butterShade' }

/** One frame of the head: four curled petals, alternating colours, turned by `step` sixths of a quarter. */
export function pinwheelMask(step: number): readonly string[] {
  const mid = (PINWHEEL_SIZE - 1) / 2
  const petals = ['r', 'b', 'c', 'w']
  return Array.from({ length: PINWHEEL_SIZE }, (_, y) =>
    Array.from({ length: PINWHEEL_SIZE }, (_, x) => {
      const dx = x - mid
      const dy = y - mid
      const r = Math.hypot(dx, dy)
      if (r < 1.5) return 'y'
      // Each petal is a folded triangle: long on its leading edge, cut back along the fold.
      const turn = (Math.atan2(dy, dx) / (Math.PI / 2) - step / PINWHEEL_FRAMES + 8) % 4
      const within = turn - Math.floor(turn)
      return within < 0.74 && r < mid * (1.05 - 0.55 * within) ? petals[Math.floor(turn)] : CLEAR
    }).join(''),
  )
}

export function pinwheelColour(ch: string): string {
  return MEADOW_PAINT[PINWHEEL_KEYS[ch]]
}

// ---------------------------------------------------------------------------------------------------
// The water wheel
// ---------------------------------------------------------------------------------------------------

/** The wheel's reach to its bucket tips, its box, and the steps after which it looks the same again. */
export const WHEEL_R = 46
export const WHEEL_SIZE = WHEEL_R * 2 + 1
export const WHEEL_FRAMES = 12
const WHEEL_ARMS = 8
const WHEEL_BUCKETS = 16

/** One frame of the wheel: rim, arms and wet buckets, as decoration inks. It turns anticlockwise. */
export function waterWheelInk(step: number, x: number, y: number): DecorInk | null {
  const dx = x - WHEEL_R
  const dy = y - WHEEL_R
  const r = Math.hypot(dx, dy)
  if (r > WHEEL_R + 0.4) return null
  if (r < 3) return 'butter'
  if (r < 6) return 'timber'
  const arc = Math.PI * 2
  const angle = Math.atan2(dy, dx) + (step / WHEEL_FRAMES) * (arc / WHEEL_ARMS)
  // How far, in pixels, the point is from the nearest of `n` evenly spaced spokes.
  const off = (n: number): number => {
    const a = (((angle % (arc / n)) + arc / n) % (arc / n)) / (arc / n)
    return Math.min(a, 1 - a) * (arc / n) * r
  }
  if (r > 35 && r <= 39) return dx + dy < 0 ? 'timberLit' : 'timber'
  if (r > 39) return off(WHEEL_BUCKETS) < 1.8 ? 'timberLit' : r > 44 ? null : off(WHEEL_BUCKETS) < 4 ? 'water' : null
  if (r > 20 && r < 23) return 'brick'
  if (off(WHEEL_ARMS) < 1.7) return dx + dy < 0 ? 'timberLit' : 'timber'
  return null
}

/** The mill's wooden cogs are drawn at this reach; a step is a sixth of a tooth. */
export const COG_FRAMES = 6
/** A tooth's width along the rim, in pixels: cogs of any size mesh because they share it. */
const COG_TOOTH = 11

/** One frame of a cog of reach `r`: a toothed rim, four arms, an iron hub. */
export function cogInk(reach: number, step: number, x: number, y: number): DecorInk | null {
  const dx = x - reach
  const dy = y - reach
  const r = Math.hypot(dx, dy)
  if (r > reach) return null
  if (r < 3) return 'butter'
  if (r < 7) return 'chalkDeep'
  const teeth = 4 * Math.round((Math.PI * 2 * reach) / COG_TOOTH / 4)
  const turn = Math.atan2(dy, dx) / (Math.PI * 2) + step / COG_FRAMES / teeth
  const tooth = ((turn * teeth) % 1 + 1) % 1
  if (r > reach - 5) return tooth < 0.5 ? (dx + dy < 0 ? 'timberLit' : 'timber') : null
  if (r > reach - 12) return r > reach - 6.5 || r < reach - 10.5 ? 'brickShade' : dx + dy < 0 ? 'timberLit' : 'timber'
  // The arms stand still from step to step, so the eye follows the teeth; they are square to the frame.
  if (Math.min(Math.abs(dx), Math.abs(dy)) < 2.5) return dx + dy < 0 ? 'timberLit' : 'timber'
  return null
}

/** The height after which a fall repeats, so a scrolled strip meets itself. */
export const FALL_PERIOD = 96

/** One period of falling water, `w` px wide: a sheet of long threads, brightest in its middle. */
export function waterfallGrid(w: number): MeadowGrid {
  const pen = new KitPen<MeadowInk>(w, FALL_PERIOD, INDEX)
  pen.rect(0, 0, w, FALL_PERIOD, 'water')
  const thread = (i: number, ink: DecorInk, from: number, span: number): void => {
    const x = from + Math.floor(hash(i, 51) * span)
    const y = Math.floor(hash(i, 52) * FALL_PERIOD)
    const len = 14 + Math.floor(hash(i, 53) * 40)
    for (let j = 0; j < len; j++) pen.dot(x, (y + j) % FALL_PERIOD, ink)
  }
  for (let i = 0; i < w; i++) thread(i, 'waterShade', 1, w - 2)
  for (let i = 100; i < 100 + w * 1.6; i++) thread(i, 'waterLit', 2, w - 4)
  // Ragged edges: the sheet breaks up where it meets the air.
  for (let y = 0; y < FALL_PERIOD; y++) {
    for (const [x, side] of [[0, 1], [w - 1, 2]] as const) {
      if (hash(y >> 3, side) > 0.55) pen.wipe(x, y)
      else pen.dot(x, y, 'waterLit')
    }
  }
  return pen.grid
}
