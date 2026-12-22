/**
 * SC4's table: the eleven Windmill Rise answers, each pinned to the built grid.
 *
 * The answers were written against a 150-column plan; the shipped level is 240 columns, so they were
 * re-cited to the built geometry (task file `# Progress`, 2026-12-02). Each row asserts the tile the
 * answer depends on — an Echo needs open air, a takeoff lip needs a floor, a secret needs its switch.
 * Three of the answers (the fast fork's two routes, the upper entrance, the wall's Echo shortcut) did
 * not ship: their rows assert the geometry that makes the reworded answer true — one fork landing and
 * nothing above it — rather than a feature that does not exist.
 */

import { describe, expect, it } from 'vitest'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import { OLD_LEVEL_1_3_ROWS } from './old-level1-3.ts'

/** `[col, row, expected tile, which answer]`, in answer order. */
const ANSWERS: readonly (readonly [number, number, string, number])[] = [
  [88, 53, '.', 1], // the open gap over the catch floor, where the Echo's platform sits
  [86, 57, '#', 2], // the takeoff lip below the lift
  [90, 51, '#', 2], // the landing ledge six tiles above it
  [168, 30, 'm', 3], // the windmill's hub on the mill wall — the landmark answer's own coordinate
  [31, 72, 'w', 4], // the Gust-Wing, in the side room off the wind-lesson chamber (moved 2026-12-02)
  [88, 61, '#', 5], // the catch floor four tiles under the gap — no pit, no death
  [115, 49, '#', 6], // the fork's far landing past the bridge: no second route below it
  [115, 44, '.', 7], // nothing above the fork to read as an upper entrance
  [141, 42, '#', 8], // the balcony's right edge, where the mill cycle is timed
  [153, 35, '#', 9], // the mill wall's floor: no Echo perch above it
  [213, 12, 'X', 10], // the secret switch, in the niche above the run-out
  [128, 41, 'C', 11], // the checkpoint on the balcony
]

describe('the old level 1-3 — the eleven answers on the built grid', () => {
  it('has all eleven coordinates occupied by the tile each answer cites', () => {
    const map = parseLevel(OLD_LEVEL_1_3_ROWS)
    const wrong = ANSWERS.filter(([col, row, expected]) => tileAt(map, col, row) !== expected).map(
      ([col, row, expected, answer]) => `answer ${answer}: (${col}, ${row}) expected '${expected}', got '${tileAt(map, col, row)}'`,
    )
    expect(wrong).toEqual([])
  })
})
