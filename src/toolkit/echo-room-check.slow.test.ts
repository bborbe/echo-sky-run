import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { checkEchoRooms } from './echo-room-check.ts'
import type { ProfileRules } from './level.ts'

function room(
  echoes: number | null,
  won: EchoRoomRule['won'],
  lamp?: { readonly col: number; readonly row: number },
): EchoRoomRule {
  return lamp === undefined
    ? { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
    : { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won, lamp }
}

describe('the per-room Echo check, slow cases', () => {
  it('an at-height flag is only the claim: the lower floor under it does not claim it', () => {
    // The `f` flag stands on a deck 8 rows up; the whole lower floor is declared won, but the exit
    // is the claim itself, which the lower floor cannot reach.
    const rows = [
      '....................',
      '....................',
      '....................',
      '........f...........',
      '......####..........',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.S................F.',
      '####################',
    ]
    const rules: ProfileRules = {
      echoRooms: [room(1, [{ col: 0, row: 0, cols: 20, rows: 13 }]), room(null, [])],
    }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 4000 } })
    expect(report.verdict).toBe('fail')
  })

  it('asks about the exit column and what lies right of an at-height flag', () => {
    // The flag `f` is on the deck, reached by stairs to its right. The won box covers only the floor
    // left of the flag's column; the stairs and the floor right of it are other places that can claim.
    const grid = Array.from({ length: 13 }, () => Array.from({ length: 20 }, () => '.'))
    for (let c = 0; c < 20; c++) grid[12][c] = '#'
    for (let r = 0; r < 13; r++) {
      grid[r][0] = '#'
      grid[r][19] = '#'
    }
    for (let c = 6; c <= 14; c++) grid[4][c] = '#'
    for (let step = 0; step <= 6; step++) {
      const col = 16 - step
      const top = 11 - step
      for (let r = top; r <= 12; r++) grid[r][col] = '#'
    }
    grid[3][8] = 'f'
    grid[11][1] = 'S'
    grid[11][18] = 'F'
    const rows = grid.map((r) => r.join(''))
    const rules: ProfileRules = {
      echoRooms: [room(1, [{ col: 0, row: 0, cols: 8, rows: 13 }]), room(null, [])],
    }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 4000 } })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.col >= 8 && !s.won && s.verdict === 'reachable')).toBe(true)
  })

  it('asks about places left of the room start', () => {
    const rows = [
      '..............................',
      '..............................',
      '..............................',
      '..............................',
      '..............................',
      '.S........C...........C...F...',
      '##############################',
    ]
    const rules: ProfileRules = {
      echoRooms: [room(null, []), room(1, [{ col: 10, row: 0, cols: 12, rows: 7 }]), room(null, [])],
    }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 4000 } })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.col < 10 && !s.won && s.verdict === 'reachable')).toBe(true)
  })

  it('ends a branch at the room restart: a trap beside the way out is a right declaration', () => {
    const rows = Array.from({ length: 14 }, () => '.'.repeat(24))
    rows[3] = '.S................C...F.'
    for (let r = 4; r < 14; r++) rows[r] = '######' + (r === 13 ? '####' : '....') + '##############'
    const rules: ProfileRules = {
      echoRooms: [room(1, [{ col: 0, row: 0, cols: 6, rows: 5 }, { col: 10, row: 0, cols: 8, rows: 5 }]), room(null, [])],
    }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 20000 } })
    expect(report.verdict).toBe('pass')
  })

  it('a sealed pocket proves unreachable from its own place, not from the spawn', () => {
    const rows = [
      '############',
      '#...#......#',
      '#...#......#',
      '#...#.SC.F.#',
      '############',
      '############',
    ]
    const rules: ProfileRules = {
      echoRooms: [room(1, [{ col: 5, row: 0, cols: 6, rows: 6 }]), room(null, [])],
    }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 1000, maxFrames: 100 } })
    expect(report.verdict).toBe('pass')
    expect(report.rooms[0]!.spots.some((s) => s.col === 1 && !s.won && s.verdict === 'unreachable')).toBe(true)
  })

  it('does not pass when only grown Pip cannot leave a won place', () => {
    // The room's only way out is a one-tile-high tunnel: small Pip leaves, grown Pip never does.
    const rows = [
      '####################',
      '#......############.',
      '#......############.',
      '#......############.',
      '#S.........C......F.',
      '####################',
    ]
    const report = checkEchoRooms(
      { rows, rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 11, rows: 6 }]), room(null, [])] } },
      { caps: { maxStates: 4000 } },
    )
    // Small Pip's won places reach the exit; grown Pip's cannot be shown to, so the room does not pass.
    expect(report.verdict).not.toBe('pass')
    expect(report.rooms[0]!.verdict).toBe('inconclusive')
    expect(report.rooms[0]!.spots.some((s) => s.height === 14 && s.won && s.verdict === 'reachable')).toBe(true)
    expect(report.rooms[0]!.spots.some((s) => s.height === 26 && s.won && s.verdict === 'inconclusive')).toBe(true)
  })

  it('reports a frame-cut search as inconclusive, never as a pass', () => {
    const rows = ['##########', '#S...C..F#', '##########']
    const rules = { echoRooms: [room(1, [{ col: 4, row: 0, cols: 1, rows: 3 }]), room(null, [])] }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 100000, maxFrames: 7 } })
    expect(report.verdict).toBe('inconclusive')
    expect(report.reason).toMatch(/no answer within the limit/)
  }, 60000)

  it('runs the check over every level and test room that declares echoRooms', () => {
    const declaring = [
      ...LEVEL_CATALOGUE.filter((level) => level.echoRooms !== undefined).map((level) => ({ id: level.id, rows: level.rows })),
      ...TEST_ROOMS.filter((room) => room.echoRooms !== undefined).map((room) => ({ id: room.id, rows: room.rows })),
    ]
    expect(declaring.map((entry) => entry.id)).toContain('test-echo-rooms')
    for (const entry of declaring) {
      const report = checkEchoRooms({ rows: entry.rows, rules: simRulesFor(entry.id) as ProfileRules })
      if (entry.id === 'test-5-2') {
        // The check plays the map without its moving cargo (and without its enemies), so the rooms whose
        // standing places are the containers and the lift cannot be asked about: the first two rooms
        // pass and the rest are inconclusive for the cargo, never a silent pass. The room's own slow
        // test proves the crossing and the lift with the cargo moving.
        expect(report.verdict, report.reason ?? '').toBe('inconclusive')
        expect(report.reason).toBe('the room holds cargo at col 93, a place to stand on that is not a tile')
        expect(report.rooms.slice(0, 2).map((r) => r.verdict)).toEqual(['pass', 'pass'])
        for (const room of report.rooms.slice(2)) {
          expect(room.verdict, `test-5-2 room ${room.room}: ${room.reason ?? ''}`).toBe('inconclusive')
          expect(room.reason).toBe('the room holds cargo at col 93, a place to stand on that is not a tile')
        }
        continue
      }
      expect(report.verdict, `${entry.id}: ${report.reason ?? ''}`).toBe('pass')
    }
  }, 1_800_000)
})

