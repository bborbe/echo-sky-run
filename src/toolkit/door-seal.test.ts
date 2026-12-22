import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { proveDoorSealed } from './door-seal.ts'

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
