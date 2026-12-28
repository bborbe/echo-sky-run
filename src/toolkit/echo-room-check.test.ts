import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim } from '../game/sim.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { cloneSim, footholdKey, stateKey } from './reachability.ts'
import { checkEchoRooms } from './echo-room-check.ts'
import type { ProfileRules } from './level.ts'

function room(echoes: number | null, won: EchoRoomRule['won'], lamp?: { readonly col: number; readonly row: number }): EchoRoomRule {
  return lamp === undefined
    ? { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
    : { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won, lamp }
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

  it('reports a room inconclusive when it spends its state budget, naming the room and the budget', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules = { echoRooms: [room(1, [{ col: 6, row: 0, cols: 3, rows: 5 }]), room(null, [])] }
    const report = checkEchoRooms({ rows, rules }, { roomStateBudget: 0 })
    expect(report.verdict).toBe('inconclusive')
    expect(report.rooms).toHaveLength(1)
    expect(report.rooms[0]!.verdict).toBe('inconclusive')
    expect(report.rooms[0]!.reason).toBe('no answer within the limit: room 0 used its state budget (0 states)')
    expect(report.rooms[0]!.spots).toEqual([])
  })

  it('reports a room inconclusive when it runs out of its wall-clock time limit, never as a pass, and names the time cap', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules = { echoRooms: [room(1, [{ col: 6, row: 0, cols: 3, rows: 5 }]), room(null, [])] }
    const report = checkEchoRooms({ rows, rules }, { roomTimeLimitMs: 0 })
    expect(report.verdict).toBe('inconclusive')
    expect(report.rooms).toHaveLength(1)
    expect(report.rooms[0]!.verdict).toBe('inconclusive')
    expect(report.rooms[0]!.reason).toMatch(/time cap/)
    expect(report.rooms[0]!.states).toBeGreaterThanOrEqual(0)
  })

  it('a failure already proved stays a fail even with a time limit set on the room', () => {
    // Both sides are won, so the sealed near pocket's won place is a fail found at once; the room's
    // time limit is generous, so the fail is proved before it runs out and the verdict stays fail.
    const report = checkEchoRooms(
      { rows: SEALED, rules: SEALED_RULES([{ col: 0, row: 0, cols: 3, rows: 5 }, ...FAR_WON]) },
      { caps: { maxStates: 2000 }, roomTimeLimitMs: 60_000 },
    )
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.verdict).toBe('fail')
  })

  it('asks no new spot after the room\'s time limit: the spots stay empty and the reason is the time cap', () => {
    const rows = ['##########', '#........#', '#........#', '#S...C..F#', '##########', '##########']
    const rules = { echoRooms: [room(1, [{ col: 6, row: 0, cols: 3, rows: 5 }]), room(null, [])] }
    const report = checkEchoRooms({ rows, rules }, { roomTimeLimitMs: 0 })
    expect(report.rooms[0]!.spots).toEqual([])
    expect(report.rooms[0]!.states).toBe(0)
    expect(report.rooms[0]!.reason).toMatch(/time cap/)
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

  it('does not count the floor inside a shut gate as a standing place', () => {
    // The door at col 4 stands on the floor row 5; with the gate shut Pip's body does not fit there.
    const rows = ['#######', '#...###', '#...###', '#...###', '#FS.D##', '#######']
    const report = checkEchoRooms(
      { rows, rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 4, rows: 5 }])] } },
      { caps: { maxStates: 1000, maxFrames: 100 } },
    )
    expect(report.rooms[0]!.spots.some((s) => s.col === 4 && s.row === 5)).toBe(false)
    expect(report.verdict).toBe('pass')
  })
})

