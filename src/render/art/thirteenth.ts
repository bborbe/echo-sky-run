// The Thirteenth Hour's play layer as one grid of palette indices: snow white over ice blue and slate,
// with the sleeping town's houses, lanterns and bell tower as decoration.
//
// It is a dark kit: the sky is the blue hour before sunrise, so the solids are dark slate under a snow
// white lip, `lip`, the one bright line that marks what Pip can stand on. Decoration never carries a
// dark edge — that is what marks a solid — so a house, a lantern or the tower is drawn from the
// decor's own middle tones.

import type { ArtKit, ThirteenthDecor, ThirteenthHourKit } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { CONVEYOR_LEFT, CONVEYOR_RIGHT, QUESTION, isOneWay, isSolid, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { edgeColOf, hash, NO_PAD, Pen as KitPen, type KitGrid, type Pad } from './kit-grid.ts'
import { airDistance } from './meadow.ts'
import type { Keys, Mask } from './mask.ts'
import { THIRTEENTH_DECOR, THIRTEENTH_TERRAIN, type Palette } from './palette.ts'

type TerrainInk = keyof typeof THIRTEENTH_TERRAIN
type DecorInk = keyof typeof THIRTEENTH_DECOR
type SolidInk = 'outline' | TerrainInk
type ThirteenthInk = SolidInk | `d-${DecorInk}`
type Pen = KitPen<ThirteenthInk>

const TERRAIN_INKS = Object.keys(THIRTEENTH_TERRAIN) as TerrainInk[]
const DECOR_INKS = Object.keys(THIRTEENTH_DECOR) as DecorInk[]
const INKS: readonly ThirteenthInk[] = ['outline', ...TERRAIN_INKS, ...DECOR_INKS.map((ink): ThirteenthInk => `d-${ink}`)]
const INDEX = new Map<ThirteenthInk, number>(INKS.map((name, i) => [name, i + 1]))
const FIRST_DECOR = TERRAIN_INKS.length + 2

/** True for a kit of this look, so a painter can narrow a level's kit. */
export function isThirteenth(kit: ArtKit | undefined): kit is ThirteenthHourKit {
  return kit?.name === 'thirteenth-hour'
}

/** True when a grid value is a decoration colour, never a terrain one. */
export function isThirteenthDecorIndex(value: number): boolean {
  return value >= FIRST_DECOR
}

/** The hex of every grid value in the level's palette. Entry 0 is unused. */
export function thirteenthColours(palette: Palette): readonly string[] {
  return ['#000000', palette.outline, ...Object.values(THIRTEENTH_TERRAIN), ...Object.values(THIRTEENTH_DECOR)]
}

// ---------------------------------------------------------------------------------------------------
// Solids
// ---------------------------------------------------------------------------------------------------

/** The snow lip on a floor: white, shaded, then a deep ice line. */
const LEDGE: readonly SolidInk[] = ['outline', 'lip', 'lip', 'lipShade', 'lipShade', 'snowDeep']
const BODY: readonly TerrainInk[] = ['body', 'bodyDark', 'bodyDeep', 'bodyNight']

/** Slate blocks in a running bond; the further from the air, the darker. */
function slate(x: number, y: number, depthAt: (x: number, y: number) => number): SolidInk {
  const row = Math.floor((y - LEDGE.length) / TILE)
  const v = y - LEDGE.length - row * TILE
  const sx = x + (row & 1) * 24
  const col = Math.floor(sx / 48)
  const u = sx - col * 48
  const id = hash(col, row)
  const depth = depthAt(col * 48 - (row & 1) * 24 + 24, y - v + 8) || depthAt(x, y)
  const n = depth > 46 + 14 * id ? 3 : depth > 28 + 12 * id ? 2 : depth > 14 + 12 * id ? 1 : 0
  if (u === 0 || v === 0) return n === 3 ? 'outline' : BODY[n + 1]
  if (v === 1) return n === 0 ? 'shine' : BODY[n - 1]
  // A fleck of snow caught on the block's face.
  if (n < 2 && id > 0.58 && u + v * 1.4 > 34 && u + v * 1.4 < 38) return n === 0 ? 'shine' : 'body'
  return BODY[n]
}

/** The ice trim along an open side or underside, from the edge in, `wide` px of it: null where the slate begins. */
function trim(edge: number, lit: boolean, wide = 2): SolidInk | null {
  if (edge === 0) return 'outline'
  if (edge > wide) return null
  return edge === 1 ? (lit ? 'ice' : 'iceDark') : lit ? 'iceDark' : 'body'
}

/** True where a column has no ground from this row down: whoever falls there is lost. */
export function bottomless(map: TileMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols) return false
  for (let r = Math.max(0, row); r < map.rows; r++) if (isSolid(tileAt(map, col, r))) return false
  return true
}

