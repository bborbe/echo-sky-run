import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim } from '../game/sim.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { cloneSim, footholdKey, stateKey } from './reachability.ts'
import { checkEchoRooms } from './echo-room-check.ts'
import type { ProfileRules } from './level.ts'

function room(echoes: number | null, won: EchoRoomRule['won']): EchoRoomRule {
  return { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
}

describe('the reachability state keys the per-room Echo count', () => {
  it('takes two different states for two different counts or rooms, and one for the same', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules: ProfileRules = {
      echoRooms: [room(2, []), room(1, [])],
    }
    const map = parseLevel(rows)
    const a = createSim(map, undefined, rules)
    expect(stateKey(a)).toContain('0:2:0')
    const less = cloneSim(a)
    less.echoesLeft = 1
    expect(stateKey(less)).not.toBe(stateKey(a))
    expect(stateKey(less)).toContain('0:1:0')
    const nextRoom = cloneSim(a)
    nextRoom.echoRoom = 1
    nextRoom.echoesLeft = 1
    expect(stateKey(nextRoom)).not.toBe(stateKey(a))
    expect(stateKey(nextRoom)).toContain('1:1:0')
    const same = cloneSim(a)
    expect(stateKey(same)).toBe(stateKey(a))
  })

  it('keys the foothold finder on the room too', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules: ProfileRules = { echoRooms: [room(1, []), room(1, [])] }
    const a = createSim(parseLevel(rows), undefined, rules)
    a.echoesLeft = 1
    const b = cloneSim(a)
    b.echoRoom = 1
    expect(footholdKey(b)).not.toBe(footholdKey(a))
    expect(footholdKey(cloneSim(a))).toBe(footholdKey(a))
  })
})

