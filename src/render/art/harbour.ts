// Brasswater Harbour's play layer: the docks, the cargo and the dockside, as one grid of palette indices.
//
// The same contract as the meadow's (`meadow.ts`), kept by the same kind of tests: every solid is drawn
// over its whole box and carries a dark edge; decoration carries none and shares no colour with a solid.
//
// What is under Pip's feet is read by depth below the walking surface, column by column: weathered
// boards, then the navy girder that carries them with its brass rivets, then timber sheet piling down
// to a weeded foot. A dock one tile thick is boards and girder alone, with open water under it.

import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit, Basin, CargoCrate, Hatch, HarbourDecor, HarbourKit, Sail, Shallows, ShipBuild, TileRegion, WinchHouse } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { ECHO_SWITCH, ONEWAY, QUESTION, isOneWay, isRigging, isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { SHIP_FIT, drawLaunchTop, drawSteamerTop } from './departure.ts'
import { drawAloft, drawCrane, drawDavit, drawSheerlegs, paintSail } from './harbour-ship.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W } from './font.ts'
import { hash, Pen as KitPen, type KitGrid, edgeColOf, NO_PAD, type Pad } from './kit-grid.ts'
import { CLEAR } from './mask.ts'
import { HARBOUR_PAINT, HARBOUR_TERRAIN, INK, type Palette } from './palette.ts'

type TerrainInk = keyof typeof HARBOUR_TERRAIN
export type DecorInk = keyof typeof HARBOUR_PAINT
type HarbourInk = 'outline' | TerrainInk | DecorInk
type Pen = KitPen<HarbourInk>
/** What a file beside this one draws with. */
export type HarbourPen = Pick<Pen, 'dot' | 'rect'>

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

/** Whether a solid cell is drawn as something else than dock: a crate, a ship's side, a sea or basin floor. */
type Taken = (col: number, row: number) => boolean

/** A low dock's boards at low tide: dark and wet, with a band of weed where the water lies. */
function wetBoard(x: number, depth: number): HarbourInk {
  if (depth === 0) return 'outline'
  const plank = Math.floor(x / 10)
  if (x === plank * 10 + Math.floor(hash(plank, 5) * 3)) return 'seam'
  if (depth === 1) return hash(x >> 1, 5) > 0.5 ? 'weed' : 'boardShade'
  if (depth === BOARDS - 1) return 'seam'
  if (depth === 2 && hash(plank, 29) > 0.6) return 'weed'
  return hash(plank, 17) > 0.6 ? 'board' : 'boardShade'
}

/** One solid cell of dock: every pixel by its depth below the surface of its own column. */
function drawDockCell(pen: Pen, map: TileMap, col: number, row: number, taken: Taken, wet = false): void {
  const dock = (c: number, r: number): boolean => {
    // A wall goes on above the top row without end (`tileAt`); a dock is drawn with its surface there.
    if (r < 0) return false
    // Past the map's sides the dock runs on, instead of ending in a cliff.
    const inside = Math.max(0, Math.min(map.cols - 1, c))
    const ch = tileAt(map, inside, r)
    // A `?` block is solid but no dock: it stands on the boards, and hangs clear of what is under it.
    return isSolid(ch) && ch !== QUESTION && !taken(inside, r)
  }
  const surface = (c: number): number => {
    let top = row
    while (dock(c, top - 1)) top--
    return top
  }
  const top = surface(col)
  let foot = row
  while (dock(col, foot + 1)) foot++
  // A column outside the map continues its edge column's surface: the dock runs on without a new top.
  const up = row === top && (row === 0 || !isSolid(tileAt(map, edgeColOf(col, map.cols), row - 1)))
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
      else if (depth < BOARDS) pen.dot(x, y, wet ? wetBoard(x, depth) : board(x, depth))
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

/**
 * The ferry line's own container, the one that carries Pip over: cream boards in a navy frame with brass
 * corners, and an arrow on its side that says which way it goes: over to him, or, on the tall load, up.
 */
function drawFerryContainer(pen: Pen, w: number, h: number): void {
  const mid = Math.floor(h / 2)
  const tip = Math.floor(w / 2) + 20
  const tall = h > w
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, w - 1 - u)
      const end = Math.min(v, h - 1 - v)
      const rim = Math.min(side, end)
      if (side + end === 0) continue
      const off = Math.abs(v + 0.5 - mid)
      // The arrow's head, and the shaft behind it.
      const head = u <= tip && u > tip - 14 && off < (tip - u) * 0.72 + 0.6
      const shaft = u <= tip - 14 && u > tip - 40 && off < 3
      // The tall one is the load that is lifted: arrow heads up its side, and a joint half way.
      const wing = Math.abs(u + 0.5 - w / 2)
      const up = tall && wing < 13 && ((v - Math.floor(wing) + h) % 24) < 7 && v > 12 && v < h - 10
      let ink: HarbourInk
      if (rim === 0) ink = 'outline'
      else if (side <= 6 && end <= 6) ink = side === 6 || end === 6 ? 'girderDark' : side === 3 && end === 3 ? 'seam' : v < mid && end <= 2 ? 'rivetLit' : 'rivet'
      else if (rim <= 4) ink = v === 1 ? 'girderLit' : rim === 4 ? 'girderDark' : 'girder'
      else if (tall && (v === mid || v === mid + 1)) ink = v === mid ? 'girderLit' : 'girderDark'
      else if (tall ? up : head || shaft) ink = v < mid - 1 ? 'girderLit' : 'girder'
      else ink = (u - 5) % 8 === 7 ? 'board' : v === 5 || v === 6 ? 'board' : 'boardLit'
      pen.dot(u, v, ink)
    }
  }
}

/**
 * One great crate: a framed box of boards with a cross brace, brass at its corners. A corner is cut only
 * where the crate really ends in open air (`solid` answers by tile): against a dock or another crate a cut
 * corner would be a hole with sky in it.
 */
