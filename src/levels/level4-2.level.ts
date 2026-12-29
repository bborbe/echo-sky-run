// Level 4-2 "THE SPILLWAY". In 4-1 the wind moved the Echo; here the water does, and it takes the Echo to places Pip
// cannot get to. It is the accepted room `?level=test-4-2` as a level: the same map, with the look and the music of
// World 4, its catalogue entry, its medal table, its routes, its replay and its tests.
//
//   1. down a shaft and in under a wall: the water beyond lifts him to the far bank. A Relic Coin lies in a
//      niche on the way up. Nothing can hurt.
//   2. the first stream, under a low roof, with a wall at its end. Who floats cannot jump, so he leaves an
//      Echo in the water, rides it out from under the roof and jumps onto the wall. From up there the second
//      coin, on the end of the roof, is one jump back.
//   3. a Crate-Crab between two posts, on dry ground.
//   4. a pool under a walk. The stream takes the Echo in under the walk and an updraft lifts it into a pocket
//      with the switch. He hops up onto a ledge, from there onto the walk and along to the gate. Nothing
//      can hurt.
//   5. a stream with a grating over it that only a jump from an Echo in the water reaches. The Echo drifts on
//      below him into the first eel's water, where a shock destroys it. Then through the second eel's water
//      himself, in under a wall, against the current: who stops is carried back to the bank he came from.
//   6. a pool ends over a pit, and a fan blows over both. He jumps out over the pool, leaves the Echo in the air and
//      rides it while the fan blows his way; from its end a jump reaches the ledge on the far side. One left in the pool does it
//      too: it hovers at the brink until the fan turns. The pit's own stream carries him back under the bank.
//   7. the long stream: he waits for the shock, leaves the Echo, jumps from it onto the walk and goes along
//      above it while it slips past the eel. In the pocket at the end are the switch and the third coin, which
//      only a rider gets. The gate stands beside it, and behind the gate the flag.
//
// Why the switches lie in a pocket: Pip swims faster than the stream, so a switch at its end would be his. The
// updraft lifts an Echo three rows out of the water, and a floating Pip, who cannot jump, ends below it.
//
// Why the last stream is seven tiles wide before its walk: with less he could swim past the eel, leave the
// Echo under the switch, swim back and still be at the gate in time. Now only a perfect sprinter can.
//
// Why step 6 has no roof, and a ledge two tiles high on its far side: he leaves the Echo in the air as everywhere, and
// jumps on from up there, so whatever hung over him would cut the one jump or the other. Without an Echo a sprint jump
// with the fan behind it comes 11.6 tiles far at the ledge's height; the ledge is 12 away. In the pit a draught blows
// back, against who falls.
//
// One character per tile: '.' empty, '#' solid, '=' grating or ledge, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c'
// Relic Coin, 'x' Crate-Crab, '~' still water, '}' and '{' water that flows right and left, 'Z' Spark-Eel, '^'
// updraft, 'B' wind to the left, 'E' fan that starts to the right, 's' Echo switch, 'D' its gate.

import { TILE } from '../physics/constants.ts'
import type { FanSignal, FanWheel, HallWindow, LightShaft, LitPane, TempestKit } from './art-kit.ts'

const COLS = 167
const ROWS = 34
/** Steps 1 and 2: the ground, level with the water. */
export const GROUND = 26
/** Step 3's deck and step 4's bank. */
export const DECK = 23
/** Step 4: the walk over the pool, and the floor over the switch behind it. */
export const LOFT = DECK - 4
/** Steps 5 to 7: the banks and the surface of all three streams. */
export const STREAM = 22
/** The walk over the streams of steps 5 and 7. */
export const WALK = STREAM - 3
/** The top row of the water in the pit of step 6. */
export const PIT_WATER = STREAM + 6
/** The top of the ledge on the pit's far side, and how high the fan's air reaches over the bank. */
export const LEDGE = STREAM - 2
export const FAN_ROWS = 6

