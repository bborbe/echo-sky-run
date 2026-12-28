// Level 4-1 "UPDRAFT" opens World 4. Until now an Echo stayed where it was left; here the wind moves it, with Pip
// on it. It is the accepted room `?level=test-4-1` as a level: the same map, the same look and the same music, with Nimbus,
// its catalogue entry, its medal table, its routes, its replay and its tests.
//
//   1. a low updraft: an Echo left in it floats up beside a slab with a Relic Coin. Nothing can hurt. The
//      stairs behind the slab lead there too, and the way on goes underneath.
//   2. a Gear-Goomba in a low pen.
//   3. a tower: up beside a ledge, step off left, a fresh Echo over the ledge, up again, step off right. A
//      fall lands on the floor below. The second coin hangs over the end of the wind.
//   3b. still air, and wind that hangs behind it over a solid floor: he jumps, and leaves the Echo late, as he comes down
//      into the wind. Left early it hangs in the still air, and he walks back up.
//   4. a hall with a solid floor: an updraft lifts the Echo into the fan's air, the fan carries it across, and
//      a second updraft lifts it to the bank. At the wrong moment the fan takes it the other way. Every fall
//      lands on the floor, where he walks back and tries again.
//   5. a pit, the one place where a fall costs a life, and a ledge above the place he starts from. The fan
//      carries the Echo out over the pit and into an updraft. At the top it presses him against the far wall,
//      and he has to stay on until it turns and brings him back, over the ledge. In the hall the turn was the
//      mistake; here it is the way. He can watch the fan from the edge, where it does not push him.
//   6. a Gust-Wing over a calm stretch, under a gate that keeps it there.
//   7. the tall shaft: its foot is wide and has a ceiling with one opening, so the Echo has to be left below
//      it. Then eleven tiles on one Echo, past a tall window with the third coin, and a few steps to the flag.
//
// Why step 4 has two updrafts: a fan carries an Echo 90 px at most, and a full sprint with two jumps
// beats a walker with two jumps by about as much, so no width of a plain gap lets a walker over on the fan
// and keeps a sprinter without it out. A height does: the far wind starts higher than a jump can leave an
// Echo (six tiles), and the far bank stands higher than a jump from the first Echo reaches. One way round is known: climb
// back onto a low first Echo with a fresh charge, and leave a second one in the far wind out of a jump.
//
// Step 5's ledge is nine tiles up: more than two jumps of a walker with an Echo as a step between them. A
// sprinter can climb there that way, with two quick jumps out over the pit.
//
// The wind fills each shaft from wall to wall. An Echo that hung still in one would be a step for a second
// jump. The way in to steps 3 and 7 is low for the same reason, and the wind reaches into it.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic
// Coin, 'g' Gear-Goomba, 'w' Gust-Wing, '^' updraft, 'E' fan that starts to the right, 'n' Nimbus.

import { TILE } from '../physics/constants.ts'
import type { FanSignal, FanWheel, HallWindow, LightShaft, LitPane, TempestKit } from './art-kit.ts'

const COLS = 174
const ROWS = 40
/** The ground of steps 1 to 3. */
export const GROUND = 36
/** Step 3's two ledges. */
export const LEFT_LEDGE = GROUND - 7
export const RIGHT_LEDGE = GROUND - 16
/**
 * Step 3b: the lip he jumps from and the step back up to it, the wind that hangs over the floor, the bank beside it, the
 * step behind that, and where the Echo belongs: late in the jump, inside the wind, its board clear of the wind's lower left corner. The bank stands
 * twelve tiles over the lip: two jumps with an Echo in the still air as a step between them do not reach it, and
 * neither does a jump off the tower's top or the lip with a bounce on an Echo left in the still air.
 */