/** One solid cell. Past the map's edge counts as solid, so the ground runs off the view instead of ending. */
function drawSolidCell(pen: Pen, map: TileMap, col: number, row: number, air: Float32Array): void {
  // Padded columns repeat the map's edge column, so the neighbour lookup reads through `edgeColOf` too:
  // the snow lip then runs on to the padded edge instead of stopping at the map's own last column.
  const open = (c: number, r: number): boolean => r >= 0 && r < map.rows && !isSolid(tileAt(map, edgeColOf(c, map.cols), r))
  const [up, down, left, right] = [open(col, row - 1), open(col, row + 1), open(col - 1, row), open(col + 1, row)]
  const wide = map.cols * TILE
  const depthAt = (x: number, y: number): number => air[Math.min(map.rows * TILE - 1, y) * wide + Math.max(0, Math.min(wide - 1, x))]
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const [x, y] = [col * TILE + lx, row * TILE + ly]
      const [l, r] = [left ? lx : TILE, right ? TILE - 1 - lx : TILE]
      const side = Math.min(l, r)
      const under = down ? TILE - 1 - ly : TILE
      if (up && ly < LEDGE.length) pen.dot(x, y, side === 0 ? 'outline' : LEDGE[ly])
      else pen.dot(x, y, trim(Math.min(side, under), l <= r) ?? slate(x, y, depthAt))
    }
  }
}

/** An ice shelf one can jump up through: snow on top, ice below, outlined at both ends. */
const BOARD: readonly SolidInk[] = ['outline', 'lip', 'lip', 'lipShade', 'ice', 'iceDark', 'outline']
function drawBoard(pen: Pen, map: TileMap, col: number, row: number): void {
  const [x, y] = [col * TILE, row * TILE]
  BOARD.forEach((ink, j) => pen.rect(x, y + j, TILE, 1, ink))
  // Neighbours read through `edgeColOf`, so a shelf running to the map's edge carries on into the pad
  // instead of gaining a repeated end cap there.
  if (!isOneWay(tileAt(map, edgeColOf(col - 1, map.cols), row))) pen.rect(x, y, 1, BOARD.length, 'outline')
  if (!isOneWay(tileAt(map, edgeColOf(col + 1, map.cols), row))) pen.rect(x + TILE - 1, y, 1, BOARD.length, 'outline')
}

// ---------------------------------------------------------------------------------------------------
// Decoration
// ---------------------------------------------------------------------------------------------------

/** A soft amber glow: a ring of pixels that fades outward, laid only where the grid is still empty. */
function glow(pen: Pen, cx: number, cy: number, r: number): void {
  for (let v = -r; v <= r; v++) {
    for (let u = -r; u <= r; u++) {
      const d = Math.hypot(u, v)
      if (d > r || d < r - 2.2) continue
      const px = cx + u
      const py = cy + v
      if (px < 0 || py < 0 || px >= pen.grid.w || py >= pen.grid.h) continue
      if (pen.grid.data[py * pen.grid.w + px] === 0) pen.dot(px, py, 'd-glow')
    }
  }
}

