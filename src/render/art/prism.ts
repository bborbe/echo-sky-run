// Prism Hollow's play layer: fractured basalt and what grows on it, as one grid of palette indices.
//
// The other worlds mark a solid with a dark edge. Down here the dark is behind everything, so the rule is
// turned over: every surface Pip can stand on carries one bright line, `lip`, and nothing else in the
// kit is drawn in that colour. Below the line the rock is darker than the cavern behind it, so the
// ground reads as a silhouette even with the colours taken away.

import type { ArtKit, CrystalPane, CrystalTint, PrismDecor, PrismKit, PrismShaft } from '../../levels/art-kit.ts'
import type { Enemy } from '../../game/enemies.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { airDistance } from './meadow.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof PRISM_TERRAIN
type DecorInk = keyof typeof PRISM_PAINT
type PrismInk = 'outline' | TerrainInk | DecorInk
type Pen = KitPen<PrismInk>

const TERRAIN_INKS = Object.keys(PRISM_TERRAIN) as TerrainInk[]
const DECOR_INKS = Object.keys(PRISM_PAINT) as DecorInk[]
const INKS: readonly PrismInk[] = ['outline', ...TERRAIN_INKS, ...DECOR_INKS]
const INDEX = new Map<PrismInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = TERRAIN_INKS.length + 2

/** True when a grid value is a decoration colour — never a terrain one. */
export function isPrismDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value in the level's palette. Entry 0 is unused. */
export function prismColours(palette: Palette): readonly string[] {
  const own: Readonly<Record<string, string>> = { ...PRISM_TERRAIN, ...PRISM_PAINT }
  return ['#000000', palette.outline, ...INKS.slice(1).map((name) => own[name])]
}

/** True for a kit of this look, so a painter can narrow a level's kit. */
export function isPrism(kit: ArtKit | undefined): kit is PrismKit {
  return kit?.name === 'prism-hollow'
}

/** True when this room asks for the warm amber light in the well whose gate stands at `gateCol`. */
export function prismWarmWell(kit: ArtKit | undefined, gateCol: number): boolean {
  return isPrism(kit) && (kit.warmWells?.includes(gateCol) ?? false)
}

/** True when this room asks for the climbing-light cue in the well whose gate stands at `gateCol`. */
export function prismWakeWell(kit: ArtKit | undefined, gateCol: number): boolean {
  return isPrism(kit) && (kit.wakeWells?.includes(gateCol) ?? false)
}

/** True when this room asks for the `SUPER` sign at the midpoint flag. */
export function prismSuperSign(kit: ArtKit | undefined): boolean {
  return isPrism(kit) && kit.superSign === true
}

// ---------------------------------------------------------------------------------------------------
// Basalt
// ---------------------------------------------------------------------------------------------------

/** The share of cracks in the rock that glow with crystal. */
const VEINS = 0.34

/** Basalt cools into upright columns about this wide, each broken across at its own heights. */
const COLUMN_W = 11
const BREAK_H = 19

interface Column {
  readonly id: number
  readonly u: number
  readonly w: number
}
function columnAt(x: number): Column {
  const start = (i: number): number => i * COLUMN_W + Math.floor(hash(i, 5) * 5)
  let id = Math.floor(x / COLUMN_W)
  if (x < start(id)) id--
  return { id, u: x - start(id), w: start(id + 1) - start(id) }
}

/** The fracture lattice: large tilted plates. `seam` is near 0 on the crack between two of them. */
const PLATE_W = 58
const PLATE_H = 40
function plateAt(x: number, y: number): { readonly seam: number; readonly id: number } {
  const cx = Math.floor(x / PLATE_W)
  const cy = Math.floor(y / PLATE_H)
  let best = Infinity
  let second = Infinity
  let id = 0
  let other = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i
      const gy = cy + j
      const ex = (x - (gx + 0.15 + 0.7 * hash(gx, gy * 2 + 9)) * PLATE_W) / PLATE_H
      const ey = (y - (gy + 0.15 + 0.7 * hash(gx * 2 + 9, gy)) * PLATE_H) / PLATE_H
      const d = Math.hypot(ex, ey)
      if (d < best) {
        second = best
        other = id
        best = d
        id = hash(gx + 411, gy + 97)
      } else if (d < second) {
        second = d
        other = hash(gx + 411, gy + 97)
      }
    }
  }
  // One value per pair of plates, so a crack glows along its whole length or not at all.
  return { seam: (second - best) * PLATE_H, id: (id + other) % 1 }
}