describe('the per-room Echo check', () => {
  // A sealed near pocket (col 1) and a far side reached through the checkpoint column; the wall in
  // col 2 is full height, so no jump crosses it.
  const SEALED = [
    '#########',
    '#.#.....#',
    '#.#.....#',
    '#S#..C.F#',
    '#########',
    '#########',
  ]
  const SEALED_RULES = (won: EchoRoomRule['won']): ProfileRules => ({
    echoRooms: [room(1, won), room(null, [])],
  })
  const FAR_WON = [{ col: 3, row: 0, cols: 5, rows: 5 }]

  it('passes when every won place reaches the exit and no other standing place does', () => {
    const report = checkEchoRooms({ rows: SEALED, rules: SEALED_RULES(FAR_WON) }, { caps: { maxStates: 2000 } })
    expect(report.verdict).toBe('pass')
    expect(report.rooms).toHaveLength(1)
    expect(report.rooms[0]!.verdict).toBe('pass')
    expect(report.rooms[0]!.spots.some((s) => s.won && s.verdict === 'reachable')).toBe(true)
    expect(report.rooms[0]!.spots.some((s) => !s.won && s.verdict === 'unreachable')).toBe(true)
    // Every place, won or not, is asked with a supply of 0, as in the game.
    expect(report.rooms[0]!.spots.every((s) => s.supply === 0)).toBe(true)
  })

  it('fails when a won place cannot reach the exit without an Echo', () => {
    // Both sides are won, so the only failure is the sealed near pocket's won place.
    const report = checkEchoRooms(
      { rows: SEALED, rules: SEALED_RULES([{ col: 0, row: 0, cols: 3, rows: 5 }, ...FAR_WON]) },
      { caps: { maxStates: 2000 } },
    )
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.won && s.verdict === 'unreachable')).toBe(true)
  })

  it('fails when a place outside every won place can still reach the exit with no Echo left', () => {
    const open = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const report = checkEchoRooms({
      rows: open,
      rules: { echoRooms: [room(1, [{ col: 6, row: 0, cols: 3, rows: 5 }]), room(null, [])] },
    })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => !s.won && s.verdict === 'reachable')).toBe(true)
  })

  it('reports "no answer within the limit" for a solver cap, never as a pass', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules = { echoRooms: [room(1, [{ col: 6, row: 0, cols: 3, rows: 5 }]), room(null, [])] }
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 5 } })
    expect(report.verdict).toBe('inconclusive')
    expect(report.reason).toMatch(/^no answer within the limit:/)
  })

  it('answers inconclusive for a Spark-Eel or a current, never pass', () => {
    for (const ch of ['}', '{', 'Z']) {
      const rows = ['............', `#S.${ch}...C.F.#`, '############']
      const report = checkEchoRooms(
        { rows, rules: { echoRooms: [room(1, []), room(null, [])] } },
        { caps: { maxStates: 100 } },
      )
      expect(report.verdict, ch).toBe('inconclusive')
      expect(report.reason, ch).toMatch(/not a tile/)
    }
  })

  it('reports inconclusive when no room was checked', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules = { echoRooms: [room(1, []), room(null, [])] }
    expect(checkEchoRooms({ rows, rules }, { caps: { maxStates: 100 }, rooms: [99] }).verdict).toBe('inconclusive')
    const allNull = { echoRooms: [room(null, []), room(null, [])] }
    expect(checkEchoRooms({ rows, rules: allNull }).verdict).toBe('inconclusive')
  })

  it('judges the room on its own: a door in another room does not stop this one', () => {
    // Room 0 ends at the checkpoint in col 5; the door at col 7 is in room 1.
    const rows = ['##########', '#........#', '#........#', '#S...C.DF#', '##########']
    const report = checkEchoRooms(
      { rows, rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 5, rows: 5 }]), room(null, [])] } },
      { caps: { maxStates: 1000, maxFrames: 100 } },
    )
    expect(report.rooms[0]!.verdict).toBe('pass')
  })

  it('asks the top of a shut door as a standing place, with room above it', () => {
    const rows = ['########', '#..#....#', '#..#....#', '#..#....#', '#SF#D...#', '########']
    const report = checkEchoRooms(
      { rows, rules: { echoRooms: [room(1, [{ col: 0, row: 4, cols: 3, rows: 1 }])] } },
      { caps: { maxStates: 1000, maxFrames: 100 } },
    )
    expect(report.rooms[0]!.verdict).toBe('pass')
    expect(report.rooms[0]!.spots.some((s) => s.col === 4 && s.row === 2 && !s.won)).toBe(true)
  })

  it('stays inconclusive for a timed door, naming it', () => {
    const rows = ['#########', '#S..T..F#', '#########']
    const report = checkEchoRooms({ rows, rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 2, rows: 3 }])] } })
    expect(report.verdict).toBe('inconclusive')
    expect(report.reason).toMatch(/timed door at col 4, row 1 can be open without an Echo/)
  })

  it('answers inconclusive when the room holds places to stand on that are not tiles', () => {
    const g = ['....................', '....................', '....................', '....................', '....................', '.S............C...F.', '###..........#######', '###..........#######', '....................']
    const cargo = [{ look: 'pallet' as const, col: 3, row: 6, cols: 10, rows: 1, path: { axis: 'x' as const, tiles: 0, speed: 1, holdF: 100000 } }]
    const report = checkEchoRooms({
      rows: g,
      rules: { cargo, echoRooms: [room(1, [{ col: 0, row: 0, cols: 3, rows: 9 }]), room(null, [])] } as ProfileRules,
    })
    expect(report.verdict).toBe('inconclusive')
    expect(report.reason).toMatch(/not a tile/)
  })
})

