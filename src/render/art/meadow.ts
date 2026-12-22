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

import type { ArchSpan, Decor, MeadowKit, TileRegion } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { CLEAR } from './mask.ts'
import { MEADOW_PAINT, MEADOW_TERRAIN, type InkName, type Palette } from './palette.ts'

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

export interface MeadowGrid {
  readonly w: number
  readonly h: number
  readonly data: Uint8Array
}

/** A deterministic hash of two integers in [0, 1): the art varies by place, never by run. */
function hash(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

class Pen {
  readonly grid: MeadowGrid
  constructor(w: number, h: number) {
    this.grid = { w, h, data: new Uint8Array(w * h) }
  }

  dot(x: number, y: number, ink: MeadowInk): void {
    const px = Math.round(x)
    const py = Math.round(y)
    if (px < 0 || py < 0 || px >= this.grid.w || py >= this.grid.h) return
    this.grid.data[py * this.grid.w + px] = INDEX.get(ink) ?? 0
  }

  rect(x: number, y: number, w: number, h: number, ink: MeadowInk): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, ink)
  }

  wipe(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.grid.w || y >= this.grid.h) return
    this.grid.data[y * this.grid.w + x] = 0
  }
}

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
  stone: readonly TileRegion[],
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
  const isStone = inRegion(stone, col, row)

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
      else pen.dot(x, y, soil(x, y, air[y * map.cols * TILE + x]))
    }
  }
  if (up && !isStone) drawBlades(pen, col, row, left, right)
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

function drawDecor(pen: Pen, d: Decor): void {
  if (d.kind === 'arch') {
    drawArch(pen, d)
    return
  }
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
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
  } else {
    const hub = pinwheelHub(d)
    pen.rect(hub.x, hub.y, 1, d.height, 'fence')
    pen.rect(hub.x + 1, hub.y, 1, d.height, 'fenceShade')
  }
}

/** The level's whole static play layer: decoration first, so the ground's own edge is always on top. */
export function meadowGrid(map: TileMap, kit: MeadowKit): MeadowGrid {
  const pen = new Pen(map.cols * TILE, map.rows * TILE)
  for (const d of kit.decor ?? []) drawDecor(pen, d)
  const air = airDistance(map)
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (ch === QUESTION) continue
      if (isSolid(ch)) drawSolidCell(pen, map, col, row, kit.stone ?? [], air)
      else if (isOneWay(ch)) drawPlank(pen, col, row)
    }
  }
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
