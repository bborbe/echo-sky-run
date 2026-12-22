import { describe, expect, it } from 'vitest'
import { artKitFor, type HarbourKit, type MeadowKit } from '../../levels/art-kit.ts'
import { LEVEL_META, LEVEL_ROWS } from '../../levels/test/test-harbour.level.ts'
import { LEVEL_ROWS as RIGGING_ROWS } from '../../levels/test/test-rigging.level.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../camera.ts'
import { HARBOUR_LAYERS, WATER_LAYERS, paintHarbourLight } from '../harbour-scene.ts'
import { HAZE_TOP } from '../parallax.ts'
import { kitGrid } from '../world.ts'
import { FLAG_FRAMES, flagColour, flagMask, harbourColours, harbourGrid, isHarbour, isHarbourDecorIndex } from './harbour.ts'
import type { KitGrid } from './kit-grid.ts'
import { CLEAR } from './mask.ts'
import {
  HARBOUR_PAINT,
  HARBOUR_TERRAIN,
  HARBOUR_THEME,
  INK,
  MEADOW_PAINT,
  MEADOW_TERRAIN,
  MEADOW_THEME,
  SKY,
  paletteFor,
  skyFor,
} from './palette.ts'

const MAP = parseLevel(LEVEL_ROWS)
const DECLARED = artKitFor('test-harbour')
if (!isHarbour(DECLARED)) throw new Error('test-harbour does not declare the harbour kit')
const KIT: HarbourKit = DECLARED
const PALETTE = paletteFor('test-harbour')
const GRID = harbourGrid(MAP, KIT)
const COLOURS = harbourColours(PALETTE)

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}

const at = (grid: KitGrid, x: number, y: number): number => grid.data[y * grid.w + x]
const tileOf = (x: number, y: number): string => tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE))
const solidAt = (x: number, y: number): boolean => tileOf(x, y) === '#'

/** Every colour only the meadow draws: its scenery, its stone, and its grass and earth. */
const MEADOW_ONLY = new Set<string>([
  ...Object.values(MEADOW_PAINT),
  ...Object.values(MEADOW_TERRAIN),
  ...Object.values(MEADOW_THEME.ink),
])

/** The colours a baked play layer really puts on screen. */
function drawn(grid: KitGrid, colours: readonly string[]): Set<string> {
  return new Set([...new Set(grid.data)].filter((v) => v !== 0).map((v) => colours[v]))
}

/** A canvas double that keeps every colour handed to it, gradients included, and paints nothing. */
function colourProbe(): { readonly ctx: CanvasRenderingContext2D; readonly seen: Set<string> } {
  const seen = new Set<string>()
  const gradient = { addColorStop: (_: number, colour: string) => void seen.add(colour) }
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => (key === 'createLinearGradient' || key === 'createRadialGradient' ? () => gradient : () => undefined),
    set: (_, key, value) => {
      if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') seen.add(value)
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen }
}

describe('the Brasswater Harbour kit is opt-in', () => {
  it('gives the level that declares it its own palette, the same object every time', () => {
    expect(PALETTE).toEqual({ ...INK, ...HARBOUR_THEME.ink })
    expect(paletteFor('test-harbour')).toBe(PALETTE)
    expect(skyFor('test-harbour')).toEqual({ ...SKY, ...HARBOUR_THEME.sky })
    expect(skyFor('test-harbour')).toBe(skyFor('test-harbour'))
  })

  it('leaves the meadow on the meadow', () => {
    expect(paletteFor('test-meadow')).toEqual({ ...INK, ...MEADOW_THEME.ink })
    expect(artKitFor('test-meadow')?.name).toBe('windmill-meadows')
  })
})

describe('the harbour never draws a meadow tile', () => {
  // Through `kitGrid`, the painter's own dispatch: this is the call that would hand a harbour level the
  // meadow's terrain.
  it('puts no meadow colour in its play layer', () => {
    const { grid, colours } = kitGrid(MAP, LEVEL_META.artKit, PALETTE)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })

  it('would be caught if it did: the same rows under the meadow kit are full of them', () => {
    const meadow: MeadowKit = { name: 'windmill-meadows' }
    // Even with the harbour's own palette, the meadow's masonry and seams give it away.
    const { grid, colours } = kitGrid(MAP, meadow, PALETTE)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex)).length).toBeGreaterThan(0)
  })

  it('paints its horizon, its light and its flags in its own colours alone', () => {
    const { ctx, seen } = colourProbe()
    for (const layer of HARBOUR_LAYERS) layer.paint(ctx)
    paintHarbourLight(ctx, 398)
    const cloth = new Set(Array.from({ length: FLAG_FRAMES }, (_, i) => flagMask(i).join('')).join('').replaceAll(CLEAR, ''))
    expect(cloth.size).toBeGreaterThan(1)
    for (const ch of cloth) seen.add(flagColour(ch))
    const own = new Set<string>([...Object.values(HARBOUR_PAINT), '#FFFFFF'])
    expect(seen.size).toBeGreaterThan(20)
    expect([...seen].filter((hex) => !own.has(hex))).toEqual([])
    expect([...own].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })
})