describe('the per-room Echo check: places only an Echo can reach', () => {
  // A tower 7 tiles high (cols 4..8, top row 11) and a wall 7 tiles high (col 12) with a 7-tile-deep
  // pocket between them (cols 9..11, floor row 18): with the ghost Pip climbs the tower and drops into
  // the pocket, and neither the lamp on the right floor nor the goal nor a death is reachable there.
  const tower = ((): string[] => {
    const cols = 20
    const rows = 22
    const g = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '.'))
    for (let r = 18; r < rows; r++) for (let c = 0; c < cols; c++) g[r]![c] = '#'
    for (let r = 0; r < rows; r++) {
      g[r]![0] = '#'
      g[r]![cols - 1] = '#'
    }
    for (let r = 11; r <= 17; r++) for (let c = 4; c <= 8; c++) g[r]![c] = '#'
    for (let r = 11; r <= 17; r++) g[r]![12] = '#'
    g[17]![14] = 'S'
    g[17]![17] = 'F'
    return g.map((r) => r.join(''))
  })()

  it('asks about the pocket and fails: the places there are stuck', () => {
    const report = checkEchoRooms({
      rows: tower,
      rules: {
        echoRooms: [room(1, [{ col: 13, row: 0, cols: 6, rows: 18 }], { col: 15, row: 18 })],
      },
    })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.col >= 9 && s.col <= 11 && s.row === 18 && s.verdict === 'unreachable')).toBe(true)
  })
})