function drawCrate(pen: Pen, r: CargoCrate, solid: (col: number, row: number) => boolean): void {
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
      if (side + end === 0) {
        const right = u > 0
        const low = v > 0
        const beside = solid(right ? r.toCol + 1 : r.fromCol - 1, low ? r.toRow : r.fromRow)
        const beyond = solid(right ? r.toCol : r.fromCol, low ? r.toRow + 1 : r.fromRow - 1)
        if (!beside && !beyond) continue
      }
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

// ---------------------------------------------------------------------------------------------------
// A ship's side, the shallows and a dry dock
// ---------------------------------------------------------------------------------------------------

const STRAKE_H = 3
/** The plates' height and length, and the px from the deck to the pale line over her bottom paint. */
const PLATE_H = 22
const PLATE_W = 44
const BOOT_TOP = 104
const BOOT_H = 5
/** Her portholes: how far under the deck, how far apart, and their reach. */
const PORT = { v: 26, step: 32, from: 30, r: 6 } as const
/** The anchor at her hawse, `#` brass, `o` its dark edge. */
const ANCHOR: readonly string[] = [
  '.....oooo.....',
  '.....o##o.....',
  '.....oooo.....',
  '...oooooooo...',
  '...o######o...',
  '...oooooooo...',
  '.....o##o.....',
  '.....o##o.....',
  '.....o##o.....',
  'oo...o##o...oo',
  'o#o..o##o..o#o',
  'o##ooo##ooo##o',
  '.o##########o.',
  '..oo######oo..',
  '....oooooo....',
]
const ANCHOR_AT = { u: 10, v: 46 } as const

/** What stands on her plating at `u`, `v`, or null for the plates themselves. */
function hullFitting(u: number, v: number, w: number): HarbourInk | null {
  const mark = ANCHOR[v - ANCHOR_AT.v]?.[u - ANCHOR_AT.u]
  if (mark === '#') return v % 3 === 0 ? 'rivetLit' : 'rivet'
  if (mark === 'o') return 'girderDark'
  const i = Math.round((u - PORT.from) / PORT.step)
  const cx = PORT.from + i * PORT.step
  if (i < 0 || cx + PORT.r > w) return null
  const r = Math.hypot(u - cx, v - PORT.v)
  if (r > PORT.r + 0.4) return null
  if (r > PORT.r - 0.6) return 'girderDark'
  if (r > PORT.r - 2.4) return v < PORT.v ? 'rivetLit' : 'rivet'
  return u - cx < v - PORT.v ? 'crateLit' : 'rivetLit'
}

/**
 * A ship lying alongside: her deck is the dock's own boards, under it a brass strake, riveted navy plates
 * with lit portholes and her anchor, a pale line, and the teal of her bottom, weeded at the foot.
 */
function drawHull(pen: Pen, map: TileMap, r: TileRegion): void {
  const x0 = r.fromCol * TILE
  const y0 = r.fromRow * TILE
  const w = (r.toCol - r.fromCol + 1) * TILE
  const h = (r.toRow - r.fromRow + 1) * TILE
  // Past the map's side she goes on, so she has no edge there.
  const ends = r.toCol < map.cols - 1
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, ends ? w - 1 - u : TILE)
      if (side + v === 0) continue
      const row = Math.floor(v / PLATE_H)
      const seam = (u + (row % 2) * (PLATE_W / 2)) % PLATE_W
      const fromFoot = h - 1 - v
      let ink: HarbourInk
      if (side === 0 || v === 0 || fromFoot === 0) ink = 'outline'
      else if (v < BOARDS) ink = side <= 3 ? (v === 1 ? 'rivetLit' : side === 3 ? 'seam' : 'rivet') : board(x0 + u, v)
      else if (v < BOARDS + STRAKE_H) ink = v === BOARDS ? 'rivetLit' : v === BOARDS + 1 ? 'rivet' : 'girderDark'
      else if (v < BOOT_TOP) {
        const plate = v % PLATE_H
        ink =
          hullFitting(u, v, w) ??
          (plate === 0 || seam === 0
            ? 'girderDark'
            : plate === 1 || seam === 1
              ? 'girderLit'
              : (seam === 4 || seam === PLATE_W - 4) && plate % 5 === 3
                ? 'rivet'
                : 'girder')
      } else if (v < BOOT_TOP + BOOT_H) ink = v === BOOT_TOP + BOOT_H - 1 ? 'boardShade' : 'boardLit'
      else {
        const weed = 5 + Math.floor(hash(Math.floor((x0 + u) / 5), 91) * 12)
        ink = fromFoot < weed ? 'weed' : v % PLATE_H === 0 || seam === 0 ? 'tealDark' : v % PLATE_H === 1 ? 'tealLit' : 'teal'
      }
      pen.dot(x0 + u, y0 + v, ink)
    }
  }
}

/** Where the water stands on a breakwater, in px under its top: the dock's own height over the sea. */
const MOLE_WATER = TILE + 21
const MOLE_COURSE = 13

/** A breakwater: a pale worn coping to walk on, and under it courses of dressed stone, dark and weeded below the waterline. */
function drawMole(pen: Pen, r: TileRegion): void {
  const x0 = r.fromCol * TILE
  const y0 = r.fromRow * TILE
  const w = (r.toCol - r.fromCol + 1) * TILE
  const h = (r.toRow - r.fromRow + 1) * TILE
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, w - 1 - u)
      if (side + v === 0) continue
      let ink: HarbourInk
      if (side === 0 || v === 0 || v === h - 1) ink = 'outline'
      else if (v < BOARDS + 1) {
        const joint = (u + 9) % 32 === 0
        ink = v === BOARDS ? 'seam' : joint ? 'stoneShade' : v === BOARDS - 1 ? 'stone' : 'stoneLit'
      } else {
        const course = Math.floor((v - BOARDS - 1) / MOLE_COURSE)
        const lv = (v - BOARDS - 1) % MOLE_COURSE
        const along = u + (course % 2) * 15
        const lu = along % 30
        const tone = hash(Math.floor(along / 30), course + 57)
        const weed = MOLE_WATER - 4 + Math.floor(hash(u >> 1, 83) * 9)
        if (v >= weed && v < MOLE_WATER + 10) ink = v === weed ? 'tealDark' : 'weed'
        else if (lv === MOLE_COURSE - 1 || lu === 0) ink = 'seam'
        else if (v > MOLE_WATER) ink = tone > 0.7 ? 'stone' : 'stoneShade'
        else if (lv === 0 || lu === 1) ink = 'stoneLit'
        else if (lv === MOLE_COURSE - 2) ink = 'stoneShade'
        else ink = hash(u >> 1, (v >> 1) + 5) > (tone < 0.3 ? 0.8 : 0.97) ? 'stoneShade' : 'stone'
      }
      pen.dot(x0 + u, y0 + v, ink)
    }
  }
}