/** A sleeping house: timber wall, snow-laden roof, amber window, pine shutters. `col` is its left edge. */
function drawHouse(pen: Pen, d: Extract<ThirteenthDecor, { kind: 'house' }>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const w = Math.round(d.tiles * TILE)
  const top = floor - d.height
  const roofH = Math.max(10, Math.round(d.height * 0.3))
  const wallTop = top + roofH
  // The wall: lit on the left, shaded on the right, with timber beams.
  for (let y = wallTop; y < floor; y++) {
    for (let u = 0; u < w; u++) {
      const beam = u === 0 || u === w - 1 || (u % 24 === 0 && u > 2 && u < w - 3) || y === wallTop || y === floor - 1
      const ink: DecorInk = beam ? 'beam' : u < w * 0.45 ? 'wallLit' : u > w * 0.78 ? 'wallShade' : 'wall'
      pen.dot(x + u, y, `d-${ink}`)
    }
  }
  // The snow roof: a thick cap overhanging both walls, lit on top and shaded under the eave.
  for (let v = 0; v < roofH; v++) {
    const half = Math.round((w / 2) * (0.25 + 0.75 * (v / Math.max(1, roofH - 1)))) + 4
    const mid = x + Math.round(w / 2)
    for (let u = -half; u <= half; u++) {
      const edge = Math.abs(u) > half - 3
      const ink: DecorInk = d.roof === 'slate' && v > roofH * 0.45 && !edge ? (u + v < 0 ? 'roofSlateLit' : 'roofSlate') : v >= roofH - 2 ? 'roofSnowShade' : edge ? 'roofSnowDeep' : 'roofSnow'
      pen.dot(mid + u, top + v, `d-${ink}`)
    }
  }
  // A chimney with its own snow cap.
  const chX = x + Math.round(w * 0.72)
  const chTop = top - 6
  pen.rect(chX, chTop + 3, 7, Math.max(0, wallTop - chTop - 3), 'd-wallShade')
  pen.rect(chX, chTop, 9, 3, 'd-snowCap')
  pen.rect(chX, chTop + 3, 9, 1, 'd-roofSnowShade')
  // A thin thread of smoke from the chimney, drifting up and right.
  for (let i = 0; i < 5; i++) {
    const sx = chX + 4 + i * 3
    const sy = chTop - 4 - i * 4
    const rr = 1.2 + i * 0.35
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (Math.hypot(u, v) <= rr) pen.dot(sx + u, sy + v, `d-${i < 3 ? 'roofSnowShade' : 'stoneLit'}`)
  }
  // The window: a dark frame, amber glass with a bright core, a mullion; shutters on both sides.
  const winW = 14
  const winH = 16
  const wx = x + Math.round(w * 0.24)
  const wy = wallTop + Math.round((floor - wallTop - winH) / 2)
  pen.rect(wx - 2, wy - 2, winW + 4, winH + 4, 'd-clockInk')
  for (let v = 0; v < winH; v++) {
    for (let u = 0; u < winW; u++) {
      const mullion = u === winW / 2 - 1 || u === winW / 2 || v === winH / 2 - 1
      const ink: DecorInk = d.window === 'dark' ? (mullion ? 'clockInk' : 'windowDark') : mullion ? 'windowAmberDark' : v < 4 && u < 6 ? 'windowAmberLit' : 'windowAmber'
      pen.dot(wx + u, wy + v, `d-${ink}`)
    }
  }
  if (d.window === 'amber') glow(pen, wx + winW / 2, wy + winH / 2, 15)
  if (d.shutter === 'pine') {
    for (const side of [wx - 9, wx + winW + 3]) {
      pen.rect(side, wy - 1, 6, winH + 2, 'd-shutterPine')
      pen.rect(side + 1, wy - 1, 1, winH + 2, 'd-shutterPineLit')
      for (let v = 3; v < winH; v += 5) pen.rect(side + 1, wy + v, 4, 1, 'd-shutterPineDark')
    }
  }
  // The door on the right, a dark step under it.
  const dx = x + Math.round(w * 0.64)
  pen.rect(dx, floor - 22, 12, 22, 'd-door')
  pen.rect(dx + 1, floor - 21, 1, 20, 'd-shutterPineLit')
  pen.rect(dx + 9, floor - 13, 2, 2, 'd-bell')
  pen.rect(dx - 2, floor - 2, 16, 2, 'd-roofSnowShade')
}