/** The rock's own colour, `depth` px from the nearest open air. */
function basalt(x: number, y: number, depth: number): TerrainInk {
  const plate = plateAt(x, y)
  if (plate.seam < 1.1) return plate.id < VEINS && depth < 74 ? (plate.seam < 0.6 ? 'veinLit' : 'vein') : 'crack'
  const col = columnAt(x)
  // A break slopes one way or the other across its column.
  const slope = hash(col.id, 13) > 0.5 ? 0.45 : -0.45
  const v = y + col.u * slope + hash(col.id, 29) * BREAK_H * 3
  const block = Math.floor(v / BREAK_H)
  const lv = v - block * BREAK_H
  const deep = depth > 34 + 16 * hash(col.id, block)
  if (col.u === 0) return deep ? 'crack' : 'basaltDeep'
  if (lv < 1) return deep ? 'basaltDeep' : 'crack'
  const tone = hash(col.id + 3, block)
  if (deep) return tone > 0.78 && lv < 2 ? 'basalt' : tone > 0.5 ? 'basaltDark' : 'basaltDeep'
  if (lv < 2 || col.u === 1) return 'basaltLit'
  if (col.u >= col.w - 2) return 'basaltDark'
  return tone > 0.74 ? 'basaltLit' : tone < 0.26 ? 'basaltDark' : 'basalt'
}

/** One solid cell. The crust follows the walking surface; everything under it is broken columns. */
function drawBasaltCell(pen: Pen, map: TileMap, col: number, row: number, air: Float32Array): void {
  // Past the map's edge counts as solid: the rock runs off the view instead of ending in a cliff.
  const open = (c: number, r: number): boolean =>
    c >= 0 && c < map.cols && r >= 0 && r < map.rows && !isSolid(tileAt(map, c, r))
  const up = open(col, row - 1)
  const down = open(col, row + 1)
  const left = open(col - 1, row)
  const right = open(col + 1, row)
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const x = col * TILE + lx
      const y = row * TILE + ly
      const side = Math.min(left ? lx : TILE, right ? TILE - 1 - lx : TILE)
      const bottom = down ? TILE - 1 - ly : TILE
      if ((up && side + ly === 0) || (down && side + bottom < 2)) {
        pen.wipe(x, y)
        continue
      }
      if (up && ly < 7) {
        // The crust: the bright line, then facets that break off at uneven depths.
        const chip = Math.floor(x / 5)
        const thick = 3 + Math.floor(hash(chip, row + 3) * 4) + (side < 3 ? 1 : 0)
        if (ly === 0) pen.dot(x, y, 'lip')
        else if (ly < thick) pen.dot(x, y, ly === thick - 1 || x % 5 === 4 ? 'crustDark' : hash(chip, 77) > 0.72 && ly === 1 ? 'lip' : 'crust')
        else pen.dot(x, y, ly === thick ? 'crack' : 'basaltDark')
        continue
      }
      if (side === 0 || bottom === 0) pen.dot(x, y, 'outline')
      else if (side === 1 && left && lx === 1) pen.dot(x, y, 'basaltLit')
      else if (bottom <= 2) pen.dot(x, y, bottom === 1 ? 'basaltDark' : 'basaltLit')
      else pen.dot(x, y, basalt(x, y, air[y * map.cols * TILE + Math.max(0, Math.min(map.cols * TILE - 1, x))]))
    }
  }
  if (down) {
    // Broken column ends under an overhang: at most `DRIP` px, too short to be read as anything to touch.
    for (let lx = left ? 2 : 0; lx < TILE - (right ? 2 : 0); lx++) {
      const c = columnAt(col * TILE + lx)
      const len = Math.floor(hash(c.id, row + 51) * (DRIP + 1)) - (c.u === 0 ? 2 : 0)
      for (let j = 0; j < len; j++) pen.dot(col * TILE + lx, (row + 1) * TILE + j, j === len - 1 ? 'outline' : 'basaltDark')
    }
  }
}