/** The buffer at a hanging beam's foot: how long it is, how wide its bands are, and the brass shoe under it. */
const BUFFER_H = 76
const BUFFER_BAND = 9
const BUFFER_SHOE = 6

/** A beam that hangs from above: riveted iron with a cross brace on it, and at its foot a banded buffer that says it is hard. */
function drawBeam(pen: Pen, r: TileRegion): void {
  const x0 = r.fromCol * TILE
  const y0 = r.fromRow * TILE
  const w = (r.toCol - r.fromCol + 1) * TILE
  const h = (r.toRow - r.fromRow + 1) * TILE
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, w - 1 - u)
      const low = h - 1 - v
      if (side + low === 0) continue
      let ink: HarbourInk
      if (side === 0 || low === 0) ink = 'outline'
      else if (low < BUFFER_SHOE) ink = low === BUFFER_SHOE - 1 ? 'rivetLit' : u > w - 4 ? 'crateDark' : 'rivet'
      else if (low < BUFFER_H) {
        const band = Math.floor((low - BUFFER_SHOE) / BUFFER_BAND)
        const edge = (low - BUFFER_SHOE) % BUFFER_BAND === 0
        if (low === BUFFER_H - 1) ink = 'rivetLit'
        else if (low === BUFFER_H - 2) ink = 'rivet'
        else if (edge) ink = 'girderDark'
        else ink = band % 2 === 0 ? (u === 1 ? 'boardLit' : u > w - 4 ? 'boardShade' : 'boardLit') : u === 1 ? 'girderLit' : u > w - 4 ? 'girderDark' : 'girder'
      } else {
        const lv = v % 24
        const brace = Math.min(Math.abs(lv - ((u - 3) * 24) / (w - 6)), Math.abs(24 - lv - ((u - 3) * 24) / (w - 6)))
        if (side === 1) ink = u === 1 ? 'girderLit' : 'girderDark'
        else if (side === 2) ink = v % 8 === 3 ? 'rivetLit' : 'girder'
        else ink = brace < 1.3 ? 'girderLit' : 'girderDark'
      }
      pen.dot(x0 + u, y0 + v, ink)
    }
  }
}

/** Sand under low water, rippled by the tide, a pebble here and there. */
function drawShallows(pen: Pen, r: Shallows): void {
  const y0 = r.row * TILE
  for (let x = r.fromCol * TILE; x < (r.toCol + 1) * TILE; x++) {
    for (let v = 0; v < TILE; v++) {
      const wave = (v + Math.round(1.6 * Math.sin(x / 11) + Math.sin(x / 4.3))) % 5
      const pebble = v > 2 && hash(x >> 2, (v >> 1) + 7) > 0.985
      pen.dot(x, y0 + v, v === 0 ? 'outline' : v === 1 ? 'boardLit' : pebble ? 'sheet' : wave === 0 ? 'board' : v < 9 ? 'boardLit' : 'crateLit')
    }
  }
}

/** The basin's courses: how high each step of its wall is, and how long its stones are. */
const COURSE_H = 16
const STONE_W = 26

/**
 * The wall behind an empty basin: courses of hazy grey stone, their joints close to the stone's own tone. It
 * must read as the far side of a hole, never as steps or a floor to walk over.
 */
function drawBasinWall(pen: Pen, b: Basin): void {
  const x0 = b.fromCol * TILE
  const w = (b.toCol - b.fromCol + 1) * TILE
  const y0 = b.rimRow * TILE
  const h = (b.floorRow - b.rimRow) * TILE
  for (let v = 0; v < h; v++) {
    const course = Math.floor(v / COURSE_H)
    const lv = v % COURSE_H
    for (let u = 0; u < w; u++) {
      const stone = Math.floor((u + (course % 2) * 13) / STONE_W)
      const joint = (u + (course % 2) * 13) % STONE_W === 0
      const tone = hash(stone, course + 31)
      const ink: DecorInk = lv === 0 || joint ? 'rockShade' : lv === 1 && tone > 0.4 ? 'navyPale' : tone < 0.16 ? 'navyHaze' : 'rock'
      pen.dot(x0 + u, y0 + v, ink)
    }
  }
  // The sluice that emptied the dock, still dripping.
  const pipe = x0 + Math.round(w * 0.42)
  pen.rect(pipe, y0 + 34, 14, 14, 'iron')
  pen.rect(pipe + 2, y0 + 36, 10, 10, 'pileShade')
  pen.rect(pipe, y0 + 34, 14, 2, 'ironLit')
  for (let v = 46; v < h; v++) pen.rect(pipe + 5 + Math.floor(hash(v >> 2, 3) * 2), y0 + v, 3, 1, v % 5 === 0 ? 'foam' : 'water')
}

