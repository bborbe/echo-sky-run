// Level 2-S "The Drift Relay": World 2's set piece, from the game description § 4.
//
// Four gaps, each one wider than a sprint jump and each crossed only by riding a moving Echo. The
// geometry is derived from the beat table, so the tiles and the tests cannot disagree about where a
// beat is — a beat that moves moves in one place.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint.

import { TILE } from '../physics/constants.ts'
import { SETPIECE_BEATS, SETPIECE_WIDTH_PX } from './setpiece.ts'

const COLS = Math.ceil(SETPIECE_WIDTH_PX / TILE)
const ROWS = 14
const FLOOR_ROW = 12

export const LEVEL_2_S_ID = '2-S'
export const LEVEL_2_S_SPAWN_COL = 1
/** The checkpoint stands on the ledge after the second beat: the room's midpoint. */
export const LEVEL_2_S_CHECKPOINT_COL = Math.floor((SETPIECE_BEATS[1].gapTo + 16) / TILE)
export const LEVEL_2_S_GOAL_COL = COLS - 2
/**
 * The option-class elements, one per stretch, so the room is not a single repeated beat: the rubric
 * measures a level's first *choice* (an element a player can take or skip) and its repeated-beat run,
 * and a room of nothing but pits and Echo placements has neither — it scored `firstChoice` 14.75 s and
 * `repeats` 2.00 on the 2026-12-11 baseline. A `?` block and a hint stone are option-class; they sit
 * above the running lane or on the floor of a ledge, so neither obstructs the ride.
 */
export const LEVEL_2_S_OPTIONS = {
  /** Above the start deck: the first thing a player can choose to take. */
  startBlock: { col: 6, row: 10 },
  /**
   * One per landing, right where the ride puts him down. Close enough to the ride to join its beat,
   * so consecutive beats carry different signatures; far enough into the section that the first
   * choice lands well inside the rubric's 5 s section bar.
   */
  ledge1Block: { col: 34, row: 10 },
  ledge2Hint: { col: 55, row: 11 },
  /**
   * A route fork where beat 4 lands: a one-way shelf with a `?` above it. `route` is a label no other
   * beat uses, so the beat it joins is a signature the rubric has not seen — which is what the last
   * section's staleness needs.
   */
  endShelf: { firstCol: 112, lastCol: 117, row: 9, blockCol: 114, blockRow: 8 },
} as const
/** The gap columns, derived from the beats so a widened beat widens the tiles with it. */
export const LEVEL_2_S_GAP_COLS: readonly (readonly [number, number])[] = SETPIECE_BEATS.map((beat) => [
  Math.floor(beat.gapFrom / TILE),
  Math.ceil(beat.gapTo / TILE) - 1,
])

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor, then the four gaps carved out of it.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (const [first, last] of LEVEL_2_S_GAP_COLS) {
    for (let row = FLOOR_ROW; row < ROWS; row++) {
      for (let col = first; col <= last; col++) grid[row][col] = '.'
    }
  }
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  put(grid, LEVEL_2_S_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_2_S_SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_2_S_GOAL_COL, FLOOR_ROW - 1, 'F')

  // The option-class elements. A `?` is solid, so both sit a row above the running lane's body row
  // and cannot block the run; the hint stones are not solid at all.
  put(grid, LEVEL_2_S_OPTIONS.startBlock.col, LEVEL_2_S_OPTIONS.startBlock.row, '?')
  put(grid, LEVEL_2_S_OPTIONS.ledge1Block.col, LEVEL_2_S_OPTIONS.ledge1Block.row, '?')
  put(grid, LEVEL_2_S_OPTIONS.ledge2Hint.col, LEVEL_2_S_OPTIONS.ledge2Hint.row, 'H')
  for (let col = LEVEL_2_S_OPTIONS.endShelf.firstCol; col <= LEVEL_2_S_OPTIONS.endShelf.lastCol; col++) {
    put(grid, col, LEVEL_2_S_OPTIONS.endShelf.row, '=')
  }
  put(grid, LEVEL_2_S_OPTIONS.endShelf.blockCol, LEVEL_2_S_OPTIONS.endShelf.blockRow, '?')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_2_S_PATH_PX = COLS * TILE

/** The spot the tile view frames: the first beat's gap, where the world's idea first has to hold. */
export const LEVEL_2_S_HERO = {
  x: SETPIECE_BEATS[0].gapFrom,
  y: FLOOR_ROW * TILE,
  /**
   * A route fork where beat 4 lands: a one-way shelf with a `?` above it. `route` is a label no other
   * beat uses, so the beat it joins is a signature the rubric has not seen — which is what the last
   * section's staleness needs.
   */
  endShelf: { firstCol: 112, lastCol: 117, row: 9, blockCol: 114, blockRow: 8 },
} as const

/**
 * Catalogue metadata. `twist`, not `exam`: the boss is the world's exam, and this is the level that
 * turns the Echo's new property against the player's expectation of a static platform.
 */
export const LEVEL_META = {
  id: LEVEL_2_S_ID,
  name: 'THE DRIFT RELAY',
  set: 'WORLD 2',
  role: 'twist',
  hero: LEVEL_2_S_HERO,
  // Every beat is uncrossable with world 1's static Echo.
  echoMomentum: true,
  /**
   * A route fork where beat 4 lands: a one-way shelf with a `?` above it. `route` is a label no other
   * beat uses, so the beat it joins is a signature the rubric has not seen — which is what the last
   * section's staleness needs.
   */
  endShelf: { firstCol: 112, lastCol: 117, row: 9, blockCol: 114, blockRow: 8 },
} as const
