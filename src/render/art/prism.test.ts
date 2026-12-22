import { describe, expect, it } from 'vitest'
import { artKitFor, type MeadowKit } from '../../levels/art-kit.ts'
import { LEVEL_META, LEVEL_ROWS } from '../../levels/test/test-prism-hollow.level.ts'
import { createEnemy } from '../../game/enemies.ts'
import { TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { HAZE_TOP } from '../parallax.ts'
import { PRISM_FALLS, PRISM_LAYERS, paintFallStreaks, paintPrismLight } from '../prism-scene.ts'
import { kitGrid } from '../world.ts'
import type { KitGrid } from './kit-grid.ts'
import {
  INK,
  MEADOW_PAINT,
  MEADOW_TERRAIN,
  MEADOW_THEME,
  PRISM_PAINT,
  PRISM_TERRAIN,
  PRISM_THEME,
  SKY,
  paletteFor,
  skyFor,
} from './palette.ts'
import { DRIP, isPrism, isPrismDecorIndex, prismColours, prismEnemyGlow, prismGrid, prismLights } from './prism.ts'

const MAP = parseLevel(LEVEL_ROWS)
const KIT = LEVEL_META.artKit
const PALETTE = paletteFor('test-prism-hollow')
const SKY_COLOURS = skyFor('test-prism-hollow')
const GRID = prismGrid(MAP, KIT)
const COLOURS = prismColours(PALETTE)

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
  it('gives the level that declares it its own palette, the same object every time', () => {
    expect(PALETTE).toEqual({ ...INK, ...PRISM_THEME.ink })
    expect(paletteFor('test-prism-hollow')).toBe(PALETTE)
    expect(SKY_COLOURS).toEqual({ ...SKY, ...PRISM_THEME.sky })
    expect(isPrism(artKitFor('test-prism-hollow'))).toBe(true)
  })

  it('leaves the meadow on the meadow', () => {
    expect(paletteFor('test-meadow')).toEqual({ ...INK, ...MEADOW_THEME.ink })
    expect(isPrism(artKitFor('test-meadow'))).toBe(false)
  })
})

describe('Prism Hollow never draws a meadow tile', () => {
  it('puts no meadow colour in its play layer', () => {
    // Through `kitGrid`, the painter's own dispatch: the call that would hand it the meadow's terrain.
    const { grid, colours } = kitGrid(MAP, KIT, PALETTE)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })

  it('would be caught if it did: the same rows under the meadow kit are full of them', () => {
    const meadow: MeadowKit = { name: 'windmill-meadows' }
    const { grid, colours } = kitGrid(MAP, meadow, PALETTE)
    expect([...drawn(grid, colours)].filter((hex) => MEADOW_ONLY.has(hex)).length).toBeGreaterThan(0)
  })

  it('paints its cavern and its light in its own colours alone', () => {
    const { ctx, seen } = colourProbe()
    for (const layer of PRISM_LAYERS) layer.paint(ctx)
    paintPrismLight(ctx, 398)
    for (const fall of PRISM_FALLS) paintFallStreaks(ctx, fall)
    const own = new Set<string>(Object.values(PRISM_PAINT))
    expect(seen.size).toBeGreaterThan(15)
    expect([...seen].filter((hex) => !own.has(hex))).toEqual([])
    expect([...own].filter((hex) => MEADOW_ONLY.has(hex))).toEqual([])
  })
})

describe('Prism Hollow draws the basalt exactly where it is solid', () => {
  it('fills every solid cell but for its outer corner pixels', () => {
    let cells = 0
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        if (tileAt(MAP, col, row) !== '#') continue
        cells++
        let holes = 0
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (at(GRID, col * TILE + x, row * TILE + y) === 0) holes++
        expect(holes, `cell ${col},${row}`).toBeLessThanOrEqual(6)
      }
    }
    expect(cells).toBeGreaterThan(100)
  })

  it('draws no decoration inside a solid, and only slabs and short drips of rock outside one', () => {
    for (let y = 0; y < GRID.h; y++) {
      for (let x = 0; x < GRID.w; x++) {
        const v = at(GRID, x, y)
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
    for (let x = 0; x < GRID.w; x++) {
      for (let y = TILE; y < GRID.h; y += TILE) {
        if (!stands(x, y) || stands(x, y - 1)) continue
        if (at(GRID, x, y) === 0) {
          expect(isOneWay(tileOf(x, y)), `invisible slab at ${x},${y}`).toBe(false)
          continue
        }
        surface++
        expect(COLOURS[at(GRID, x, y)], `surface at ${x},${y}`).toBe(PRISM_TERRAIN.lip)
      }
    }
    expect(surface).toBeGreaterThan(500)
  })

  it('makes that line stand out from the cavern and from the rock under it', () => {
    for (const hex of [...Object.values(SKY_COLOURS), PRISM_PAINT.rockFar, PRISM_PAINT.rockMid, PRISM_PAINT.rockNear, PRISM_TERRAIN.basalt, PRISM_TERRAIN.basaltLit]) {
      expect(contrast(PRISM_TERRAIN.lip, hex), hex).toBeGreaterThanOrEqual(4)
    }
  })

  it('keeps the rock darker than the mist behind it, so the ground is a silhouette', () => {
    for (const ink of ['basalt', 'basaltDark', 'basaltDeep', 'crack'] as const) {
      for (const behind of [SKY_COLOURS.mid, SKY_COLOURS.horizon, SKY_COLOURS.haze]) expect(luminance(PRISM_TERRAIN[ink]), ink).toBeLessThan(luminance(behind) * 1.5)
    }
  })
})