/** The basin's floor: wet flagstones, a dark edge on top like every floor, and what the tide left in the hollows. */
function drawBasinFloor(pen: Pen, b: Basin): void {
  const y0 = b.floorRow * TILE
  for (let x = b.fromCol * TILE; x < (b.toCol + 1) * TILE; x++) {
    for (let v = 0; v < TILE; v++) {
      const flag = Math.floor(x / 24)
      const pool = hash(flag, 77) > 0.55 && v < 4 && x % 24 > 3 && x % 24 < 21
      pen.dot(x, y0 + v, v === 0 ? 'outline' : pool ? (v === 1 ? 'tealLit' : 'teal') : x % 24 === 0 || v === 9 ? 'seam' : v === 1 ? 'boardLit' : hash(flag, v > 9 ? 5 : 3) > 0.5 ? 'board' : 'boardShade')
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
function drawPiles(pen: Pen, map: TileMap, x0: number, top: number, w: number, drop: number): void {
  const n = Math.max(1, Math.round((w - PILE_W) / PILE_GAP))
  const step = (w - PILE_W - 6) / n
  const water = top + drop
  const bottom = map.rows * TILE
  for (let i = 0; i < n; i++) {
    const from = Math.round(x0 + 3 + i * step + PILE_W)
    const to = Math.round(x0 + 3 + (i + 1) * step)
    for (let x = from; x < to; x++) {
      const u = (x - from) / (to - from)
      const y = top + 2 + Math.round((i % 2 === 0 ? u : 1 - u) * (Math.min(drop, 48) - 7))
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

/** A mast with her sail furled on its yard, a pennant, and shrouds down to both sides. */
function drawMast(pen: Pen, x: number, floor: number, h: number): void {
  for (const side of [-1, 1]) {
    for (let j = 0; j <= h - 10; j++) pen.dot(x + side * Math.round((j / (h - 10)) * 24) + (side < 0 ? 0 : 3), floor - h + 10 + j, 'hempShade')
  }
  pen.rect(x, floor - h, 1, h, 'pileLit')
  pen.rect(x + 1, floor - h, 2, h, 'pile')
  pen.rect(x + 3, floor - h, 1, h, 'pileShade')
  pen.rect(x, floor - h - 2, 4, 2, 'gilt')
  const yard = floor - Math.round(h * 0.72)
  pen.rect(x - 22, yard, 48, 2, 'pileShade')
  for (let u = -21; u < 25; u++) {
    const belly = 3 + Math.round(1.4 * Math.abs(Math.sin(u / 5)))
    pen.rect(x + u, yard + 2, 1, belly, (u + 21) % 9 === 0 ? 'hempShade' : 'canvas')
    pen.dot(x + u, yard + 1 + belly, 'canvasShade')
  }
  for (let v = 0; v < 7; v++) pen.rect(x + 4, floor - h + v, 15 - 2 * Math.abs(v - 3) - (v === 3 ? 4 : 0), 1, 'flagCoral')
}

/** A boarded cabin with a row of lit panes, under a turquoise roof with a brass horn. */
function drawWheelhouse(pen: Pen, x: number, floor: number, w: number, h: number): void {
  pen.rect(x, floor - h, w, h, 'canvas')
  for (let u = 5; u < w; u += 6) pen.rect(x + u, floor - h, 1, h, 'canvasShade')
  pen.rect(x, floor - 5, w, 5, 'wood')
  pen.rect(x, floor - 5, w, 1, 'woodLit')
  pen.rect(x - 3, floor - h - 4, w + 6, 4, 'roof')
  pen.rect(x - 3, floor - h - 4, w + 6, 1, 'roofLit')
  for (let u = 4; u + 9 <= w; u += 13) {
    pen.rect(x + u, floor - h + 5, 9, 9, 'giltShade')
    pen.rect(x + u + 1, floor - h + 6, 7, 7, 'pane')
    pen.rect(x + u + 2, floor - h + 7, 2, 3, 'flagWhite')
  }
  pen.rect(x + w - 8, floor - h - 9, 2, 5, 'gilt')
  pen.rect(x + w - 10, floor - h - 11, 6, 3, 'giltLit')
}

/** The pit a lift stands in: boards in the dark, with an iron guide down either side. */
function drawLiftPit(pen: Pen, x: number, floor: number, w: number, h: number): void {
  pen.rect(x, floor - h, w, h, 'pileShade')
  for (let u = 5; u < w; u += 7) pen.rect(x + u, floor - h, 1, h, 'woodShade')
  for (let v = 9; v < h; v += 11) pen.rect(x, floor - h + v, w, 1, 'woodShade')
  for (const u of [1, w - 4]) {
    pen.rect(x + u, floor - h, 3, h, 'iron')
    pen.rect(x + u, floor - h, 1, h, 'ironLit')
  }
}

function drawDecor(pen: Pen, map: TileMap, d: HarbourDecor): void {
  const x = Math.round(d.col * TILE)
  if (d.kind === 'piles') return drawPiles(pen, map, x, (d.row + 1) * TILE, Math.round(d.tiles * TILE), d.drop ?? PILE_WATERLINE)
  if (d.kind === 'hoist') return drawHoist(pen, x, d.row * TILE, Math.round(d.tiles * TILE))
  const floor = d.floorRow * TILE
  if (d.kind === 'rope') drawRope(pen, x, floor)
  else if (d.kind === 'flags') drawFlags(pen, x, floor, Math.round(d.tiles * TILE), d.height)
  else if (d.kind === 'lamp') drawLamp(pen, x, floor, d.height)
  else if (d.kind === 'flagpole') drawPole(pen, x, floor, d.height)
  else if (d.kind === 'mast') drawMast(pen, x, floor, d.height)
  else if (d.kind === 'liftpit') drawLiftPit(pen, x, floor, Math.round(d.tiles * TILE), d.height)
  else if (d.kind === 'davit') drawDavit(pen, d)
  else if (d.kind === 'sheerlegs') drawSheerlegs(pen, d)
  else if (d.kind === 'crane') drawCrane(pen, d)
  else if (d.kind === 'wheelhouse') drawWheelhouse(pen, x, floor, Math.round(d.tiles * TILE), d.height)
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

// ---------------------------------------------------------------------------------------------------
// The winch house, the lift hatches and the low dock
// ---------------------------------------------------------------------------------------------------

/** The shed's eave, counted up from the bottom of its box: gutter, a course of shingles, its shadow. */
const EAVE_GUTTER = 4
const EAVE_SHINGLES = 10
const EAVE_SHADOW = 1
const EAVE = EAVE_GUTTER + EAVE_SHINGLES + EAVE_SHADOW
/** A clapboard on the wall, and the spacing of the iron posts that carry it. */
const CLAPBOARD = 6
const HOUSE_POST = 8
/** The lit windows along the wall: their box, and the first column each starts at. */
const WINDOW_W = 22
const WINDOW_H = 18
const WINDOW_V = 36
const WINDOW_COLS: readonly number[] = [106, 114, 122, 130, 138, 146, 154, 164]

/** True for a cell of one of the house's open shafts. */
function inShaft(house: WinchHouse, col: number, row: number): boolean {
  return row >= house.fromRow && row <= house.toRow && house.shafts.some((s) => col >= s.fromCol && col <= s.toCol)
}

/**
 * One pixel of a winch house's wall: the eave with its riveted gutter and turquoise shingles at the bottom,
 * clapboards and iron posts above, lit windows, and iron guides down either side of each shaft.
 */
function winchInk(gx: number, gy: number, house: WinchHouse, map: TileMap): HarbourInk {
  const x0 = house.fromCol * TILE
  const y0 = house.fromRow * TILE
  const y1 = (house.toRow + 1) * TILE
  const col = Math.floor(gx / TILE)
  const row = Math.floor(gy / TILE)
  const lx = gx - col * TILE
  const v = y1 - 1 - gy
  const open = (c: number, r: number): boolean => r < 0 || r >= map.rows || c < 0 || c >= map.cols || !isSolid(tileAt(map, c, r))
  // Its own dark edge: the top, the eave, and every side that faces open air or a shaft.
  if (gy === y0 || gy === y1 - 1) return 'outline'
  if (lx === 0 && open(col - 1, row)) return 'outline'
  if (lx === TILE - 1 && open(col + 1, row)) return 'outline'
  for (const s of house.shafts) {
    if (row < house.fromRow || row > house.toRow) continue
    if (col === s.fromCol - 1 && lx >= TILE - 5) {
      const u = lx - (TILE - 5)
      if (u === 1) return 'girderLit'
      if (u === 2) return gy % 12 === 5 ? 'rivetLit' : 'girder'
      if (u === 3) return gy % 12 === 5 ? 'rivet' : 'girder'
      return 'girderDark'
    }
    if (col === s.toCol + 1 && lx <= 4) {
      if (lx === 3) return 'girderLit'
      if (lx === 2) return gy % 12 === 5 ? 'rivetLit' : 'girder'
      if (lx === 1) return gy % 12 === 5 ? 'rivet' : 'girder'
      return 'girderDark'
    }
  }
  if (v < EAVE_GUTTER) {
    if (v === 1) return 'girderLit'
    if (v === 2) return gx % 12 === 4 || gx % 12 === 5 ? 'rivet' : 'girder'
    return 'girderDark'
  }
  if (v < EAVE_GUTTER + EAVE_SHINGLES) {
    const sv = v - EAVE_GUTTER
    const course = Math.floor(sv / 5)
    const lv = sv % 5
    const sx = (((gx + course * 5) % 10) + 10) % 10
    if (sx === 0) return 'tealDark'
    if (lv === 0) return 'tealLit'
    if (lv === 4) return 'tealDark'
    return hash(Math.floor((gx + course * 5) / 10), course + 11) > 0.5 ? 'teal' : 'tealLit'
  }
  if (v < EAVE) return 'girderDark'
  for (const wc of house.windows ?? WINDOW_COLS) {
    const wx = wc * TILE
    if (gx >= wx - 1 && gx <= wx + WINDOW_W && v === WINDOW_V - 1) return gx === wx - 1 || gx === wx + WINDOW_W ? 'girderDark' : 'rivetLit'
  }
  for (const wc of house.windows ?? WINDOW_COLS) {
    const wx = wc * TILE
    if (gx < wx || gx >= wx + WINDOW_W) continue
    const wv = v - WINDOW_V
    if (wv < 0 || wv >= WINDOW_H) continue
    const u = gx - wx
    if (u === 0 || u === WINDOW_W - 1 || wv === 0 || wv === WINDOW_H - 1) return 'girderDark'
    if (u === 1 || u === WINDOW_W - 2 || wv === 1 || wv === WINDOW_H - 2) return wv === 1 ? 'girderLit' : 'girder'
    if (u === 10 || u === 11 || wv === 8 || wv === 9) return 'girderDark'
    if (u + wv < 14) return 'rivetLit'
    if (u > WINDOW_W - 6 && wv > WINDOW_H - 6) return 'crate'
    return 'crateLit'
  }
  const post = (((gx - x0) % (HOUSE_POST * TILE)) + HOUSE_POST * TILE) % (HOUSE_POST * TILE)
  if (post < 6) {
    if (post === 0 || post === 5) return 'girderDark'
    if (post === 1) return 'girderLit'
    const rv = gy % 14
    if ((post === 3 || post === 4) && (rv === 5 || rv === 6)) return post === 3 && rv === 5 ? 'rivetLit' : 'rivet'
    return 'girder'
  }
  const cv = (v - EAVE) % CLAPBOARD
  if (cv === 0) return 'crateDark'
  if (cv === 1) return 'crateLit'
  if (cv === CLAPBOARD - 1) return 'crateDark'
  // Butt joints, every 20 px and staggered by the board, and a lighter board every other 10 px, so no
  // 24 px square of wall is one flat tone.
  if ((gx + (Math.floor(v / CLAPBOARD) % 2) * 10) % 20 === 0) return 'crateDark'
  return (Math.floor(gx / 10) + Math.floor(v / CLAPBOARD)) % 2 === 0 ? 'crateLit' : 'crate'
}

/** The winch at the top of a shaft: a brass spoked drum on an iron axle, and its rope down to the load. */
function drawWinch(pen: Pen, map: TileMap, house: WinchHouse, s: WinchHouse['shafts'][number]): void {
  const xs0 = s.fromCol * TILE
  const xs1 = (s.toCol + 1) * TILE
  const y1 = (house.toRow + 1) * TILE
  const cx = Math.round((xs0 + xs1) / 2)
  const cy = y1 - 84
  const r = 11
  const dot = (gx: number, gy: number, ink: DecorInk): void => {
    const col = Math.floor(gx / TILE)
    const row = Math.floor(gy / TILE)
    if (col < s.fromCol || col > s.toCol || row < house.fromRow || row > house.toRow) return
    if (isSolid(tileAt(map, col, row))) return
    pen.dot(gx, gy, ink)
  }
  for (let x = xs0; x < xs1; x++) {
    dot(x, cy - 1, 'ironLit')
    dot(x, cy, 'iron')
    dot(x, cy + 1, 'iron')
  }
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx + 0.5, dy + 0.5)
      if (d > r) continue
      const lit = dx + dy < 0
      if (d > r - 2.4) dot(cx + dx, cy + dy, lit ? 'giltLit' : 'giltShade')
      else if (d < 3.4) dot(cx + dx, cy + dy, d < 1.6 ? 'giltLit' : 'gilt')
      else if (Math.abs(dx + 0.5) < 1.3 || Math.abs(dy + 0.5) < 1.3) dot(cx + dx, cy + dy, lit ? 'ironLit' : 'iron')
    }
  }
  for (let y = cy + r; y < y1; y++) {
    for (let u = -1; u <= 1; u++) dot(cx + u, y, (y + u + 30) % 3 === 0 ? 'hempShade' : 'hemp')
  }
}

/** The painted board on a house's wall: cream letters on navy in a brass frame, as high as the windows. */
function drawHouseSign(pen: Pen, sign: { readonly col: number; readonly text: string }, foot: number): void {
  const scale = 2
  const step = (GLYPH_W + GLYPH_GAP) * scale
  const w = sign.text.length * step + 12
  const h = GLYPH_H * scale + 10
  const x = sign.col * TILE
  const y = foot - WINDOW_V - WINDOW_H - 3
  pen.rect(x, y, w, h, 'girderDark')
  pen.rect(x + 1, y + 1, w - 2, h - 2, 'rivet')
  pen.rect(x + 1, y + 1, w - 2, 1, 'rivetLit')
  pen.rect(x + 3, y + 3, w - 6, h - 6, 'girder')
  ;[...sign.text].forEach((letter, i) => {
    ;(FONT[letter] ?? []).forEach((row, v) => {
      ;[...row].forEach((ch, u) => {
        if (ch === '#') pen.rect(x + 7 + i * step + u * scale, y + 5 + v * scale, scale, scale, 'boardLit')
      })
    })
  })
}

/** A winch house: its solid cells drawn as the shed, and the winch and rope in each open shaft. */
function drawWinchHouse(pen: Pen, map: TileMap, house: WinchHouse): void {
  for (let row = house.fromRow; row <= house.toRow; row++) {
    for (let col = house.fromCol; col <= house.toCol; col++) {
      if (isSolid(tileAt(map, col, row)) && !inShaft(house, col, row)) {
        for (let ly = 0; ly < TILE; ly++) {
          for (let lx = 0; lx < TILE; lx++) {
            const gx = col * TILE + lx
            const gy = row * TILE + ly
            pen.dot(gx, gy, winchInk(gx, gy, house, map))
          }
        }
      }
    }
  }
  for (const s of house.shafts) drawWinch(pen, map, house, s)
  if (house.sign !== undefined) drawHouseSign(pen, house.sign, (house.toRow + 1) * TILE)
}

/** The hatch where a lift rests: a dark well with a brass rim, iron guides and a dark top edge like the dock's. */
function drawHatchCell(pen: Pen, h: Hatch, col: number, row: number): void {
  const x0 = h.fromCol * TILE
  const x1 = (h.toCol + 1) * TILE
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const x = col * TILE + lx
      const y = row * TILE + ly
      const end = Math.min(x - x0, x1 - 1 - x)
      const rail = lx === 0 || lx === TILE - 1
      let ink: HarbourInk
      if (ly === 0 || ly === TILE - 1) ink = 'outline'
      else if (end <= 2) ink = ly === 1 ? 'rivetLit' : end === 0 ? 'girderDark' : end === 1 ? 'girderLit' : 'girder'
      else if (ly <= 2) ink = ly === 1 ? 'rivetLit' : 'rivet'
      else if (rail) ink = lx === 0 ? 'girderLit' : 'girderDark'
      else ink = (ly + x) % 7 === 0 ? 'girder' : 'girderDark'
      pen.dot(x, y, ink)
    }
  }
}

/** The pedestal under a floating Echo switch: a brass-capped iron post from the plate down to the dock. */
function drawSwitchPost(pen: Pen, map: TileMap, col: number, row: number): void {
  const top = (row + 1) * TILE
  let ground = row + 1
  while (ground < map.rows && ground - row <= 6 && !isSolid(tileAt(map, col, ground))) ground++
  if (ground >= map.rows || ground - row > 6 || !isSolid(tileAt(map, col, ground))) return
  const floor = ground * TILE
  if (floor <= top) return
  const cx = col * TILE + TILE / 2
  pen.rect(cx - 3, top, 6, floor - top, 'iron')
  pen.rect(cx - 3, top, 2, floor - top, 'ironLit')
  pen.rect(cx + 2, top, 1, floor - top, 'woodShade')
  pen.rect(cx - 4, top, 8, 2, 'gilt')
  pen.rect(cx - 4, top, 8, 1, 'giltLit')
  pen.rect(cx - 7, floor - 4, 14, 4, 'iron')
  pen.rect(cx - 7, floor - 4, 14, 1, 'ironLit')
  pen.rect(cx - 5, floor - 3, 10, 2, 'giltShade')
}

/** The level's whole static play layer: decoration first, so a solid's own edge is always on top. */
export function harbourGrid(map: TileMap, kit: HarbourKit, pad: Pad = NO_PAD): KitGrid {
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  const cargo = kit.cargo ?? []
  const hulls = kit.hulls ?? []
  const houses = kit.winchHouses ?? []
  const hatches = kit.hatches ?? []
  const low = kit.lowDock ?? []
  const regions: readonly TileRegion[] = [
    ...cargo,
    ...hulls,
    ...(kit.moles ?? []),
    ...(kit.beams ?? []),
    ...(kit.shallows ?? []).map((s) => ({ fromCol: s.fromCol, toCol: s.toCol, fromRow: s.row, toRow: s.row })),
    ...(kit.basins ?? []).map((b) => ({ fromCol: b.fromCol, toCol: b.toCol, fromRow: b.floorRow, toRow: b.floorRow })),
    ...houses,
  ]
  const taken: Taken = (col, row) => regions.some((r) => col >= r.fromCol && col <= r.toCol && row >= r.fromRow && row <= r.toRow)
  const hatchAt = (col: number, row: number): Hatch | undefined => hatches.find((h) => h.row === row && col >= h.fromCol && col <= h.toCol)
  const wetAt = (col: number, row: number): boolean => low.some((s) => s.row === row && col >= s.fromCol && col <= s.toCol)
  for (const b of kit.basins ?? []) drawBasinWall(pen, b)
  for (const a of kit.aloft ?? []) drawAloft(pen, a)
  for (const d of kit.decor ?? []) drawDecor(pen, map, d)
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const ch = tileAt(map, col, row)
      if (ch === ECHO_SWITCH) drawSwitchPost(pen, map, col, row)
    }
  }
  for (const h of houses) drawWinchHouse(pen, map, h)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const material = edgeColOf(col, map.cols)
      const ch = tileAt(map, material, row)
      if (ch === QUESTION) continue
      if (isOneWay(ch)) drawPallet(pen, map, col, row)
      else if (isRigging(ch)) drawRigging(pen, map, col, row)
      else if (isSolid(ch) && !taken(material, row)) {
        const hatch = hatchAt(material, row)
        if (hatch !== undefined) drawHatchCell(pen, hatch, col, row)
        else drawDockCell(pen, map, col, row, taken, wetAt(material, row))
      }
    }
  }
  for (const r of hulls) drawHull(pen, map, r)
  for (const r of kit.moles ?? []) drawMole(pen, r)
  for (const r of kit.beams ?? []) drawBeam(pen, r)
  for (const s of kit.shallows ?? []) drawShallows(pen, s)
  for (const b of kit.basins ?? []) drawBasinFloor(pen, b)
  for (const r of cargo) drawCrate(pen, r, (col, row) => isSolid(tileAt(map, col, row)))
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