/** The bell tower stopped at 13: stone under a snow roof, the dial with its hand at the thirteenth hour, the bell in its arch. */
function drawBelltower(pen: Pen, d: Extract<ThirteenthDecor, { kind: 'belltower' }>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const w = Math.round(d.tiles * TILE)
  const top = floor - d.height
  const roofH = Math.round(d.height * 0.22)
  const bodyTop = top + roofH
  // Stone blocks: lighter on the left, shaded on the right, with a course every tile.
  for (let y = bodyTop; y < floor; y++) {
    for (let u = 0; u < w; u++) {
      const row = Math.floor((y - bodyTop) / TILE)
      const uu = (u + (row & 1) * 8) % 16
      const seam = uu === 0 || (y - bodyTop) % TILE === 0
      const ink: DecorInk = seam ? 'stoneDeep' : u === 0 || u === w - 1 ? 'stoneShade' : u < w * 0.35 ? 'stoneLit' : u > w * 0.78 ? 'stoneShade' : 'stone'
      pen.dot(x + u, y, `d-${ink}`)
    }
  }
  // The belfry arch and its bell.
  const archW = Math.min(w - 12, 22)
  const archX = x + Math.round((w - archW) / 2)
  const archY = bodyTop + 8
  const archH = 20
  pen.rect(archX - 2, archY - 2, archW + 4, archH + 4, 'd-stoneDeep')
  pen.rect(archX, archY, archW, archH, 'd-stoneDeep')
  pen.rect(archX + 2, archY + 2, archW - 4, archH - 4, 'd-clockInk')
  const bellX = archX + Math.round(archW / 2)
  for (let v = 0; v < 12; v++) {
    const half = v < 4 ? 3 + v : 7
    for (let u = -half; u <= half; u++) pen.dot(bellX + u, archY + 4 + v, `d-${u < -half + 2 ? 'bellLit' : u > half - 2 ? 'bellDark' : 'bell'}`)
  }
  pen.rect(bellX - 1, archY + 16, 3, 3, 'd-bellDark')
  // The dial: a thirteen-hour dial — thirteen marks evenly round the face, the thirteenth at the top
  // picked out in amber, and the hand stopped on it. The hour the clock never shows.
  const dialR = Math.min(Math.round(w * 0.32), 14)
  const dialY = bodyTop + roofH + Math.round((floor - bodyTop - roofH) * 0.38)
  const dialX = x + Math.round(w / 2)
  const step = (Math.PI * 2) / 13
  for (let v = -dialR; v <= dialR; v++) {
    for (let u = -dialR; u <= dialR; u++) {
      const q = Math.hypot(u, v)
      if (q > dialR + 0.4) continue
      let a = Math.atan2(u, -v)
      if (a < 0) a += Math.PI * 2
      const k = Math.round(a / step) % 13
      // Wrap the angle difference, or the mark at the top loses its left half (a is near 2π there).
      const raw = Math.abs(a - k * step)
      const off = Math.min(raw, Math.PI * 2 - raw)
      const thirteenth = k === 0
      const inner = thirteenth ? dialR * 0.46 : dialR * 0.62
      const mark = q > inner && q < dialR * 0.84 && off * q < (thirteenth ? 2.1 : 1.3)
      const ink: DecorInk = q > dialR - 1.4 ? 'bellDark' : q > dialR - 2.6 ? 'bell' : mark ? (thirteenth ? 'windowAmber' : 'clockInk') : 'clockFace'
      pen.dot(dialX + u, dialY + v, `d-${ink}`)
    }
  }
  // The hand stands on the thirteenth mark, straight up, with a short tail below the centre.
  for (let t = -3; t < dialR * 0.8; t += 0.5) pen.dot(dialX, dialY - Math.round(t), 'd-clockInk')
  pen.rect(dialX - 1, dialY - 1, 3, 3, 'd-bell')
  // The snow roof, a steep cap, and the weathercock on its point.
  for (let v = 0; v < roofH; v++) {
    const half = Math.round((w / 2) * (0.2 + 0.8 * (v / Math.max(1, roofH - 1)))) + 4
    for (let u = -half; u <= half; u++) {
      const edge = Math.abs(u) > half - 3
      pen.dot(x + Math.round(w / 2) + u, top + v, `d-${v >= roofH - 2 ? 'roofSnowShade' : edge ? 'roofSnowDeep' : 'roofSnow'}`)
    }
  }
  const cx = x + Math.round(w / 2)
  pen.rect(cx, top - 10, 1, 10, 'd-bellDark')
  pen.rect(cx + 1, top - 10, 5, 2, 'd-bell')
  pen.rect(cx + 1, top - 7, 3, 2, 'd-bellLit')
  pen.rect(cx - 2, floor - 3, w + 4, 3, 'd-roofSnowShade')
}

