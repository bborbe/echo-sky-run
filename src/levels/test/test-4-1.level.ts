// Test room "UPDRAFT" — the plain layout of level 4-1, which opens World 4. Until now an Echo stayed where
// it was left; here the wind moves it, with Pip on it. Loaded from `?level=test-4-1`.
//
//   1. a low updraft: an Echo left in it floats up beside a slab with a Relic Coin. Nothing can hurt. The
//      stairs behind the slab lead there too, and the way on goes underneath.
//   2. a Steam-Turtle in a low pen.
//   3. a tower: up beside a ledge, step off left, a fresh Echo over the ledge, up again, step off right. A
//      fall lands on the floor below. The second coin hangs over the end of the wind.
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
// Coin, 't' Steam-Turtle, 'w' Gust-Wing, '^' updraft, 'E' fan that starts to the right.

const COLS = 152
const ROWS = 40
/** The ground of steps 1 to 3. */
export const GROUND = 36
/** Step 3's two ledges. */
export const LEFT_LEDGE = GROUND - 7
export const RIGHT_LEDGE = GROUND - 16
/** Step 5: its start, and the far bank above it. */
export const FAN_GROUND = 32
export const FAR_BANK = 17
/** The ledge above the start: its row and last column. And the first of the updraft's three columns, over the pit. */
export const LOOP = { ledge: FAR_BANK + 6, edge: 95, wind: 101 } as const
/** Step 4: the lower row of the hall's fan, and the bank at its far side. */
export const HALL_AIR = GROUND - 7
export const HALL_BANK = GROUND - 13
/** Step 7: the foot of the tall shaft and its top. */
export const SHAFT_FOOT = 21
export const SHAFT_TOP = SHAFT_FOOT - 11
/** The sill of the window with the coin. */
export const WINDOW_SILL = SHAFT_FOOT - 7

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

  // Step 2: open ground and a turtle, kept from the flag and from the tower by two low posts.
  fill(29, 29, GROUND - 1)
  fill(40, 40, GROUND - 1)
  put('t', 37, GROUND - 1)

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
  put('C', 27, GROUND - 1)

  // Down again, three steps, to the hall.
  fill(55, 57, RIGHT_LEDGE + 4, ROWS - 1)
  fill(58, 60, RIGHT_LEDGE + 8, ROWS - 1)
  fill(61, 63, RIGHT_LEDGE + 12, ROWS - 1)
  fill(64, 81, GROUND, ROWS - 1)
  // The hall is entered under a wall, so nobody jumps in at the height of its bank.
  fill(65, 66, 0, GROUND - 6)

  // Step 4: up, across with the fan and up again, over solid ground.
  fill(75, 77, HALL_AIR + 1, GROUND - 1, '^')
  fill(67, 79, HALL_AIR - 1, HALL_AIR, 'E')
  fill(80, 81, HALL_BANK - 2, HALL_AIR, '^')
  fill(82, 85, HALL_BANK, ROWS - 1)
  fill(86, 87, HALL_BANK + 4, ROWS - 1)
  fill(88, 88, HALL_BANK + 7, ROWS - 1)
  fill(89, 97, FAN_GROUND, ROWS - 1)

  // Step 5: out over the pit with the fan, up, and back with it to a ledge above the start.
  put('C', 91, FAN_GROUND - 1)
  fill(98, 125, FAN_GROUND, ROWS - 1, '.')
  // The wall that keeps him from walking onto the ledge, and the way in under it.
  fill(89, 90, 0, FAN_GROUND - 6)
  fill(91, LOOP.edge, LOOP.ledge, LOOP.ledge + 1)
  // The lower air begins at the ledge's end, so it does not push who waits there.
  fill(98, LOOP.wind - 1, LOOP.ledge + 2, FAN_GROUND - 1, 'E')
  fill(LOOP.wind, LOOP.wind + 2, LOOP.ledge, FAN_GROUND + 1, '^')
  fill(LOOP.edge - 2, LOOP.wind + 2, LOOP.ledge - 2, LOOP.ledge - 1, 'E')
  // The far bank runs on over it as its roof. From the ledge he climbs onto it.
  fill(95, LOOP.wind + 3, FAR_BANK, LOOP.ledge - 4)
  fill(LOOP.wind + 3, 125, FAR_BANK, ROWS - 1)
  fill(91, 92, LOOP.ledge - 3, LOOP.ledge - 1)

  // Step 6: a Gust-Wing over a calm stretch.
  put('C', 107, FAR_BANK - 1)
  // A gate keeps the wing over the stretch. It flies over the head of whoever walks and
  // hits whoever jumps the block at the wrong time.
  fill(110, 111, 0, FAR_BANK - 3)
  fill(115, 117, FAR_BANK - 1)
  put('w', 119, FAR_BANK - 5)

  // Step 7: down and in under the wall, then the tall shaft with its windows.
  fill(122, 125, FAR_BANK, SHAFT_FOOT - 1, '.')
  fill(120, 121, FAR_BANK + 2, SHAFT_FOOT - 1)
  fill(122, COLS - 2, SHAFT_FOOT, ROWS - 1)
  put('C', 124, SHAFT_FOOT - 1)
  // A wide foot under a ceiling with one opening in its middle: the Echo has to be left below the opening.
  fill(126, 129, 0, SHAFT_FOOT - 4)
  fill(130, 133, 0, SHAFT_FOOT - 6)
  fill(138, COLS - 2, SHAFT_TOP, SHAFT_FOOT - 6)
  fill(142, COLS - 2, SHAFT_FOOT - 5, SHAFT_FOOT - 1)
  fill(127, 129, SHAFT_FOOT - 3, SHAFT_FOOT - 1, '^')
  fill(130, 141, SHAFT_FOOT - 5, SHAFT_FOOT - 1, '^')
  fill(134, 137, SHAFT_TOP - 2, SHAFT_FOOT - 6, '^')
  fill(140, 141, SHAFT_FOOT - 1)
  // A tall window in the left wall holds a coin. Its sill is out of a jump's reach from the foot.
  fill(131, 133, WINDOW_SILL - 4, WINDOW_SILL - 1, '.')
  put('c', 131, WINDOW_SILL - 1)
  put('F', 146, SHAFT_TOP - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The room's id and name. A plain static Echo: World 4 is about the wind that moves it. */
export const LEVEL_META = {
  id: 'test-4-1',
  name: 'UPDRAFT',
  music: 'thunder-shift',
} as const
