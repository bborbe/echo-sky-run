// Tempest Works' play layer, in the two looks the operator chooses from, as one grid of palette indices.
//
// Both looks place the same parts and use the same ink names; what differs is how a part is built. By day
// (`tempest-storm`) the solids are riveted steel, darker than the pale storm behind them, and carry the dark
// edge of the daylit kits. By night (`tempest-night`) they are glazed tiles, lighter than the dark hall, and
// every surface Pip can stand on carries one bright line, `lip`, as in Prism Hollow.
//
// Hazard orange stands under both ends of a floor: where the stripes are, the floor stops.

import type { ArtKit, HallWindow, LitPane, TempestDecor, TempestHall, TempestKit } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { airDistance } from './meadow.ts'
import { NIGHT_PAINT, NIGHT_TERRAIN, STORM_PAINT, STORM_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof STORM_TERRAIN
const DECOR_INKS = [
  'wall', 'wallLit', 'wallDark', 'wallSeam', 'frame', 'frameLit', 'frameDark', 'pipe', 'pipeLit', 'pipeDark', 'dial',
  'dialMark', 'lamp', 'lampLit', 'lampDeep', 'drip',
] as const
type DecorInk = (typeof DECOR_INKS)[number]
type TempestInk = 'outline' | TerrainInk | DecorInk
type Pen = KitPen<TempestInk>

const TERRAIN_INKS = Object.keys(STORM_TERRAIN) as TerrainInk[]
const INKS: readonly TempestInk[] = ['outline', ...TERRAIN_INKS, ...DECOR_INKS]
const INDEX = new Map<TempestInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = TERRAIN_INKS.length + 2

/** The two colour tables of a look: what is solid, and what is only painted. */
export const TEMPEST_TERRAIN = { 'tempest-storm': STORM_TERRAIN, 'tempest-night': NIGHT_TERRAIN } as const
export const TEMPEST_PAINT = { 'tempest-storm': STORM_PAINT, 'tempest-night': NIGHT_PAINT } as const

/** True for a kit of either look, so a painter can narrow a level's kit. */
export function isTempest(kit: ArtKit | undefined): kit is TempestKit {
  return kit?.name === 'tempest-storm' || kit?.name === 'tempest-night'
}

/** True when a grid value is a decoration colour — never a terrain one. */
export function isTempestDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value in the look's colours. Entry 0 is unused. */
export function tempestColours(kit: TempestKit, palette: Palette): readonly string[] {
  const own: Readonly<Record<string, string>> = { ...TEMPEST_TERRAIN[kit.name], ...TEMPEST_PAINT[kit.name] }
  return ['#000000', palette.outline, ...INKS.slice(1).map((name) => own[name])]
}

// ---------------------------------------------------------------------------------------------------
// Solids
// ---------------------------------------------------------------------------------------------------

/** How deep the grating lies on a floor, and how deep the band under it goes. */
const GRATING = 7
const BAND = 15

/** One tone darker, for steel and tiles far from the open air. */
const DARKER: Partial<Record<TerrainInk, TerrainInk>> = {
  trim: 'bodyLit', bodyLit: 'body', body: 'bodyDark', bodyDark: 'bodyDeep', bodyDeep: 'bodyDeep', panelLit: 'panel', panel: 'panelDark', panelDark: 'bodyDeep', rivet: 'bodyDark',
}
function darken(ink: TerrainInk, steps: number): TerrainInk {
  let out = ink
  for (let i = 0; i < steps; i++) out = DARKER[out] ?? out
  return out
}

const PLATE_W = 48
const PLATE_H = 32
/** Riveted plates, some of them petrol green, some louvred: `depth` px from the nearest open air. */
function steel(x: number, y: number, depth: number): TerrainInk {
  const row = Math.floor(y / PLATE_H)
  const shifted = x + (row % 2) * (PLATE_W / 2)
  const col = Math.floor(shifted / PLATE_W)
  const u = shifted - col * PLATE_W
  const v = y - row * PLATE_H
  if (u === 0 || v === 0) return 'seam'
  const id = hash(col * 3 + 7, row * 5 + 1)
  const steps = depth > 72 + 20 * id ? 2 : depth > 34 + 18 * id ? 1 : 0
  const petrol = id > 0.8
  const [lit, mid, dark]: readonly [TerrainInk, TerrainInk, TerrainInk] = petrol ? ['panelLit', 'panel', 'panelDark'] : ['bodyLit', 'body', 'bodyDark']
  let ink: TerrainInk = mid
  if (u === 1 || v === 1) ink = lit
  else if (u === PLATE_W - 1 || v === PLATE_H - 1) ink = dark
  else if (steps < 2 && (v === 5 || v === PLATE_H - 6) && (u - 5) % 12 === 0) ink = 'rivet'
  else if (steps < 2 && (v === 6 || v === PLATE_H - 5) && (u - 5) % 12 === 0) ink = dark
  else if (id > 0.62 && id < 0.74 && u > 10 && u < PLATE_W - 10 && v > 9 && v < PLATE_H - 9) ink = v % 4 === 0 ? 'seam' : v % 4 === 1 ? lit : mid
  // Water has run down from the grating and left a pale track.
  else if (depth < 30 && hash(x >> 1, 77) > 0.9 && depth < 10 + 22 * hash(x >> 1, 78)) ink = lit
  return darken(ink, steps)
}

const GLAZE_W = 16
const GLAZE_H = 8
/** Glazed tiles in a running bond; one in a few is lighter or darker, and the odd one catches a light. */
function glaze(x: number, y: number, depth: number): TerrainInk {
  const row = Math.floor(y / GLAZE_H)
  const shifted = x + (row % 2) * (GLAZE_W / 2)
  const col = Math.floor(shifted / GLAZE_W)
  const u = shifted - col * GLAZE_W
  const v = y - row * GLAZE_H
  const id = hash(col * 7 + 3, row * 3 + 11)
  // Dark by the tile, not by the pixel, so the light ends along the joints.
  const steps = depth > 58 + 24 * id ? 3 : depth > 34 + 16 * id ? 2 : depth > 16 + 10 * id ? 1 : 0
  if (u === 0 || v === 0) return steps === 0 ? 'bodyDark' : steps === 3 ? 'bodyDeep' : 'seam'
  const ink: TerrainInk = id > 0.84 ? 'bodyLit' : id < 0.14 ? 'bodyDark' : 'body'
  if (steps === 0 && v === 2 && u > 2 && u < 7 && id > 0.5) return 'trim'
  return darken(ink, steps)
}

/** The grating on a floor, `ly` px under its top: bars with dark gaps, wet on top. */
function grating(x: number, ly: number, night: boolean): TempestInk {
  if (ly === 0) return night ? 'lip' : 'outline'
  if (ly === 1) return night ? 'wet' : hash(x >> 2, 5) > 0.3 ? 'lip' : 'wet'
  if (ly === 2) return 'grate'
  if (ly < GRATING - 2) return x % 4 < 2 ? 'grate' : 'hole'
  return ly === GRATING - 2 ? 'grate' : 'seam'
}

/** The band under the grating: hazard stripes at a floor's end, by night a cream frieze along the rest. */
function band(x: number, ly: number, end: boolean, night: boolean): TerrainInk | null {
  const v = ly - GRATING
  const last = BAND - GRATING - 1
  if (end) {
    if (v === last) return 'seam'
    if (!night && v === last - 1) return 'seam'
    return Math.floor((x + v) / 4) % 2 === 0 ? 'hazard' : 'hazardDark'
  }
  if (!night) return null
  if (v === 0) return 'panelLit'
  if (v === last) return 'panelDark'
  return v >= Math.abs((x % 16) - 7.5) - 0.5 ? 'body' : 'panel'
}

/** One solid cell. Past the map's edge counts as solid, so the works run off the view instead of ending. */
function drawSolidCell(pen: Pen, map: TileMap, col: number, row: number, air: Float32Array, night: boolean): void {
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
      // The outer corners stay as they were: open sky by day, the back wall by night.
      if ((up && side + ly === 0) || (down && side + bottom === 0)) continue
      if (up && ly < GRATING) {
        pen.dot(x, y, side === 0 && ly > 0 ? 'outline' : grating(x, ly, night))
        continue
      }
      if (side === 0 || bottom === 0) {
        pen.dot(x, y, 'outline')
        continue
      }
      const under = up && ly < BAND && bottom > 0 ? band(x, ly, left || right, night) : null
      if (under !== null) {
        pen.dot(x, y, under)
        continue
      }
      const edge = Math.min(side, bottom)
      if (edge <= 3) {
        const lit = side <= bottom && left && lx === side
        if (edge === 3) pen.dot(x, y, 'seam')
        else if (!night && edge === 2 && (side <= bottom ? y : x) % 8 === 4) pen.dot(x, y, 'trimLit')
        else pen.dot(x, y, edge === 1 ? (lit ? 'trimLit' : bottom < side ? 'trimDark' : 'trim') : bottom < side ? 'trimDark' : 'trim')
        continue
      }
      const depth = air[y * map.cols * TILE + Math.max(0, Math.min(map.cols * TILE - 1, x))]
      pen.dot(x, y, night ? glaze(x, y, depth) : steel(x, y, depth))
    }
  }
}