/** How deep a crystal pane is set into its wall. */
const PANE_W = 7
/**
 * A pane of cut crystal in one side of a basalt wall, in the colours of the one-way slabs: whole where the rock
 * round it is cracked, its ends cut slanting into the rock. Drawn over the wall's own cells.
 */
function drawPane(pen: Pen, pane: CrystalPane): void {
  const top = pane.fromRow * TILE
  const foot = (pane.toRow + 1) * TILE
  for (let y = top; y < foot; y++) {
    const w = Math.min(PANE_W, y - top + 1, foot - y)
    for (let k = 0; k < w; k++) {
      // `k` counts in from the wall's own dark edge.
      const x = pane.side === 'right' ? (pane.col + 1) * TILE - 2 - k : pane.col * TILE + 1 + k
      // Long faces of uneven height, a short glint on every other one.
      const face = Math.floor((y + k * 3) / 37)
      const at = (y + k * 3) % 37
      const tone = hash(face, pane.col)
      pen.dot(x, y, k === w - 1 ? 'crack' : k === 2 && face % 2 === 0 && at < 9 ? 'lip' : k === 0 ? 'slabLit' : tone > 0.55 ? 'crust' : tone > 0.25 ? 'slab' : 'crustDark')
    }
  }
}

/** The teeth of a broken floor: how far under it each starts, how far it reaches out, and how tall it is. */
const TEETH: readonly (readonly [number, number, number])[] = [[6, 10, 13], [21, 6, 9], [32, 9, 13], [48, 5, 9], [59, 7, 11]]
/** The cracks in the rock beside it, as steps away from the hole and down. */
const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 5], [6, 8], [10, 14], [17, 16], [22, 23]],
  [[0, 20], [5, 19], [9, 25], [15, 28]],
  [[12, 1], [10, 6], [13, 11]],
]
/** The broken edge of a hole that has no ground: teeth of rock in its mouth and lit cracks in the floor beside it. */
function drawBrokenEdge(pen: Pen, map: TileMap, shaft: PrismShaft): void {
  const y0 = shaft.fromRow * TILE
  for (const side of [-1, 1] as const) {
    // The first px of air on this side, counting towards the middle of the hole.
    const wall = side < 0 ? shaft.fromCol * TILE : (shaft.toCol + 1) * TILE - 1
    for (const [i, [down, reach, h]] of TEETH.entries()) {
      const long = Math.max(3, reach - (side < 0 ? (i % 2) * 3 : 0))
      const from = y0 + down + (side < 0 ? 5 : 0)
      for (let j = 0; j < h; j++) {
        // A splinter pointing down into the dark. Its upper side is as dark as the rock, so that nothing in the
        // hole looks like a place to stand; the cold light catches its point from below.
        const w = Math.round(long * (j < 4 ? (j + 1) / 4 : 1 - (j - 4) / (h - 4)))
        for (let k = 0; k < w; k++) pen.dot(wall - side * k, from + j, k < w - 1 ? (j < 3 ? 'basalt' : 'basaltDark') : j < 4 ? 'basaltLit' : 'violet')
      }
    }
    if (!isSolid(tileAt(map, side < 0 ? shaft.fromCol - 1 : shaft.toCol + 1, shaft.fromRow))) continue
    for (const line of CRACKS) {
      for (let n = 1; n < line.length; n++) {
        const [ax, ay] = line[n - 1]
        const [bx, by] = line[n]
        const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay))
        for (let t = 0; t <= steps; t++) {
          const x = wall + side * (1 + Math.round(ax + ((bx - ax) * t) / steps))
          const y = y0 + Math.round(ay + ((by - ay) * t) / steps)
          pen.dot(x, y + 1, 'crack')
          pen.dot(x, y, n === 1 ? 'violetLit' : 'violet')
        }
      }
    }
  }
}

/** How far a broken column end may hang below the rock it belongs to. */
export const DRIP = 4

