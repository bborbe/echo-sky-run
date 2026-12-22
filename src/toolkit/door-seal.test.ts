import { describe, expect, it } from 'vitest'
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
