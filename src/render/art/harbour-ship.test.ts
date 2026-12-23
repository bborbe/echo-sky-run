import { describe, expect, it } from 'vitest'
import type { Aloft, HarbourDecor, HarbourKit } from '../../levels/art-kit.ts'
import { LEVEL_META, LEVEL_ROWS, MOMENT, SHIP, SHIP_ROW } from '../../levels/test/test-2-3.level.ts'
import { TILE } from '../../physics/constants.ts'
import { QUESTION, isOneWay, isRigging, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { harbourColours, harbourGrid, isHarbourDecorIndex, sailGrid } from './harbour.ts'
import { SAIL_FRAMES } from './harbour-ship.ts'
import { HARBOUR_PAINT, paletteFor } from './palette.ts'

const MAP = parseLevel(LEVEL_ROWS)
const KIT: HarbourKit = LEVEL_META.artKit as HarbourKit
const GRID = harbourGrid(MAP, KIT)
const COLOURS = harbourColours(paletteFor('test-2-3'))
const SAILS = KIT.sails ?? []

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
}
const contrast = (a: string, b: string): number => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

describe('the play layer of test-2-3', () => {
  it('fills every solid with solid paint and paints only scenery and nets in the open', () => {
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        const ch = tileAt(MAP, col, row)
        if (ch === QUESTION || isOneWay(ch)) continue
        let holes = 0
        let wrong = 0
        for (let y = row * TILE; y < (row + 1) * TILE; y++) {
          for (let x = col * TILE; x < (col + 1) * TILE; x++) {
            const v = GRID.data[y * GRID.w + x]
            if (v === 0) holes++
            else if (isHarbourDecorIndex(v) === isSolid(ch)) wrong++
          }
        }
        expect(wrong, `wrong ink at ${col},${row}`).toBe(0)
        if (isSolid(ch)) expect(holes, `holes at ${col},${row}`).toBeLessThanOrEqual(2)
      }
    }
  })

  it('keeps its nets whole: nothing drawn in the air covers a mesh', () => {
    const bare = harbourGrid(MAP, { ...KIT, aloft: [], decor: [] })
    let threads = 0
    let covered = 0
    for (let y = 0; y < GRID.h; y++) {
      for (let x = 0; x < GRID.w; x++) {
        const net = bare.data[y * bare.w + x]
        if (net === 0 || !isRigging(tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE)))) continue
        threads++
        if (GRID.data[y * GRID.w + x] !== net) covered++
      }
    }
    expect(threads).toBeGreaterThan(10_000)
    expect(covered).toBe(0)
  })

  it('paints each piece of the ship and each thing a net hangs from, in scenery inks alone', () => {
    const sky = parseLevel(Array.from({ length: 30 }, (_, row) => (row === 20 ? '#' : '.').repeat(40)))
    const bare = harbourGrid(sky, { name: 'brasswater-harbour' })
    const decor: readonly HarbourDecor[] = [
      { kind: 'davit', col: 5, floorRow: 20, height: 60, reach: 26, netRow: 18 },
      { kind: 'sheerlegs', col: 10, floorRow: 20, height: 46 },
      { kind: 'crane', col: 6, floorRow: 20, height: 160, jib: [22, 5], falls: [[14, 14]] },
    ]
    const aloft: readonly Aloft[] = [
      { kind: 'envelope', nose: [4, 0], middleCol: 20, keelRow: 6 },
      { kind: 'keel', fromCol: 4, row: 8, height: 30, engineCol: 12 },
      { kind: 'spar', from: [3, 4], to: [12, 7] },
      { kind: 'stay', from: [3, 4], to: [12, 7], sag: 8 },
      { kind: 'nest', at: [10, 10], under: 7 },
    ]
    for (const kit of [...decor.map((d) => ({ decor: [d] })), ...aloft.map((a) => ({ aloft: [a] }))]) {
      const grid = harbourGrid(sky, { name: 'brasswater-harbour', ...kit })
      let added = 0
      let solidInk = 0
      for (let i = 0; i < grid.data.length; i++) {
        if (grid.data[i] === bare.data[i]) continue
        added++
        if (!isHarbourDecorIndex(grid.data[i])) solidInk++
      }
      expect(added, JSON.stringify(kit)).toBeGreaterThan(40)
      expect(solidInk, JSON.stringify(kit)).toBe(0)
    }
  })
})

