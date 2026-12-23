import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import type { HarbourKit } from '../../levels/art-kit.ts'
import { profileRules } from '../../levels/level-rules.ts'
import { decodeInputs } from '../../levels/replay-format.ts'
import { SMALL_RUN } from '../../levels/test/test-2-4.runs.ts'
import { CARGO, CARGO_INDEX, LEVEL_META, LEVEL_ROWS, LIFT, MOMENT, DOCK_ROW } from '../../levels/test/test-2-4.level.ts'
import { TILE } from '../../physics/constants.ts'
import { ECHO_SWITCH, QUESTION, isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { HARBOUR_LAYERS } from '../harbour-scene.ts'
import { worldStateOf } from '../preview.ts'
import { PALETTE } from '../renderer.ts'
import { WorldPainter } from '../world.ts'
import {
  BLAST_EVERY_F, BLAST_F, DEPART_AT, DEPART_F, PUFF_F, PUFF_SIZE, PUFF_STEPS, SHIP_FIT, blastAge, departAt, lampLit, puffMask, puffThere,
} from './departure.ts'
import { SLING_H, cargoGrid, harbourColours, harbourGrid, isHarbourDecorIndex } from './harbour.ts'
import { HARBOUR_AFTERNOON_SKY, HARBOUR_THEME, SKY, paletteFor, skyFor } from './palette.ts'

const MAP = parseLevel(LEVEL_ROWS)
const KIT = LEVEL_META.artKit as HarbourKit
const GRID = harbourGrid(MAP, KIT)
const COLOURS = harbourColours(paletteFor('test-2-4'))

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
const contrast = (a: string, b: string): number => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

describe('the play layer of test-2-4', () => {
  it('fills every solid with solid paint, paints only scenery in the open, and edges every floor in a dark line', () => {
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        const ch = tileAt(MAP, col, row)
        if (ch === QUESTION || isOneWay(ch) || ch === ECHO_SWITCH) continue
        const solid = isSolid(ch)
        const floor = solid && row > 0 && !isSolid(tileAt(MAP, col, row - 1))
        let holes = 0
        let wrong = 0
        let pale = 0
        for (let v = 0; v < TILE; v++) {
          for (let u = 0; u < TILE; u++) {
            const ink = GRID.data[(row * TILE + v) * GRID.w + col * TILE + u]
            if (ink === 0) holes++
            else if (isHarbourDecorIndex(ink) === solid) wrong++
            else if (floor && v === 0 && luminance(COLOURS[ink]) >= 0.09) pale++
          }
        }
        expect([wrong, pale], `ink at ${col},${row}`).toEqual([0, 0])
        if (solid) expect(holes, `holes at ${col},${row}`).toBeLessThanOrEqual(2)
      }
    }
  })

  it('draws the mole in stone, and nothing else of the level', () => {
    const plain = harbourGrid(MAP, { ...KIT, moles: [] })
    for (let col = 1; col < MAP.cols - 1; col++) {
      const at = (DOCK_ROW * TILE + 3) * GRID.w + col * TILE + 6
      const mole = col >= MOMENT.mole.from && col <= MOMENT.mole.to
      if (isSolid(tileAt(MAP, col, DOCK_ROW))) expect(GRID.data[at] !== plain.data[at], `col ${col}`).toBe(mole)
    }
  })

  // Hard things: solid inks, a dark edge down both sides and along the foot, and a buffer no scenery looks like.
  it('draws both hanging beams as solids that stand out from the sky behind them', () => {
    expect(KIT.beams?.map((b) => b.fromCol)).toEqual([MOMENT.moleBeam, MOMENT.quayBeam])
    for (const b of KIT.beams!) {
      const [left, foot] = [b.fromCol * TILE, (b.toRow + 1) * TILE - 1]
      const colour = (x: number, y: number): string => COLOURS[GRID.data[y * GRID.w + x]]
      for (let y = 0; y < foot; y++) for (const x of [left, left + TILE - 1]) expect(luminance(colour(x, y)), `${x},${y}`).toBeLessThan(0.09)
      for (let x = left + 1; x < left + TILE - 1; x++) expect(luminance(colour(x, foot))).toBeLessThan(0.09)
      const bands = Array.from({ length: 64 }, (_, i) => luminance(colour(left + 6, foot - 8 - i)) > 0.4)
      expect(bands.filter((lit, i) => i > 0 && lit !== bands[i - 1]).length, 'bands').toBeGreaterThanOrEqual(5)
    }
  })

  it('shows no sky in the lift’s pit', () => {
    for (let y = (DOCK_ROW + 1) * TILE; y < (DOCK_ROW + 3) * TILE; y++) {
      for (let x = LIFT.col * TILE; x < (LIFT.col + 2) * TILE; x++) expect(GRID.data[y * GRID.w + x], `${x},${y}`).not.toBe(0)
    }
  })
})

