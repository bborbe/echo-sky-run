// Test room "FIRST FLIGHT · THERE AND BACK" — candidate C for the rebuilt level 1-1, loaded from
// `?level=test-1-1-c`.
//
// What the player sees, tries, fails and enjoys: Pip starts under a ledge with the goal flag on it, and
// from the first terrace he also sees a sealed nook beside it. Neither can be reached from below. He
// heads right into a hollow under a scaffold six tiles up; a jump tops out at four, falls back onto
// grass and costs nothing, until he leaves an Echo at the top of a jump and springs over. The same move
// then carries him across the one real pit, and the valley opens under a giant windmill. He walks
// beneath the wheel, climbs the broken stair behind it and turns round: the way home starts on the far
// side of the turning sails. He springs from his Echo through them; a miss drops onto the terrace he
// just crossed, where an Echo reaches a passing sail that lifts him home. Then he runs back over the
// roofs of everything he came through, drops into the nook he saw at the start, and leaps down to the
// flag.
//
// The fold is sealed against an ordinary jump plus an Echo (8 tiles): the way up is the mill. A sprint
// jump plus an Echo climbs 10.6 and can cut the corner from a few spots, which is left as a runner's line.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'g' Gear-Goomba, '?' ? block, 'n' Nimbus, 'm' windmill.

const COLS = 80
const ROWS = 30

/** The wheel's hub cell. Everything at the mill is placed from it. */
export const MILL = { col: 61, row: 15 } as const

type Grid = string[][]

function fill(grid: Grid, c0: number, c1: number, r0: number, r1: number, ch = '#'): void {
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) grid[row][col] = ch
}

/** Ground from its top row down to the bottom of the level. */
function ground(grid: Grid, c0: number, c1: number, top: number): void {
  fill(grid, c0, c1, top, ROWS - 1)
}

function buildRows(): readonly string[] {
  const g: Grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  fill(g, 0, 0, 0, ROWS - 1)
  fill(g, COLS - 1, COLS - 1, 0, ROWS - 1)

  // --- the way out: the valley, left to right
  ground(g, 1, 7, 20)
  ground(g, 8, 10, 19)
  ground(g, 11, 15, 18)
  // The hollow, and the burrow under the terrace with a ? block in its roof.
  ground(g, 16, 23, 21)
  ground(g, 24, 25, 20)
  fill(g, 12, 15, 19, 20, '.')
  g[18][13] = '?'
  // The Echo lesson: a scaffold six up, with room under it. An Echo is refused where it would overlap a
  // solid tile, so a bare cliff would punish a player for hugging it; the one-way scaffold does not.
  fill(g, 20, 25, 15, 15, '=')
  // The gallery behind it has a dip that pens a walker.
  ground(g, 26, 26, 15)
  ground(g, 27, 31, 16)
  ground(g, 32, 32, 15)
  ground(g, 33, 33, 18)
  // The checkpoint shelf, the pit (cols 39-47, no floor), and the landing.
  ground(g, 34, 38, 21)
  ground(g, 48, 55, 22)
  // The terrace under the wheel, with a knoll below the hub.
  ground(g, 56, 78, 25)
  fill(g, 60, 62, 24, 24)
  // The mill race under the tower.
  fill(g, 67, 71, 25, 25, '.')

  // --- the mill and the broken stair behind it
  g[MILL.row][MILL.col] = 'm'
  fill(g, 67, 71, 14, 20)
  fill(g, 75, 78, 22, 24)
  fill(g, 73, 76, 19, 19, '=')
  fill(g, 72, 74, 14, 14, '=')
  // The loft.
  fill(g, 75, 78, 8, 8)

  // --- the way home: the roofs, right to left
  fill(g, 48, 55, 12, 12)
  // The mill gate: it frames the wheel on the way in, and stops a missed leap from sailing past the
  // terrace into the pit.
  fill(g, 54, 55, 12, 18)
  // Three quick hops over the pit, up and down again.
  fill(g, 43, 45, 10, 10)
  fill(g, 39, 41, 12, 12, '=')
  fill(g, 24, 36, 11, 11)
  // The curtain that keeps the gallery's exit from reaching the roofs.
  fill(g, 36, 36, 11, 17)
  // The rooftop pen, over the gallery's own.
  fill(g, 32, 33, 10, 10)
  fill(g, 24, 24, 10, 10)
  fill(g, 20, 23, 9, 9)
  fill(g, 23, 23, 9, 11)
  // The nook seen from the first terrace, open only from the roof.
  fill(g, 11, 19, 9, 13)
  fill(g, 12, 18, 10, 12, '.')
  fill(g, 14, 16, 9, 9, '.')
  fill(g, 17, 18, 12, 12)
  g[9][12] = '?'
  // The goal ledge, over the start.
  fill(g, 1, 10, 14, 14)
  fill(g, 9, 10, 9, 14)

  g[19][2] = 'S'
  g[13][3] = 'F'
  g[20][37] = 'C'
  g[24][65] = 'C'
  g[15][29] = 'g'
  g[10][28] = 'g'
  g[7][77] = 'n'

  return g.map((row) => row.join(''))
}

/** The room's id and name. */
export const LEVEL_META = { id: 'test-1-1-c', name: 'FIRST FLIGHT C' } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