describe('the sails', () => {
  it('move with every step of the wind, and a gust closes', () => {
    for (const sail of SAILS) {
      const steps = Array.from({ length: SAIL_FRAMES + 1 }, (_, i) => sailGrid(sail, i).grid.data)
      for (let i = 0; i < SAIL_FRAMES; i++) expect(steps[i]).not.toEqual(steps[i + 1])
      expect(steps[SAIL_FRAMES]).toEqual(steps[0])
    }
  })

  it('have scenery inks alone and no hole in the cloth', () => {
    for (const sail of SAILS) {
      for (let step = 0; step < SAIL_FRAMES; step++) {
        const { grid } = sailGrid(sail, step)
        const at = (x: number, y: number): number => grid.data[y * grid.w + x]
        let holes = 0
        let solidInk = 0
        for (let y = 1; y < grid.h - 1; y++) {
          for (let x = 1; x < grid.w - 1; x++) {
            if (at(x, y) === 0) holes += at(x - 1, y) !== 0 && at(x + 1, y) !== 0 && at(x, y - 1) !== 0 && at(x, y + 1) !== 0 ? 1 : 0
            else if (!isHarbourDecorIndex(at(x, y))) solidInk++
          }
        }
        expect([holes, solidInk], `step ${step}`).toEqual([0, 0])
      }
    }
  })

  // A floor is a level line. No sail ends in one: its foot is a bow.
  it('never end in a level edge like a floor', () => {
    for (const sail of SAILS) {
      for (let step = 0; step < SAIL_FRAMES; step++) {
        const { grid } = sailGrid(sail, step)
        const foot: number[] = []
        for (let x = 0; x < grid.w; x++) {
          let y = grid.h - 1
          while (y >= 0 && grid.data[y * grid.w + x] === 0) y--
          if (y >= 0) foot.push(y)
        }
        expect(Math.max(...foot) - Math.min(...foot), `step ${step}`).toBeGreaterThanOrEqual(6)
      }
    }
  })

  it('hang a blue one behind the rigging, on which the net stands out much better than on cream', () => {
    const behind = SAILS.filter((s) => s.head[0][0] >= MOMENT.rigging.from && s.head[1][0] <= MOMENT.rigging.to + 1)
    expect(behind.map((s) => s.cloth)).toEqual(['blue'])
    const { grid, x, y } = sailGrid(behind[0], 0)
    const inks = new Set([...grid.data].filter((v) => v !== 0).map((v) => COLOURS[v]))
    const onCream = contrast(HARBOUR_PAINT.hemp, HARBOUR_PAINT.canvas)
    for (const ink of inks) expect(contrast(HARBOUR_PAINT.hemp, ink), ink).toBeGreaterThan(onCream * 1.1)
    expect(contrast(HARBOUR_PAINT.hemp, HARBOUR_PAINT.navy)).toBeGreaterThan(onCream * 1.5)
    // It is there where he climbs, and leaves the way in, from the boom down to the sea, open.
    const mid = Math.round((MOMENT.rigging.from + 3.5) * TILE)
    for (let row = SHIP_ROW + 2; row <= 22; row++) expect(grid.data[(row * TILE - y) * grid.w + mid - x], `row ${row}`).not.toBe(0)
    expect(y + grid.h).toBeLessThan((MOMENT.gullRow + 2) * TILE)
  })

  it('keep the cream ones off the net', () => {
    for (const sail of SAILS.filter((s) => s.cloth === 'cream')) {
      let behind = 0
      for (let step = 0; step < SAIL_FRAMES; step++) {
        const { grid, x } = sailGrid(sail, step)
        for (let u = 0; u < grid.w; u++) {
          const col = (x + u) / TILE
          // The first column's side rope is all one may reach behind.
          if (col < MOMENT.rigging.from + 0.8 || col > MOMENT.rigging.to + 1) continue
          for (let v = 0; v < grid.h; v++) if (grid.data[v * grid.w + u] !== 0) behind++
        }
      }
      expect(behind).toBe(0)
    }
  })
})

describe('the airship', () => {
  it('is carried by a gas bag over the whole deck, which leaves room over Pip’s head', () => {
    const bag = KIT.aloft?.find((a) => a.kind === 'envelope')
    if (bag?.kind !== 'envelope') throw new Error('nothing carries the ship')
    expect(bag.nose[0]).toBeLessThan(MOMENT.rigging.from)
    expect(SHIP_ROW - bag.keelRow).toBeGreaterThanOrEqual(5)
    for (let col = SHIP.fromCol; col < MAP.cols - 1; col++) {
      let drawn = 0
      for (let y = 0; y < bag.keelRow * TILE; y++) if (GRID.data[y * GRID.w + col * TILE + 8] !== 0) drawn++
      expect(drawn, `over the deck at ${col}`).toBeGreaterThan(60)
    }
  })

  it('has her keel right under the solid hull', () => {
    const keel = KIT.aloft?.find((a) => a.kind === 'keel')
    if (keel?.kind !== 'keel') throw new Error('no keel')
    expect(keel.fromCol).toBe(SHIP.fromCol)
    expect(isSolid(tileAt(MAP, keel.fromCol, keel.row - 1))).toBe(true)
    expect(isSolid(tileAt(MAP, keel.fromCol, keel.row))).toBe(false)
  })
})