describe('the per-room Echo check: a place behind the flag that can only get out through an earlier lamp', () => {
  // A ledge 6 tiles up at cols 8..14 with the flag C at its right end; the floor left of the ledge is
  // room 0, the right floor (with the goal) is room 1. Pip claims C, walks left off the ledge and drops
  // to the floor under room 1's rules: the way out is the lamp on room 0's floor.
  const flagDrop = ((): string[] => {
    const g = Array.from({ length: 14 }, () => Array.from({ length: 22 }, () => '.'))
    for (let c = 0; c < 22; c++) {
      g[0]![c] = '#'
      g[12]![c] = '#'
      g[13]![c] = '#'
    }
    for (let r = 0; r < 14; r++) {
      g[r]![0] = '#'
      g[r]![21] = '#'
    }
    for (let r = 6; r <= 11; r++) for (let c = 8; c <= 14; c++) g[r]![c] = '#'
    g[11]![2] = 'S'
    g[5]![13] = 'C'
    g[11]![19] = 'F'
    return g.map((r) => r.join(''))
  })()

  it('fails when no lamp of rooms 0..1 is within reach: the place is stuck', () => {
    const report = checkEchoRooms({
      rows: flagDrop,
      rules: {
        echoRooms: [
          room(1, []),
          room(1, [{ col: 15, row: 0, cols: 5, rows: 12 }], { col: 16, row: 12 }),
        ],
      },
    })
    expect(report.verdict).not.toBe('pass')
    expect(report.rooms[1]!.verdict).not.toBe('pass')
    expect(report.rooms[1]!.spots.some((s) => s.col <= 7 && s.row === 12 && s.verdict !== 'reachable')).toBe(true)
  })

  it('passes the same place when room 0’s lamp is within reach: the one ghost comes from an earlier lamp', () => {
    const report = checkEchoRooms({
      rows: flagDrop,
      rules: {
        echoRooms: [
          room(1, [], { col: 3, row: 12 }),
          room(1, [{ col: 15, row: 0, cols: 5, rows: 12 }], { col: 16, row: 12 }),
        ],
      },
    })
    expect(report.verdict, report.reason ?? '').toBe('pass')
    expect(report.rooms[1]!.spots.some((s) => s.col <= 7 && s.row === 12 && s.verdict === 'reachable')).toBe(true)
  })
})