/**
 * A ship with steam up, `SHIP_FIT` px of her over the deck. The launch is the lighter's hull with a boiler on it.
 * The steamer has her own: plated navy sides with lit portholes over a turquoise bottom, and a brass prow.
 */
function steamshipGrid(w: number, h: number, build: ShipBuild): KitGrid {
  const deck = SHIP_FIT[build].over
  const pen: Pen = new KitPen(w, deck + h, INDEX)
  if (build === 'launch') {
    const hull: Pen = new KitPen(w, SLING_H + h, INDEX)
    drawShip(hull, w, h)
    pen.grid.data.set(hull.grid.data, (deck - SLING_H) * w)
    drawLaunchTop(pen, deck)
    return pen.grid
  }
  drawSteamerTop(pen, deck, w)
  for (let v = 0; v < h; v++) {
    const from = Math.floor(Math.max(0, v - BOARDS) / 5)
    const to = w - 1 - Math.floor(Math.max(0, v - BOARDS) * 0.8)
    for (let u = from; u <= to; u++) {
      const port = Math.hypot(((u + 6) % 17) - 8, v - 14)
      let ink: HarbourInk
      if (v === 0 || v === h - 1 || u === from || u === to) ink = 'outline'
      else if (v < BOARDS) ink = board(u, v)
      else if (to - u < 7 && v < 20) ink = to - u === 6 ? 'girderDark' : v < 12 ? 'rivetLit' : 'rivet'
      else if (v < 21) ink = u > 10 && u < w - 34 && port < 4.4 ? (port < 2.7 ? 'rivetLit' : port < 3.6 ? 'rivet' : 'girderDark') : v === BOARDS ? 'girderLit' : u % 34 === 0 ? 'girderDark' : 'girder'
      else if (v < 24) ink = v === 23 ? 'boardShade' : 'boardLit'
      else ink = v === 24 ? 'tealLit' : u % 34 === 0 ? 'tealDark' : 'teal'
      pen.dot(u, deck + v, ink)
    }
  }
  return pen.grid
}

