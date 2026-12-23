import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSim } from '../../game/sim.ts'
import { artKitFor, type MeadowKit } from '../../levels/art-kit.ts'
import { LEVEL_1_S_GAP_A, LEVEL_1_S_GAP_B, LEVEL_ROWS as VAULT_ROWS } from '../../levels/level1-S.level.ts'
import { LEVEL_ROWS as TOWER_ROWS } from '../../levels/levelBaron.level.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { VIEW_H } from '../camera.ts'
import { HAZE_TOP } from '../parallax.ts'
import { MEADOW_LAYERS, VALLEY } from '../meadow-scene.ts'
import { worldStateOf } from '../preview.ts'
import { WorldPainter, bakeSprites } from '../world.ts'
import { isDecorIndex, meadowColours, meadowGrid, type MeadowGrid } from './meadow.ts'
import { INK, MEADOW_PAINT, paletteFor } from './palette.ts'
import { DIAL_STEPS, dialHandInk } from './vault.ts'

function kitOf(id: string): MeadowKit {
  const kit = artKitFor(id)
  if (kit?.name !== 'windmill-meadows') throw new Error(`${id} is not drawn with the meadow kit`)
  return kit
}

interface Stage {
  readonly id: string
  readonly map: TileMap
  readonly kit: MeadowKit
  readonly grid: MeadowGrid
}
const stage = (id: string, rows: readonly string[]): Stage => {
  const map = parseLevel(rows)
  const kit = kitOf(id)
  return { id, map, kit, grid: meadowGrid(map, kit) }
}
const TOWER = stage('1-B', TOWER_ROWS)
const VAULT = stage('1-S', VAULT_ROWS)
const COLOURS = meadowColours(paletteFor('1-B'))

const at = (s: Stage, x: number, y: number): number => s.grid.data[y * s.grid.w + x]

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
const contrast = (a: string, b: string): number => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each([TOWER, VAULT])("$id's scenery never passes for something to stand on", (s) => {
  it('keeps decoration out of every solid, and terrain colours out of the open air', () => {
    for (let y = 0; y < s.grid.h; y++) {
      for (let x = 0; x < s.grid.w; x++) {
        const v = at(s, x, y)
        if (v === 0) continue
        const tile = tileAt(s.map, Math.floor(x / TILE), Math.floor(y / TILE))
        // The ? block is drawn over the baked layer, by its own painter, and hides all of its cell.
        if (tile === QUESTION) continue
        const solid = isSolid(tile)
        if (isDecorIndex(v) === solid) throw new Error(`${solid ? 'decoration in a solid' : `terrain ${COLOURS[v]} in the air`} at ${x},${y}`)
      }
    }
  })

  it('plants every piece on solid ground, in open air', () => {
    for (const d of s.kit.decor ?? []) {
      if (d.kind === 'arch') continue
      expect(isSolid(tileAt(s.map, Math.floor(d.col), d.floorRow)), `${d.kind} at ${d.col} has no floor`).toBe(true)
      expect(isSolid(tileAt(s.map, Math.floor(d.col), d.floorRow - 1)), `${d.kind} at ${d.col} is buried`).toBe(false)
    }
  })
})

