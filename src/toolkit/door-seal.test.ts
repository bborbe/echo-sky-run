import { describe, expect, it } from 'vitest'
import {
  CONVEYOR_ECHO_SPEED_PX_F,
  CONVEYOR_PIP_SPEED_PX_F,
  FAN_ECHO_DRIFT_PX_F,
  FAN_PIP_PX_F,
  FLOW_ECHO_DRIFT_PX_F,
  FLOW_ECHO_FLOAT_PX_F,
  FLOW_PIP_FLOAT_PX_F,
  FLOW_PIP_PUSH_PX_F,
  UPDRAFT_ECHO_RISE_PX_F,
  UPDRAFT_PIP_PX_F,
  WATER_ECHO_FLOAT_PX_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_ECHO_DRIFT_PX_F,
  WIND_PIP_PX_F,
} from '../game/forces.ts'
import { STOMP_BOUNCE } from '../game/enemies.ts'
import { PISTON_STEP_PX, WINDMILL_CYCLE_F, WINDMILL_RADIUS } from '../game/props.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { CORNER_CORRECTION_PX, JUMP_V_SPRINT, MAX_FALL, PLAYER_H, PLAYER_W, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { HORIZONTAL_GAP_LIMIT, VERTICAL_GAP_LIMIT, proveDoorSealed } from './door-seal.ts'

/** A switch and the spawn, a wall with a door in it whose top tile is `top`, and the goal behind it. */
const room = (top: string): string[] => [
  `..........${top}.....`,
  '..........#.....',
  '..........#.....',
  '................',
  '................',
  '.s.S......D...F.',
  '################',
]

describe('the door seal', () => {
  it('proves a goal behind a door whose wall reaches the top row: nobody gets over it', () => {
    expect(proveDoorSealed(parseLevel(room('#')), { kind: 'goal' }, {})).not.toBeNull()
  })

  it('proves nothing when the wall can be crossed: it ends lower, or in a ? block or a belt', () => {
    for (const top of ['.', '?', '>', '<']) expect(proveDoorSealed(parseLevel(room(top)), { kind: 'goal' }, {}), `top tile ${top}`).toBeNull()
  })
})

/** Two lifts in a row: the lower flag lifts Pip to the middle room, the middle room's flag to the goal room. */
const B1 = [
  '################',
  '######.......###',
  '######.......###',
  '######C..FD..###',
  '################',
  '###.......######',
  '###.......######',
  '###C......######',
  '#########.######',
  '#########.######',
  '#sS...###.######',
  '#####.###.######',
]

/** A door Pip can open himself (the switch sits beside it), then a flag passed below in the lower room. */
const B2 = [
  '################',
  '######.......###',
  '######.......###',
  '######C..FD..###',
  '################',
  '################',
  '################',
  '#........#######',
  '#........#######',
  '#S.sD....#######',
  '########.#######',
  '########.#######',
]

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** Hold right from the spawn to the end: the rooms are finished through deaths, without an Echo. */
function holdRight(rows: readonly string[]): { goal: boolean; frames: number; deaths: number } {
  const sim = createSim(parseLevel(rows), undefined, {})
  for (let f = 0; f < 400 && !sim.goalReached; f++) stepSim(sim, { ...IDLE, right: true })
  return { goal: sim.goalReached, frames: sim.frames, deaths: sim.deaths }
}

describe('the door seal and death lifts', () => {
  it('refuses when two lifts in a row reach the goal (B1)', () => {
    expect(holdRight(B1)).toEqual({ goal: true, frames: 152, deaths: 2 })
    expect(proveDoorSealed(parseLevel(B1), { kind: 'goal' }, {})).toBeNull()
  })

  it('refuses when Pip can open a door himself and pass below a flag (B2)', () => {
    expect(holdRight(B2)).toEqual({ goal: true, frames: 106, deaths: 1 })
    expect(proveDoorSealed(parseLevel(B2), { kind: 'goal' }, {})).toBeNull()
  })
})

/** Two doors side by side open as one gate, though only the first is near the switch (room 1). */
const PAIR = [
  '##############',
  '#########CF..#',
  ...Array(7).fill('############.#'),
  '#............#',
  '#............#',
  '#S.sDD.......#',
  '#########.####',
  '#########.####',
]