describe('the ships that leave', () => {
  it.each(KIT.departures!.map((d) => [d.build, d] as const))('draws the %s’s deck on exactly her box, and scenery alone over it', (_name, d) => {
    const spec = CARGO[d.cargo]
    if (spec.look !== 'ship') throw new Error('not a ship')
    const grid = cargoGrid(spec, d.build)
    const deck = SHIP_FIT[d.build].over
    expect([grid.w, grid.h]).toEqual([spec.cols * TILE, deck + spec.rows * TILE])
    for (let x = 0; x < grid.w; x++) {
      const edge = grid.data[deck * grid.w + x]
      expect(isHarbourDecorIndex(edge) || edge === 0, `deck at ${x}`).toBe(false)
      expect(luminance(COLOURS[edge]), `deck at ${x}`).toBeLessThan(0.09)
      for (let y = 0; y < deck; y++) {
        const ink = grid.data[y * grid.w + x]
        if (ink !== 0) expect(isHarbourDecorIndex(ink), `${x},${y}`).toBe(true)
      }
    }
  })

  it('leaves a ship that no kit names as she was', () => {
    const spec = CARGO[CARGO_INDEX.tender]
    expect(cargoGrid(spec).h).toBe(SLING_H + spec.rows * TILE)
  })

  it('flashes and whistles once she is ready, again as she casts off, and never at rest', () => {
    for (let f = 0; f < 400; f++) expect([lampLit(-1), blastAge(-1, 0)]).toEqual([false, -1])
    expect([lampLit(0), blastAge(0, 0)]).toEqual([true, 0])
    const lit = Array.from({ length: 120 }, (_, f) => lampLit(f))
    expect(lit.filter((on, f) => f > 0 && on !== lit[f - 1]).length, 'flashes').toBeGreaterThanOrEqual(4)
    expect(blastAge(BLAST_F, 0)).toBe(-1)
    expect(blastAge(BLAST_EVERY_F + 3, 0)).toBe(3)
    expect([blastAge(500, 1), blastAge(500, BLAST_F)]).toEqual([1, -1])
  })

  it('lets off four times the steam once she is ready, without a puff out of nowhere', () => {
    const puffs = (readyAt: number): number[] => Array.from({ length: 40 }, (_, i) => i * PUFF_F).filter((at) => puffThere(at, readyAt))
    expect(puffs(0)).toHaveLength(4 * puffs(-1).length)
    expect(puffs(20 * PUFF_F).filter((at) => at < 20 * PUFF_F)).toEqual(puffs(-1).filter((at) => at < 20 * PUFF_F))
    const size = (step: number): number => puffMask(step).join('').replaceAll('.', '').length
    for (let i = 1; i < PUFF_STEPS; i++) expect(size(i)).toBeGreaterThan(size(i - 1))
    const last = puffMask(PUFF_STEPS - 1)
    expect([last.length, last[0].length]).toEqual([PUFF_SIZE, PUFF_SIZE])
    for (const row of [last[0], last[PUFF_SIZE - 1]]) expect(row, 'cut off').toBe('.'.repeat(PUFF_SIZE))
  })
})