/** A closed window in a wall's face: a heavy frame, bars, and warm light behind the glass. */
function drawPane(pen: Pen, p: LitPane): void {
  const x = Math.round(p.col * TILE)
  const y = Math.round(p.row * TILE)
  const w = Math.round(p.tiles * TILE)
  const h = Math.round(p.height * TILE)
  pen.rect(x - 1, y - 1, w + 2, h + 2, 'trimDark')
  pen.rect(x, y, w, h, 'glassFrame')
  const bars = Math.max(2, Math.round(w / 9))
  const step = (w - 2) / bars
  for (let j = 2; j < h - 2; j++) {
    for (let i = 2; i < w - 2; i++) {
      if ((i - 1) % step < 1 || (j - 1) % 10 === 0) continue
      // Lit from above, with one slanting glint.
      const glint = Math.abs(i + j * 0.7 - w * 0.9) < 2.5
      pen.dot(x + i, y + j, glint || j < h * 0.3 ? 'glassLit' : 'glass')
    }
  }
}

/** The housing of a fan wheel: an iron ring round a dark bore. The wheel itself turns (`tempest-draw.ts`). */
function drawHousing(pen: Pen, cx: number, cy: number, r: number): void {
  for (let y = -r - 4; y <= r + 4; y++) {
    for (let x = -r - 4; x <= r + 4; x++) {
      const d = Math.hypot(x, y)
      if (d > r + 4) continue
      const turn = ((Math.atan2(y, x) / (Math.PI * 2)) * 12 + 12.5) % 1
      const ink: TempestInk = d > r + 3 ? 'outline' : d > r ? (Math.abs(turn - 0.5) < 0.09 && d > r + 0.9 ? 'lip' : x + y < 0 ? 'trimLit' : 'trim') : d > r - 1 ? 'outline' : 'bore'
      pen.dot(cx + x, cy + y, ink)
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Halls and what stands in them
// ---------------------------------------------------------------------------------------------------

/** Where a pixel lies in a window: `in` the opening, on its frame, or outside. `u`, `v` count from its upper left corner. */
function windowPart(w: number, h: number, arch: boolean, u: number, v: number): 'in' | 'frame' | 'out' {
  const FRAME = 4
  const r = w / 2
  const reach = (grow: number): boolean => {
    if (u < -grow || u >= w + grow || v >= h + grow || v < -grow) return false
    return !arch || v >= r || Math.hypot(u + 0.5 - r, v + 0.5 - r) <= r + grow
  }
  return reach(0) ? 'in' : reach(FRAME) ? 'frame' : 'out'
}

/** The glazing bars of an opening. An arch has its bars fan out from its middle. */
function onBar(w: number, h: number, arch: boolean, u: number, v: number): boolean {
  const r = w / 2
  const bays = Math.max(2, Math.round(w / 20))
  if (arch && v < r) {
    const d = Math.hypot(u + 0.5 - r, r - v)
    if (d < r * 0.42) return d > r * 0.42 - 1.5
    const turn = (Math.atan2(r - v, u + 0.5 - r) / Math.PI) * 6
    return Math.abs(turn - Math.round(turn)) * d * 0.52 < 0.8
  }
  if (arch && v < r + 2) return true
  const step = w / bays
  const k = Math.round(u / step)
  if (k > 0 && k < bays && Math.abs(u - k * step) < 1) return true
  const from = arch ? r : 0
  return h - v > 8 && (Math.floor(v - from) % 28 === 27 || Math.floor(v - from) % 28 === 0) && v - from > 4
}

/** The night's back wall: large slate blocks, close in tone, so nothing on it asks to be looked at. */
function slate(x: number, y: number): DecorInk {
  const row = Math.floor(y / 16)
  const shifted = x + (row % 2) * 16
  const col = Math.floor(shifted / 32)
  if (shifted - col * 32 === 0 || y - row * 16 === 0) return 'wallSeam'
  const id = hash(col * 5 + 2, row * 7 + 3)
  return id > 0.88 ? 'wallLit' : id < 0.2 ? 'wallDark' : 'wall'
}

/** The wall's ink in a pit: darker row by row, in a fine weave, until nothing of the wall is left. */
function sunk(pit: TempestHall['pit'], x: number, y: number): DecorInk | null {
  if (pit === undefined || x < pit.fromCol * TILE || x >= (pit.toCol + 1) * TILE || y < pit.fromRow * TILE) return null
  const depth = (y - pit.fromRow * TILE) / (3.5 * TILE) - [0, 0.5, 0.75, 0.25][(x & 1) + 2 * (y & 1)] * 0.4
  return depth > 0.75 ? 'frameDark' : depth > 0.45 ? 'wallSeam' : depth > 0.15 ? 'wallDark' : null
}

/** A fluted pillar's cross section by night, and the plain iron upright of the day. */
const PILLAR: readonly DecorInk[] = ['frameDark', 'frame', 'frameLit', 'frame', 'wallLit', 'frame', 'wallLit', 'frame', 'wallLit', 'frame', 'wallLit', 'wallDark', 'frameDark']
const UPRIGHT: readonly DecorInk[] = ['frameLit', 'frame', 'wallDark', 'frame', 'frameDark']
/** Rows between two girders of the day's iron frame. */
const GIRDER = 5

function drawHall(pen: Pen, map: TileMap, hall: TempestHall, night: boolean): void {
  const x0 = hall.fromCol * TILE
  const x1 = (hall.toCol + 1) * TILE
  const y0 = hall.fromRow * TILE
  const y1 = (hall.toRow + 1) * TILE
  const inOpen = (x: number, y: number): boolean => !isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)))
  const put = (x: number, y: number, ink: DecorInk): void => {
    if (x >= x0 && x < x1 && y >= y0 && y < y1 && inOpen(x, y)) pen.dot(x, y, ink)
  }
  if (night) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, sunk(hall.pit, x, y) ?? slate(x, y))
  const posts = (hall.posts ?? []).map((col) => Math.round(col * TILE))
  if (!night) {
    // The iron frame: girders, and a cross of thin rods in every bay between two uprights.
    for (let row = hall.toRow + 1 - GIRDER; row > hall.fromRow; row -= GIRDER) {
      for (let x = x0; x < x1; x++) [...'0123'].forEach((_, j) => put(x, row * TILE + j, j === 0 ? 'frameLit' : j === 3 ? 'frameDark' : 'frame'))
    }
    for (let i = 1; i < posts.length; i++) {
      const w = posts[i] - posts[i - 1]
      for (let row = hall.toRow + 1; row > hall.fromRow; row -= GIRDER) {
        const h = GIRDER * TILE
        for (let t = 0; t <= h; t++) {
          const u = Math.round((t / h) * w)
          for (const x of [posts[i - 1] + u, posts[i] - u]) {
            put(x, row * TILE - t, 'wall')
            put(x + 1, row * TILE - t, 'wallDark')
          }
        }
      }
    }
  }
  const section = night ? PILLAR : UPRIGHT
  for (const at of posts) {
    for (let y = y0; y < y1; y++) section.forEach((ink, i) => put(at + i - (section.length >> 1), y, ink))
  }
  for (const w of hall.windows ?? []) drawWindow(pen, put, w, inOpen)
}

