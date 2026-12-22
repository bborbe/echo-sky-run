import { describe, expect, it } from 'vitest'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import * as cargo from './test-cargo.level.ts'
import * as riding from './test-riding.level.ts'
import * as rising from './test-rising.level.ts'

// The three cargo rooms: each loads from its debug id with its cargo and its momentum Echo in the sim's
// rules, and its decoration stands on something.

describe.each([cargo, riding, rising])('$LEVEL_META.id', ({ LEVEL_META, LEVEL_ROWS, CARGO }) => {
  const map = parseLevel(LEVEL_ROWS)

  it('loads from its debug id and hands its cargo to the sim', () => {
    const resolved = resolveLevel(LEVEL_META.id)
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor(LEVEL_META.id)).toEqual({ momentumEcho: true, echoByRunKey: true, cargo: CARGO })
  })

  it('makes nobody Super: every flag stands left of the middle', () => {
    for (const row of LEVEL_ROWS) expect(row.lastIndexOf('C')).toBeLessThan(map.cols / 2)
  })

  it('plants its decoration and its crates', () => {
    const kit = LEVEL_META.artKit
    if (kit.name !== 'brasswater-harbour') throw new Error('not the harbour kit')
    for (const r of kit.cargo ?? []) {
      for (let row = r.fromRow; row <= r.toRow; row++) {
        for (let col = r.fromCol; col <= r.toCol; col++) expect(isSolid(tileAt(map, col, row))).toBe(true)
      }
    }
    for (const d of kit.decor ?? []) {
      const first = Math.floor(d.col)
      const last = Math.ceil(d.col + ('tiles' in d ? (d.tiles ?? 0) : 0)) - 1
      for (let col = first; col <= Math.max(first, last); col++) {
        if (d.kind === 'hoist') expect(isOneWay(tileAt(map, col, d.row))).toBe(true)
        else expect(isSolid(tileAt(map, col, d.kind === 'piles' ? d.row : d.floorRow)), `${d.kind} at ${col}`).toBe(true)
      }
    }
  })
})
