/**
 * The no-Echo climb seal's own checks.
 *
 * The seal must never prove a REACHABLE target unreachable, so the tests here are two-sided:
 *   - it proves the three no-Echo lines of the old 1-3 unreachable on its geometry;
 *   - it returns null on a target the Echo-free climb genuinely reaches, and on a target that a
 *     device (windmill) could lift Pip to;
 *   - and that verdict is DERIVED from the map: build a staircase to the niche and the same
 *     target stops being provable, which a seal hard-coded per target would fail.
 *
 * The end-to-end `solve()` verdicts live in `climb-seal.slow.test.ts` — they run the exact search to
 * its cap and belong in the slow tier.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { OLD_LEVEL_1_3_NICHE as LEVEL_1_3_NICHE, OLD_LEVEL_1_3_ROWS as LEVEL_ROWS } from '../levels/fixtures/old-level1-3.ts'
import { LEVEL_ROWS as LEVEL_4_S_ROWS } from '../levels/level4-S.level.ts'
import { METER_MAX, PLAYER_H, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import { CLIMB_TILES, ONEWAY_CLIMB_TILES, proveClimbSealed } from './climb-seal.ts'
import { stripEnemiesAndItems, type ReachTarget } from './reachability.ts'

const NICHE: ReachTarget = {
  kind: 'rect',
  x: LEVEL_1_3_NICHE.firstCol * TILE,
  y: (LEVEL_1_3_NICHE.ledgeRow - 1) * TILE,
  w: (LEVEL_1_3_NICHE.lastCol - LEVEL_1_3_NICHE.firstCol + 1) * TILE,
  h: TILE,
}
const GOAL: ReachTarget = { kind: 'goal' }

/** A flat level: one empty row above one solid row, with the tiles the given columns carry. */
function flatRow(top: string): string[] {
  return [top, '#'.repeat(top.length)]
}

describe('the no-Echo climb seal', () => {
  it('proves the old 1-3 goal unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(stripEnemiesAndItems(LEVEL_ROWS)), GOAL, {})
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
    // The barrier is well above the run-out: the climb cannot leave the lower level.
    expect(proof?.barrierRow).toBeGreaterThan(LEVEL_1_3_NICHE.ledgeRow)
  })

  it('proves the old 1-3 secret niche unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(stripEnemiesAndItems(LEVEL_ROWS)), NICHE, {})
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
  })

  it('refuses on a target the Echo-free climb genuinely reaches, never a false unreachable', () => {
    // A flat floor with the goal eight tiles along it. Walking there needs no Echo at all, so a seal
    // that proved this unreachable would be the one output it must never produce.
    const proof = proveClimbSealed(parseLevel(flatRow('S.......F')), GOAL, {})
    expect(proof).toBeNull()
  })

  it('refuses when a windmill could lift Pip past the barrier', () => {
    // A windmill one row above the floor, inside the spawn's own reach. The floor to the goal is
    // walkable and the wheel's cells are climbed freely: no proof.
    const proof = proveClimbSealed(parseLevel(flatRow('S...m...F')), GOAL, {})
    expect(proof).toBeNull()
  })

  it('derives the verdict from the map: a staircase to the niche removes the proof', () => {
    // Same target, same seal, different map. If the seal were keyed on the target's identity rather
    // than its geometry, this mutation would leave it proving `unreachable` — a hard-coded seal.
    const staircased = staircaseToNiche(stripEnemiesAndItems(LEVEL_ROWS))
    expect(proveClimbSealed(parseLevel(stripEnemiesAndItems(LEVEL_ROWS)), NICHE, {})).not.toBeNull()
    expect(proveClimbSealed(parseLevel(staircased), NICHE, {})).toBeNull()
  })
})

/**
 * The old 1-3's rows with a solid staircase cut from the first-lift step (col 86, row 57) up to a flat shelf at
 * row 14 running to the niche's mouth. Every step is one or two rows — trivially within an Echo-free
 * jump — so the niche becomes reachable and the seal must stop proving it.
 *
 * The shelf is at row 14, sixteen rows above the windmill's hub (row 30), so the mutation does not
 * land inside the wheel's influence and the null it produces is reachability, not the device bail-out.
 */
