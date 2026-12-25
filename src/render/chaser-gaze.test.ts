// The Royal Chaser's gaze lift: onto a real deck (a solid run at most two tiles thick, with at most one
// tile — a post — above it), never into thick rock when the level opts into 5-4's deck-only lift. Without
// the opt-in every level keeps master's lift (two tiles above the chaser's top).

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { chaserGazeY } from './chaser-gaze.ts'

/** A 5-wide map from rows; the chaser's top at row `topRow`, column 2. */
const gaze = (rows: readonly string[], topRow: number, deckOnly: boolean): number => chaserGazeY(parseLevel(rows), 2, topRow * TILE, deckOnly)

describe('chaserGazeY: the gaze lift', () => {
  it('lifts onto a two-tile deck, a one-tile deck, and a deck with a post above it', () => {
    // Rows 1..2 solid (a two-tile deck), the chaser's top at row 4: the eyes on the deck's top, 5 px above it.
    expect(gaze(['.....', '#####', '#####', '.....', '.....'], 4, false)).toBe(1 * TILE - 5)
    expect(gaze(['.....', '#####', '#####', '.....', '.....'], 4, true)).toBe(1 * TILE - 5)
    // A one-tile deck.
    expect(gaze(['.....', '#####', '.....', '.....', '.....'], 4, false)).toBe(1 * TILE - 5)
    expect(gaze(['.....', '#####', '.....', '.....', '.....'], 4, true)).toBe(1 * TILE - 5)
    // A two-tile deck with a one-tile post above it (col 2, row 0): the eyes on the deck's top, not the post's.
    expect(gaze(['..#..', '#####', '#####', '.....', '.....'], 4, false)).toBe(1 * TILE - 5)
    expect(gaze(['..#..', '#####', '#####', '.....', '.....'], 4, true)).toBe(1 * TILE - 5)
  })

  it('does not lift onto a rock: with 5-4\'s deck-only lift the eyes stay over his head; master lifts two tiles up the rock', () => {
    // Six solid rows directly above the chaser's top at row 6: rock, not a deck.
    const rock = ['#####', '#####', '#####', '#####', '#####', '#####', '.....', '.....', '.....']
    expect(gaze(rock, 6, true), '5-4: over his head, in the air').toBe(6 * TILE - 4)
    expect(gaze(rock, 6, false), 'master: two tiles up the rock').toBe((6 - 2) * TILE - 5)
    // Four thick is rock too.
    const four = ['.....', '.....', '#####', '#####', '#####', '#####', '.....', '.....', '.....']
    expect(gaze(four, 6, true)).toBe(6 * TILE - 4)
    expect(gaze(four, 6, false)).toBe((6 - 2) * TILE - 5)
  })

  it('never lifts onto a deck more than six rows above the chaser', () => {
    const high = ['#####', '.....', '.....', '.....', '.....', '.....', '.....', '.....', '.....', '.....']
    expect(gaze(high, 9, true)).toBe(9 * TILE - 4)
    expect(gaze(high, 9, false)).toBe(9 * TILE - 4)
  })
})