/** A hanging lantern on a dark post: glass lit amber or unlit slate, a dark edge, a snow cap. */
function drawLantern(pen: Pen, d: Extract<ThirteenthDecor, { kind: 'lantern' }>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const top = floor - d.height
  // The post, with a lit edge and a snow cap.
  pen.rect(x - 2, top + 8, 4, d.height - 8, 'd-post')
  pen.rect(x - 2, top + 8, 1, d.height - 8, 'd-postLit')
  pen.rect(x - 3, floor - 3, 6, 3, 'd-postShade')
  pen.rect(x - 4, top + 4, 8, 4, 'd-snowCap')
  pen.rect(x - 4, top + 8, 8, 1, 'd-roofSnowShade')
  // The arm and the lantern hanging from it.
  pen.rect(x - 8, top + 2, 8, 2, 'd-postShade')
  const lx = x - 10
  const ly = top + 4
  pen.rect(lx - 1, ly, 12, 2, 'd-postShade')
  pen.rect(lx, ly + 2, 10, 12, 'd-postShade')
  pen.rect(lx + 1, ly + 3, 8, 10, d.lit ? 'd-windowAmber' : 'd-windowDark')
  if (d.lit) {
    pen.rect(lx + 3, ly + 5, 4, 6, 'd-windowAmberLit')
    glow(pen, lx + 5, ly + 8, 14)
  } else {
    pen.rect(lx + 1, ly + 3, 1, 10, 'd-stoneLit')
    pen.rect(lx + 8, ly + 3, 1, 10, 'd-stoneLit')
  }
  pen.rect(lx - 1, ly + 14, 12, 2, 'd-postShade')
  pen.rect(lx, ly, 10, 2, 'd-snowCap')
}

/** A snow-laden pine: a dark trunk and three tiers of boughs under their snow. */
function drawSnowpine(pen: Pen, d: Extract<ThirteenthDecor, { kind: 'snowpine' }>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const top = floor - d.height
  pen.rect(x - 2, floor - Math.round(d.height * 0.22), 4, Math.round(d.height * 0.22), 'd-beam')
  const tiers = 3
  for (let t = 0; t < tiers; t++) {
    const baseY = floor - Math.round(d.height * 0.18 * (t + 1)) - 2
    const half = Math.round(d.height * 0.22 * (t + 1)) + 3
    const h = Math.round(d.height * 0.34)
    for (let v = 0; v < h; v++) {
      const span = Math.round(half * (v / Math.max(1, h - 1)))
      for (let u = -span; u <= span; u++) {
        const snow = v < Math.max(2, Math.round(h * 0.32)) || Math.abs(u) > span - 2
        pen.dot(x + u, baseY - h + v, `d-${snow ? (v === 0 ? 'roofSnow' : 'roofSnowShade') : 'shutterPine'}`)
      }
    }
  }
  void top
}