/** A latched door met from its right side is open (room 2). */
const LATCH = [
  '##############',
  '#..FC#########',
  ...Array(7).fill('#.############'),
  '#............#',
  '#............#',
  '#.....d..S.s.#',
  '####.#########',
  '####.#########',
]

describe('the door seal opens whatever could be open', () => {
  it('refuses when a touching door is near a switch (room 1) and when a latched door is met from the right (room 2)', () => {
    for (const [rows, move] of [[PAIR, { right: true }], [LATCH, { left: true }]] as const) {
      const sim = createSim(parseLevel(rows), undefined, {})
      for (let f = 0; f < 400 && !sim.goalReached; f++) stepSim(sim, { ...IDLE, ...move })
      expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
      expect(proveDoorSealed(parseLevel(rows), { kind: 'goal' }, {})).toBeNull()
    }
  })
})

describe('the door seal and enemies', () => {
  const room = (enemy: string): string[] => [
    `..........#.....`,
    '..........#.....',
    '..........#.....',
    '................',
    '................',
    `.s.S....${enemy}.D...F.`,
    '################',
  ]

  it('covers the enemies that cannot open a door, and gives no proof with a Mirror-Slime or an unknown one', () => {
    for (const enemy of 'gtbwrxkGn') expect(proveDoorSealed(parseLevel(room(enemy)), { kind: 'goal' }, {}), enemy).not.toBeNull()
    for (const enemy of 'Mz') expect(proveDoorSealed(parseLevel(room(enemy)), { kind: 'goal' }, {}), enemy).toBeNull()
  })
})


/** A door written in the top rows reaches above the map; Pip jumps over it through the open sky (fault 1). */
const DOOR_OVER_TOP = [
  '...............',
  '.....C....D..F.',
  '###############',
  ...Array(6).fill('#.............#'),
  '#sS...........#',
  '#####.#########',
  '#####.#########',
]

/** A midpoint flag under a shut door: a Super Pip standing there pokes his head into the door (fault 2). */
const GROW_INTO_DOOR = [
  '##############',
  '#........#####',
  '#............#',
  '#............#',
  '#........D.F.#',
  '#sS......C####',
  '###..#########',
  '###..#########',
]

/** A piston under a shut door: the rod carries Pip into the door without looking at it (fault 3). */
const PISTON_UNDER_DOOR = [
  '###########',
  '##........#',
  '##........#',
  '##..DD..F.#',
  '#.....#####',
  '#.....#####',
  '#sS.p.#####',
  '###########',
]

/** A switch one free tile from its door, at the end of a belt runway in wind (fault 6). */
const BELT_WIND_DOOR = [
  '#'.repeat(41),
  '#' + 'A'.repeat(31) + '#########',
  ...Array(2).fill('#' + 'A'.repeat(31) + '........#'),
  '#S' + 'A'.repeat(28) + 'sAD....F..#',
  '#' + '>'.repeat(39) + '#',
]

