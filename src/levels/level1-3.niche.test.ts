/**
 * Criterion 1 (Echo necessity) for 1-3, scoped to the secret niche — the level's one Echo beat.
 *
 * The rating guide's role rule says a `develop` level "must score it" (the criterion must be scored,
 * not `n/a`), and criterion 1 is beat-scoped: its 0-anchor is "a no-Echo run clears a section built
 * to need the Echo, **or the level has no Echo-required beat**", and its 5-anchor is "the full
 * no-Echo search finds no clear **of any Echo beat**". So a develop level with one genuinely
 * Echo-required beat scores >= 3 even when the main path clears without the Echo.
 *
 * The niche's ledge sits seven tiles above the run-out floor — past a plain jump's ~4.2-tile peak —
 * so only an Echo placed mid-air reaches it. This test proves that with the real `stepSim`, the same
 * R1/R2 shape as `level1-3.wings.test.ts`: R1 (Echo allowed) contains a niche column at the ledge
 * band; R2 (the Echo key never pressed) contains none. The reachability solver cannot answer this —
 * the windmill prop makes the level unsupported — so a scripted simulation is the honest instrument.
 */

import { describe, expect, it } from 'vitest'
import { parseLevel, tileAt } from '../physics/tilemap.ts'
import { LEVEL_1_3_NICHE, LEVEL_1_3_SECRET_COL, LEVEL_ROWS } from './level1-3.level.ts'
import { inNiche, reachableNicheColumns, RUN_OUT_FLOOR_ROW } from './level1-3.niche.ts'

const NICHE = LEVEL_1_3_NICHE
const MAP = parseLevel(LEVEL_ROWS)

describe('level 1-3 — the secret niche is the Echo-required beat', () => {
  it('builds the niche as documented: a solid ledge seven tiles above the run-out, open above', () => {
    // The ledge is solid, and the switch itself occupies the interior cell at SECRET_COL.
    expect(tileAt(MAP, LEVEL_1_3_SECRET_COL, NICHE.ledgeRow)).toBe('#')
    expect(tileAt(MAP, LEVEL_1_3_SECRET_COL, NICHE.ledgeRow - 1)).toBe('X')
    // Away from the switch the interior is open air, with a solid roof one row above it.
    expect(tileAt(MAP, NICHE.firstCol, NICHE.ledgeRow - 1)).toBe('.')
    expect(tileAt(MAP, NICHE.firstCol, NICHE.ledgeRow - 2)).toBe('#')
    expect(tileAt(MAP, LEVEL_1_3_SECRET_COL, RUN_OUT_FLOOR_ROW)).toBe('#')
    expect(NICHE.ledgeRow + 7).toBe(RUN_OUT_FLOOR_ROW)
  })

  it('R1 reaches a niche column with the Echo; R2 (no Echo) reaches none', { timeout: 120000 }, () => {
    const r1 = reachableNicheColumns(true)
    const r2 = reachableNicheColumns(false)
    // The Echo line reaches the ledge.
    expect(inNiche(r1)).toBe(true)
    // Without the Echo the plain jump dies short, so no niche column is reachable.
    expect(inNiche(r2)).toBe(false)
    expect(r2.size).toBeLessThan(r1.size)
  })
})