describe('the check never calls a reachable place unreachable (review 2 reproductions)', () => {
  type Cell = [string, number, number, number, number]
  const build = (cols: number, rows: number, cells: Cell[]): string[] => {
    const g = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '.'))
    for (const [ch, c0, c1, r0, r1] of cells) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r]![c] = ch
    return g.map((r) => r.join(''))
  }
  const rl = (won: [number, number, number, number][]): ProfileRules => ({
    echoRooms: [room(1, won.map(([col, row, cols, rows]) => ({ col, row, cols, rows }))), room(null, [])],
  })
  const cases: [string, string[], ProfileRules][] = [
    [
      'rope net up a wall',
      build(20, 13, [['#', 0, 19, 11, 12], ['#', 6, 6, 3, 10], ['R', 5, 5, 2, 10], ['S', 1, 1, 10, 10], ['C', 12, 12, 10, 10], ['F', 17, 17, 10, 10]]),
      rl([[6, 0, 6, 13]]),
    ],
    [
      'door D with its switch in the tile before it',
      build(20, 13, [['#', 0, 19, 11, 12], ['#', 8, 8, 0, 7], ['D', 8, 8, 10, 10], ['s', 7, 7, 10, 10], ['S', 1, 1, 10, 10], ['C', 14, 14, 10, 10], ['F', 17, 17, 10, 10]]),
      rl([[9, 0, 5, 13]]),
    ],
    [
      'latched door d with its switch before it',
      build(20, 13, [['#', 0, 19, 11, 12], ['#', 8, 8, 0, 7], ['d', 8, 8, 10, 10], ['s', 7, 7, 10, 10], ['S', 1, 1, 10, 10], ['C', 14, 14, 10, 10], ['F', 17, 17, 10, 10]]),
      rl([[9, 0, 5, 13]]),
    ],
    [
      'step off a ledge and drift under a hanging block',
      build(22, 15, [['#', 0, 5, 5, 14], ['#', 8, 8, 0, 6], ['#', 9, 21, 11, 14], ['S', 1, 1, 4, 4], ['C', 14, 14, 10, 10], ['F', 18, 18, 10, 10]]),
      rl([[9, 0, 5, 15]]),
    ],
    [
      'low roof over the ledge, floor 4 tiles higher beyond a gap',
      build(22, 15, [['#', 0, 5, 10, 14], ['#', 0, 5, 0, 7], ['#', 8, 21, 6, 14], ['S', 1, 1, 9, 9], ['C', 14, 14, 5, 5], ['F', 18, 18, 5, 5]]),
      rl([[8, 0, 6, 15]]),
    ],
    [
      'wind over a flat 14-tile gap',
      build(54, 13, [['#', 0, 19, 11, 12], ['#', 34, 53, 11, 12], ['A', 10, 34, 0, 10], ['S', 1, 1, 10, 10], ['C', 42, 42, 10, 10], ['F', 49, 49, 10, 10]]),
      rl([[34, 0, 8, 13]]),
    ],
    [
      'a ? block as a step up a wall (blocks kept solid)',
      build(22, 13, [['#', 0, 21, 11, 12], ['#', 9, 9, 3, 10], ['?', 5, 6, 7, 7], ['S', 1, 1, 10, 10], ['C', 15, 15, 10, 10], ['F', 19, 19, 10, 10]]),
      { echoRooms: [room(1, [{ col: 9, row: 0, cols: 6, rows: 13 }]), room(null, [])] },
    ],
  ]
  for (const [name, rows, rules] of cases) {
    it(`${name}: never says pass`, () => {
      const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 40 } })
      expect(report.verdict, JSON.stringify(report.rooms.map((r) => [r.verdict, r.reason]))).not.toBe('pass')
    })
  }

  it('starts every search with supply 0 and the rewind off', () => {
    const rows = build(20, 13, [['#', 0, 19, 11, 12], ['#', 6, 6, 4, 10], ['S', 1, 1, 10, 10], ['C', 12, 12, 10, 10], ['F', 17, 17, 10, 10]])
    const rules = rl([[6, 0, 6, 13]])
    const seen: number[] = []
    checkEchoRooms({ rows, rules }, { caps: { maxStates: 200 }, onStart: (sim) => seen.push(sim.echoesLeft) })
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((left) => left === 0)).toBe(true)
  })
})