/** The sleeping fountain: a wide stone basin under a snow cap, a frozen pool, a pedestal and its still spout. */
function drawFountain(pen: Pen, d: Extract<ThirteenthDecor, { kind: 'fountain' }>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const w = Math.round(d.tiles * TILE)
  const top = floor - d.height
  const mid = x + Math.round(w / 2)
  const basinH = Math.max(12, Math.round(d.height * 0.36))
  const basinTop = floor - basinH
  // The basin: a stone bowl, lit on the left, shaded on the right, its lip a light band under snow.
  const bowlTop = Math.round(w * 0.86)
  const bowlBottom = Math.round(w * 0.56)
  for (let y = basinTop; y < floor; y++) {
    const t = (y - basinTop) / Math.max(1, basinH - 1)
    const half = Math.round((bowlTop + (bowlBottom - bowlTop) * t) / 2)
    for (let u = -half; u <= half; u++) {
      const edge = Math.abs(u) >= half - 1
      const ink: DecorInk = edge ? 'stoneDeep' : u < -half * 0.45 ? 'stoneLit' : u > half * 0.55 ? 'stoneShade' : 'stone'
      pen.dot(mid + u, y, `d-${ink}`)
    }
  }
  // A plinth under the bowl.
  const plinth = Math.round(w * 0.36)
  for (let y = floor - 3; y < floor; y++) {
    for (let u = -plinth; u <= plinth; u++) pen.dot(mid + u, y, `d-${Math.abs(u) >= plinth - 1 ? 'stoneDeep' : u < 0 ? 'stoneShade' : 'stone'}`)
  }
  // The frozen pool inside the rim: a dark slate sheet under a thin snow cap.
  for (let u = -Math.round(bowlTop / 2) + 3; u <= Math.round(bowlTop / 2) - 3; u++) {
    pen.dot(mid + u, basinTop + 2, 'd-roofSlateLit')
    pen.dot(mid + u, basinTop + 3, 'd-roofSlate')
    pen.dot(mid + u, basinTop + 4, 'd-stoneDeep')
  }
  // The snow on the basin's rim: short lumps on the lit left, dimmed on the right and broken along its
  // lower edge, so the long flat rim never reads as a low step.
  for (let u = -Math.round(bowlTop / 2); u <= Math.round(bowlTop / 2); u++) {
    const left = u < -Math.round(bowlTop * 0.12)
    const lump = (((u % 9) + 9) % 9) < 4
    pen.dot(mid + u, basinTop, left && lump ? 'd-roofSnow' : 'd-roofSnowShade')
    pen.dot(mid + u, basinTop + 1, lump ? 'd-roofSnowShade' : 'd-stoneLit')
  }
  for (let u = -Math.round(bowlTop / 2) + 1; u <= -Math.round(bowlTop / 4); u++) pen.dot(mid + u, basinTop - 1, 'd-snowCap')
  // The pedestal: a slim stone column from the pool up to the upper bowl.
  const colW = Math.max(6, Math.round(w * 0.16))
  const upperTop = top + Math.round(d.height * 0.16)
  for (let y = upperTop; y < basinTop + 2; y++) {
    for (let u = -Math.floor(colW / 2); u <= Math.floor(colW / 2); u++) {
      const ink: DecorInk = Math.abs(u) === Math.floor(colW / 2) ? 'stoneDeep' : u < 0 ? 'stoneLit' : 'stoneShade'
      pen.dot(mid + u, y, `d-${ink}`)
    }
  }
  // The upper bowl: a small stone dish with a snow cap and the frozen spout above it.
  const dish = Math.round(w * 0.3)
  for (let v = 0; v < 4; v++) {
    const half = Math.round(dish * (0.55 + 0.45 * (v / 3)))
    for (let u = -half; u <= half; u++) {
      const ink: DecorInk = v === 0 ? 'roofSnow' : v === 1 ? 'roofSnowShade' : Math.abs(u) >= half - 1 ? 'stoneDeep' : u < 0 ? 'stoneLit' : 'stoneShade'
      pen.dot(mid + u, upperTop + v, `d-${ink}`)
    }
  }
  // The spout: a short stone stem and a finial, its snow cap on top. Nothing runs.
  pen.rect(mid - 2, upperTop - Math.round(d.height * 0.16), 5, Math.round(d.height * 0.16) + 1, 'd-stone')
  pen.rect(mid - 2, upperTop - Math.round(d.height * 0.16), 1, Math.round(d.height * 0.16) + 1, 'd-stoneLit')
  pen.rect(mid - 3, top, 7, 3, 'd-snowCap')
  pen.rect(mid - 3, top + 3, 7, 1, 'd-roofSnowShade')
}

function drawDecor(pen: Pen, d: ThirteenthDecor): void {
  if (d.kind === 'house') drawHouse(pen, d)
  else if (d.kind === 'belltower') drawBelltower(pen, d)
  else if (d.kind === 'lantern') drawLantern(pen, d)
  else if (d.kind === 'fountain') drawFountain(pen, d)
  else drawSnowpine(pen, d)
}

