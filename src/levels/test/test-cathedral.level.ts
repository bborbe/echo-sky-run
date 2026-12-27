// Test room "SHATTERED CATHEDRAL" — level 3-4's plain room, the last level before World 3's boss. Loaded from
// `?level=test-cathedral`; never on the map and never in the level list.
//
// No new rule: every step joins two things the player knows. Four steps, left to right:
//
//   1  two pistons up a tower, half a cycle apart: ride the first, jump to the second while it is low. No warp.
//      (With a full meter a jump right after a warp gets up there without them: a known way, for the practised.)
//   2  a moving wall in a low lane, and a Mirror-Slime in the gap behind it. He leaves his ghost at the lane's
//      right end, waits in the pocket until the wall has gone over it, and warps: the same warp takes him past
//      the wall and pulls the slime out of the gap, over his head and into the pocket.
//   3  two Glow-Bats, one over the other, hang before the only door, three rows up. One ghost out in the room draws
//      both down. He waits right under them and jumps into the gap they leave, before they are back. No warp.
//   4  the cathedral door: ghost before the shutters, down the hole to the switch, back when the bat has struck.
//
// What the ways on stand on, each held by a test: the lane's pocket is a tile wide and as high as the lane (or the
// wall would pin Pip against rock and pass through him), all of it is within the slime's hearing, the hole into the
// lane is too high to climb back out of (a warp from up there would leave the slime in the gap), and the hole in
// step 4 is one tile wide and eight deep, so that no ghost fits in it and nobody jumps out of it from its floor.
//
// Step 4 is not proven. A Pip who slips off the hole's edge at full fall speed touches the switch in his coyote frames
// and can jump back out, by keys that are right to the frame: `cathedral-door.ts` has the way.
import type { PrismKit } from '../art-kit.ts'

const COLS = 88
const ROWS = 41

/** Where everything stands, for the room's tests and scripted player. A `floor` is the row Pip stands on. */
export const CATHEDRAL = {
  // Step 1: the tower, its pistons' left cells, and the corridor at its top.
  spawn: 3,
  floor1: 30,
  towerFirst: 7,
  towerLast: 14,
  piston1: { col: 9, row: 28 },
  piston2: { col: 13, row: 23 },
  corridorFloor: 16,
  checkpoint2: 16,
  // Step 2: the hole (and the pocket under it), the wall's track, the slime in its gap.
  pocket: 21,
  sweepFirst: 22,
  sweepLast: 27,
  slime: 28,
  gapLast: 29,
  floor2: 25,
  laneRows: 4,
  // Step 3: the room, the ledge at its right end, the two bats over the room's last column, before the door.
  roomFirst: 30,
  checkpoint3: 32,
  roomLast: 43,
  ledge: 22,
  // Step 4: the stairs, the corridor over them, the hall with the hole at its left wall, the shutters.
  stairsFirst: 50,
  stairsLast: 52,
  checkpoint4: 62,
  hole: 69,
  hallLast: 73,
  pillar: 71,
  bat: 72,
  batRow: 23,
  hallFloor: 29,
  switchRow: 30,
  lowerFloor: 37,
  door: 74,
  goal: 82,
  // The three Relic Coins, as cells: high in the tower, in the lane behind the wall, and under the hall.
  coins: [{ col: 8, row: 14 }, { col: 26, row: 21 }, { col: 72, row: 36 }],
} as const

