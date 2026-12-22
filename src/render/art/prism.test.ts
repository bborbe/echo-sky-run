import { describe, expect, it } from 'vitest'
import { artKitFor, type MeadowKit, type PrismKit } from '../../levels/art-kit.ts'
import { PRISM_ROOM_ROWS } from '../../levels/test/prism-room.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { HAZE_TOP } from '../parallax.ts'
import { PRISM_SCENES, paintFallStreaks } from '../prism-scene.ts'
import { kitGrid } from '../world.ts'
import type { KitGrid } from './kit-grid.ts'
import {
  INK,
  MEADOW_PAINT,
  MEADOW_TERRAIN,
  MEADOW_THEME,
  PRISM_PAINT,
  PRISM_TERRAIN,
  paletteFor,
  skyFor,
} from './palette.ts'
import { DRIP, isPrism, isPrismDecorIndex, prismColours, prismGrid, prismLights } from './prism.ts'

const MAP = parseLevel(PRISM_ROOM_ROWS)

function kitOf(id: string): PrismKit {
  const kit = artKitFor(id)
  if (!isPrism(kit)) throw new Error(`${id} does not declare a prism kit`)
  return kit
}

const LOOKS = (['test-prism-a', 'test-prism-b'] as const).map((id) => {
  const kit = kitOf(id)
  const palette = paletteFor(id)
  return { id, kit, palette, sky: skyFor(id), grid: prismGrid(MAP, kit), colours: prismColours(palette, kit.name), paint: PRISM_PAINT[kit.name], terrain: PRISM_TERRAIN[kit.name] }
})

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
function contrast(a: string, b: string): number {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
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

/** `rgba(…)` back to the hex it was made from; a hex stays itself. */
function hexOf(colour: string): string {
  const m = /^rgba\((\d+),(\d+),(\d+),/.exec(colour)
  return m === null ? colour : `#${m.slice(1).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

/** A canvas double that keeps every colour handed to it, gradients included, and paints nothing. */
function colourProbe(): { readonly ctx: CanvasRenderingContext2D; readonly seen: Set<string> } {
  const seen = new Set<string>()
  const gradient = { addColorStop: (_: number, colour: string) => void seen.add(hexOf(colour)) }
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => (key === 'createLinearGradient' || key === 'createRadialGradient' ? () => gradient : () => undefined),
    set: (_, key, value) => {
      if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') seen.add(hexOf(value))
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen }
}

describe('the Prism Hollow kit is opt-in', () => {
  it('gives each look its own palette, the same object every time', () => {
    const [a, b] = LOOKS
    expect(a.palette).not.toEqual(b.palette)
    expect(a.sky).not.toEqual(b.sky)
    for (const { id, palette } of LOOKS) expect(paletteFor(id)).toBe(palette)
  })

  it('leaves the meadow on the meadow', () => {
    expect(paletteFor('test-meadow')).toEqual({ ...INK, ...MEADOW_THEME.ink })
    expect(isPrism(artKitFor('test-meadow'))).toBe(false)
  })
})

describe.each(LOOKS)('$id never draws a meadow tile', ({ id, kit, palette }) => {
  it('puts no meadow colour in its play layer', () => {
    // Through `kitGrid`, the painter's own dispatch: the call that would hand it the meadow's terrain.
    const declared = artKitFor(id)
    if (declared === undefined) throw new Error('no kit')
    const { grid, colours } = kitGrid(MAP, declared, palette)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })

  it('would be caught if it did: the same rows under the meadow kit are full of them', () => {
    const meadow: MeadowKit = { name: 'windmill-meadows' }
    const { grid, colours } = kitGrid(MAP, meadow, palette)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex)).length).toBeGreaterThan(0)
  })

  it('paints its cavern and its light in its own colours alone', () => {
    const { ctx, seen } = colourProbe()
    const scene = PRISM_SCENES[kit.name]
    for (const layer of scene.layers) layer.paint(ctx)
    scene.light(ctx, 398)
    for (const fall of scene.falls.runs) paintFallStreaks(ctx, fall)
    const own = new Set<string>(Object.values(PRISM_PAINT[kit.name]))
    expect(seen.size).toBeGreaterThan(15)
    expect([...seen].filter((hex) => !own.has(hex))).toEqual([])
    expect([...own].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })
})

describe.each(LOOKS)('$id draws the basalt exactly where it is solid', ({ grid, colours, terrain, paint, sky }) => {
  it('fills every solid cell but for its outer corner pixels', () => {
    let cells = 0
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        cells++
        let holes = 0
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (at(grid, col * TILE + x, row * TILE + y) === 0) holes++
        expect(holes, `cell ${col},${row}`).toBeLessThanOrEqual(6)
      }
    }
    expect(cells).toBeGreaterThan(100)
  })

  it('draws no decoration inside a solid, and only slabs and short drips of rock outside one', () => {
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        const v = at(grid, x, y)
        if (v === 0) continue
        if (solidAt(x, y)) expect(isPrismDecorIndex(v), `decoration at ${x},${y}`).toBe(false)
        else if (!isPrismDecorIndex(v)) {
          const slab = isOneWay(tileOf(x, y)) && y % TILE < 6
          expect(slab || solidAt(x, y - DRIP), `rock at ${x},${y}`).toBe(true)
        }
      }
    }
  })

  it('marks every walkable surface with the bright line', () => {
    const stands = (x: number, y: number): boolean => solidAt(x, y) || isOneWay(tileOf(x, y))
    let surface = 0
    for (let x = 0; x < grid.w; x++) {
      for (let y = TILE; y < grid.h; y += TILE) {
        if (!stands(x, y) || stands(x, y - 1)) continue
        if (at(grid, x, y) === 0) {
          expect(isOneWay(tileOf(x, y)), `invisible slab at ${x},${y}`).toBe(false)
          continue
        }
        surface++
        expect(colours[at(grid, x, y)], `surface at ${x},${y}`).toBe(terrain.lip)
      }
    }
    expect(surface).toBeGreaterThan(500)
  })

  it('makes that line stand out from the cavern and from the rock under it', () => {
    for (const hex of [...Object.values(sky), paint.rockFar, paint.rockMid, paint.rockNear, terrain.basalt, terrain.basaltLit]) {
      expect(contrast(terrain.lip, hex), hex).toBeGreaterThanOrEqual(4)
    }
  })

  it('keeps the rock darker than the mist behind it, so the ground is a silhouette', () => {
    for (const ink of ['basalt', 'basaltDark', 'basaltDeep', 'crack'] as const) {
      for (const behind of [sky.mid, sky.horizon, sky.haze]) expect(luminance(terrain[ink]), ink).toBeLessThan(luminance(behind) * 1.5)
    }
  })
})

describe.each(LOOKS)('$id decoration never passes for a solid', ({ kit, palette, paint, terrain, sky }) => {
  it('shares no colour with the rock or any sprite', () => {
    const solids = new Set<string>([...Object.values(palette), ...Object.values(terrain)])
    for (const [name, hex] of Object.entries(paint)) expect(solids.has(hex), name).toBe(false)
  })

  it('stands every piece on solid ground in open air, and hangs the rest from something', () => {
    for (const d of kit.decor ?? []) {
      const col = Math.floor(d.col)
      if (d.kind === 'sling') {
        for (let c = col; c < d.col + d.tiles; c++) expect(isOneWay(tileAt(MAP, c, d.row)), `sling at ${c} holds no slab`).toBe(true)
        continue
      }
      const [rock, air] = 'floorRow' in d ? [d.floorRow, d.floorRow - 1] : [d.row, d.row + 1]
      expect(isSolid(tileAt(MAP, col, rock)), `${d.kind} at ${d.col} holds on to nothing`).toBe(true)
      expect(isSolid(tileAt(MAP, col, air)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })

  it('leaves Pip and the Echo clear of the dark: fur and glass both stand off rock and mist', () => {
    // The roof of look B's sky is its skylight, above any place Pip can be; it is held for the Echo only.
    for (const hex of [sky.mid, sky.horizon, sky.haze, paint.rockFar, paint.rockMid, paint.rockNear]) {
      expect(contrast(palette.fur, hex), `fur on ${hex}`).toBeGreaterThanOrEqual(1.8)
      expect(contrast(palette.echo, hex), `glass on ${hex}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('lights every piece that shines, and only with the look’s own colours', () => {
    const lights = prismLights(kit)
    const shining = (kit.decor ?? []).filter((d) => d.kind !== 'sling' && !(d.kind === 'chain' && d.lamp === undefined))
    expect(lights).toHaveLength(shining.length)
    for (const light of lights) expect(Object.values(paint)).toContain(light.colour)
  })
})

describe.each(LOOKS)('$id cavern', ({ kit }) => {
  const { layers, lightOver, falls } = PRISM_SCENES[kit.name]

  it('moves faster as it nears, and stops at the haze line', () => {
    for (let i = 1; i < layers.length; i++) expect(layers[i].factor).toBeGreaterThan(layers[i - 1].factor)
    for (const layer of layers) {
      expect(layer.factor).toBeLessThan(1)
      expect(layer.fadeTo).toBeLessThanOrEqual(HAZE_TOP)
    }
    for (const fall of falls.runs) expect(fall.bottom).toBeLessThan(HAZE_TOP - 6)
  })

  it('hangs its light and its falls on strips it has', () => {
    const names = layers.map((l) => l.name)
    expect(names).toContain(lightOver)
    expect(names).toContain(falls.over)
    for (const fall of falls.runs) expect(fall.look).toBe(kit.name)
  })
})

describe('the two looks differ in more than hue', () => {
  it('B is the brighter cavern and grows several times the crystal', () => {
    const [a, b] = LOOKS
    expect(luminance(b.sky.mid)).toBeGreaterThan(luminance(a.sky.mid) * 2)
    const clusters = (kit: PrismKit): number => (kit.decor ?? []).filter((d) => d.kind === 'crystals' || d.kind === 'hanging-crystals').length
    expect(clusters(b.kit)).toBeGreaterThanOrEqual(clusters(a.kit) * 3)
  })
})
