import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { searchWithoutEcho, type BotSearchResult } from './bot-search.ts'
import { ALCOVE, AWNINGS, COURT, HATCH, LEVEL_ROWS, PASSAGE_ROW, PORCH, TOWER } from './test-1-3-a.level.ts'

const MAP = parseLevel(LEVEL_ROWS)

/** From under the tower to the balcony without an Echo, at a run, the bot over the hatch. */
function climb(rows: readonly string[], h: number, hold: number): BotSearchResult {
  return searchWithoutEcho(parseLevel(rows), {
    from: { col: TOWER.fromCol, row: PASSAGE_ROW, h },
    bot: { col: HATCH.toCol, row: COURT.floorRow },
    goal: (p) => p.grounded && p.y + p.h <= AWNINGS[0].row * TILE && p.x > TOWER.toCol * TILE,
    hold,
  })
}

// Up to a minute a search.
describe('1-3 A: the court without the lure', () => {
  for (const hold of [3, 4]) {
    it(`has no way up at a run for Super Pip, keys held ${hold} frames`, () => {
      expect(climb(LEVEL_ROWS, SUPER_H, hold)).toEqual({ found: false, exhausted: true, frames: 0 })
    })
  }

  // Small Pip fits over the bot under the porch. An expert may turn back at the right frame, come up a
  // moment before it, and finish it with two stomps on the spot. The sweeps of the fast test, 2240 tries
  // for him at a run, never hit on it, so it stays.
  it('leaves small Pip an expert way', () => {
    expect(climb(LEVEL_ROWS, SMALL_H, 4).found).toBe(true)
  })

  it('would have an easy way without the porch: that is what it is for', () => {
    const open = LEVEL_ROWS.map((row, r) => (r === PORCH.row ? `${row.slice(0, PORCH.fromCol)}==${row.slice(PORCH.toCol + 1)}` : row))
    expect(climb(open, SUPER_H, 4).found).toBe(true)
  })

  it('lets him drop from the awnings to the switch in the alcove, past the bot', () => {
    for (const h of [SMALL_H, SUPER_H]) {
      const result = searchWithoutEcho(MAP, {
        from: { col: AWNINGS[1].fromCol, row: AWNINGS[1].row, h },
        bot: { col: AWNINGS[1].fromCol - 1, row: COURT.floorRow },
        goal: (p) => p.x + 12 > ALCOVE.toCol * TILE && p.y + p.h > (ALCOVE.floorRow - 1) * TILE,
      })
      expect(result.found).toBe(true)
    }
  })
})
