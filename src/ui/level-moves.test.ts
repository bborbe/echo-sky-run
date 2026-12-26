import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { LEVEL_MOVES, moveRows, movesOfLevel, type LevelMove } from './level-moves.ts'

/** The moves a card row names: `Controls` is the key that reopens the card, not a move. */
function namedMoves(action: string): readonly LevelMove[] {
  switch (action) {
    case 'Move':
      return ['move']
    case 'Jump':
      return ['jump']
    case 'Climb rigging':
      return ['climb']
    case 'Run':
      return ['run']
    case 'Run / carry':
      return ['run', 'carry']
    case 'Echo':
      return ['echo']
    case 'Controls':
      return []
    default:
      throw new Error(`unknown controls-card row "${action}": teach namedMoves what move it names`)
  }
}

describe('the moves a level has', () => {
  it('every level and boss, 1-S included, has the common moves and only the ones its tiles give it', () => {
    expect(LEVEL_CATALOGUE.length).toBeGreaterThan(0)
    for (const level of LEVEL_CATALOGUE) {
      const moves = movesOfLevel(level.rows)
      expect(moves, level.id).toContain('move')
      expect(moves, level.id).toContain('jump')
      expect(moves, level.id).toContain('run')
      expect(moves, level.id).toContain('echo')
      const hasNet = level.rows.some((row) => row.includes('R') || row.includes('Y'))
      const hasTurtle = level.rows.some((row) => row.includes('t'))
      expect(moves.includes('climb'), `${level.id} climb`).toBe(hasNet)
      expect(moves.includes('carry'), `${level.id} carry`).toBe(hasTurtle)
    }
  })

  it('the help text names only moves the level has, on every level and boss', () => {
    for (const level of LEVEL_CATALOGUE) {
      const moves = movesOfLevel(level.rows)
      for (const row of moveRows(moves)) {
        for (const move of namedMoves(row.action)) expect(moves, `${level.id}: ${row.action}`).toContain(move)
      }
    }
  })

  it('never names the Spin jump, a move the game does not have, on any level', () => {
    for (const level of LEVEL_CATALOGUE) {
      const rows = moveRows(movesOfLevel(level.rows))
      expect(rows.some((r) => r.action === 'Spin jump'), level.id).toBe(false)
    }
  })

  it('a level with no net and no shell gets no Climb rigging row and a plain Run row', () => {
    const rows = moveRows(movesOfLevel(['..........', '....S.....', '##########']))
    expect(rows.map((r) => r.action)).toEqual(['Move', 'Jump', 'Run', 'Echo', 'Controls'])
  })

  it('a net gives Climb rigging, a Steam-Turtle turns Run into Run / carry, and both together keep the order', () => {
    expect(moveRows(movesOfLevel(['...R...', '....S..'])).map((r) => r.action)).toEqual([
      'Move',
      'Jump',
      'Climb rigging',
      'Run',
      'Echo',
      'Controls',
    ])
    expect(moveRows(movesOfLevel(['...t...', '....S..'])).map((r) => r.action)).toEqual([
      'Move',
      'Jump',
      'Run / carry',
      'Echo',
      'Controls',
    ])
    expect(moveRows(movesOfLevel(['..Rt...', '....S..'])).map((r) => r.action)).toEqual([
      'Move',
      'Jump',
      'Climb rigging',
      'Run / carry',
      'Echo',
      'Controls',
    ])
  })

  it('a Hook-Gull on a net (Y) is a net too, and the full card keeps every move in the shipped order', () => {
    expect(movesOfLevel(['..Y..', '..S..'])).toContain('climb')
    expect(LEVEL_MOVES).toEqual(['move', 'jump', 'climb', 'run', 'carry', 'echo'])
  })
})