describe('the docks are drawn exactly where they are solid', () => {
  it('gives a wall that reaches the top row its boards there, though it goes on above the map', () => {
    const bare: HarbourKit = { name: 'brasswater-harbour' }
    const tall = harbourGrid(parseLevel(['#..', '#..', '###']), bare)
    const low = harbourGrid(parseLevel(['...', '#..', '#..', '###']), bare)
    // The boards run along x, so the surface looks the same a row further down.
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < TILE; x++) expect(at(tall, x, y), `${x},${y}`).toBe(at(low, x, y + TILE))
    }
    expect(at(tall, TILE - 1, 0), 'its corner is cut').toBe(0)
  })

  it('fills every solid cell but for its outer corner pixels', () => {
    let cells = 0
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        cells++
        let holes = 0
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (at(GRID, col * TILE + x, row * TILE + y) === 0) holes++
        expect(holes, `cell ${col},${row}`).toBeLessThanOrEqual(2)
      }
    }
    expect(cells).toBeGreaterThan(100)
  })

  it('draws no decoration inside a solid, and no dock outside one', () => {
    for (let y = 0; y < GRID.h; y++) {
      for (let x = 0; x < GRID.w; x++) {
        const v = at(GRID, x, y)
        if (v === 0) continue
        if (solidAt(x, y)) expect(isHarbourDecorIndex(v), `decoration at ${x},${y}`).toBe(false)
        else if (!isHarbourDecorIndex(v)) expect(isOneWay(tileOf(x, y)) && y % TILE < 6, `dock at ${x},${y}`).toBe(true)
      }
    }
  })

  it('edges every walkable surface in a dark line, pallets included', () => {
    const stands = (x: number, y: number): boolean => solidAt(x, y) || isOneWay(tileOf(x, y))
    for (let x = 0; x < GRID.w; x++) {
      for (let y = TILE; y < GRID.h; y += TILE) {
        if (!stands(x, y) || stands(x, y - 1)) continue
        if (at(GRID, x, y) === 0) {
          // Only a dock's outer corner may lose its pixel; a pallet is drawn along its whole top.
          expect(isOneWay(tileOf(x, y)), `invisible pallet at ${x},${y}`).toBe(false)
          continue
        }
        expect(luminance(COLOURS[at(GRID, x, y)]), `surface at ${x},${y}`).toBeLessThan(0.09)
      }
    }
  })

  it('leaves no wide blank patch on a quay wall', () => {
    let patches = 0
    for (let y = 0; y + 24 <= GRID.h; y += 8) {
      for (let x = 0; x + 24 <= GRID.w; x += 8) {
        const corners = [[0, 0], [23, 0], [0, 23], [23, 23]]
        if (!corners.every(([i, j]) => solidAt(x + i, y + j))) continue
        patches++
        const tones = new Set<number>()
        for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) tones.add(at(GRID, x + i, y + j))
        expect(tones.size, `patch at ${x},${y}`).toBeGreaterThanOrEqual(3)
      }
    }
    expect(patches).toBeGreaterThan(20)
  })

  it('draws a crate only where the level is solid', () => {
    for (const r of KIT.cargo ?? []) {
      for (let row = r.fromRow; row <= r.toRow; row++) {
        for (let col = r.fromCol; col <= r.toCol; col++) expect(tileAt(MAP, col, row), `crate at ${col},${row}`).toBe('#')
      }
    }
  })
})