describe('the door seal gives no false proof', () => {
  it('refuses a door in the top rows that Pip jumps over (fault 1)', () => {
    const map = parseLevel(DOOR_OVER_TOP)
    expect(proveDoorSealed(map, { kind: 'goal' }, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    for (let f = 0; f < 400 && !sim.goalReached; f++) {
      const p = sim.player
      const jump = sim.deaths > 0 && p.x >= 90 && p.x < 160
      stepSim(sim, { ...IDLE, right: true, jump, jumpPressed: jump && p.grounded })
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })

  it('refuses a Super Pip growing into a shut door from under it (fault 2)', () => {
    const map = parseLevel(GROW_INTO_DOOR)
    expect(proveDoorSealed(map, { kind: 'goal' }, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    let w = 0
    for (let f = 0; f < 400 && !sim.goalReached; f++) {
      const p = sim.player
      let input: SimInput
      if (sim.deaths === 0) {
        input =
          sim.power === 'super'
            ? { ...IDLE, left: true }
            : { ...IDLE, right: true, jump: p.x > 28 && p.x < 80, jumpPressed: p.grounded && p.x > 34 && p.x < 46 }
      } else {
        w += 1
        input = w < 8 ? IDLE : { ...IDLE, right: w > 14, jump: w < 40, jumpPressed: w === 8 }
      }
      stepSim(sim, input)
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })

  it('refuses a piston lifting Pip into a shut door from under it (fault 3)', () => {
    const map = parseLevel(PISTON_UNDER_DOOR)
    expect(proveDoorSealed(map, { kind: 'goal' }, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    for (let f = 0; f < 400 && !sim.goalReached; f++) {
      const jump = f % 22 < 11
      stepSim(sim, { ...IDLE, right: true, jump, jumpPressed: jump && sim.player.grounded })
    }
    expect([sim.goalReached, sim.deaths]).toEqual([true, 1])
  })

  it('refuses a switch one free tile from its door, reached on a belt in wind (fault 6)', () => {
    const map = parseLevel(BELT_WIND_DOOR)
    expect(proveDoorSealed(map, { kind: 'goal' }, {})).toBeNull()
    const sim = createSim(map, undefined, {})
    const off = new Set([0, 15, 29])
    for (let f = 0; f < 400 && !sim.goalReached; f++) stepSim(sim, { ...IDLE, right: !off.has(f), sprint: true })
    expect([sim.goalReached, sim.deaths]).toEqual([true, 0])
  })
})

describe('the door seal gap limits count everything that carries Pip', () => {
  it('counts the belt, wind and fan sideways: one free tile (16 px) is inside the limit (fault 6)', () => {
    // One free tile is 16 px; the limit without a belt, wind or fan was PLAYER_W + SPRINT_MAX = 15.
    expect(PLAYER_W + SPRINT_MAX).toBeLessThan(TILE)
    expect(HORIZONTAL_GAP_LIMIT).toBeGreaterThan(TILE)
    expect(HORIZONTAL_GAP_LIMIT).toBeGreaterThanOrEqual(PLAYER_W + SPRINT_MAX + CONVEYOR_PIP_SPEED_PX_F + WIND_PIP_PX_F + FAN_PIP_PX_F)
  })

  it('counts a Super jump and the other lifts vertically (fault 6, arithmetic only)', () => {
    expect(VERTICAL_GAP_LIMIT).toBeGreaterThan(PLAYER_H + MAX_FALL)
    expect(VERTICAL_GAP_LIMIT).toBeGreaterThanOrEqual(SUPER_H + JUMP_V_SPRINT)
  })

  it('counts flowing water’s push and float, and an Echo carrying Pip 1 px/f sideways and up', () => {
    // Flowing water pushes Pip 0.5 px/f and floats him; an Echo displaced by any force carries a
    // standing Pip by that displacement — 1 px/f sideways (a current, a fan, a belt) and up (an updraft).
    const echoSideways = Math.max(WIND_ECHO_DRIFT_PX_F, CONVEYOR_ECHO_SPEED_PX_F, FAN_ECHO_DRIFT_PX_F, FLOW_ECHO_DRIFT_PX_F)
    const echoUp = Math.max(UPDRAFT_ECHO_RISE_PX_F, WATER_ECHO_FLOAT_PX_F, FLOW_ECHO_FLOAT_PX_F)
    expect(echoSideways).toBe(1)
    expect(echoUp).toBe(1)
    const tread = (WINDMILL_RADIUS * 2 * Math.PI) / WINDMILL_CYCLE_F
    const withoutFlowAndEcho = PLAYER_W + SPRINT_MAX + CORNER_CORRECTION_PX + tread + CONVEYOR_PIP_SPEED_PX_F + WIND_PIP_PX_F + FAN_PIP_PX_F
    expect(HORIZONTAL_GAP_LIMIT).toBeGreaterThanOrEqual(withoutFlowAndEcho + FLOW_PIP_PUSH_PX_F + echoSideways)
    expect(HORIZONTAL_GAP_LIMIT).toBeGreaterThan(withoutFlowAndEcho)
    const withoutEcho =
      SUPER_H + Math.max(JUMP_V_SPRINT, STOMP_BOUNCE) + UPDRAFT_PIP_PX_F + Math.max(WATER_PIP_FLOAT_PX_F, FLOW_PIP_FLOAT_PX_F) + PISTON_STEP_PX + tread
    expect(VERTICAL_GAP_LIMIT).toBeGreaterThanOrEqual(withoutEcho + echoUp)
    expect(VERTICAL_GAP_LIMIT).toBeGreaterThan(withoutEcho)
  })

  it('still proves a switch two tiles from its door sealed, the wider limit not reaching it', () => {
    const twoTiles = [
      '..........#.....',
      '..........#.....',
      '..........#.....',
      '................',
      '................',
      '.......sS.D...F.',
      '################',
    ]
    expect(HORIZONTAL_GAP_LIMIT).toBeLessThan(2 * TILE)
    expect(proveDoorSealed(parseLevel(twoTiles), { kind: 'goal' }, {})).not.toBeNull()
  })
})

describe('the door seal refuses the tiles and rules that move Pip and it does not model', () => {
  it('refuses an updraft or a reversing fan on the map (world 4)', () => {
    for (const tile of '^Ee') expect(proveDoorSealed(parseLevel(room(tile)), { kind: 'goal' }, {}), tile).toBeNull()
  })

  it('refuses the other movers and rules it does not model: rigging, water, moving wall, timed doors, rules', () => {
    for (const tile of 'R~jTUVWK') expect(proveDoorSealed(parseLevel(room(tile)), { kind: 'goal' }, {}), tile).toBeNull()
    for (const rules of [{ warp: true }, { cargo: [] }, { echoLimit: 2 }, { wells: [] }, { boss: {} }]) {
      expect(proveDoorSealed(parseLevel(room('#')), { kind: 'goal' }, rules as never), JSON.stringify(rules)).toBeNull()
    }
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

function playRun(rows: readonly string[], run: string): { goal: boolean; deaths: number } {
  const sim = createSim(parseLevel(rows), undefined, {})
  for (const input of replayRle(run)) {
    if (sim.goalReached) break
    stepSim(sim, input)
  }
  return { goal: sim.goalReached, deaths: sim.deaths }
}

/** A midpoint flag on the floor above a shut door, under a one-tile ceiling (finding 1). */
const GROW_DOWN = ['##############', '#.......C#####', '#........#####', '#............#', '#sS.....D...F#', '##############']

/** Two pistons three rows apart whose carry meets inside a wall with a door and a far switch (finding 4). */
function pistonStackDoor(): string[] {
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
  for (let r = rA - 2; r <= rA; r++) grid[r]![9] = '.'
  grid[rA]![9] = 'D'
  grid[rA]![2] = 's'
  return grid.slice(0, rA + 2).map((row) => row.join(''))
}

const PISTON_STACK_RUN =
  'R77 h6 hJ1 h1 hJ2 LR4 R19 LR5 LRh2 LRhJ2 LRh2 Lh2 LhJ1 Lh1 LhJ1 Lh2 LhJ2 Lh2 LhJ3 R25 .18 Rh1 RhJ1 Rh4 RhJ1 Rh2 RhJ1 Rh1 RhJ1 Rh1 RhJ1 Rh2 h2 hJ2 h2 hJ2 h3 hJ1 ' +
  'LR3 LhJ1 Lh1 LhJ1 L1 Lh3 LhJ3 Lh3 L1 LR3 R21 LR13 RhJ1 Rh2 RhJ1 Rh6 RhJ1 Rh2 RhJ4 Rh2 RhJ2 Rh7 RhJ1 Rh3 L1 LR7 L5 .1 L3 R2 .27 L6 R35'

describe('the door seal and the second review', () => {
  it('refuses a Super Pip growing down into a shut door from a one-tile ceiling (finding 1)', () => {
    const growDown = 'L33 RhJ1 Rh1 RhJ2 Rh1 RhJ1 Rh2 RhJ1 LRh1 LRhJ2 LRh1 R11 h1 hJ1 h2 hJ2 h2 hJ2 h1 R15 .20 Rh1 RhJ1 Rh4 RhJ1 Rh2 RhJ1 Rh1 RhJ1 Rh1 RhJ1 Rh2 L1 .38 R40'
    const variants: [string, string[]][] = [
      ['door', GROW_DOWN],
      ['latched door', GROW_DOWN.map((row) => row.replace('D', 'd'))],
      ['two doors', ['##############', '#.......C#####', '#.........####', '#............#', '#sS.....DD..F#', '##############']],
    ]
    for (const [name, rows] of variants) {
      expect(proveDoorSealed(parseLevel(rows), { kind: 'goal' }, {}), name).toBeNull()
      expect(playRun(rows, growDown), name).toEqual({ goal: true, deaths: 0 })
    }
  })

  it('refuses two pistons within 2 columns and 7 rows that carry Pip through a door wall (finding 4)', () => {
    const rows = pistonStackDoor()
    expect(proveDoorSealed(parseLevel(rows), { kind: 'goal' }, {})).toBeNull()
    expect(playRun(rows, PISTON_STACK_RUN)).toEqual({ goal: true, deaths: 0 })
  })
})