/** One piece of moving cargo: a pallet or a container under its sling, or a ship with her mast. */
export function cargoGrid(spec: CargoSpec, build?: ShipBuild): KitGrid {
  if (build !== undefined && spec.look === 'ship') return steamshipGrid(spec.cols * TILE, spec.rows * TILE, build)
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
  } else if (spec.finish === 'ferry') drawFerryContainer(box, w, h)
  else {
    // A tall load is a stack of crates about as high as they are wide.
    const crates = Math.max(1, Math.round(spec.rows / spec.cols))
    for (let i = 0; i < crates; i++) {
      const fromRow = Math.round((spec.rows * i) / crates)
      const toRow = Math.round((spec.rows * (i + 1)) / crates) - 1
      drawCrate(box, { fromCol: 0, toCol: spec.cols - 1, fromRow, toRow, finish: spec.finish ?? 'timber' }, (col, row) => col >= 0 && col < spec.cols && row >= 0 && row < spec.rows)
    }
  }
  pen.grid.data.set(box.grid.data, SLING_H * w)
  return pen.grid
}

/** A sail's own small grid at one step of the wind, and the level's px its corner stands at. */
export function sailGrid(sail: Sail, step: number): { readonly grid: KitGrid; readonly x: number; readonly y: number } {
  const { x, y, w, h, paint } = paintSail(sail, step)
  const pen: Pen = new KitPen(w, h, INDEX)
  paint(pen)
  return { grid: pen.grid, x, y }
}