describe("1-B's wall behind the fight", () => {
  /** Between the flags, from under the window and the clock to the skirting. */
  const QUIET = { fromX: 4 * TILE, toX: 21 * TILE, fromY: 130, toY: 182 }

  it('is quiet: light, closed, and of tones that hardly differ', () => {
    const tones = new Set<string>()
    for (let y = QUIET.fromY; y < QUIET.toY; y++) {
      for (let x = QUIET.fromX; x < QUIET.toX; x++) {
        expect(at(TOWER, x, y), `open sky at ${x},${y}`).not.toBe(0)
        tones.add(COLOURS[at(TOWER, x, y)])
      }
    }
    for (const a of tones) {
      expect(luminance(a), a).toBeGreaterThan(0.5)
      for (const b of tones) expect(contrast(a, b), `${a} on ${b}`).toBeLessThan(1.3)
    }
  })

  it('sets off the dark edge every fighter and rod is drawn with, and the Echo by his own', () => {
    // The Baron, Pip, both pistons and the flags share one outline: luminance alone, so in greyscale too.
    for (const ink of ['limewash', 'cellar', 'cellarLit', 'cellarShade'] as const) {
      expect(contrast(INK.outline, MEADOW_PAINT[ink]), ink).toBeGreaterThanOrEqual(7)
      expect(contrast(INK.echoEdge, MEADOW_PAINT[ink]), ink).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('shows the painted sky through its window, and nowhere else', () => {
    const [w] = TOWER.kit.windows ?? []
    const [cx, cy] = [Math.round(w.col * TILE), Math.round(w.row * TILE)]
    let open = 0
    for (let y = 0; y < 12 * TILE; y++) {
      for (let x = TILE; x < 23 * TILE; x++) {
        if (at(TOWER, x, y) !== 0) continue
        open++
        expect(Math.hypot(x - cx, y - cy), `hole at ${x},${y}`).toBeLessThanOrEqual(w.reach)
      }
    }
    expect(open).toBeGreaterThan(5000)
  })
})

describe("1-S's two gaps are an abyss", () => {
  it.each([LEVEL_1_S_GAP_A, LEVEL_1_S_GAP_B])('has nothing in the air between $firstCol and $lastCol but broken stone overhead and the piers going down', ({ firstCol, lastCol }) => {
    let overhead = 0
    for (let x = firstCol * TILE; x < (lastCol + 1) * TILE; x++) {
      for (let y = 0; y < VAULT.grid.h; y++) {
        if (at(VAULT, x, y) === 0) continue
        if (y >= 11 * TILE) continue
        overhead++
        // Three tiles and a half over the floor there is nothing left of the span.
        expect(y, `something at ${x},${y}`).toBeLessThan(11 * TILE - 56)
        // And what there is runs on up, out of the view: no top to land on.
        if (y > 0 && at(VAULT, x, y - 1) === 0) expect(contrast(COLOURS[at(VAULT, x, y)], INK.outline)).toBeGreaterThan(4.5)
      }
      // The middle is open to the sky from top to bottom.
      const fromEdge = Math.min(x - firstCol * TILE, (lastCol + 1) * TILE - 1 - x)
      if (fromEdge > 72) for (let y = 0; y < VAULT.grid.h; y++) expect(at(VAULT, x, y)).toBe(0)
    }
    expect(overhead).toBeGreaterThan(1000)
    // Under the floor the piers show past their edges, too steep to stand on: never more than one pixel
    // further out from one row to the next, and out by less than half of what they go down.
    for (const [edge, dir] of [[firstCol * TILE, 1], [(lastCol + 1) * TILE - 1, -1]] as const) {
      let before = 0
      for (let y = 11 * TILE; y < VAULT.grid.h; y++) {
        let out = 0
        while (at(VAULT, edge + dir * out, y) !== 0) out++
        expect(out - before, `ledge at row ${y}`).toBeLessThanOrEqual(1)
        expect(out, `row ${y}`).toBeLessThan((y - 11 * TILE) / 2 + 1)
        // Nothing stands on its own between the pier and the open middle.
        for (let x = out; x < 24; x++) expect(at(VAULT, edge + dir * x, y), `loose stone at row ${y}`).toBe(0)
        before = out
      }
      expect(before).toBeGreaterThan(8)
    }
    // And nothing else is down there.
    for (let y = 11 * TILE; y < VAULT.grid.h; y++) for (let x = firstCol * TILE + 24; x < (lastCol + 1) * TILE - 24; x++) expect(at(VAULT, x, y)).toBe(0)
  })

  it('paints the valley from behind the hills to the bottom of the view, at the hills’ own slow pace', () => {
    const rise = VAULT.kit.horizon?.rise ?? 0
    expect(VAULT.kit.horizon?.chasm).toBe(true)
    expect(VALLEY.top).toBeLessThan(HAZE_TOP)
    expect(VALLEY.top + VALLEY.height - rise).toBeGreaterThanOrEqual(VIEW_H)
    expect(VALLEY.factor).toBeLessThan(MEADOW_LAYERS[MEADOW_LAYERS.length - 1].factor)
  })
})

describe('the indoor clock', () => {
  const hands = (step: number): string => Array.from({ length: 85 * 85 }, (_, i) => dialHandInk(42, step, i % 85, Math.floor(i / 85)) ?? '.').join()

  it('moves its long hand with every step, and is back where it was after twelve hours', () => {
    for (let step = 0; step < DIAL_STEPS; step++) expect(hands(step)).not.toBe(hands(step + 1))
    expect(hands(DIAL_STEPS * 12)).toBe(hands(0))
  })
})

describe('the clock room with reduced motion', () => {
  afterEach(() => vi.unstubAllGlobals())

  /** How wide the pictures of the cogs and the dials' hands are: every other picture is of no interest here. */
  const WIDTHS = [...(TOWER.kit.cogs ?? []), ...(TOWER.kit.dials ?? [])].map((c) => c.reach * 2 + 1)
  /** The sprites, baked with the first painter: no cog and no hand is among them. */
  let sprites: ReturnType<typeof bakeSprites> | undefined

  /** Where and what the painter draws over the baked room at `frames`, as the marks each picture was painted with. */
  function machinery(frames: number, reducedMotion: boolean): string[] {
    const canvas = (): { width: number; height: number; marks: string; getContext: () => unknown } => {
      const c = { width: 0, height: 0, marks: '', getContext: (): unknown => ctx }
      const ctx = new Proxy({} as Record<string, unknown>, {
        get: (own, key) => own[key as string] ?? (key === 'fillRect' ? (...at: number[]) => void (WIDTHS.includes(c.width) && (c.marks += `${at.join()};`)) : () => ({ data: [] })),
        set: (own, key, value) => ((own[key as string] = value), true),
      })
      return c
    }
    vi.stubGlobal('document', { createElement: canvas })
    const drawn: string[] = []
    const screen = new Proxy({} as Record<string, unknown>, {
      get: (own, key) => own[key as string] ?? (key === 'drawImage' ? (img: { width: number; marks: string }, x: number, y: number) => void drawn.push(`${img.width} ${x} ${y} ${img.marks}`) : () => undefined),
      set: (own, key, value) => ((own[key as string] = value), true),
    })
    const sim = createSim(TOWER.map)
    const palette = paletteFor('1-B')
    sprites ??= bakeSprites(palette)
    const painter = new WorldPainter(palette, TOWER.kit, sprites)
    const state = worldStateOf(sim, sim.player.x, sim.player.y)
    state.juice.reducedMotion = reducedMotion
    for (let f = Math.max(0, frames - 30); f <= frames; f += 5) {
      drawn.length = 0
      painter.draw(screen as unknown as CanvasRenderingContext2D, 400, 0, 0, { ...state, frames: f })
    }
    return drawn.filter((d) => WIDTHS.includes(Number(d.split(' ')[0])))
  }

  it('stops the cogs and the hands, which turn without it', () => {
    const rest = machinery(0, true)
    expect(rest).toHaveLength(3)
    expect(machinery(615, true)).toEqual(rest)
    const [still, moving] = [machinery(0, false), machinery(615, false)]
    for (let i = 0; i < 3; i++) expect(moving[i], `piece ${i}`).not.toBe(still[i])
  })
})
