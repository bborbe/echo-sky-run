import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS, WELL } from './level1-1.level.ts'
import { searchWithoutEcho } from './test/bot-search.ts'

/** The gallery, the well and the pit's edge. The rest is walled off, or the search would never end. */
const ROOM = parseLevel(LEVEL_ROWS.map((row) => '#'.repeat(26) + row.slice(26, 44) + '#'))

const STARTS = [
  ['the gallery', 28, 16],
  ['the perch', WELL.fromCol, WELL.perchRow],
  ['the grass', WELL.fromCol + 1, WELL.floorRow],
] as const

// The search is coarse and what it finds depends on its grain: a lip one tile thinner looked sealed at one
// grain and had a way out at another. So it asks at three.
describe('1-1: the well without an Echo', () => {
  for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) {
    for (const sprint of [false, true]) {
      for (const hold of [2, 3, 4]) {
        it(`has no way up to the plank (${who}, ${sprint ? 'sprint' : 'run'}, keys held ${hold} frames)`, () => {
          for (const [name, col, row] of STARTS) {
            const result = searchWithoutEcho(ROOM, {
              from: { col, row, h },
              sprint,
              hold,
              goal: (p) =>
                p.grounded && p.y + p.h <= WELL.plankRow * TILE + 0.01 && p.y > (WELL.plankRow - 4) * TILE && p.x + 12 > WELL.plankCol * TILE,
            })
            expect(result, `from ${name}`).toEqual({ found: false, exhausted: true, frames: 0 })
          }
        })
      }
    }
  }
})