function staircaseToNiche(rows: readonly string[]): string[] {
  const grid = rows.map((row) => row.split(''))
  const startCol = 86
  const startRow = 57
  const shelfCol = 150
  const shelfRow = 14
  const lastCol = LEVEL_1_3_NICHE.firstCol + 2
  for (let col = startCol; col <= lastCol; col++) {
    const top =
      col <= shelfCol
        ? startRow - Math.round(((col - startCol) * (startRow - shelfRow)) / (shelfCol - startCol))
        : shelfRow
    for (let row = top; row < grid.length; row++) grid[row][col] = '#'
  }
  return grid.map((row) => row.join(''))
}

/** A 22-tile runway at row 14, a pit with no floor, and an island at row 4 with the flag and the goal on it. */
function islandRoom(d: number): string[] {
  const cols = 23 + d + 4
  const rows = Array.from({ length: 44 }, () => Array.from({ length: cols }, () => '.'))
  for (let r = 0; r < 44; r++) {
    rows[r]![0] = '#'
    rows[r]![cols - 1] = '#'
  }
  rows[0] = rows[0]!.map(() => '#')
  for (let c = 1; c <= 22; c++) rows[14]![c] = '#'
  rows[13]![2] = 'S'
  const isl = 22 + d
  for (let c = isl; c <= isl + 3; c++) rows[4]![c] = '#'
  rows[3]![isl] = 'C'
  rows[3]![isl + 2] = 'F'
  for (let r = 15; r < 44; r++) for (let c = 1; c <= 22; c++) rows[r]![c] = '#'
  return rows.map((r) => r.join(''))
}

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('the no-Echo climb seal and lifts', () => {
  it('refuses a flag far out over a deep pit: a fall drifts sideways (B3)', () => {
    for (const d of [13, 15, 17, 19]) {
      const rows = islandRoom(d)
      expect(proveClimbSealed(parseLevel(rows), GOAL, {}), `island ${d} tiles away`).toBeNull()
      // The room is finished with one death: sprint off the runway, jump at the edge, pass below the
      // island, die in the pit, respawn on the island and walk to the goal.
      const sim = createSim(parseLevel(rows), undefined, {})
      let jumped = false
      for (let f = 0; f < 600 && !sim.goalReached; f++) {
        const edge = !jumped && sim.player.grounded && sim.player.x >= 20 * TILE
        if (edge) jumped = true
        stepSim(sim, { ...IDLE, right: true, sprint: true, jump: jumped && sim.deaths === 0, jumpPressed: edge })
      }
      expect(sim.goalReached, `island ${d} tiles away`).toBe(true)
      expect(sim.deaths, `island ${d} tiles away`).toBe(1)
    }
  })

  it('refuses when wind or water is in reach of the Echo-free climb (4-S without its flags)', () => {
    const rows = LEVEL_4_S_ROWS.map((row) => row.replace(/C/g, '.'))
    expect(proveClimbSealed(parseLevel(rows), GOAL, {})).toBeNull()
  })
})

/** A flag in the air over the middle of a room: Pip passes under it and steers while he falls (room 3). */
const AIR_FLAG = [
  '################',
  '#..............#',
  '#..............#',
  '#.....C........#',
  '#.........F....#',
  '#......#####...#',
  ...Array(11).fill('#..............#'),
  '#S.............#',
  '#########..#####',
  '#########..#####',
]

describe('the no-Echo climb seal assumes too much rather than too little', () => {
  it('refuses a flag in the air over a ledge Pip can steer onto (room 3)', () => {
    const sim = createSim(parseLevel(AIR_FLAG), undefined, {})
    for (let f = 0; f < 400 && !sim.goalReached; f++) stepSim(sim, { ...IDLE, right: true })
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
    expect(proveClimbSealed(parseLevel(AIR_FLAG), GOAL, {})).toBeNull()
  })

  it('gives no proof with anything it does not know: cargo (room 4), the warp, a well, an enemy, water', () => {
    // A wall the flood cannot pass, so only the unknown thing can take the proof away.
    const rows = ['#####', '#S#F#', '#####']
    expect(proveClimbSealed(parseLevel(rows), GOAL, {})).not.toBeNull()
    const cargo = [{ col: 1, row: 1, look: 'pallet', dx: 0, dy: -10, periodF: 300, phaseF: 0, widthPx: 32 }]
    for (const rules of [{ cargo }, { warp: true }, { wells: [{}] }, { echoLimit: 2 }, { boss: {} }]) {
      expect(proveClimbSealed(parseLevel(rows), GOAL, rules as never), Object.keys(rules)[0]).toBeNull()
    }
    for (const tile of 'gtbwrxkGMjTKnz~') {
      expect(proveClimbSealed(parseLevel(['#######', `#S#F#${tile}#`, '#######']), GOAL, {}), tile).toBeNull()
    }
  })

  it('climbs higher per jump than the real best one', () => {
    const map = parseLevel(['.'.repeat(400), '#'.repeat(400)])
    const player = createPlayer(TILE, TILE - PLAYER_H)
    player.vx = SPRINT_MAX
    player.meter = METER_MAX
    player.grounded = true
    const floorY = player.y
    let rise = 0
    for (let frame = 0; frame < 120; frame++) {
      stepPlayer(player, { left: false, right: true, jump: true, jumpPressed: frame === 0, sprint: true }, map)
      rise = Math.max(rise, floorY - player.y)
    }
    expect(rise).toBeGreaterThan(4 * TILE)
    expect(CLIMB_TILES * TILE).toBeGreaterThan(rise + TILE / 2)
  })
})