/** A one-way tile: a sawn slab of crystal, with the same bright line on top as the rock. */
function drawSlab(pen: Pen, map: TileMap, col: number, row: number): void {
  const x = col * TILE
  const y = row * TILE
  for (let lx = 0; lx < TILE; lx++) {
    const facet = Math.floor((x + lx) / 6)
    pen.dot(x + lx, y, 'lip')
    pen.dot(x + lx, y + 1, 'slabLit')
    pen.dot(x + lx, y + 2, facet % 3 === 0 ? 'slabLit' : 'slab')
    pen.dot(x + lx, y + 3, 'slab')
    pen.dot(x + lx, y + 4, (x + lx) % 6 === 5 ? 'outline' : 'crustDark')
    pen.dot(x + lx, y + 5, 'outline')
  }
  if (!isOneWay(tileAt(map, col - 1, row))) pen.rect(x, y + 1, 1, 5, 'outline')
  if (!isOneWay(tileAt(map, col + 1, row))) pen.rect(x + TILE - 1, y + 1, 1, 5, 'outline')
}

// ---------------------------------------------------------------------------------------------------
// What grows and hangs there
// ---------------------------------------------------------------------------------------------------

const FACES: Readonly<Record<CrystalTint, readonly [DecorInk, DecorInk, DecorInk]>> = {
  rose: ['roseLit', 'rose', 'roseDeep'],
  cyan: ['cyanLit', 'cyan', 'cyanDeep'],
  violet: ['violetLit', 'violet', 'violetDeep'],
  amber: ['amberLit', 'amber', 'amberDeep'],
}

/** A muted crystal's faces: the cavern's own basalt rock, so it reads as rock and never as a gem or a spike. */
const STONE: readonly [DecorInk, DecorInk, DecorInk] = ['stoneLit', 'stone', 'stoneDeep']

/**
 * One six-sided crystal from its root, leaning by `lean` (radians), `dir` -1 up or 1 down: a lit face, a
 * middle face and a shaded one, meeting in a point that sits off centre as a real one does. `stone` draws
 * it as the muted rock crystal of a cluster on the running line: a blunt, flat-topped lump that never reads
 * as a spike.
 */
function drawCrystal(pen: Pen, x: number, y: number, len: number, w: number, lean: number, dir: 1 | -1, tint: CrystalTint, stone = false): void {
  const [lit, mid, deep] = stone ? STONE : FACES[tint]
  const sin = Math.sin(lean)
  const cos = Math.cos(lean)
  const tip = stone ? Math.min(len * 0.2, w * 0.5) : Math.min(len * 0.45, w * 1.1)
  // A muted rock crystal keeps its top broad instead of narrowing to a point.
  const flat = stone ? 0.55 : 0
  for (let t = 0; t <= len; t += 0.5) {
    const taper = t > len - tip ? Math.max(flat, (len - t) / tip) : 1
    for (let s = -w / 2; s <= w / 2; s += 0.5) {
      // The point leans towards the lit side.
      const off = s + (1 - taper) * w * 0.12
      if (off < (-w / 2) * taper || off > (w / 2) * taper) continue
      const across = off / (w * Math.max(taper, 0.2))
      const ink = t < 2 ? deep : across < -0.18 ? lit : across < 0.2 ? mid : deep
      pen.dot(x + t * sin + s * cos, y + dir * t * cos - dir * s * sin, ink)
    }
  }
}

/** A cluster: the tall one in the middle, smaller ones fanning out, back row first. */
function drawCluster(pen: Pen, x: number, y: number, h: number, tint: CrystalTint, stone = false): void {
  const second: CrystalTint = tint === 'violet' ? 'rose' : tint === 'amber' ? 'amber' : 'violet'
  const fan: readonly (readonly [number, number, number, CrystalTint])[] = [
    [-0.24, 0.72, -0.34, second],
    [0.26, 0.62, 0.42, second],
    [0, 1, 0.06, tint],
    [-0.34, 0.42, -0.62, tint],
    [0.16, 0.48, 0.3, tint],
    [0.38, 0.3, 0.8, tint],
  ]
  for (const [at, size, lean, hue] of fan) {
    const jitter = (hash(Math.round(x + at * 40), y) - 0.5) * 0.16
    drawCrystal(pen, x + at * h * 0.6, y, h * size, Math.max(3, h * size * 0.27), lean + jitter, -1, hue, stone)
  }
}