function drawWindow(pen: Pen, put: (x: number, y: number, ink: DecorInk) => void, win: HallWindow, inOpen: (x: number, y: number) => boolean): void {
  const x = Math.round(win.col * TILE)
  const y = Math.round(win.row * TILE)
  const w = Math.round(win.tiles * TILE)
  const h = Math.round(win.height * TILE)
  const arch = win.arch === true
  for (let v = -4; v < h + 4; v++) {
    for (let u = -4; u < w + 4; u++) {
      const part = windowPart(w, h, arch, u, v)
      if (part === 'out') continue
      if (part === 'in') {
        if (onBar(w, h, arch, u, v)) put(x + u, y + v, 'frameDark')
        else if (inOpen(x + u, y + v)) pen.wipe(x + u, y + v)
        continue
      }
      const near = windowPart(w + 4, h + 4, arch, u + 2, v + 2) !== 'in'
      put(x + u, y + v, near ? (u + v < w / 2 ? 'frameLit' : 'frame') : 'frameDark')
    }
  }
}

/** A pressure gauge: a white dial with a dark needle, on a pipe. White, so that it is never taken for a coin. */
function drawGauge(pen: Pen, x: number, floor: number, height: number): void {
  const cy = floor - height
  pen.rect(x - 2, cy, 1, height, 'pipeLit')
  pen.rect(x - 1, cy, 2, height, 'pipe')
  pen.rect(x + 1, cy, 1, height, 'pipeDark')
  pen.rect(x - 4, floor - 3, 8, 3, 'pipeDark')
  pen.rect(x - 4, floor - 3, 8, 1, 'pipeLit')
  const R = 8
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i, j)
      if (d > R + 0.3) continue
      const a = Math.atan2(-j, i)
      const tick = d > 4.6 && d < 6.2 && a > -0.6 && Math.abs((a / Math.PI) * 5 - Math.round((a / Math.PI) * 5)) < 0.16
      pen.dot(x + i, cy + j, d > R - 0.7 ? 'pipeDark' : d > R - 1.8 ? 'pipeLit' : tick ? (i > 2 ? 'lamp' : 'dialMark') : 'dial')
    }
  }
  for (let t = 0; t < 5; t++) pen.dot(x + t * 0.75, cy - t * 0.75, 'dialMark')
  pen.rect(x - 1, cy - 1, 2, 2, 'dialMark')
}