describe('the per-room Echo check: rooms with a ghost lamp', () => {
  it('passes a room where every place reaches the lamp or the exit and the won places reach the exit', () => {
    const rows = ['##############', '#............#', '#............#', '#............#', '#.S........CF#', '##############']
    const report = checkEchoRooms({
      rows,
      rules: { echoRooms: [room(1, [{ col: 7, row: 0, cols: 4, rows: 6 }], { col: 4, row: 5 }), room(null, [])] },
    })
    expect(report.verdict).toBe('pass')
    expect(report.rooms[0]!.verdict).toBe('pass')
  })

  // Room 0 with a closed chamber (cols 6..7, floor row 5) that nothing can enter, as 5-1's glass case
  // has; a solid chamber floor would read as stuck. The room is kept short — the chamber and its roof,
  // the lamp at col 3, the places round it — so the check stays well inside the test's five seconds;
  // the timed door K stands in room 1. One test per door layout: without K and with it.
  const chamberRows = (door: string): string[] => [
    '................',
    '................',
    '.....####.......',
    '.....#..#.......',
    '.....#..#.......',
    `S....####..C.${door}.F`,
    '################',
  ]
  const chamberRules: ProfileRules = {
    echoRooms: [room(1, [{ col: 9, row: 0, cols: 2, rows: 6 }], { col: 3, row: 6 }), room(null, [])],
  }

  it('does not ask about a chamber walled off on every side', () => {
    const report = checkEchoRooms({ rows: chamberRows('.'), rules: chamberRules }, { rooms: [0], roomStateBudget: 1_000_000 })
    const inside = report.rooms[0]!.spots.filter((spot) => (spot.col === 6 || spot.col === 7) && spot.row === 5)
    expect(inside).toEqual([])
    // The places round the chamber and on its roof are still asked.
    expect(report.rooms[0]!.spots.some((spot) => spot.col === 6 && spot.row === 2)).toBe(true)
    expect(report.rooms[0]!.verdict).toBe('pass')
  })

  it('does not ask about a chamber walled off on every side, also when a later room holds a timed door', () => {
    // The timed door K stands in room 1 only; room 0's chamber is asked about the same way.
    const report = checkEchoRooms({ rows: chamberRows('K'), rules: chamberRules }, { rooms: [0], roomStateBudget: 1_000_000 })
    const inside = report.rooms[0]!.spots.filter((spot) => (spot.col === 6 || spot.col === 7) && spot.row === 5)
    expect(inside).toEqual([])
    expect(report.rooms[0]!.spots.some((spot) => spot.col === 6 && spot.row === 2)).toBe(true)
    expect(report.rooms[0]!.verdict).toBe('pass')
  })

  // The retry caps, one case per test: the tight run leaves places undecided, the retry decides them,
  // and a retry that is too small stays undecided.
  const retryRows = ['................', '................', '................', '................', '................', 'S..........C...F', '################']
  const retryRules: ProfileRules = {
    echoRooms: [room(1, [{ col: 9, row: 0, cols: 2, rows: 6 }], { col: 3, row: 6 }), room(null, [])],
  }
  const retryTight = { caps: { maxStates: 4 }, rooms: [0], roomStateBudget: 1_000_000 }
  const retryUndecided = (): number =>
    checkEchoRooms({ rows: retryRows, rules: retryRules }, retryTight).rooms[0]!.spots.filter((spot) => !spot.won && spot.verdict === 'inconclusive').length

  it('asks a place it could not decide once more with the retry caps, and only then calls it decided', () => {
    expect(retryUndecided()).toBeGreaterThan(0)
    const twice = checkEchoRooms({ rows: retryRows, rules: retryRules }, { ...retryTight, retryCaps: { maxStates: 20_000 } }).rooms[0]!
    expect(twice.spots.filter((spot) => !spot.won && spot.verdict === 'inconclusive')).toEqual([])
    expect(twice.spots.some((spot) => spot.verdict === 'unreachable')).toBe(false)
  })

  it('a second try that is too small stays undecided, never a pass', () => {
    const undecided = retryUndecided()
    expect(undecided).toBeGreaterThan(0)
    const small = checkEchoRooms({ rows: retryRows, rules: retryRules }, { ...retryTight, retryCaps: { maxStates: 4 } }).rooms[0]!
    expect(small.spots.filter((spot) => !spot.won && spot.verdict === 'inconclusive')).toHaveLength(undecided)
  })

  it('gives the flag\'s landing place the second try too: an island whose only way out is a death', () => {
    // The island (cols 20..22) lies past a pit too wide to jump and in front of a wall up to the sky.
    const open = '.'.repeat(23) + '#' + '.'.repeat(6)
    const rows = [...Array.from({ length: 5 }, () => open), 'S' + '.'.repeat(22) + '#.C..F', '######..............####' + '#'.repeat(6)]
      .map((row) => row.padEnd(30, '.'))
    const rules: ProfileRules = {
      echoRooms: [room(1, [{ col: 24, row: 0, cols: 2, rows: 6 }], { col: 4, row: 6 }), room(null, [])],
    }
    const island = (retry: number) =>
      checkEchoRooms({ rows, rules }, { caps: { maxStates: 4 }, retryCaps: { maxStates: retry }, rooms: [0], roomStateBudget: 1_000_000 })
        .rooms[0]!.spots.filter((spot) => spot.col >= 20 && spot.col <= 22 && spot.row === 6)
    expect(island(20_000).length).toBeGreaterThan(0)
    expect(island(20_000).map((spot) => spot.verdict)).toEqual(island(20_000).map(() => 'reachable'))
  })

  it('fails when the lamp is behind a one-way drop: a place cannot get back to the lamp or the exit and cannot die', () => {
    // Upper floor cols 3..17 at row 2, the lamp and the exit on it; a drop at its left edge into a
    // sealed pocket (cols 1..2, floor row 10) that cannot climb the 7-tile wall and has no pit.
    const rows = [
      '###################',
      '#....S...........C#',
      '#..###############',
      '#..#..............#',
      '#..#..............#',
      '#..#..............#',
      '#..#..............#',
      '#..#..............#',
      '#..#..............#',
      '#.F#..............#',
      '###################',
    ]
    const report = checkEchoRooms({
      rows,
      rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 17, rows: 2 }], { col: 8, row: 2 }), room(null, [])] },
    }, { caps: { maxStates: 3000, maxFrames: 400 } })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.col <= 2 && s.row === 10 && s.verdict === 'unreachable')).toBe(true)
  })

  it('fails when the lamp is behind a shut gate: the near side cannot reach the lamp, the exit or a death', () => {
    const rows = [
      '############',
      '#....#.....#',
      '#..........#',
      '#..........#',
      '#.S..D..sCF#',
      '############',
    ]
    const report = checkEchoRooms({
      rows,
      rules: { echoRooms: [room(1, [{ col: 6, row: 0, cols: 5, rows: 5 }], { col: 7, row: 5 }), room(null, [])] },
    }, { caps: { maxStates: 3000, maxFrames: 400 } })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.col <= 4 && s.row === 5 && s.verdict === 'unreachable')).toBe(true)
  })

  it('fails when a place marked won cannot reach the exit without a ghost (it can only reach the lamp)', () => {
    // A sealed wall splits the room: the lamp is on the left floor, the exit on the right; the left
    // floor is declared won though it cannot reach the exit without a ghost.
    const rows = [
      '############',
      '#....#.....#',
      '#....#.....#',
      '#....#.....#',
      '#....#.....#',
      '#.S..#..C.F#',
      '############',
    ]
    const report = checkEchoRooms({
      rows,
      rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 5, rows: 6 }], { col: 2, row: 6 }), room(null, [])] },
    }, { caps: { maxStates: 3000, maxFrames: 400 } })
    expect(report.verdict).toBe('fail')
    expect(report.rooms[0]!.spots.some((s) => s.won && s.verdict === 'unreachable')).toBe(true)
  })

  it('does not pass when a death sends Pip back to a flag that cannot leave either', () => {
    // Left floor (room 0): spawn, lamp 0 and the goal. Right floor (room 1): the flag, a 7-tile wall
    // between them and a pit; the flag's landing place cannot reach any lamp or the goal.
    const rows = [
      '######################',
      '#..........#.........#',
      '#.......F..#.........#',
      '#..........#.........#',
      '#.S........#.....C...#',
      '###############..#####',
      '############.........#',
      '############.........#',
      '############.........#',
      '############.........#',
      '############.........#',
      '###############...####',
    ]
    const report = checkEchoRooms(
      {
        rows,
        rules: { echoRooms: [room(1, [], { col: 3, row: 5 }), room(1, [], { col: 9, row: 5 })] },
      },
      { caps: { maxStates: 3000, maxFrames: 400 } },
    )
    expect(report.rooms[0]!.verdict).toBe('pass')
    expect(report.rooms[1]!.verdict).not.toBe('pass')
    expect(report.verdict).not.toBe('pass')
    // The flag's landing place cannot reach a lamp or the goal: the death is not counted as a way out.
    expect(report.rooms[1]!.spots.some((s) => s.verdict === 'reachable')).toBe(false)
    expect(report.rooms[1]!.spots.every((s) => s.reason === null || !s.reason.includes('could not be shown'))).toBe(true)
  })

  it('passes when a sealed pocket has a pit: he dies, starts again at the flag and the flag can reach the lamp', () => {
    // Upper floor cols 4..17 at row 2, with the lamp, the spawn and the flag; a drop at its left edge
    // into a pocket (cols 2..3, floor row 10) whose col 1 is an open shaft to the bottom of the map.
    const rows = [
      '###################',
      '#....S..........CF#',
      '#...##############',
      '#...#.............',
      '#...#.............',
      '#...#.............',
      '#...#.............',
      '#...#.............',
      '#...#.............',
      '#...#.............',
      '#.#################',
    ]
    const report = checkEchoRooms({
      rows,
      rules: { echoRooms: [room(1, [{ col: 0, row: 0, cols: 17, rows: 2 }], { col: 8, row: 2 }), room(null, [])] },
    }, { caps: { maxStates: 3000, maxFrames: 400 } })
    expect(report.verdict).toBe('pass')
    expect(report.rooms[0]!.spots.some((s) => s.col <= 3 && s.row === 10 && s.verdict === 'reachable')).toBe(true)
  })
})