describe('the no-Echo climb seal and the game’s own facts', () => {
  // A wall the flood cannot pass, between Pip and the goal.
  const WALLED = ['#####', '#S#F#', '#####']

  it('gives no proof for a target wholly inside solid tiles: that says nothing about the Echo', () => {
    expect(proveClimbSealed(parseLevel(WALLED), { kind: 'rect', x: 0, y: 32, w: 48, h: 16 }, {})).toBeNull()
  })

  it('claims an at-height flag only near the band the game claims it in', () => {
    // The flag and the goal in a closed room on row 1, and a walkway `down` rows under the flag's floor.
    const room = (down: number): string[] => ['#####', '#f.F#', ...Array(down).fill('#####'), '#S..#', '#####']
    // Row 4 is the last inside the widened band, row 5 the first outside it.
    expect(proveClimbSealed(parseLevel(room(2)), GOAL, {})).toBeNull()
    expect(proveClimbSealed(parseLevel(room(3)), GOAL, {})).not.toBeNull()
  })
})


/** A flag column beside a pit: one frame under the map slides under the wall and claims it (fault 4). */
const FLAG_BELOW_THE_MAP = [
  '###########',
  '#####C...F#',
  '###########',
  ...Array(3).fill('#....######'),
  '#S...######',
  ...Array(3).fill('####.######'),
]

/** A one-way top two tiles thick over a floor, the flag far above it (fault 5). */
const ONEWAY_CLIMB = Array.from({ length: 15 }, (_, r) => {
  const row = (r === 14 || r === 0 ? '#'.repeat(60) : '#' + (r === 10 || r === 11 ? '=' : '.').repeat(58) + '#').split('')
  if (r === 13) {
    row[1] = 'S'
    row[31] = 'C'
  }
  if (r === 1) row[50] = 'F'
  return row.join('')
})

