import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../../levels/catalogue.ts'
import { artKitFor, type MeadowKit } from '../../levels/art-kit.ts'
import { LEVEL_META, LEVEL_ROWS } from '../../levels/test/test-meadow.level.ts'
import { TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { HAZE_TOP } from '../parallax.ts'
import { MEADOW_LAYERS } from '../meadow-scene.ts'
import { COG_FRAMES, PINWHEEL_FRAMES, WHEEL_FRAMES, WHEEL_SIZE, cogInk, isDecorIndex, meadowColours, meadowGrid, pinwheelMask, waterWheelInk, type MeadowGrid } from './meadow.ts'
import { INK, MEADOW_PAINT, MEADOW_TERRAIN, MEADOW_THEME, SKY, THEMES, paletteFor, skyFor } from './palette.ts'

const MAP = parseLevel(LEVEL_ROWS)
const KIT: MeadowKit = LEVEL_META.artKit
const GRID = meadowGrid(MAP, KIT)
const COLOURS = meadowColours(paletteFor('test-meadow'))

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}

const at = (grid: MeadowGrid, x: number, y: number): number => grid.data[y * grid.w + x]
const solidAt = (x: number, y: number): boolean => isSolid(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))

describe('the Windmill Meadows kit is opt-in', () => {
  it('leaves every level that declares no kit on its own colours', () => {
    for (const level of LEVEL_CATALOGUE.filter((l) => l.artKit === undefined)) {
      expect(artKitFor(level.id)).toBeUndefined()
      expect(paletteFor(level.id)).toEqual({ ...INK, ...THEMES[level.id]?.ink })
      expect(skyFor(level.id)).toEqual({ ...SKY, ...THEMES[level.id]?.sky })
    }
  })

  it('gives a level that declares it the shared palette, the same object every time', () => {
    expect(paletteFor('test-meadow')).toEqual({ ...INK, ...MEADOW_THEME.ink })
    expect(paletteFor('test-meadow')).toBe(paletteFor('test-meadow'))
    expect(skyFor('test-meadow')).toBe(skyFor('test-meadow'))
  })
})

describe('the terrain is drawn exactly where it is solid', () => {
  it('fills every solid cell but for the rounding of an outer corner', () => {
    let missing = 0
    let cells = 0
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        cells++
        let holes = 0
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (at(GRID, col * TILE + x, row * TILE + y) === 0) holes++
        expect(holes, `cell ${col},${row}`).toBeLessThanOrEqual(12)
        missing += holes
      }
    }
    expect(cells).toBeGreaterThan(100)
    expect(missing).toBeGreaterThan(0)
  })

  it('draws no decoration colour inside a solid, and only grass blades outside one', () => {
    const blades = new Set([MEADOW_THEME.ink.grass, MEADOW_THEME.ink.grassLit])
    for (let y = 0; y < GRID.h; y++) {
      for (let x = 0; x < GRID.w; x++) {
        const v = at(GRID, x, y)
        if (v === 0) continue
        if (solidAt(x, y)) expect(isDecorIndex(v), `decoration at ${x},${y}`).toBe(false)
        else if (!isDecorIndex(v)) {
          expect(blades.has(COLOURS[v]), `terrain ${COLOURS[v]} at ${x},${y}`).toBe(true)
          expect(solidAt(x, y + 3), `blade at ${x},${y} stands over 3 px`).toBe(true)
        }
      }
    }
  })

  it('edges every walkable surface in a dark line', () => {
    for (let x = 0; x < GRID.w; x++) {
      for (let y = 1; y < GRID.h; y++) {
        if (!solidAt(x, y) || solidAt(x, y - 1) || at(GRID, x, y) === 0) continue
        expect(luminance(COLOURS[at(GRID, x, y)]), `surface at ${x},${y}`).toBeLessThan(0.09)
      }
    }
  })

  it('leaves no wide blank patch of earth', () => {
    // A 24 px square anywhere fully inside the ground shows at least three tones.
    for (let y = 11 * TILE; y + 24 <= GRID.h; y += 8) {
      for (let x = 0; x + 24 <= 35 * TILE; x += 8) {
        const tones = new Set<number>()
        for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) tones.add(at(GRID, x + i, y + j))
        expect(tones.size, `patch at ${x},${y}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})

describe('decoration never passes for a solid or a hazard', () => {
  it('shares no colour with the terrain or the sprite outline', () => {
    const solids = new Set<string>([INK.outline, ...Object.values(MEADOW_TERRAIN), ...Object.values(MEADOW_THEME.ink)])
    for (const [name, hex] of Object.entries(MEADOW_PAINT)) expect(solids.has(hex), name).toBe(false)
  })

  it('plants every piece on solid ground, in open air', () => {
    for (const d of KIT.decor ?? []) {
      if (d.kind === 'arch') continue
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(MAP, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })

  it('keeps every scenery colour light enough for the Echo to be edged against it', () => {
    const edge = luminance(INK.echoEdge)
    for (const [name, hex] of Object.entries(MEADOW_PAINT)) {
      expect((luminance(hex) + 0.05) / (edge + 0.05), `${name} ${hex}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('turns the pinwheel: every step differs from the next', () => {
    for (let i = 0; i < PINWHEEL_FRAMES * 4; i++) expect(pinwheelMask(i)).not.toEqual(pinwheelMask(i + 1))
    expect(pinwheelMask(PINWHEEL_FRAMES * 4)).toEqual(pinwheelMask(0))
  })

  it('turns the water wheel and the cogs, and brings each round to where it began', () => {
    const frame = (size: number, ink: (x: number, y: number) => string | null): string =>
      Array.from({ length: size * size }, (_, i) => ink(i % size, Math.floor(i / size)) ?? '.').join()
    const wheel = (step: number): string => frame(WHEEL_SIZE, (x, y) => waterWheelInk(step, x, y))
    const cog = (step: number): string => frame(53, (x, y) => cogInk(26, step, x, y))
    for (let i = 0; i < WHEEL_FRAMES; i++) expect(wheel(i)).not.toBe(wheel(i + 1))
    for (let i = 0; i < COG_FRAMES; i++) expect(cog(i)).not.toBe(cog(i + 1))
    expect(wheel(WHEEL_FRAMES)).toBe(wheel(0))
    expect(cog(COG_FRAMES)).toBe(cog(0))
  })
})

describe('the painted horizon', () => {
  it('moves faster as it nears, and stops at the haze line', () => {
    for (let i = 1; i < MEADOW_LAYERS.length; i++) {
      expect(MEADOW_LAYERS[i].factor).toBeGreaterThan(MEADOW_LAYERS[i - 1].factor)
    }
    for (const layer of MEADOW_LAYERS) {
      expect(layer.factor).toBeLessThan(1)
      expect(layer.fadeTo).toBeLessThanOrEqual(HAZE_TOP)
    }
  })
})
