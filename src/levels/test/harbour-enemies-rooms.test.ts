import { describe, expect, it } from 'vitest'
import { createSim } from '../../game/sim.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { LEVEL_ROWS as LEVEL_4_1_ROWS } from '../level4-1.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { LEVEL_META as CRAB_META, LEVEL_ROWS as CRAB_ROWS } from './test-crate-crab.level.ts'
import { LEVEL_META as GULL_META, LEVEL_ROWS as GULL_ROWS } from './test-hook-gull.level.ts'

// The two harbour enemy rooms: each resolves from its own debug id, wears the Brasswater Harbour
// kit, is about one to two screens wide, and places the enemy it is named for. Their kits follow
// the same planting rules as the harbour showcase's.

const ROOMS = [
  { id: 'test-crate-crab', meta: CRAB_META, rows: CRAB_ROWS, enemy: 'x', momentum: false },
  { id: 'test-hook-gull', meta: GULL_META, rows: GULL_ROWS, enemy: 'k', momentum: true },
] as const

describe('the harbour enemy test rooms', () => {
  for (const room of ROOMS) {
    it(`${room.id} loads from its debug id in the harbour look`, () => {
      const resolved = resolveLevel(room.id)
      expect(resolved.kind).toBe('test')
      if (resolved.kind === 'unknown') throw new Error(`${room.id} did not resolve`)
      expect(resolved.id).toBe(room.id)
      expect(resolved.rows).toEqual(room.rows)
      expect(findTestRoom(room.id)).toBeDefined()
      expect(room.meta.artKit?.name).toBe('brasswater-harbour')
    })

    it(`${room.id} is fourteen rows of about one to two screens`, () => {
      expect(room.rows).toHaveLength(14)
      const width = room.rows[0].length
      for (const r of room.rows) expect(r.length).toBe(width)
      // One screen is 16–25 tiles at the 960×540 judgement size; one to two screens is 25–50.
      expect(width).toBeGreaterThanOrEqual(25)
      expect(width).toBeLessThanOrEqual(50)
    })

    it(`${room.id} has open water under every dock and places its enemy`, () => {
      for (let row = 12; row < 14; row++) expect(room.rows[row]).toMatch(/^\.+$/)
      expect(room.rows.join('').split(room.enemy).length - 1).toBeGreaterThanOrEqual(1)
      expect('echoMomentum' in room.meta && room.meta.echoMomentum === true).toBe(room.momentum)
    })

    it(`${room.id} spawns its enemies and not one Relic Coin`, () => {
      const sim = createSim(parseLevel(room.rows))
      const placed = room.rows.join('').split(room.enemy).length - 1
      const kind = room.enemy === 'x' ? 'crate-crab' : 'hook-gull'
      expect(sim.enemies.enemies.filter((e) => e.kind === kind)).toHaveLength(placed)
      expect(sim.relicCoins.coins).toHaveLength(0)
    })

    it(`${room.id}'s kit plants its cargo and decoration on solid ground`, () => {
      const map = parseLevel(room.rows)
      const kit = room.meta.artKit
      if (kit === undefined || kit.name !== 'brasswater-harbour') throw new Error('not the harbour kit')
      for (const region of kit.cargo ?? []) {
        for (let row = region.fromRow; row <= region.toRow; row++) {
          for (let col = region.fromCol; col <= region.toCol; col++) {
            expect(tileAt(map, col, row), `cargo at ${col},${row}`).toBe('#')
          }
        }
      }
      for (const d of kit.decor ?? []) {
        const col = Math.floor(d.col)
        const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 0) : 0)) - 1
        if (d.kind === 'piles') {
          for (let c = col; c <= last; c++) expect(isSolid(tileAt(map, c, d.row)), `piles at ${c}`).toBe(true)
        } else if (d.kind === 'hoist') {
          for (let c = col; c <= last; c++) expect(isOneWay(tileAt(map, c, d.row)), `hoist at ${c}`).toBe(true)
        } else {
          for (const c of [col, Math.max(col, last)]) {
            expect(isSolid(tileAt(map, c, d.floorRow)), `${d.kind} at ${c} has no floor`).toBe(true)
            expect(isSolid(tileAt(map, c, d.floorRow - 1)), `${d.kind} at ${c} is buried`).toBe(false)
          }
        }
      }
    })
  }
})

describe('the Relic Coin’s letter', () => {
  it('is no Crate-Crab: 4-1 keeps its three coins and has no crab', () => {
    // The crab was `c` until the coin took that letter on master; the merge raised no conflict.
    const sim = createSim(parseLevel(LEVEL_4_1_ROWS))
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.enemies.enemies.filter((e) => e.kind === 'crate-crab')).toHaveLength(0)
  })
})