describe('Prism Hollow decoration never passes for a solid', () => {
  it('shares no colour with the rock or any sprite', () => {
    const solids = new Set<string>([...Object.values(PALETTE), ...Object.values(PRISM_TERRAIN)])
    for (const [name, hex] of Object.entries(PRISM_PAINT)) expect(solids.has(hex), name).toBe(false)
  })

  it('stands every piece on solid ground in open air, and hangs the rest from something', () => {
    for (const d of KIT.decor ?? []) {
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
    for (const hex of [SKY_COLOURS.top, SKY_COLOURS.mid, SKY_COLOURS.horizon, SKY_COLOURS.haze, PRISM_PAINT.rockFar, PRISM_PAINT.rockMid, PRISM_PAINT.rockNear]) {
      expect(contrast(PALETTE.fur, hex), `fur on ${hex}`).toBeGreaterThanOrEqual(2)
      expect(contrast(PALETTE.echo, hex), `glass on ${hex}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('lights every piece that shines, and only with the kit’s own colours', () => {
    const lights = prismLights(KIT)
    const shining = (KIT.decor ?? []).filter((d) => d.kind !== 'sling' && !(d.kind === 'chain' && d.lamp === undefined))
    expect(lights).toHaveLength(shining.length)
    for (const light of lights) expect(Object.values(PRISM_PAINT)).toContain(light.colour)
  })
})

describe('Prism Hollow lights its enemies', () => {
  it('rims every enemy in a colour that stands off the cavern, at rest and on every beat of an attack', () => {
    const bat = createEnemy('glow-bat', 0, 0)
    const slime = createEnemy('mirror-slime', 0, 0)
    const rims = new Set([prismEnemyGlow(createEnemy('gear-goomba', 0, 0), 0, PALETTE).rim])
    for (const batState of ['hover', 'announce', 'dive', 'recover', 'return'] as const) {
      for (let tick = 0; tick < 16; tick++) rims.add(prismEnemyGlow({ ...bat, batState }, tick, PALETTE).rim)
    }
    for (const slimeState of ['rest', 'announce', 'leap', 'squashed'] as const) {
      for (let tick = 0; tick < 16; tick++) rims.add(prismEnemyGlow({ ...slime, slimeState }, tick, PALETTE).rim)
    }
    expect(rims.size).toBe(3)
    for (const rim of rims) {
      for (const hex of [...Object.values(SKY_COLOURS), PRISM_PAINT.rockFar, PRISM_PAINT.rockMid, PRISM_PAINT.rockNear]) {
        expect(contrast(rim, hex), `${rim} on ${hex}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('flares through the announcement and the attack, and only then', () => {
    const calm = prismEnemyGlow(createEnemy('gear-goomba', 0, 0), 0, PALETTE)
    const bat = createEnemy('glow-bat', 0, 0)
    const slime = createEnemy('mirror-slime', 0, 0)
    for (const [enemy, flares] of [
      [{ ...bat, batState: 'hover' }, false], [{ ...bat, batState: 'announce' }, true], [{ ...bat, batState: 'dive' }, true],
      [{ ...bat, batState: 'recover' }, false], [{ ...bat, batState: 'return' }, false],
      [{ ...slime, slimeState: 'rest' }, false], [{ ...slime, slimeState: 'announce' }, true], [{ ...slime, slimeState: 'leap' }, true],
      [{ ...slime, slimeState: 'squashed' }, false],
    ] as const) {
      const light = prismEnemyGlow(enemy, 0, PALETTE)
      expect(light.colour !== calm.colour && light.r >= calm.r * 1.5, `${enemy.kind} ${enemy.batState} ${enemy.slimeState}`).toBe(flares)
    }
  })
})

describe('the Prism Hollow cavern', () => {
  it('moves faster as it nears, and stops at the haze line', () => {
    for (let i = 1; i < PRISM_LAYERS.length; i++) expect(PRISM_LAYERS[i].factor).toBeGreaterThan(PRISM_LAYERS[i - 1].factor)
    for (const layer of PRISM_LAYERS) {
      expect(layer.factor).toBeLessThan(1)
      expect(layer.fadeTo).toBeLessThanOrEqual(HAZE_TOP)
    }
    for (const fall of PRISM_FALLS) expect(fall.bottom).toBeLessThan(HAZE_TOP - 6)
  })
})