/** A painted box in level px: `x0..x1` and `y0..y1`, `x1` and `y1` exclusive. */
export interface PaintBox {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

/**
 * The painted footprint of a decor piece as boxes, from the painters' own formulas: the snowpine's
 * boughs reach `round(h * 0.22 * 3) + 3` px each side of its column (up to 65 px wide); a house or a
 * bell tower has its walls and its snow roof overhanging 4 px each side (the house also its chimney
 * above the roof); the fountain's basin is `round(w * 0.86 / 2)` px each side of its centre. Drawing
 * only: tests use it to keep decor clear of the play markers.
 */
export function decorPaintBoxes(d: ThirteenthDecor): PaintBox[] {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  if (d.kind === 'snowpine') {
    const half = Math.round(d.height * 0.22 * 3) + 3
    const top = floor - Math.round(d.height * 0.18 * 3) - 2 - Math.round(d.height * 0.34)
    return [{ x0: x - half, y0: top, x1: x + half + 1, y1: floor }]
  }
  if (d.kind === 'fountain') {
    const w = Math.round(d.tiles * TILE)
    const mid = x + Math.round(w / 2)
    const half = Math.round((w * 0.86) / 2)
    return [{ x0: mid - half, y0: floor - d.height, x1: mid + half + 1, y1: floor }]
  }
  if (d.kind === 'lantern') {
    return [{ x0: x - 11, y0: floor - d.height, x1: x + 8, y1: floor }]
  }
  const w = Math.round(d.tiles * TILE)
  const top = floor - d.height
  const roofH = d.kind === 'house' ? Math.max(10, Math.round(d.height * 0.3)) : Math.round(d.height * 0.22)
  const boxes: PaintBox[] = [
    { x0: x, y0: top + roofH, x1: x + w, y1: floor },
    { x0: x - 4, y0: top, x1: x + w + 4, y1: top + roofH },
  ]
  if (d.kind === 'house') {
    const chX = x + Math.round(w * 0.72)
    boxes.push({ x0: chX, y0: top - 6, x1: chX + 9, y1: top })
  } else {
    const cx = x + Math.round(w / 2)
    boxes.push({ x0: cx, y0: top - 10, x1: cx + 6, y1: top })
  }
  return boxes
}

/** The level's whole static play layer: decoration first, so a solid's own edge is always on top. */
export function thirteenthGrid(map: TileMap, kit: ThirteenthHourKit, pad: Pad = NO_PAD): KitGrid {
  const pen: Pen = new KitPen((map.cols + pad.left + pad.right) * TILE, map.rows * TILE, INDEX, pad.left * TILE, 0)
  for (const d of kit.decor ?? []) drawDecor(pen, d)
  const air = airDistance(map)
  for (let row = 0; row < map.rows; row++) {
    for (let col = -pad.left; col < map.cols + pad.right; col++) {
      const ch = tileAt(map, edgeColOf(col, map.cols), row)
      // A `?` block and a belt are drawn by the game's own prop painter, never as snow: baking snow
      // behind them would leave a false solid when the block is bumped or the belt moves.
      const belt = ch === CONVEYOR_RIGHT || ch === CONVEYOR_LEFT
      if (isSolid(ch) && ch !== QUESTION && !belt) drawSolidCell(pen, map, col, row, air)
      else if (isOneWay(ch)) drawBoard(pen, map, col, row)
    }
  }
  return pen.grid
}

// ---------------------------------------------------------------------------------------------------
// The look room's pictures: the ghost lamp, lit and unlit
// ---------------------------------------------------------------------------------------------------

export const THIRTEENTH_LAMP_KEYS: Keys = {
  o: 'outline',
  p: 'slateDeep',
  P: 'iceBlue',
  s: 'slateBlue',
  g: 'lampGlass',
  G: 'lampGlassLit',
  d: 'lampGlassDark',
  r: 'iceBlue',
  w: 'snowShade',
}

/** The post under the lantern: 16 wide, with a lit ice edge and a snow mound at its foot. */
const LAMP_POST: readonly string[] = [
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.......oPpo.....',
  '.....oowwoo.....',
  '....owwwwwwo....',
  '...owwwrrrwwo...',
  '..owwrrrrrrwwo..',
  '..orrrrrrrrrro..',
]

/** The lantern head: a snow cap, a dark frame, and glass that is lit amber or unlit slate with an ice rim. */
function lampHead(lit: boolean): readonly string[] {
  const glass = lit ? ['..ogGGGGgo......', '..ogGGGGgo......', '..ogGGGGgo......', '..oggggggo......'] : ['..odrrrrdo......', '..odrrrrdo......', '..odrrrrdo......', '..oddddddo......']
  return ['..oooooooo......', '.owwwwwwwwo.....', '.orrrrrrrro.....', '..oooooooo......', '..opsssspo......', '..opsssspo......', ...glass, '..opsssspo......', '..oooooooo......']
}

/** The lit ghost lamp: 16 wide, 35 tall, feet on the bottom row. */
export const THIRTEENTH_LAMP_LIT: Mask = [...lampHead(true), ...LAMP_POST]
/** The unlit ghost lamp: the same post and frame, its glass dark slate with an ice rim. */
export const THIRTEENTH_LAMP_DARK: Mask = [...lampHead(false), ...LAMP_POST]