describe('harbour decoration never passes for a solid or a hazard', () => {
  it('shares no colour with the docks or any sprite', () => {
    const solids = new Set<string>([...Object.values(PALETTE), ...Object.values(HARBOUR_TERRAIN)])
    for (const [name, hex] of Object.entries(HARBOUR_PAINT)) expect(solids.has(hex), name).toBe(false)
  })

  it('stands every piece on solid ground in open air, and hangs the rest from something', () => {
    for (const d of KIT.decor ?? []) {
      const col = Math.floor(d.col)
      const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 0) : 0)) - 1
      if (d.kind === 'piles') {
        for (let c = col; c <= last; c++) expect(isSolid(tileAt(MAP, c, d.row)), `piles at ${c} hold up nothing`).toBe(true)
      } else if (d.kind === 'hoist') {
        for (let c = col; c <= last; c++) expect(isOneWay(tileAt(MAP, c, d.row)), `hoist at ${c} holds no pallet`).toBe(true)
      } else {
        for (const c of [col, Math.max(col, last)]) {
          expect(isSolid(tileAt(MAP, c, d.floorRow)), `${d.kind} at ${c} has no floor`).toBe(true)
          expect(isSolid(tileAt(MAP, c, d.floorRow - 1)), `${d.kind} at ${c} is buried`).toBe(false)
        }
      }
    }
  })

  it('keeps every scenery colour light enough for the Echo to be edged against it', () => {
    const edge = luminance(INK.echoEdge)
    for (const [name, hex] of Object.entries(HARBOUR_PAINT)) {
      expect((luminance(hex) + 0.05) / (edge + 0.05), `${name} ${hex}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('flies the flag: every step differs from the next, and the ripple closes', () => {
    for (let i = 0; i < FLAG_FRAMES; i++) expect(flagMask(i)).not.toEqual(flagMask(i + 1))
    expect(flagMask(FLAG_FRAMES)).toEqual(flagMask(0))
  })
})

describe('the rigging net', () => {
  const RIG_MAP = parseLevel(RIGGING_ROWS)
  const RIG_KIT = artKitFor('test-rigging')
  if (!isHarbour(RIG_KIT)) throw new Error('test-rigging does not declare the harbour kit')
  const RIG_GRID = harbourGrid(RIG_MAP, RIG_KIT)
  const RIG_COLOURS = harbourColours(paletteFor('test-rigging'))
  const rigAt = (x: number, y: number): number => RIG_GRID.data[y * RIG_GRID.w + x]

  it('paints every rigging cell in dockside inks, never a solid’s', () => {
    const solids = new Set<string>([...Object.values(PALETTE), ...Object.values(HARBOUR_TERRAIN)])
    let cells = 0
    for (let row = 0; row < RIG_MAP.rows; row++) {
      for (let col = 0; col < RIG_MAP.cols; col++) {
        if (tileAt(RIG_MAP, col, row) !== 'R') continue
        cells++
        let painted = 0
        for (let y = 0; y < TILE; y++) {
          for (let x = 0; x < TILE; x++) {
            const v = rigAt(col * TILE + x, row * TILE + y)
            if (v === 0) continue
            painted++
            expect(isHarbourDecorIndex(v), `rigging at ${col},${row} uses a solid ink`).toBe(true)
            expect(solids.has(RIG_COLOURS[v]), `rigging colour ${RIG_COLOURS[v]}`).toBe(false)
          }
        }
        expect(painted, `rigging at ${col},${row} is drawn`).toBeGreaterThan(20)
      }
    }
    expect(cells).toBe(22)
  })

  it('reads as rigging, not background rope: an iron spar tops every net', () => {
    const iron = new Set<string>([HARBOUR_PAINT.iron, HARBOUR_PAINT.ironLit])
    const seen = new Set<string>()
    for (let row = 0; row < RIG_MAP.rows; row++) {
      for (let col = 0; col < RIG_MAP.cols; col++) {
        if (tileAt(RIG_MAP, col, row) !== 'R' || tileAt(RIG_MAP, col, row - 1) === 'R') continue
        for (let x = 0; x < TILE; x++) for (let y = 0; y < 2; y++) {
          const v = rigAt(col * TILE + x, row * TILE + y)
          if (v !== 0) seen.add(RIG_COLOURS[v])
        }
      }
    }
    expect([...seen].filter((hex) => iron.has(hex)).length).toBeGreaterThan(0)
  })

  it('stays sparse enough for Pip to read clearly in front of it', () => {
    // The net is a lattice, not a wall: barely half of each tile is opaque (the iron spar of the top
    // cell included), so his silhouette carries.
    for (let row = 0; row < RIG_MAP.rows; row++) {
      for (let col = 0; col < RIG_MAP.cols; col++) {
        if (tileAt(RIG_MAP, col, row) !== 'R') continue
        let painted = 0
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (rigAt(col * TILE + x, row * TILE + y) !== 0) painted++
        expect(painted / (TILE * TILE), `rigging at ${col},${row}`).toBeLessThan(0.55)
      }
    }
  })
})

describe('the harbour horizon', () => {
  it('moves faster as it nears', () => {
    for (let i = 1; i < HARBOUR_LAYERS.length; i++) {
      expect(HARBOUR_LAYERS[i].factor).toBeGreaterThan(HARBOUR_LAYERS[i - 1].factor)
      expect(HARBOUR_LAYERS[i].factor).toBeLessThan(1)
    }
  })

  it('shows nothing but water in a gap', () => {
    for (const layer of HARBOUR_LAYERS) {
      if (WATER_LAYERS.includes(layer.name)) expect(layer.fadeFrom, layer.name).toBeGreaterThanOrEqual(VIEW_H)
      else expect(layer.fadeTo, layer.name).toBeLessThanOrEqual(HAZE_TOP)
    }
    expect(HARBOUR_LAYERS.filter((l) => WATER_LAYERS.includes(l.name))).toHaveLength(WATER_LAYERS.length)
  })
})
