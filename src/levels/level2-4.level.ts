// Level 2-4 "THE COMBINATION" — world 2's exam, and the level that makes the world's three ideas
// one answer.
//
// 2-1 taught the gap crossing, 2-2 the wall stop, 2-3 the carry. Here the wall stop does double duty:
// the Echo is placed at the pillar's own height, runs right, and parks against it — and where it
// parks sits an Echo plate, so the parked Echo holds the door beside it open. A parked Echo presses a
// plate exactly as a placed one does, which is what `src/game/echo-switch-park.test.ts` measures.
//
// The chaser-bot on the approach is the third element. It is only in range for the first second —
// `CHASER_RANGE` is 96 px and it walks at 1.25 px/frame against Pip's 3.0 sprint — so the decoy is
// spent early and the plate placement happens long after the bot has fallen out of range.
//
// Like the rest of the world the room cannot kill: one continuous floor, both edges closed.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 's' Echo switch, 'D' Echo door,
// 'r' Chaser-Bot.

import { TILE } from '../physics/constants.ts'
import { DOOR_TILES_H } from '../physics/tilemap.ts'

const COLS = 72
const ROWS = 16
/** The row Pip stands on: the floor's top surface is one row below it. */
const WALK_ROW = 10
/** The floor's top row. */
const FLOOR_ROW = 11
/** The pillar the Echo parks against, hanging above the walk so Pip passes under it. */
const PILLAR_COL = 44
const PILLAR_TOP_ROW = 5
const PILLAR_BOTTOM_ROW = 8
/** The plate sits where the parked Echo lands: the pillar's face minus the Echo's own width. */
const PLATE_COL = PILLAR_COL - 2
const PLATE_ROW = 7
/** The door reaches the floor, so it is a real obstacle rather than a lintel. */
const DOOR_COL = 50
const DOOR_ROW = 10
const BOT_COL = 10
const SPAWN_COL = 4
const GOAL_COL = COLS - 8

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function buildRows(): readonly string[] {
  const grid = blank()
  // One continuous floor: the room cannot kill, and there is nowhere to be trapped.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  // The pillar hangs above the walk — Pip passes under it, the Echo does not.
  fillSolid(grid, PILLAR_COL, PILLAR_COL, PILLAR_TOP_ROW, PILLAR_BOTTOM_ROW)
  // A roof across the whole level: without it the player can climb above the door's own ceiling
  // and walk over the top of the level (measured: py = -1.1 at col 50).
  fillSolid(grid, 0, COLS - 1, 0, 0)
  // Both edges closed full height.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)
  grid[WALK_ROW][SPAWN_COL] = 'S'
  grid[WALK_ROW][GOAL_COL] = 'F'
  grid[WALK_ROW][BOT_COL] = 'r'
  grid[WALK_ROW][12] = 'p'
  grid[PLATE_ROW][PLATE_COL] = 's'
  // A ceiling over the plate: without it Pip jumps to row 6.9 and presses the plate himself
  // (measured at frame 227), so the switch is not Echo-only and the static-Echo run clears.
  fillSolid(grid, PLATE_COL - 1, PLATE_COL + 1, 5, 5)
  grid[DOOR_ROW][DOOR_COL] = 'D'
  // A ceiling over the door: a 3-tile door alone is cleared by a sprint jump.
  fillSolid(grid, DOOR_COL, DOOR_COL, 0, DOOR_ROW - DOOR_TILES_H)
  return grid.map((row) => row.join(''))
}

export const LEVEL_2_4_ROWS: readonly string[] = buildRows()

export const LEVEL_2_4_COLS = COLS

/** Where the Echo is placed: far enough back that it is still airborne when it crosses the pillar. */
export const LEVEL_2_4_ECHO_AT_X = 36 * TILE

/** The altitude it is placed at — the pillar's own height, which is where the plate sits. */
export const LEVEL_2_4_ECHO_AT_Y = 112

export const LEVEL_2_4_PLATE = { col: PLATE_COL, row: PLATE_ROW } as const

export const LEVEL_2_4_DOOR = { col: DOOR_COL, row: DOOR_ROW } as const

export const LEVEL_META = {
  id: '2-4',
  name: 'THE COMBINATION',
  set: 'WORLD 2',
  // 'twist', not 'exam': isLastLevelOfWorld returns the first exam of the set, and the boss arena
  // 2-B is World 2's finish — a second exam would displace it.
  role: 'twist',
  hero: { x: ((PILLAR_COL + DOOR_COL) / 2) * TILE, y: WALK_ROW * TILE },
  echoMomentum: true,
} as const

export const LEVEL_ROWS = LEVEL_2_4_ROWS