describe('the board about the leaving ship', () => {
  it('starts ship and leap on the same frame, and brings the Echo in faster than the ship', () => {
    expect([departAt(DEPART_AT.leap).ship, departAt(DEPART_AT.leap).up]).toEqual([0, 0])
    const off = departAt(DEPART_AT.leap + 1)
    expect(off.ship).toBeGreaterThan(0)
    expect(off.up).toBeGreaterThan(0)
    expect(off.airborne).toBe(true)
  })

  it('keeps him still on the Echo until he is over her deck, then drops him, and starts over', () => {
    for (let f = DEPART_AT.echo; f <= DEPART_AT.drop; f++) {
      const at = departAt(f)
      expect([at.up, at.airborne, at.echoThere, at.pip], `frame ${f}`).toEqual([1, false, true, at.echo])
    }
    expect(departAt(DEPART_AT.over)).toMatchObject({ ship: 1, pip: 1 })
    expect(departAt(DEPART_AT.down)).toMatchObject({ up: 0, pip: 1, airborne: false })
    expect(departAt(DEPART_F)).toEqual(departAt(0))
  })
})

describe('late in the afternoon, at the end of the harbour', () => {
  it('warms the sky of the level that asks for it and of no other, and the Echo’s edge still holds on it', () => {
    expect(skyFor('test-2-4')).toEqual({ ...SKY, ...HARBOUR_THEME.sky, ...HARBOUR_AFTERNOON_SKY })
    expect(skyFor('test-2-3')).toEqual({ ...SKY, ...HARBOUR_THEME.sky })
    for (const colour of Object.values(skyFor('test-2-4'))) expect(contrast(PALETTE.echoOutline, colour), colour).toBeGreaterThanOrEqual(3)
  })

  it('has every landmark behind him before the last departure', () => {
    const camX = MOMENT.boxCol * TILE
    for (const layer of HARBOUR_LAYERS.filter((l) => l.once !== undefined)) expect(layer.once! - camX * layer.factor, layer.name).toBeLessThan(150)
    expect(HARBOUR_LAYERS.filter((l) => l.once !== undefined).map((l) => l.name)).toEqual(['airship', 'lighthouse', 'quay'])
  })
})

describe('the departure as the world painter draws it', () => {
  function context(draws: unknown[][]): CanvasRenderingContext2D {
    return new Proxy({} as Record<string, unknown>, {
      get(object, property) {
        if (property in object) return object[property as string]
        if (property === 'drawImage') return (...args: unknown[]): void => void draws.push(args)
        if (property === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
        return (): void => {}
      },
      set(object, property, value) {
        object[property as string] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D
  }
  let baked = 0
  beforeEach(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => {
        baked++
        const ctx = context([])
        return { width: 0, height: 0, getContext: () => ctx }
      },
    }
  })

  /** The recorded run just before he leaps after the steamer. */
  function ready(): SimState {
    const sim = createSim(MAP, undefined, profileRules(LEVEL_META))
    const ship = sim.cargo.cargo[CARGO_INDEX.ship]
    let last = sim.frames
    for (const input of decodeInputs(SMALL_RUN)) {
      stepSim(sim, input)
      last = sim.frames
      if (ship.sailed > 0) break
    }
    expect(last).toBeGreaterThan(2000)
    return sim
  }

  it('bakes its pictures once, and lays a hanging beam over the ship that passes under it', () => {
    const sim = ready()
    const ship = sim.cargo.cargo[CARGO_INDEX.ship]
    const painter = new WorldPainter(undefined, KIT)
    const draw = (): unknown[][] => {
      const draws: unknown[][] = []
      painter.draw(context(draws), 398, MOMENT.quayBeam * TILE - 200, 260, worldStateOf(sim, sim.player.x, sim.player.y))
      return draws
    }
    ship.x = ship.prevX = (MOMENT.quayBeam - 3) * TILE
    draw()
    const after = baked
    sim.frames += 1
    const draws = draw()
    expect(baked, 'canvases made on the second frame').toBe(after)
    const steamer = draws.findIndex(([img]) => (img as { height: number }).height === SHIP_FIT.steamer.over + 32)
    const beam = draws.findIndex((d) => d.length === 9 && d[1] === MOMENT.quayBeam * TILE)
    expect(steamer).toBeGreaterThanOrEqual(0)
    expect(beam).toBeGreaterThan(steamer)
  })
})