function buildRows(): readonly string[] {
  const C = CATHEDRAL
  // All rock, and the rooms cut out of it.
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  const fill = (ch: string, c0: number, c1: number, r0: number, r1: number): void => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = ch
  }
  const open = (c0: number, c1: number, r0: number, r1: number): void => fill('.', c0, c1, r0, r1)
  const put = (ch: string, col: number, row: number): void => fill(ch, col, col, row, row)

  // ---- step 1: the way in, the tower, the first piston on its base, the second against the right wall
  open(1, C.towerFirst - 1, C.floor1 - 6, C.floor1 - 1)
  open(C.towerFirst, C.towerLast, 10, C.floor1 - 1)
  put('S', C.spawn, C.floor1 - 1)
  fill('#', C.piston1.col, C.piston1.col + 1, C.piston1.row + 1, C.piston1.row + 1)
  put('p', C.piston1.col, C.piston1.row)
  put('q', C.piston2.col, C.piston2.row)
  put('c', C.towerFirst + 1, 14)
  open(C.towerLast + 1, C.pocket, C.corridorFloor - 3, C.corridorFloor - 1)
  put('C', C.checkpoint2, C.corridorFloor - 1)

  // ---- step 2: the hole down into the pocket, the lane with the wall's track, the gap with the slime in it
  open(C.pocket, C.pocket, C.corridorFloor, C.floor2 - 1)
  open(C.sweepFirst, C.sweepLast, C.floor2 - C.laneRows, C.floor2 - 1)
  fill('j', C.sweepFirst, C.sweepLast, C.floor2 - 1, C.floor2 - 1)
  open(C.slime, C.gapLast, C.floor2 - 1, C.floor2 - 1)
  put('M', C.slime, C.floor2 - 1)
  put('c', C.sweepLast - 1, C.floor2 - 4)

  // ---- step 3: the room, the ledge's door with the two bats before it, and rock right over them, so that nobody
  // comes down on one of them from above
  open(C.roomFirst, C.roomLast, C.ledge - 6, C.floor2 - 1)
  fill('#', C.roomLast - 2, C.roomLast, C.ledge - 6, C.ledge - 3)
  open(C.roomLast + 1, C.roomLast + 3, C.ledge - 2, C.ledge - 1)
  put('C', C.checkpoint3, C.floor2 - 1)
  put('G', C.roomLast, C.ledge - 1)
  put('G', C.roomLast, C.ledge - 2)

  // ---- step 4: the corridor, the hall, the hole, the way back under the corridor and up the stairs
  open(C.roomLast + 4, C.hole - 1, C.ledge - 5, C.ledge - 1)
  put('C', C.checkpoint4, C.ledge - 1)
  open(C.hole, C.hallLast, C.ledge - 6, C.hallFloor - 1)
  put('#', C.hole, C.ledge)
  // Rock between the corridor's end and the bat: he drops down the hall's left side and not into it.
  fill('#', C.pillar, C.pillar, C.ledge - 6, C.ledge - 1)
  put('G', C.bat, C.batRow - 1)
  open(C.hole, C.hole, C.hallFloor, C.lowerFloor - 1)
  put('s', C.hole, C.switchRow)
  open(C.stairsFirst, C.hallLast, C.lowerFloor - 2, C.lowerFloor - 1)
  open(C.stairsFirst, C.stairsLast, C.ledge + 1, C.lowerFloor - 1)
  for (let row = C.ledge; row < C.lowerFloor; row += 3) fill('=', C.stairsFirst, C.stairsLast, row, row)
  put('c', C.hallLast - 1, C.lowerFloor - 1)
  // The wall over the shutters stands one column back, so that a ghost left right before them sticks in no rock.
  open(C.door, C.door, C.ledge - 6, C.hallFloor - 1)
  open(C.door + 1, C.door + 1, C.hallFloor - 3, C.hallFloor - 1)
  open(C.door + 2, COLS - 3, C.hallFloor - 12, C.hallFloor - 1)
  put('K', C.door, C.hallFloor - 1)
  put('F', C.goal, C.hallFloor - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/**
 * The cave's look for this room, from dark to light. Amber falls where he is to go or to leave a ghost, rose is what
 * bites, violet and cyan are the cave. The church is seen from the first screen on, small and dim, and stands nearer
 * and brighter in every part; its great window is behind the last door.
 */
const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  superSign: true,
  bareShore: true,
  liveSlimes: true,
  ghostSpots: [
    { fromCol: 24.75, toCol: 28, floorRow: CATHEDRAL.floor2, rows: CATHEDRAL.laneRows },
    // Where a ghost draws both bats and their way does not cross the place he waits at, if he goes there at once: one who
    // first stands still for 0.3 to 0.6 s runs into their dive. Played in `cathedral-art.test.ts`.
    { fromCol: 38.75, toCol: 39.5, floorRow: CATHEDRAL.floor2, rows: 6 },
  ],
  cathedral: {
    batWindow: { col: CATHEDRAL.roomLast, fromRow: CATHEDRAL.ledge - 2, toRow: CATHEDRAL.ledge - 1 },
    passBoards: [{ col: 22.1, row: 16.2 }],
    church: [
      { col: 3.6, footRow: 30, height: 74, light: 0.3 },
      { col: 36.4, footRow: 25, height: 112, light: 0.55 },
      { col: 57.5, footRow: 26.5, height: 150, light: 0.85 },
    ],
    sunDoor: {
      col: CATHEDRAL.door,
      hole: { fromCol: CATHEDRAL.hole, toCol: CATHEDRAL.hole, fromRow: CATHEDRAL.hallFloor, toRow: CATHEDRAL.lowerFloor - 1 },
      nave: { fromCol: CATHEDRAL.door + 1, toCol: COLS - 3, fromRow: CATHEDRAL.hallFloor - 12, toRow: CATHEDRAL.hallFloor - 1 },
      windowCol: 78.6,
    },
  },
  clockDoors: true,
  slabWalls: true,
  gemCoins: true,
  shafts: [
    { fromCol: CATHEDRAL.pocket, toCol: CATHEDRAL.pocket, fromRow: CATHEDRAL.corridorFloor, toRow: CATHEDRAL.floor2 - 1, end: 'lit' },
    { fromCol: CATHEDRAL.hole, toCol: CATHEDRAL.hole, fromRow: CATHEDRAL.hallFloor, toRow: CATHEDRAL.lowerFloor - 1, end: 'lit' },
  ],
  airs: [{ fromCol: CATHEDRAL.slime, toCol: CATHEDRAL.gapLast, fromRow: CATHEDRAL.floor2 - 1, toRow: CATHEDRAL.floor2 - 1, light: 'up' }],
  decor: [
    // Step 1, the darkest: violet, and one cyan lamp over the way out.
    { kind: 'chain', col: 6.2, row: 23, length: 14, lamp: 'violet' },
    { kind: 'crystals', col: 1.7, floorRow: CATHEDRAL.floor1, height: 26, tint: 'violet', muted: true },
    { kind: 'crystals', col: 12.6, floorRow: CATHEDRAL.floor1, height: 14, tint: 'violet', muted: true },
    { kind: 'chain', col: 9.5, row: 9, length: 22, lamp: 'violet' },
    { kind: 'chain', col: 16.6, row: 12, length: 4, lamp: 'cyan' },
    // Step 2: the lamp and its crystals, in amber.
    { kind: 'chain', col: CATHEDRAL.sweepLast - 1.4, row: CATHEDRAL.floor2 - 5, length: 28, lamp: 'amber' },
    { kind: 'crystals', col: CATHEDRAL.sweepLast - 2, floorRow: CATHEDRAL.floor2, height: 9, tint: 'amber', muted: true },
    // Step 3, rose: a warning, and the amber lamp over the place where a ghost draws the bats.
    { kind: 'chain', col: 31.2, row: 15, length: 26, lamp: 'rose' },
    { kind: 'crystals', col: 34, floorRow: CATHEDRAL.floor2, height: 22, tint: 'rose', muted: true },
    { kind: 'crystals', col: 30.7, floorRow: CATHEDRAL.floor2, height: 13, tint: 'violet', muted: true },
    { kind: 'chain', col: 39.125, row: 15, length: 32, lamp: 'amber' },
    // Step 4: the cave's own cyan stays below; above it is amber, brighter towards the door.
    { kind: 'chain', col: 48.4, row: 16, length: 10, lamp: 'cyan' },
    { kind: 'sling', col: CATHEDRAL.stairsFirst, row: 25, tiles: 3 },
    { kind: 'sling', col: CATHEDRAL.stairsFirst, row: 28, tiles: 3 },
    { kind: 'sling', col: CATHEDRAL.stairsFirst, row: 31, tiles: 3 },
    { kind: 'sling', col: CATHEDRAL.stairsFirst, row: 34, tiles: 3 },
    { kind: 'crystals', col: 56, floorRow: CATHEDRAL.lowerFloor, height: 16, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 64.5, floorRow: CATHEDRAL.lowerFloor, height: 20, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 54.2, floorRow: CATHEDRAL.ledge, height: 18, tint: 'amber', muted: true },
    { kind: 'chain', col: 66.5, row: 16, length: 16, lamp: 'amber' },
    { kind: 'chain', col: 70.4, row: 15, length: 30, lamp: 'amber' },
  ],
}

/** The room's id and name, its rules, and the dark cave look and music of World 3. */
export const LEVEL_META = {
  id: 'test-cathedral',
  name: 'SHATTERED CATHEDRAL',
  warp: true,
  oneEcho: true,
  artKit: ART_KIT,
  music: 'world-3',
} as const
