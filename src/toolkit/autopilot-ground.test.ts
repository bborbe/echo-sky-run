/**
 * The bounded ground test the momentum ride rests on.
 *
 * `groundWithin` answers one question — "is there a deck within a few rows of my feet?" — and the
 * bound is the whole point. A level that keeps a catch floor under its gap (2-1's no-fail walkway)
 * has solid ground below *every* point of the crossing, so an unbounded scan answers "yes, the deck
 * is back" for the entire ride and the driver walks Pip off the 32 px Echo the frame he lands on it.
 *
 * The assertions are written so this fails as the defect it names — "found a deck through the
 * crossing" — rather than as a level that mysteriously stops clearing.
 */

import { describe, expect, it } from 'vitest'
import { groundWithin, RIDE_DECK_LOOKAHEAD_TILES } from './autopilot.ts'
import { profileMap } from './level.ts'
import { TILE } from '../physics/constants.ts'

const COLS = 24
const ROWS = 16
/** The catch floor: solid edge to edge, six rows below the ride. */
const CATCH_FLOOR_ROW = 15
/** A real deck at the ride's own level, under the left half only. */
const DECK_ROW = 11
const DECK_LAST_COL = 6
/** Pip's feet while riding: the top of the row above the deck. */
const FEET_Y = 10 * TILE

function rows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (let col = 0; col < COLS; col++) grid[CATCH_FLOOR_ROW][col] = '#'
  for (let col = 0; col <= DECK_LAST_COL; col++) grid[DECK_ROW][col] = '#'
  return grid.map((row) => row.join(''))
}

const MAP = profileMap({ id: 'ground-within', rows: rows(), echoAtX: null })

describe('groundWithin', () => {
  it('finds a deck at the ride’s own level', () => {
    expect(groundWithin(MAP, 2 * TILE, FEET_Y, RIDE_DECK_LOOKAHEAD_TILES)).toBe(true)
  })

  it('does not find a deck through a crossing that has only a catch floor under it', () => {
    // This is the 2-1 case: nothing but the catch floor between the lips. The bound is read from
    // the constant the ride actually uses, so raising that constant fails here rather than in a
    // level that mysteriously stops clearing.
    expect(groundWithin(MAP, 12 * TILE, FEET_Y, RIDE_DECK_LOOKAHEAD_TILES)).toBe(false)
  })

  it('finds that same catch floor when the scan is not bounded', () => {
    // The positive control for the negative above: the floor IS there, and only the bound keeps it
    // from reading as a deck. Without this, the previous assertion would pass on a map with no floor.
    expect(groundWithin(MAP, 12 * TILE, FEET_Y, 99)).toBe(true)
  })
})