export const HANG = { lip: { col: 70, row: GROUND - 4 }, step: { col: 71, row: GROUND - 2 }, wind: { fromCol: 74, toCol: 77, fromRow: GROUND - 19, toRow: GROUND - 7 }, bank: { fromCol: 78, toCol: 82, row: GROUND - 16 }, back: { col: 84, row: GROUND - 7 }, spot: { col: 75.9, row: GROUND - 7.6 } } as const
/** From the lip on the view goes up to the top of the bank he wants to reach, before he jumps. */
export const LOOKS = [{ fromCol: HANG.lip.col - 6, showCol: HANG.bank.fromCol + 1, showRow: HANG.bank.row - 1, bottomMargin: 24 }] as const
/** Step 5: its start, and the far bank above it. */
export const FAN_GROUND = 32
export const FAR_BANK = 17
/** The ledge above the start: its row and last column. And the first of the updraft's three columns, over the pit. */
export const LOOP = { ledge: FAR_BANK + 6, edge: 117, wind: 123 } as const
/** Step 4: the lower row of the hall's fan, and the bank at its far side. */
export const HALL_AIR = GROUND - 7
export const HALL_BANK = GROUND - 13
/** Step 7: the foot of the tall shaft and its top. */
export const SHAFT_FOOT = 21
export const SHAFT_TOP = SHAFT_FOOT - 11
/** The sill of the window with the coin. */
export const WINDOW_SILL = SHAFT_FOOT - 7