/** One glowcap: a curved stem, lit gills, a domed cap with pale spots. */
function drawGlowcap(pen: Pen, x: number, floor: number, h: number, r: number, bend: number): void {
  const top = floor - h
  for (let j = 0; j < h; j++) {
    const cx = x + Math.round(bend * (j / h) ** 2)
    pen.dot(cx, floor - 1 - j, 'stem')
    if (r > 3) pen.dot(cx + 1, floor - 1 - j, 'stemShade')
  }
  const cx = x + bend
  const dome = Math.max(3, Math.round(r * 0.95))
  for (let v = 0; v <= dome; v++) {
    const half = Math.round(r * Math.sqrt(1 - (v / (dome + 0.6)) ** 2))
    for (let u = -half; u <= half; u++) {
      const ink = v === 0 ? (Math.abs(u) === half ? 'capShade' : 'gill') : u > half - 2 ? 'capShade' : u < -half * 0.2 && v > dome * 0.45 ? 'capLit' : 'cap'
      pen.dot(cx + u, top - v, ink)
    }
  }
  if (r > 3) {
    pen.dot(cx + 1, top - 2, 'gill')
    pen.dot(cx - Math.round(r / 2), top - 2, 'gill')
  }
}

/** Glowcap `i` of a family, as [x offset, height, cap radius, bend]: one tall, the rest at its foot. */
function capOf(d: Extract<PrismDecor, { kind: 'glowcaps' }>, i: number): readonly [number, number, number, number] {
  const n = hash(Math.round(d.col * 8) + i * 5, d.floorRow)
  const share = i === 0 ? 1 : 0.32 + 0.36 * n
  const h = Math.max(4, Math.round(d.height * share))
  const side = i % 2 === 0 ? 1 : -1
  const at = i === 0 ? 0 : side * (4 + Math.ceil(i / 2) * 6 + Math.round(n * 2))
  return [at, h, Math.max(2, Math.round(2 + h * 0.24)), i === 0 ? Math.round(n * 4) - 2 : side]
}

/** Links face-on and edge-on by turns, `length` px down from `y`. */
function drawChain(pen: Pen, x: number, y: number, length: number): void {
  for (let j = 0; j < length; j++) {
    const v = j % 8
    if (v < 5) {
      if (v === 0 || v === 4) pen.dot(x, y + j, v === 0 ? 'chainLit' : 'chainShade')
      else {
        pen.dot(x - 1, y + j, 'chainLit')
        pen.dot(x + 1, y + j, 'chain')
      }
    } else pen.dot(x, y + j, 'chain')
  }
}

/** A crystal in an iron collar, hanging point down on the end of its chain. */
const LAMP_H = 15
function drawLamp(pen: Pen, x: number, y: number, tint: CrystalTint): void {
  drawCrystal(pen, x, y + 2, LAMP_H - 2, 7, 0, 1, tint)
  pen.rect(x - 3, y, 7, 3, 'chain')
  pen.rect(x - 3, y, 7, 1, 'chainLit')
}

function drawDecor(pen: Pen, d: PrismDecor): void {
  const x = Math.round(d.col * TILE)
  if (d.kind === 'glowcaps') {
    const caps = Array.from({ length: d.count }, (_, i) => capOf(d, i))
    for (const [at, h, r, bend] of [...caps].reverse()) drawGlowcap(pen, x + at, d.floorRow * TILE, h, r, bend)
  } else if (d.kind === 'crystals') drawCluster(pen, x, d.floorRow * TILE, d.height, d.tint, d.muted === true)
  else if (d.kind === 'chain') {
    const top = (d.row + 1) * TILE
    drawChain(pen, x, top, d.length)
    if (d.lamp !== undefined) drawLamp(pen, x, top + d.length, d.lamp)
  } else {
    const w = Math.round(d.tiles * TILE)
    for (const at of [5, w - 6]) {
      drawChain(pen, x + at, 0, d.row * TILE - 2)
      pen.rect(x + at - 2, d.row * TILE - 3, 5, 3, 'chain')
      pen.rect(x + at - 2, d.row * TILE - 3, 5, 1, 'chainLit')
    }
  }
}