/** A warning lamp's glass under its guard, its foot at `y`. */
function drawBulb(pen: Pen, x: number, y: number): void {
  const rows = [2, 3, 4, 4, 4, 4]
  rows.forEach((half, j) => {
    for (let i = -half; i <= half; i++) pen.dot(x + i, y - rows.length + j, i < -1 && j < 4 ? 'lampLit' : i > 2 ? 'lampDeep' : 'lamp')
  })
  pen.rect(x, y - rows.length - 1, 1, rows.length + 1, 'lampDeep')
  pen.rect(x - 5, y, 11, 2, 'pipeDark')
  pen.rect(x - 5, y, 11, 1, 'pipeLit')
}

const PIPE_R = 4
/** A pipe's shading across its width, from the lit side. */
const PIPE: readonly DecorInk[] = ['pipeDark', 'pipeLit', 'pipeLit', 'pipe', 'pipe', 'pipe', 'pipeDark', 'pipeDark']

function drawPipe(pen: Pen, points: readonly (readonly [number, number])[]): void {
  const at = points.map(([c, r]) => [Math.round(c * TILE), Math.round(r * TILE)] as const)
  for (let n = 1; n < at.length; n++) {
    const [ax, ay] = at[n - 1]
    const [bx, by] = at[n]
    const level = ay === by
    const from = Math.min(level ? ax : ay, level ? bx : by)
    const to = Math.max(level ? ax : ay, level ? bx : by)
    for (let t = from; t < to; t++) {
      const collar = (t - from) % 56 > 51
      for (let k = -(collar ? 1 : 0); k < PIPE.length + (collar ? 1 : 0); k++) {
        const ink = collar && (t - from) % 56 === 52 ? 'pipeLit' : collar ? 'pipeDark' : PIPE[k]
        pen.dot(level ? t : ax - PIPE_R + k, level ? ay - PIPE_R + k : t, ink)
      }
    }
  }
  for (const [x, y] of at) {
    for (let j = -PIPE_R - 1; j <= PIPE_R; j++) {
      for (let i = -PIPE_R - 1; i <= PIPE_R; i++) pen.dot(x + i, y + j, i === -PIPE_R - 1 || j === -PIPE_R - 1 ? 'pipeLit' : i === PIPE_R || j === PIPE_R ? 'pipeDark' : 'pipe')
    }
  }
}