/** The flags, each right before a hard spot: the goomba, the hanging wind, the pit, the Gust-Wing, the tall shaft. */
export const FLAG = { goomba: 27, wind: 66, pit: 113, wing: 129, shaft: 146 } as const
export const FLAG_COLS: readonly number[] = [FLAG.goomba, FLAG.wind, FLAG.pit, FLAG.wing, FLAG.shaft]
/** Nimbus waits at the foot of the last shaft. Before the pit he would spoil it: gliding, a hop off the Echo reaches the ledge without the fan's turn. */
export const NIMBUS_CELL = { col: 163, row: SHAFT_FOOT - 2 } as const
/** The first column behind the tower. */
export const TOWER_END = 55
export const GOAL_COL = 168

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)
  fill(1, 54, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  put('i', 7, GROUND - 1)

  // Step 1: a low updraft, a slab beside its top, and stairs to the slab from the other side.
  fill(10, 12, GROUND - 8, GROUND - 1, '^')
  fill(14, 19, GROUND - 5)
  put('c', 18, GROUND - 6)
  fill(22, 24, GROUND - 2, GROUND - 1)

  // Step 2: open ground and a goomba, kept from the flag and from the tower by two low posts.
  fill(29, 29, GROUND - 1)
  fill(40, 40, GROUND - 1)
  put('g', 37, GROUND - 1)

  // Step 3: in under the left ledge, up beside it, step off left, up again over the ledge, off to the right.
  // The wind reaches into the way in and fills the ledge, so no Echo hangs still where a jump would use it.
  fill(41, 41, 0, GROUND - 4)
  fill(42, 47, LEFT_LEDGE, GROUND - 4)
  fill(45, 47, GROUND - 3, GROUND - 1, '^')
  fill(48, 52, LEFT_LEDGE - 1, GROUND - 1, '^')
  fill(42, 47, RIGHT_LEDGE - 2, LEFT_LEDGE - 1, '^')
  // An Echo is ten pixels wider than Pip on each side, and one that would stick in a wall is refused. A low
  // kerb stops him two tiles short of the walls he runs at.
  fill(51, 52, GROUND - 1)
  fill(42, 43, LEFT_LEDGE - 1)
  fill(48, 52, RIGHT_LEDGE, LEFT_LEDGE - 4)
  fill(53, 54, RIGHT_LEDGE, GROUND)
  // Above the end of the wind: only from the top of the ride.
  put('c', 44, RIGHT_LEDGE - 7)
  put('C', FLAG.goomba, GROUND - 1)

  // Down again, three steps, to the hall.
  fill(55, 57, RIGHT_LEDGE + 4, ROWS - 1)
  fill(58, 60, RIGHT_LEDGE + 8, ROWS - 1)
  fill(61, 63, RIGHT_LEDGE + 12, ROWS - 1)
  fill(86, 103, GROUND, ROWS - 1)
  // Step 3b: a lip, a gap of still air, and wind that hangs over solid ground, with a bank beside it.
  fill(64, HANG.lip.col, HANG.lip.row, ROWS - 1)
  fill(HANG.step.col, HANG.step.col, HANG.step.row, ROWS - 1)
  fill(HANG.step.col + 1, 85, GROUND, ROWS - 1)
  fill(HANG.wind.fromCol, HANG.wind.toCol, HANG.wind.fromRow, HANG.wind.toRow, '^')
  fill(HANG.bank.fromCol, HANG.bank.toCol, HANG.bank.row, ROWS - 1)
  // A step on the way down behind it.
  fill(HANG.bank.toCol + 1, HANG.back.col, HANG.back.row, ROWS - 1)
  put('C', FLAG.wind, HANG.lip.row - 1)
  // The hall is entered under a wall, so nobody jumps in at the height of its bank.
  fill(87, 88, 0, GROUND - 6)

  // Step 4: up, across with the fan and up again, over solid ground.
  fill(97, 99, HALL_AIR + 1, GROUND - 1, '^')
  fill(89, 101, HALL_AIR - 1, HALL_AIR, 'E')
  fill(102, 103, HALL_BANK - 2, HALL_AIR, '^')
  fill(104, 107, HALL_BANK, ROWS - 1)
  fill(108, 109, HALL_BANK + 4, ROWS - 1)
  fill(110, 110, HALL_BANK + 7, ROWS - 1)
  fill(111, 119, FAN_GROUND, ROWS - 1)

  // Step 5: out over the pit with the fan, up, and back with it to a ledge above the start.
  put('C', FLAG.pit, FAN_GROUND - 1)
  fill(120, 147, FAN_GROUND, ROWS - 1, '.')
  // The wall that keeps him from walking onto the ledge, and the way in under it.
  fill(111, 112, 0, FAN_GROUND - 6)
  fill(113, LOOP.edge, LOOP.ledge, LOOP.ledge + 1)
  // The lower air begins at the ledge's end, so it does not push who waits there.
  fill(120, LOOP.wind - 1, LOOP.ledge + 2, FAN_GROUND - 1, 'E')
  fill(LOOP.wind, LOOP.wind + 2, LOOP.ledge, FAN_GROUND + 1, '^')
  fill(LOOP.edge - 2, LOOP.wind + 2, LOOP.ledge - 2, LOOP.ledge - 1, 'E')
  // The far bank runs on over it as its roof. From the ledge he climbs onto it.
  fill(117, LOOP.wind + 3, FAR_BANK, LOOP.ledge - 4)
  fill(LOOP.wind + 3, 147, FAR_BANK, ROWS - 1)
  fill(113, 114, LOOP.ledge - 3, LOOP.ledge - 1)

  // Step 6: a Gust-Wing over a calm stretch.
  put('C', FLAG.wing, FAR_BANK - 1)
  // A gate keeps the wing over the stretch. It flies over the head of whoever walks and
  // hits whoever jumps the block at the wrong time.
  fill(132, 133, 0, FAR_BANK - 3)
  fill(137, 139, FAR_BANK - 1)
  put('w', 141, FAR_BANK - 5)

  // Step 7: down and in under the wall, then the tall shaft with its windows.
  fill(144, 147, FAR_BANK, SHAFT_FOOT - 1, '.')
  fill(142, 143, FAR_BANK + 2, SHAFT_FOOT - 1)
  fill(144, COLS - 2, SHAFT_FOOT, ROWS - 1)
  put('C', FLAG.shaft, SHAFT_FOOT - 1)
  // A wide foot under a ceiling with one opening in its middle: the Echo has to be left below the opening.
  fill(148, 151, 0, SHAFT_FOOT - 4)
  fill(152, 155, 0, SHAFT_FOOT - 6)
  fill(160, COLS - 2, SHAFT_TOP, SHAFT_FOOT - 6)
  fill(164, COLS - 2, SHAFT_FOOT - 5, SHAFT_FOOT - 1)
  fill(149, 151, SHAFT_FOOT - 3, SHAFT_FOOT - 1, '^')
  fill(152, 163, SHAFT_FOOT - 5, SHAFT_FOOT - 1, '^')
  fill(156, 159, SHAFT_TOP - 2, SHAFT_FOOT - 6, '^')
  fill(162, 163, SHAFT_FOOT - 1)
  // A tall window in the left wall holds a coin. Its sill is out of a jump's reach from the foot.
  fill(153, 155, WINDOW_SILL - 4, WINDOW_SILL - 1, '.')
  put('c', 153, WINDOW_SILL - 1)
  // Off the way, on the kerb at the far wall: the cloud goes along on the last ride.
  put('n', NIMBUS_CELL.col, NIMBUS_CELL.row)
  put('F', GOAL_COL, SHAFT_TOP - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()
export const LEVEL_4_1_ROWS = LEVEL_ROWS

/** Where the level's sections end, in x pixels: behind the tower, at the flag before the pit, and at the last one. */
export const LEVEL_4_1_SECTION_BOUNDS: readonly number[] = [TOWER_END * TILE, FLAG.pit * TILE, FLAG.shaft * TILE]

/** The spot the tile view's thumbnail is framed on: the tall shaft, with the window he rides past. */
export const LEVEL_4_1_HERO = { x: 157 * TILE, y: (WINDOW_SILL - 2) * TILE } as const

/** Step 4's fan in the wall of its bank, and step 5's in the wall across the pit. Wheel and signal both show from where he waits and from the ride. */
const WHEELS: readonly FanWheel[] = [
  { col: 106.5, row: HALL_BANK + 7, reach: 28 },
  { col: 129, row: FAR_BANK + 11.2, reach: 38 },
]
const SIGNALS: readonly FanSignal[] = [
  { col: 104.7, row: HALL_BANK + 9.6 },
  { col: 126.8, row: FAR_BANK + 6.9 },
]

/** Lit windows all the way up beside the last ride, along the wall under the flag, and a few on the way. */
const PANES: readonly LitPane[] = [
  ...[49.2, 51.4].map((col) => ({ col, row: 22.2, tiles: 1.5, height: 2.8 })),
  ...[134.4, 137, 139.6].map((col) => ({ col, row: FAR_BANK + 2.2, tiles: 1.5, height: 2.4 })),
  ...[1.4, 5.6, 10.4].map((row) => ({ col: 149, row, tiles: 1.9, height: 3 })),
  ...[1.4, 5.6].map((row) => ({ col: 152.7, row, tiles: 1.9, height: 3 })),
  ...[161.2, 164.2, 167.2, 170.2].map((col) => ({ col, row: SHAFT_TOP + 1.7, tiles: 1.9, height: 2.9 })),
]

/** From the open sky down to the shaft's foot. */
const LIGHT: LightShaft = { fromCol: 156, toCol: 159, fromRow: 0, toRow: SHAFT_FOOT - 1 }

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

const ART_KIT: TempestKit = {
  name: 'tempest-works',
  horizon: { sink: 0.1 },
  halls: [
    {
      fromCol: 1, toCol: 172, fromRow: 0, toRow: 39,
      pit: { fromCol: 120, toCol: 125, fromRow: FAN_GROUND - 2, toRow: 39 },
      courses: [9.6, 34.6],
      posts: [10.6, 20.6, 30.6, 48.4, 55.8, 63.6, 96.9, 133, 140.4],
      windows: [
        // The first hall, two rows of them: one from the floor, one from the slab and the tower's height.
        ...arches([2.6, 12.6, 22.6, 32.6], 27.4, 6, 7.4),
        ...arches([2.6, 12.6, 22.6, 32.6], 12.6, 6, 11.4),
        // The tower, and the steps down behind it.
        ...arches([43], 18.6, 4, 8.6),
        ...arches([43], 5, 4, 10.6),
        ...arches([49.6], 5.6, 5, 11.6),
        ...arches([57], 9.6, 5.4, 12.4),
        // Over the lip of the hanging wind, and behind its bank.
        ...arches([65.4], 16.6, 5.4, 11.4),
        ...arches([79.8], 10.6, 4.6, 10.4),
        // The fan's hall: as tall as a church.
        ...arches([90, 98.1], 17.6, 5.6, 15.4),
        ...arches([105], 8.6, 5, 11.6),
        // Over the pit, and high above its roof.
        ...arches([118.6], 20.8, 6, 9.8),
        ...arches([113.8, 120.2], 3.6, 5.4, 11.4),
        ...arches([127, 134.6, 141.6], 3.6, 4.8, 11.2),
        // The last shaft: a window with the coin, one over the other beside the ride, and at the top an open one and a wall of glass.
        { col: 152.8, row: 17, tiles: 2.4, height: 2.6 },
        { col: 160.4, row: 17, tiles: 2.4, height: 2.6 },
        { col: 153.3, row: 10.3, tiles: 2.4, height: 2.7 },
        { col: 156.6, row: 12.9, tiles: 2.8, height: 2.6 },
        { col: 156.6, row: 9.6, tiles: 2.8, height: 2.6 },
        { col: 156, row: 0, tiles: 4, height: 8.8, open: true },
        { col: 160.7, row: 0.4, tiles: 11.7, height: 8.4 },
      ],
    },
  ],
  panes: PANES,
  wheels: WHEELS,
  windEdge: HANG.wind.fromCol,
  echoSpots: [HANG.spot],
  // The side-wind board on the hall floor at its left edge (col 88), clear of the way to the updraft and of
  // where Pip lands at the hall's far bank.
  windBoards: [{ col: 88, floorRow: GROUND }],
  signals: SIGNALS,
  light: LIGHT,
  decor: [
    { kind: 'emblem', col: 115, row: 17, reach: 30 },
    { kind: 'emblem', col: 93, row: 12.2, reach: 30 },
    { kind: 'emblem', col: 100.9, row: 12.2, reach: 30 },
    { kind: 'pendant', col: 61, row: 0, drop: 340 },
    { kind: 'board', col: 113.3, row: 27.4, tiles: 2.6 },
    { kind: 'pendant', col: 117.2, row: 25, drop: 12 },
    { kind: 'dial', col: 109.5, row: 23.7, reach: 20 },
    { kind: 'pipe', points: [[1, 25.6], [41, 25.6]], leaks: [21.4, 34] },
    { kind: 'walllamp', col: 10.6, row: 29.4 },
    { kind: 'walllamp', col: 20.6, row: 29.4 },
    { kind: 'walllamp', col: 30.6, row: 29.4 },
    { kind: 'gauge', col: 25.6, floorRow: GROUND, height: 22 },
    { kind: 'walllamp', col: 48.4, row: 15.6 },
    { kind: 'gauge', col: 56.4, floorRow: RIGHT_LEDGE + 4, height: 22 },
    { kind: 'walllamp', col: 63.6, row: 24.6 },
    { kind: 'pipe', points: [[89, 15.6], [103.9, 15.6]], leaks: [92] },
    { kind: 'walllamp', col: 96.9, row: 25 },
    { kind: 'gauge', col: 95, floorRow: GROUND, height: 26 },
    { kind: 'gauge', col: 115.6, floorRow: FAN_GROUND, height: 26 },
    { kind: 'walllamp', col: 140.4, row: 9.6 },
    { kind: 'gauge', col: 135.6, floorRow: FAR_BANK, height: 24 },
    { kind: 'gauge', col: 144.7, floorRow: SHAFT_FOOT, height: 24 },
    { kind: 'gauge', col: 171.4, floorRow: SHAFT_TOP, height: 26 },
  ],
}

/**
 * Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. Its Echo is the
 * plain one: World 4 is about the wind that moves it.
 */
export const LEVEL_META = {
  id: '4-1',
  name: 'UPDRAFT',
  set: 'WORLD 4',
  role: 'intro',
  hero: LEVEL_4_1_HERO,
  sectionBounds: LEVEL_4_1_SECTION_BOUNDS,
  // No `hint`: the board at the start shows the ride as a picture, and a level with a look shows no line at its sign
  // unless it asks for one (`signText`).
  // What the level takes from earlier worlds, and the forces on its map: `world4.test.ts` takes each away in turn.
  combines: ['platform'],
  forces: ['updraft', 'fan'],
  looks: LOOKS,
  music: 'world-4',
  artKit: ART_KIT,
} as const