/** The level's whole static play layer: decoration first, so a solid's own edge is always on top. */
export function prismGrid(map: TileMap, kit: PrismKit, pad: Pad = NO_PAD): KitGrid {
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  for (const d of kit.decor ?? []) drawDecor(pen, d)
  const air = airDistance(map)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      if (ch === QUESTION) continue
      if (isSolid(ch)) drawBasaltCell(pen, map, col, row, air)
      else if (isOneWay(ch)) drawSlab(pen, map, col, row)
    }
  }
  for (const pane of kit.crystalPanes ?? []) drawPane(pen, pane)
  for (const shaft of kit.shafts ?? []) if (shaft.end === 'void') drawBrokenEdge(pen, map, shaft)
  return pen.grid
}

// ---------------------------------------------------------------------------------------------------
// Light
// ---------------------------------------------------------------------------------------------------

/** Something that shines, in level pixels: its centre, how far its light reaches, and its colour. */
export interface PrismLight {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly colour: string
}

/** Every light the kit's decoration gives. Chains without a lamp, and muted crystals on the running line, give none. */
export function prismLights(kit: PrismKit): readonly PrismLight[] {
  const P = PRISM_PAINT
  return (kit.decor ?? []).flatMap((d): PrismLight[] => {
    const x = Math.round(d.col * TILE)
    if (d.kind === 'glowcaps') return [{ x, y: d.floorRow * TILE - d.height, r: 16 + d.height, colour: P.cap }]
    if (d.kind === 'crystals') return d.muted === true ? [] : [{ x, y: d.floorRow * TILE - Math.round(d.height * 0.45), r: 10 + d.height, colour: P[d.tint] }]
    if (d.kind === 'chain' && d.lamp !== undefined) return [{ x, y: (d.row + 1) * TILE + d.length + 8, r: 40, colour: P[d.lamp] }]
    return []
  })
}

/** An enemy's light: the glow behind it, and the colour of the thin rim round its sprite. */
export interface EnemyLight extends PrismLight {
  readonly rim: string
}

/**
 * The light on an enemy down here. Its own dark outline is lost against the cavern, so every enemy carries
 * a pale rim; one that announces an attack, or is making it, flares: a wide rose glow that swells twice in
 * the time of a short announcement, and a rim that flashes white.
 */
export function prismEnemyGlow(enemy: Enemy, tick: number, palette: Palette): EnemyLight {
  const x = Math.round(enemy.x + enemy.w / 2)
  const y = Math.round(enemy.y + enemy.h / 2)
  // A Spike-Beetle carries the cave's warning colour: its thorns are not a place to land.
  if (enemy.kind === 'spike-beetle') return { x, y, r: 26, colour: PRISM_PAINT.cap, rim: PRISM_PAINT.roseLit }
  if (!isAlert(enemy)) return { x, y, r: 24, colour: PRISM_PAINT.violetLit, rim: PRISM_PAINT.violetLit }
  const beat = Math.floor(tick / 4) % 4
  return { x, y, r: 36 + 4 * (beat === 3 ? 1 : beat), colour: palette.glowRose, rim: beat % 2 === 0 ? palette.white : palette.roseLight }
}

/** True from the first frame of an enemy's announcement to the end of the attack it announces. */
function isAlert(enemy: Enemy): boolean {
  if (enemy.kind === 'glow-bat') return enemy.batState === 'announce' || enemy.batState === 'dive'
  return enemy.kind === 'mirror-slime' && (enemy.slimeState === 'announce' || enemy.slimeState === 'leap')
}

/** A sprite's silhouette grown by one pixel on every side, in one colour: drawn behind it, a rim light. */
export function paintRim(img: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width + 2
  canvas.height = img.height + 2
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) ctx.drawImage(img, dx, dy)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}