/** Each stream's first column and the first one behind it, its eel's column, and where the walk over it begins. */
export const FIRST = { from: 27, end: 41 } as const
export const POOL = { from: 62, end: 71, walk: 67 } as const
export const EEL_1 = { from: 84, end: 102, eel: 97, walk: 91 } as const
export const EEL_2 = { from: 108, end: 116, eel: 112 } as const
export const BRINK = { from: 127, end: 132, far: 139 } as const
export const LAST = { from: 144, end: 158, eel: 154, walk: 151 } as const
/** The gates' columns. */
export const GATES = [71, 158] as const
/** The flags: behind the first stream, and right before the first eel, the pit and the last stream. */
export const FLAG = { crab: 42, eel: 81, pit: 121, last: 141 } as const
export const FLAG_COLS: readonly number[] = [FLAG.crab, FLAG.eel, FLAG.pit, FLAG.last]
/** Where the sign stands, and the goal. */
export const SIGN_COL = 23
export const GOAL_COL = 163

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  /** Fill columns `from` up to, not including, `end`. */
  const fill = (from: number, end: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = from; col < end; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  /** The end of a stream: an updraft in its last column lifts the Echo into a pocket of the floor above. */
  const pocket = (end: number, surface: number, row: number): void => {
    fill(end - 3, end, row, surface - 1, '.')
    fill(end - 1, end, row, surface - 1, '^')
    put('s', end - 2, row)
  }
  fill(0, 1, 0, ROWS - 1)
  fill(COLS - 1, COLS, 0, ROWS - 1)

  // Step 1: down a shaft, under a wall, and the water lifts him to the far bank.
  fill(1, FIRST.end, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  fill(12, 16, 0, GROUND + 2)
  fill(9, 16, GROUND + 3, GROUND + 4, '.')
  fill(9, 12, GROUND, GROUND + 2, '.')
  fill(9, 20, GROUND + 5, GROUND + 5, '~')
  fill(16, 20, GROUND, GROUND + 4, '~')
  fill(14, 16, GROUND, GROUND + 1, '~')
  put('c', 14, GROUND)

  // Step 2: the first stream, under a low roof that opens before the wall at its end.
  put('i', SIGN_COL, GROUND - 1)
  fill(FIRST.from, FIRST.end, GROUND, GROUND + 1, '}')
  fill(25, 27, 0, GROUND - 5)
  fill(27, 36, GROUND - 6, GROUND - 5)
  put('c', 30, GROUND - 7)
  fill(FIRST.end, POOL.from, DECK, ROWS - 1)
  // The water goes on one tile under the wall, so an Echo left by who leans on it has room.
  fill(FIRST.end, FIRST.end + 1, GROUND, GROUND + 1, '}')

  // Step 3: a Crate-Crab between two posts.
  put('C', FLAG.crab, DECK - 1)
  fill(45, 46, DECK - 1)
  fill(56, 57, DECK - 1)
  put('x', 52, DECK - 1)

  // Step 4: a pool under the walk. The Echo goes in under it, he goes back and up.
  // The ledge reaches out over the water, and nothing solid hangs over the place where he jumps off.
  fill(POOL.from - 2, POOL.walk - 1, DECK - 2, DECK - 2, '=')
  fill(POOL.from, POOL.end, DECK, DECK + 1, '}')
  fill(POOL.from, POOL.end, DECK + 2, ROWS - 1)
  fill(POOL.walk, POOL.end, LOFT)
  fill(POOL.end - 3, 77, LOFT - 1)
  fill(POOL.end, 77, LOFT, ROWS - 1)
  pocket(POOL.end, DECK, LOFT)
  fill(GATES[0], GATES[0] + 1, 0, LOFT - 5)
  put('D', GATES[0], LOFT - 2)
  fill(77, 80, LOFT + 1, ROWS - 1)

  // Step 5: over the first eel on a grating, then through the second one's water.
  fill(80, BRINK.from, STREAM, ROWS - 1)
  put('C', FLAG.eel, STREAM - 1)
  fill(EEL_1.from, EEL_1.end, STREAM, STREAM + 1, '}')
  put('Z', EEL_1.eel, STREAM + 1)
  fill(EEL_1.walk, EEL_1.end, WALK, WALK, '=')
  fill(EEL_1.end, EEL_1.end + 2, WALK, STREAM - 1)
  fill(EEL_1.end, EEL_1.end + 1, STREAM, STREAM + 1, '}')
  fill(EEL_2.from, EEL_2.end, STREAM, STREAM + 1, '{')
  put('Z', EEL_2.eel, STREAM + 1)
  fill(EEL_2.from - 1, EEL_2.end + 1, 0, STREAM - 3)

  // Step 6: a pool ends over a pit, and the fan carries the Echo on.
  put('C', FLAG.pit, STREAM - 1)
  fill(BRINK.from, BRINK.end, STREAM, STREAM, '}')
  fill(BRINK.from, BRINK.end, STREAM + 1, ROWS - 1)
  fill(BRINK.from, BRINK.far, STREAM - FAN_ROWS, STREAM - 1, 'E')
  // Below the Echo's path a draught blows back: only who falls feels it.
  fill(BRINK.end, BRINK.far, STREAM, PIT_WATER - 1, 'B')
  fill(BRINK.end, BRINK.far, PIT_WATER + 2, ROWS - 1)
  // The pit's own stream runs back under the bank, and still water lifts him to it.
  fill(120, BRINK.end, PIT_WATER - 2, PIT_WATER - 1, '.')
  fill(120, BRINK.far, PIT_WATER, PIT_WATER + 1, '{')
  fill(118, 120, STREAM, PIT_WATER + 1, '~')
  fill(119, 120, PIT_WATER - 2, PIT_WATER + 1, '{')

  // Step 7: the long stream under the walk, the eel, the switch and the gate.
  fill(BRINK.far, COLS, STREAM, ROWS - 1)
  fill(BRINK.far, BRINK.far + 2, LEDGE, STREAM - 1)
  // Who comes flying high and fast is stopped over the ledge, not over the last eel.
  fill(BRINK.far + 2, BRINK.far + 4, 0, STREAM - 5)
  put('C', FLAG.last, STREAM - 1)
  fill(LAST.from, LAST.end, STREAM, STREAM + 1, '}')
  put('Z', LAST.eel, STREAM + 1)
  fill(LAST.walk, LAST.end, WALK)
  fill(LAST.end - 4, COLS, WALK - 1)
  fill(LAST.end, COLS, WALK, ROWS - 1)
  pocket(LAST.end, STREAM, WALK)
  put('c', LAST.end - 3, WALK)
  fill(GATES[1], GATES[1] + 1, 0, WALK - 5)
  put('D', GATES[1], WALK - 2)
  put('F', GOAL_COL, WALK - 2)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()
export const LEVEL_4_2_ROWS = LEVEL_ROWS

/** Where the level's sections end, in x pixels: behind the first stream, and at the flags before the eels, the pit and the last stream. */
export const LEVEL_4_2_SECTION_BOUNDS: readonly number[] = [FIRST.end * TILE, FLAG.eel * TILE, FLAG.pit * TILE, FLAG.last * TILE]

/** The spot the tile view's thumbnail is framed on: the last stream, with the eel, the switch and the gate. */
export const LEVEL_4_2_HERO = { x: (LAST.eel - 1) * TILE, y: WALK * TILE } as const

/** Step 6's fan and the box that says when it turns, in the wall under the bank and the pool: right below him while he waits, and while he rides. */
const WHEELS: readonly FanWheel[] = [{ col: 125.6, row: STREAM + 2.55, reach: 18 }]
const SIGNALS: readonly FanSignal[] = [{ col: 128.2, row: STREAM + 1.95 }]

/** Lit windows in the works' own walls: under the banks, and in the tall blocks between the steps. */
const PANES: readonly LitPane[] = [
  ...[1.6, 4.6].map((col) => ({ col, row: GROUND + 2, tiles: 1.6, height: 2.6 })),
  ...[44, 47.4, 50.8, 54.2].map((col) => ({ col, row: DECK + 1.6, tiles: 1.6, height: 2.6 })),
  ...[72.6, 75].map((col) => ({ col, row: LOFT + 1.4, tiles: 1.6, height: 2.6 })),
  ...[108.4, 111.2, 114].map((col) => ({ col, row: STREAM - 7.4, tiles: 1.6, height: 2.8 })),
  ...[159.4, 162].map((col) => ({ col, row: WALK + 1.2, tiles: 1.6, height: 2.6 })),
]

/** Moonlight where the first roof ends: that is the way out. */
const LIGHT: LightShaft = { fromCol: 36, toCol: 40, fromRow: 0, toRow: GROUND - 1 }

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

const ART_KIT: TempestKit = {
  name: 'tempest-works',
  horizon: { sink: 0.1 },
  halls: [
    {
      fromCol: 1, toCol: COLS - 2, fromRow: 0, toRow: ROWS - 1,
      courses: [8.6],
      posts: [7.6, 21.4, 43.4, 59.4, 77.6, 90.4, 104.4, 144.8, 151.6],
      windows: [
        // The first hall and the well, and over the first roof.
        ...arches([1.8], 16.4, 5, 7.8),
        ...arches([16.4], 15.6, 4.4, 8.4),
        ...arches([27.6], 9.6, 6, 8.6),
        // The crab's deck: a wall of glass.
        { col: 45, row: 10.2, tiles: 12.6, height: 10.2 },
        // Over the pool, and behind its gate.
        ...arches([61.4], 9.6, 5, 8.6),
        ...arches([73, 79.2, 85], 9.6, 4, 9.4),
        // Over the grating.
        ...arches([92.2, 98.4], 7.6, 5, 9.6),
        ...arches([118], 10.6, 5, 8.8),
        // Over the pit, where he needs the room.
        ...arches([125.4, 132], 8.6, 5, 9.4),
        // The last hall, and a wall of glass behind the flag.
        ...arches([146.6, 153], 8.2, 4.4, 8.4),
        { col: 159.6, row: 5.4, tiles: 5.6, height: 10.4 },
      ],
    },
  ],
  panes: PANES,
  wheels: WHEELS,
  signals: SIGNALS,
  light: LIGHT,
  board: 'stream',
  // Before the pit: the way over it in one picture.
  rides: [{ col: 120.2, floorRow: STREAM }],
  // The gauges stand on the near side of the flags: these fly to the right.
  decor: [
    { kind: 'walllamp', col: 7.6, row: 20.4 },
    { kind: 'gauge', col: 7.4, floorRow: GROUND, height: 24 },
    { kind: 'walllamp', col: 28.6, row: 23.2 },
    { kind: 'walllamp', col: 33, row: 23.2 },
    { kind: 'pipe', points: [[27, 22.6], [36, 22.6]], leaks: [30.6] },
    { kind: 'walllamp', col: 43.4, row: 18.4 },
    { kind: 'gauge', col: 58.6, floorRow: DECK, height: 26 },
    { kind: 'walllamp', col: 59.4, row: 16.6 },
    { kind: 'walllamp', col: 77.6, row: 14.6 },
    { kind: 'gauge', col: 80.4, floorRow: STREAM, height: 26 },
    { kind: 'walllamp', col: 90.4, row: 14.2 },
    { kind: 'walllamp', col: 104.4, row: 15.4 },
    { kind: 'gauge', col: 105.4, floorRow: STREAM, height: 24 },
    { kind: 'gauge', col: 120.4, floorRow: STREAM, height: 26 },
    { kind: 'walllamp', col: 144.8, row: 14.2 },
    { kind: 'gauge', col: 139.6, floorRow: LEDGE, height: 22 },
    { kind: 'walllamp', col: 151.6, row: 13.4 },
    { kind: 'emblem', col: 156, row: 7.4, reach: 24 },
  ],
}

/**
 * Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. Its Echo is the
 * plain one: World 4 is about what moves it.
 */
export const LEVEL_META = {
  id: '4-2',
  name: 'THE SPILLWAY',
  set: 'WORLD 4',
  role: 'develop',
  hero: LEVEL_4_2_HERO,
  sectionBounds: LEVEL_4_2_SECTION_BOUNDS,
  // The board at the start shows the ghost going down the stream; the line says the one thing a picture cannot: he
  // has to be in the water when he leaves it.
  hint: 'the stream carries your ghost — swim in and leave it in the water with {echo}',
  signText: true,
  // Read on the bank: gone as he swims off, for it lies over the stream's bed, or as soon as a ghost lies in the stream.
  hintGoneAtCol: FIRST.from + 3,
  hintGoneAtGhost: { fromCol: FIRST.from, toCol: FIRST.end, fromRow: GROUND - 1, toRow: GROUND + 1 },
  // What the level takes from earlier worlds, and the forces on its map: `world4.test.ts` takes each away in turn.
  combines: ['platform', 'switch-holder'],
  forces: ['water', 'flowing-water', 'spark-eel', 'updraft', 'fan', 'wind'],
  wholeGhostPresses: true,
  music: 'world-4',
  artKit: ART_KIT,
} as const
