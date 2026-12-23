import { describe, expect, it } from 'vitest'
import { CONVEYOR_PIP_SPEED_PX_F, FAN_PIP_PX_F, WIND_PIP_PX_F } from '../game/forces.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { JUMP_V_SPRINT, MAX_FALL, PLAYER_H, PLAYER_W, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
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