describe('the no-Echo climb seal gives no false proof', () => {
  it('refuses a flag claimed from a frame under the bottom row, under a pit wall (fault 4)', () => {
    const map = parseLevel(FLAG_BELOW_THE_MAP)
    expect(proveClimbSealed(map, GOAL, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    for (let f = 0; f < 400 && !sim.goalReached; f++) {
      stepSim(sim, { ...IDLE, right: f >= 2, jump: f >= 37 && f < 46, jumpPressed: f === 37 })
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })

  it('refuses a flag reached by a second jump through a one-way top, and climbs 7 from it (fault 5)', () => {
    const map = parseLevel(ONEWAY_CLIMB)
    expect(proveClimbSealed(map, GOAL, {})).toBeNull()
    // The run the review measured: a double jump through the `=` and a steer to the flag, no death.
    const path = 'J..hh.hhh....h.J.hhhh.J' + 'h'.repeat(40)
    const sim = createSim(map, undefined, {})
    let start = -1
    let rise = 0
    for (let f = 0; f < 700 && !sim.goalReached; f++) {
      if (start < 0 && sim.player.x >= 616 && sim.player.grounded && sim.player.meter >= METER_MAX) start = f
      const c = start < 0 ? '.' : (path[f - start] ?? '.')
      stepSim(sim, { ...IDLE, right: true, sprint: true, jump: c !== '.', jumpPressed: c === 'J' })
      // Height of the feet above the top of the `=` row (row 10).
      rise = Math.max(rise, 10 * TILE - (sim.player.y + sim.player.h))
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
    // The rise is more than the open-floor climb covers, and the one-way climb of 7 tiles is above it.
    expect(rise).toBeGreaterThan(CLIMB_TILES * TILE)
    expect(ONEWAY_CLIMB_TILES * TILE).toBeGreaterThan(rise)
  })
})

describe('the proofs refuse the tiles and rules that move Pip and they do not model', () => {
  const tileRoom = (tile: string): string[] => ['#######', `#S#F#${tile}#`, '#######']

  it('refuses an updraft or a reversing fan on the map (world 4)', () => {
    for (const tile of '^Ee') expect(proveClimbSealed(parseLevel(tileRoom(tile)), GOAL, {}), tile).toBeNull()
  })

  it('refuses wind, flowing water and a Spark-Eel too, where the control without them is proved sealed', () => {
    expect(proveClimbSealed(parseLevel(tileRoom('.')), GOAL, {})).not.toBeNull()
    for (const tile of 'AB}{Zz') expect(proveClimbSealed(parseLevel(tileRoom(tile)), GOAL, {}), tile).toBeNull()
  })

  it('refuses the other movers it does not model: rigging, water, moving wall, timed doors', () => {
    for (const tile of 'R~jTUVWK') expect(proveClimbSealed(parseLevel(tileRoom(tile)), GOAL, {}), tile).toBeNull()
  })
})

/** An input run written as RLE tokens: L/R left/right, h jump held, J jump pressed, . nothing. */
function replayRle(run: string): SimInput[] {
  const out: SimInput[] = []
  for (const [, keys, n] of run.matchAll(/([^0-9]+)(\d+)/g)) {
    const input: SimInput = { ...IDLE, left: keys.includes('L'), right: keys.includes('R'), jump: keys.includes('h'), jumpPressed: keys.includes('J') }
    for (let i = 0; i < Number(n); i++) out.push(input)
  }
  return out
}

/** Two pistons three rows apart whose carry meets inside a wall: Pip is snapped through it (finding 4). */
function pistonStack(door: boolean): string[] {
  const n = 16
  const grid = Array.from({ length: n }, () => Array<string>(16).fill('#'))
  const rB = 6
  const rA = rB + 1 + 3 + 1
  for (let r = 1; r <= rA; r++) for (let c = 1; c <= 8; c++) grid[r]![c] = '.'
  for (let r = rB - 4; r <= rB - 2; r++) grid[r]![9] = '.'
  for (let r = rB; r <= rA; r++) for (let c = 10; c <= 14; c++) grid[r]![c] = '.'
  grid[rB]![8] = 'p'
  grid[rA]![7] = 'q'
  grid[rA]![1] = 'S'
  grid[rA]![14] = 'F'
  grid[rA]![8] = 'C'
  if (door) {
    for (let r = rA - 2; r <= rA; r++) grid[r]![9] = '.'
    grid[rA]![9] = 'D'
    grid[rA]![2] = 's'
  }
  return grid.slice(0, rA + 2).map((row) => row.join(''))
}

const PISTON_STACK_RUN =
  'R77 h6 hJ1 h1 hJ2 LR4 R19 LR5 LRh2 LRhJ2 LRh2 Lh2 LhJ1 Lh1 LhJ1 Lh2 LhJ2 Lh2 LhJ3 R25 .18 Rh1 RhJ1 Rh4 RhJ1 Rh2 RhJ1 Rh1 RhJ1 Rh1 RhJ1 Rh2 h2 hJ2 h2 hJ2 h3 hJ1 ' +
  'LR3 LhJ1 Lh1 LhJ1 L1 Lh3 LhJ3 Lh3 L1 LR3 R21 LR13 RhJ1 Rh2 RhJ1 Rh6 RhJ1 Rh2 RhJ4 Rh2 RhJ2 Rh7 RhJ1 Rh3 L1 LR7 L5 .1 L3 R2 .27 L6 R35'

describe('the no-Echo climb seal and the second review', () => {
  it('refuses two pistons within 2 columns and 7 rows that carry Pip through a wall (finding 4)', () => {
    const map = parseLevel(pistonStack(false))
    expect(proveClimbSealed(map, GOAL, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    for (const input of replayRle(PISTON_STACK_RUN)) {
      if (sim.goalReached) break
      stepSim(sim, input)
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })

})