// ---------------------------------------------------------------------------------------------------
// The bell buoy
// ---------------------------------------------------------------------------------------------------

/** The buoy's box: its foot is the waterline, and its lamp the top row. */
export const BUOY_W = 21
export const BUOY_H = 36
/** The pane of its lamp, inside the box: it lights up once the buoy has rung. */
export const BUOY_LAMP = { x: 9, y: 2, w: 3, h: 4 } as const
const BUOY_KEYS: Readonly<Record<string, DecorInk>> = {
  g: 'gilt',
  G: 'giltLit',
  s: 'giltShade',
  i: 'iron',
  I: 'ironLit',
  c: 'flagCoral',
  w: 'flagWhite',
  k: 'canvasShade',
}

/** A coral drum with a white band, an iron cage on it, and the brass bell hanging in the cage under a lamp. */
export function buoyMask(): readonly string[] {
  const rows = Array.from({ length: BUOY_H }, () => Array.from({ length: BUOY_W }, () => CLEAR))
  const mid = (BUOY_W - 1) / 2
  const rect = (x: number, y: number, w: number, h: number, ch: string): void => {
    for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) rows[v][u] = ch
  }
  // The lamp.
  rect(mid - 1, 0, 3, 1, 'G')
  rect(mid - 2, 1, 5, 6, 'g')
  rect(BUOY_LAMP.x, BUOY_LAMP.y, BUOY_LAMP.w, BUOY_LAMP.h, 'k')
  // The cage: two legs that spread, and two hoops.
  for (let v = 7; v < 26; v++) {
    const reach = 3 + Math.round(((v - 7) / 18) * 5)
    rows[v][mid - reach] = 'I'
    rows[v][mid - reach + 1] = 'i'
    rows[v][mid + reach] = 'i'
    rows[v][mid + reach - 1] = 'I'
  }
  rect(mid - 4, 8, 9, 1, 'i')
  // The bell.
  for (let v = 0; v < 9; v++) {
    const half = v < 2 ? 1 : v < 6 ? 2 : v < 8 ? 3 : 4
    for (let u = -half; u <= half; u++) rows[11 + v][mid + u] = u === -half ? 'G' : u === half ? 's' : 'g'
  }
  rect(mid, 20, 1, 2, 's')
  rect(mid - 8, 25, 17, 1, 'I')
  // The drum, round at its shoulders.
  for (let v = 26; v < BUOY_H; v++) {
    const inset = v === 26 ? 1 : 0
    for (let u = inset; u < BUOY_W - inset; u++) rows[v][u] = v === 29 || v === 30 || v === 31 ? (u > BUOY_W - 5 ? 'k' : 'w') : 'c'
  }
  return rows.map((row) => row.join(''))
}