function drawDecor(pen: Pen, d: TempestDecor): void {
  if (d.kind === 'pipe') {
    drawPipe(pen, d.points)
    return
  }
  const x = Math.round(d.col * TILE)
  if (d.kind === 'gauge') drawGauge(pen, x, d.floorRow * TILE, d.height)
  else if (d.kind === 'lamp') {
    const foot = d.floorRow * TILE
    pen.rect(x - 1, foot - d.height, 1, d.height, 'pipeLit')
    pen.rect(x, foot - d.height, 2, d.height, 'pipe')
    pen.rect(x - 3, foot - 2, 7, 2, 'pipeDark')
    drawBulb(pen, x, foot - d.height)
  } else {
    const y = Math.round(d.row * TILE)
    pen.rect(x - 1, y, 3, 10, 'pipeDark')
    drawBulb(pen, x, y)
  }
}

/** The level's whole static play layer: halls and decoration first, so a solid's own edge is always on top. */
export function tempestGrid(map: TileMap, kit: TempestKit, pad: Pad = NO_PAD): KitGrid {
  const night = kit.name === 'tempest-night'
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  for (const hall of kit.halls ?? []) drawHall(pen, map, hall, night)
  for (const d of kit.decor ?? []) if (d.kind === 'pipe') drawDecor(pen, d)
  for (const d of kit.decor ?? []) if (d.kind !== 'pipe') drawDecor(pen, d)
  const air = airDistance(map)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      if (ch !== QUESTION && isSolid(ch)) drawSolidCell(pen, map, col, row, air, night)
    }
  }
  for (const pane of kit.panes ?? []) drawPane(pen, pane)
  for (const w of kit.wheels ?? []) drawHousing(pen, Math.round(w.col * TILE), Math.round(w.row * TILE), w.reach)
  return pen.grid
}
