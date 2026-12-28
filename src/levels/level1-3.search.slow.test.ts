import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { searchWithoutEcho, type BotSearchResult } from './test/bot-search.ts'
import { ALCOVE, AWNINGS, COURT, GUARD, HATCH, LEVEL_ROWS, PASSAGE_ROW, PORCH, SQUARE_ROW, TOWER } from './level1-3.level.ts'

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

/**
 * From the square past the guarded roof without an Echo. The shutter is `D` in the map and shut without an Echo: here
 * it is a wall (`#`), or open air for the control. The guard is left out, or the search would not end: he can only
 * hinder, and a bounce off him helps no one through a column that is shut from the top of the map to its floor
 * (`level1-3.test.ts`, which also tries the real shutter with the guard there).
 */
function pastTheGuard(h: number, sprint: boolean, hold: number, shutter: '#' | '.'): BotSearchResult {
  const s = GUARD.shutter
  const rows = LEVEL_ROWS.map((row, r) => {
    const room = [...row].map((tile, c) => (c < 40 || c > TOWER.fromCol ? '#' : tile))
    if (r > s.row - 3 && r <= s.row) room[s.col] = shutter
    return room.join('')
  })
  return searchWithoutEcho(parseLevel(rows), {
    from: { col: 42, row: SQUARE_ROW, h },
    goal: (p) => p.x >= (s.col + 1) * TILE,
    sprint,
    hold,
  })
}

describe('1-3: the guarded roof without an Echo', () => {
  for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) for (const sprint of [false, true]) {
    for (const hold of [2, 3, 4]) {
      it(`has no way past the shutter (${who}, ${sprint ? 'sprint' : 'run'}, keys held ${hold} frames)`, () => {
        expect(pastTheGuard(h, sprint, hold, '#')).toEqual({ found: false, exhausted: true, frames: 0 })
      })
    }
    it(`would have one with the shutter open: the search can find it (${who}, ${sprint ? 'sprint' : 'run'})`, () => {
      expect(pastTheGuard(h, sprint, 4, '.').found).toBe(true)
    })
  }
})

// Up to a minute a search.
describe('1-3: the court without the lure', () => {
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