export function buoyColour(ch: string): string {
  return HARBOUR_PAINT[BUOY_KEYS[ch]]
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

// ---------------------------------------------------------------------------------------------------
// The harbour's Echo switch
// ---------------------------------------------------------------------------------------------------

/** The switch plate's box: wider than its tile so the plate and its Echo button read at a glance. */
export const SWITCH_PLATE_W = 22
export const SWITCH_PLATE_H = 14
const SWITCH_COLOURS: Readonly<Record<string, string>> = {
  o: INK.outline,
  g: HARBOUR_PAINT.gilt,
  G: HARBOUR_PAINT.giltLit,
  s: HARBOUR_PAINT.giltShade,
  d: HARBOUR_TERRAIN.girderDark,
  e: INK.echo,
  E: INK.echoRim,
  w: INK.white,
}

/**
 * The harbour's Echo switch: a brass plate with four bolts and a big Echo-blue button in its middle, in a
 * dark edge. `lit` is the pressed state: the button burns white-hot and the rim goes to the Echo's bright edge.
 */
export function harbourSwitchMask(lit: boolean): readonly string[] {
  const rows = Array.from({ length: SWITCH_PLATE_H }, () => Array.from({ length: SWITCH_PLATE_W }, () => CLEAR))
  const put = (x: number, y: number, ch: string): void => {
    if (x >= 0 && x < SWITCH_PLATE_W && y >= 0 && y < SWITCH_PLATE_H) rows[y][x] = ch
  }
  const cx = (SWITCH_PLATE_W - 1) / 2
  const cy = (SWITCH_PLATE_H - 1) / 2
  for (let y = 0; y < SWITCH_PLATE_H; y++) {
    for (let x = 0; x < SWITCH_PLATE_W; x++) {
      const corner = (x === 1 || x === SWITCH_PLATE_W - 2) && (y === 1 || y === SWITCH_PLATE_H - 2)
      const plate = x >= 1 && x <= SWITCH_PLATE_W - 2 && y >= 1 && y <= SWITCH_PLATE_H - 2 && !corner
      if (!plate) continue
      const edge = x === 1 || x === SWITCH_PLATE_W - 2 || y === 1 || y === SWITCH_PLATE_H - 2
      if (edge) {
        put(x, y, 'o')
        continue
      }
      const d = Math.hypot(x - cx, y - cy)
      if (d < 5.4) {
        if (d > 4.3) put(x, y, 'd')
        else if (d > 3.0) put(x, y, lit ? 'E' : 'e')
        else put(x, y, lit ? 'w' : 'e')
        if (!lit && d < 2.2 && x <= cx && y <= cy) put(x, y, 'E')
        continue
      }
      const bolt = (x === 3 || x === SWITCH_PLATE_W - 4) && (y === 3 || y === SWITCH_PLATE_H - 4)
      if (bolt) put(x, y, lit ? 'G' : 's')
      else if (y === 2) put(x, y, 'G')
      else if (y === SWITCH_PLATE_H - 3) put(x, y, 's')
      else put(x, y, 'g')
    }
  }
  return rows.map((row) => row.join(''))
}

export function harbourSwitchColour(ch: string): string {
  return SWITCH_COLOURS[ch]
}
