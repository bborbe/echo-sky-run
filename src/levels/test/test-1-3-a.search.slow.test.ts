import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { searchWithoutEcho } from './bot-search.ts'
import { ALCOVE, AWNINGS, CELLAR, COURT, HATCH, LEVEL_ROWS, SQUARE_ROW, TOWER } from './test-1-3-a.level.ts'

const MAP = parseLevel(LEVEL_ROWS)

// Up to a minute a search.
describe('1-3 A: the court without the lure', () => {
  for (const h of [SMALL_H, SUPER_H]) {
    for (const hold of [3, 4]) {
      it(`has no way up at a run, ${h === SMALL_H ? 'small' : 'Super'}, keys held ${hold} frames`, () => {
        const result = searchWithoutEcho(MAP, {
          from: { col: TOWER.fromCol, row: SQUARE_ROW, h },
          bot: { col: HATCH.toCol, row: COURT.floorRow },
          goal: (p) => p.grounded && p.y + p.h <= AWNINGS[0].row * TILE && p.x > TOWER.toCol * TILE,
          hold,
        })
        expect(result).toEqual({ found: false, exhausted: true, frames: 0 })
      })
    }
  }

  it('would have one without the beam: the search can find a way where there is one', () => {
    const rows = LEVEL_ROWS.map((row, r) =>
      r > COURT.floorRow && r <= COURT.floorRow + 2 ? `${row.slice(0, CELLAR.beamCol)}.${row.slice(CELLAR.beamCol + 1)}` : row,
    )
    const result = searchWithoutEcho(parseLevel(rows), {
      from: { col: TOWER.fromCol, row: SQUARE_ROW, h: SMALL_H },
      bot: { col: HATCH.toCol, row: COURT.floorRow },
      goal: (p) => p.grounded && p.y + p.h <= AWNINGS[0].row * TILE && p.x > TOWER.toCol * TILE,
    })
    expect(result.found).toBe(true)
  })

  it('lets him drop from the awnings to the switch in the alcove, past the bot', () => {
    for (const h of [SMALL_H, SUPER_H]) {
      const result = searchWithoutEcho(MAP, {
        from: { col: AWNINGS[1].fromCol + 1, row: AWNINGS[1].row, h },
        bot: { col: AWNINGS[1].fromCol, row: COURT.floorRow },
        goal: (p) => p.x + 12 > ALCOVE.toCol * TILE && p.y + p.h > (ALCOVE.floorRow - 1) * TILE,
      })
      expect(result.found).toBe(true)
    }
  })
})
