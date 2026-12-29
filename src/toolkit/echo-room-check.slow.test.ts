import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { TEST_ROOMS } from '../levels/test-rooms.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { checkEchoRooms, type EchoRoomCheckOptions, ECHO_ROOM_CHECK_ROOM_STATE_BUDGET } from './echo-room-check.ts'
import type { ProfileRules } from './level.ts'

interface PinnedRoom {
  readonly verdict: 'pass' | 'fail' | 'inconclusive'
  readonly reason: string | null
}

interface PinnedEntry extends PinnedRoom {
  /** The asked rooms' numbers, when a room without an Echo limit in between is not asked. */
  readonly ids?: readonly number[]
  readonly rooms: readonly PinnedRoom[]
}

function room(
  echoes: number | null,
  won: EchoRoomRule['won'],
  lamp?: { readonly col: number; readonly row: number },
): EchoRoomRule {
  return lamp === undefined
    ? { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won }
    : { echoes, picture: 'stands', sign: { col: 1, row: 1 }, won, lamp }
}

// The small maps of these cases are asked to the end: the default budget bounds whole levels and would
// stop here before the failing place is reached.
const SMALL_MAP_BUDGET = 1_000_000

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
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 4000 }, roomStateBudget: SMALL_MAP_BUDGET })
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
    const report = checkEchoRooms({ rows, rules }, { caps: { maxStates: 4000 }, roomStateBudget: SMALL_MAP_BUDGET })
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

  // The expected result of the check for every level and test room that declares echoRooms, pinned per
  // level and per room: a room that changes its verdict or reason makes this test red and somebody
  // looks. What stands in as proof: the scripted clears prove each room can be cleared; they do NOT
  // prove the ghost is needed. For that, name the ghost search — test-5-3-search (5-3), test-5-4-search
  // (5-4) — and for 5-1's seven rooms it is not proven yet (one run of that search later, when the
  // laptop is free). Timed doors and cargo stay inconclusive with their reason; the solver is not
  // extended for them.
  const PASS: PinnedRoom = { verdict: 'pass', reason: null }
  const BUDGET = ECHO_ROOM_CHECK_ROOM_STATE_BUDGET
  const budget = (room: number): PinnedRoom => ({
    verdict: 'inconclusive',
    reason: `no answer within the limit: room ${room} used its state budget (${BUDGET} states)`,
  })
  const timedDoor = (col: number, row: number): PinnedRoom => ({
    verdict: 'inconclusive',
    reason: `the timed door at col ${col}, row ${row} can be open without an Echo`,
  })
  const CARGO: PinnedRoom = {
    verdict: 'inconclusive',
    reason: 'the room holds cargo at col 93, a place to stand on that is not a tile',
  }
  const WINDMILL: PinnedRoom = {
    verdict: 'inconclusive',
    reason: 'the room holds a piston or windmill at col 15, row 36, a place to stand on that is not a tile',
  }
  const EEL: PinnedRoom = {
    verdict: 'inconclusive',
    reason: 'the room holds water or a Spark-Eel at col 151, row 24, whose surface is not a tile',
  }
  // Rooms whose every place is decided only by a long run: ECHO_GATE_FULL=1 asks them in full, the
  // regular run stops them at the ordinary budget and says so. Full run of 2026-12-25, with other work
  // on the laptop: test-5-1 room 1 passes (136 places, 348 s), room 2 (192, 1363 s), room 3 (236,
  // 3181 s); test-5-2 room 1 (168, 468 s). Run it again after a change to one of these maps:
  // ECHO_GATE_FULL=1 npx vitest run --project slow src/toolkit/echo-room-check.slow.test.ts
  const FULL = process.env.ECHO_GATE_FULL === '1'
  const heavy = (room: number): PinnedRoom => (FULL ? PASS : budget(room))
  const HEAVY: Readonly<Record<string, readonly number[]>> = { 'test-5-1': [1, 2, 3], 'test-5-2': [1], 'test-b-1': [1, 2, 3, 4, 5, 6] }
  const fullOptions = (id: string): EchoRoomCheckOptions =>
    FULL && HEAVY[id] !== undefined
      ? {
          retryCaps: { maxStates: 60_000, maxFrames: 900 },
          roomStateBudgets: Object.fromEntries(HEAVY[id].map((room) => [room, 4_000_000])),
        }
      : {}
  // 5-B "THE CLOCKMAKER". Room 0 is the entrance: no Echo and none needed, so the two columns between its
  // won place and room 1's flag reach the exit without one. The check calls that a fail for a room with a
  // limit; here it is the plain way in, nothing is skipped. Rooms 1-4 spend their budget, so this check
  // leaves them open. What stands in: the scripted clear of the plain fight in test-5-B.test.ts; no win
  // without a ghost in the searches and random runs of the test-clockmaker-*.slow.test.ts files, room by room; and no
  // stuck spot after random play in the finished fight in level5-B.stuck.slow.test.ts.
  const CLOCKMAKER: PinnedEntry = {
    verdict: 'fail',
    reason: budget(1).reason,
    rooms: [{ verdict: 'fail', reason: null }, budget(1), budget(2), budget(3), budget(4)],
  }
  const PINNED: Readonly<Record<string, PinnedEntry>> = {
    // test-5-1, and with it level 5-1 "BORROWED TIME" (SAME_MAP): room 0 passes; rooms 1-3 are heavy (HEAVY below) and spend their
    // budget in the regular run; rooms 4-6 hold the timed door K at col 141, row 11. Cleared: the scripted clears, small and grown, in test-5-1-long.test.ts
    // ("the intended way of each of the seven rooms": "clears every room small and grown, and with
    // 0.6 s hesitation; frames from the Echo to its last use are within 180") and test-5-1-lamp.test.ts
    // ("3: never stuck: without a ghost and with every gate shut, he gets back to the lamp (small and
    // grown)"). Ghost needed: not proven for these seven rooms.
    'test-5-1': {
      verdict: 'inconclusive',
      reason: FULL ? timedDoor(141, 11).reason : budget(1).reason,
      rooms: [PASS, heavy(1), heavy(2), heavy(3), timedDoor(141, 11), timedDoor(141, 11), timedDoor(141, 11)],
    },
    // test-5-2, and with it level 5-2 "MINUTE HAND" (SAME_MAP): room 0 passes, room 1 is heavy (HEAVY below); rooms 2-7 hold the cargo at col 93 — the check plays the
    // map without its moving cargo (and without its enemies), so the rooms whose standing places are the
    // containers and the lift cannot be asked about, never a silent pass. Cleared: the scripted clears in
    // test-5-2.slow.test.ts ("the intended way through MINUTE HAND": "clears both rooms in one script
    // with no death and no restart"). Ghost needed: its own no-ghost runs, e.g. "no way through without
    // the ghost: a jump from every place, at every speed, and 300 random runs".
    'test-5-2': {
      verdict: 'inconclusive',
      reason: FULL ? CARGO.reason : budget(1).reason,
      rooms: [PASS, heavy(1), CARGO, CARGO, CARGO, CARGO, CARGO, CARGO],
    },
    // test-5-3, and with it level 5-3 "THE PENDULUM" (SAME_MAP): room 0 passes; rooms 1-7 hold the timed door K at col
    // 43, row 47. Cleared: the scripted clear, small and grown, in test-5-3.slow.test.ts ("the intended
    // way through THE PENDULUM": "clears every room small and grown, with no death, and all eight in one
    // run"). Ghost needed: test-5-3-search, the ghost-inclusive shortcut hunt.
    'test-5-3': {
      verdict: 'inconclusive',
      reason: timedDoor(43, 47).reason,
      rooms: [
        PASS,
        timedDoor(43, 47),
        timedDoor(43, 47),
        timedDoor(43, 47),
        timedDoor(43, 47),
        timedDoor(43, 47),
        timedDoor(43, 47),
        timedDoor(43, 47),
      ],
    },
    // test-5-4 "THE ELEVENTH HOUR": no room can be asked. The windmill at col 15, row 36 and the eel's
    // water at col 151, row 24 are places to stand on or in that are not tiles. Room 3, the
    // stair without a lamp or a limit, is not asked. Cleared: the scripted clears in test-5-4.slow.test.ts ("the intended way through THE
    // ELEVENTH HOUR": "clears every room small and grown, with no death, and all six in one run"). Ghost
    // needed: test-5-4-shortcut.slow.test.ts, the ghost-inclusive shortcut sweep.
    'test-5-4': {
      verdict: 'inconclusive',
      reason: WINDMILL.reason,
      ids: [0, 1, 2, 4, 5, 6],
      rooms: [WINDMILL, EEL, WINDMILL, WINDMILL, EEL, EEL],
    },
    // The final boss, plain and finished (the plain map has sign tiles the finished one leaves out, so both are asked).
    'test-5-B': CLOCKMAKER,
    '5-B': CLOCKMAKER,
    // test-b-1 "B-1 THE BELL STAIR": every room, room 0 (step 1a) included, is over the default budget of
    // 15000 states on the built map (room 0 measured at 15000 states after about 95 s); the earlier
    // "room 0 passes" was the designer's paper run, not a run of this map. Rooms 1b to 6 are heavy
    // (HEAVY below) and pass at the full 4,000,000-state budget (ECHO_GATE_FULL=1); room 0 keeps the
    // default budget and stays inconclusive; the rooms' needs-an-Echo proofs are the no-Echo step
    // searches (test-b-1-no-echo-step-*.slow.test.ts), the Chaser lanes (test-b-1-chaser.slow.test.ts)
    // and the never-stuck witness (test-b-1-never-stuck.slow.test.ts).
    'test-b-1': {
      verdict: 'inconclusive',
      reason: budget(0).reason,
      ids: [0, 1, 2, 3, 4, 5, 6],
      rooms: [budget(0), heavy(1), heavy(2), heavy(3), heavy(4), heavy(5), heavy(6)],
    },
    // test-echo-rooms: its two limited rooms pass; the third (echoes: null) gives no Echo and is not asked.
    'test-echo-rooms': { verdict: 'pass', reason: null, rooms: [PASS, PASS] },
  }

  // Maps that stand in the game twice, as a level and as its test room. The check runs once for both,
  // so this must stay true: when a level's rows or rules move away from its test room, this turns red
  // and the pair has to be taken out of SAME_MAP, so that both are asked.
  const SAME_MAP: Readonly<Record<string, string>> = { '5-1': 'test-5-1', '5-2': 'test-5-2', '5-3': 'test-5-3', '5-4': 'test-5-4', 'B-1': 'test-b-1' }

  it('a level checked through its test room has exactly that room\'s map and rules', () => {
    for (const [level, testRoom] of Object.entries(SAME_MAP)) {
      const a = LEVEL_CATALOGUE.find((entry) => entry.id === level)
      const b = TEST_ROOMS.find((entry) => entry.id === testRoom)
      expect(a, level).toBeDefined()
      expect(b, testRoom).toBeDefined()
      expect(a!.rows, `${level} rows`).toEqual(b!.rows)
      expect(simRulesFor(level), `${level} rules`).toEqual(simRulesFor(testRoom))
    }
  })

  it('runs the check over every level and test room that declares echoRooms', () => {
    const declaring = [
      ...LEVEL_CATALOGUE.filter((level) => level.echoRooms !== undefined).map((level) => ({ id: level.id, rows: level.rows })),
      ...TEST_ROOMS.filter((room) => room.echoRooms !== undefined).map((room) => ({ id: room.id, rows: room.rows })),
    ]
    expect(declaring.map((entry) => entry.id)).toContain('test-echo-rooms')
    // Every pair's test room must itself be asked, or skipping the level would skip the map.
    for (const testRoom of Object.values(SAME_MAP)) expect(declaring.map((entry) => entry.id)).toContain(testRoom)
    // Every entry is asked before anything is asserted: every failure is collected and reported at the
    // end, so one run tells the whole story instead of stopping at the first entry.
    const failures: string[] = []
    const outcomes: string[] = []
    for (const entry of declaring) {
      if (SAME_MAP[entry.id] !== undefined) {
        outcomes.push(`${entry.id}: the same map and rules as ${SAME_MAP[entry.id]}, asked there`)
        continue
      }
      const report = checkEchoRooms({ rows: entry.rows, rules: simRulesFor(entry.id) as ProfileRules }, fullOptions(entry.id))
      outcomes.push(`${entry.id}: ${report.verdict}${report.reason !== null ? ` — ${report.reason}` : ''}`)
      // Compare the level's result and every room's verdict and reason with the pinned table; an entry
      // with no pinned result fails loudly.
      const pinned = PINNED[entry.id]
      if (pinned === undefined) {
        failures.push(`${entry.id}: no pinned result in the gate (got ${report.verdict}: ${report.reason ?? ''})`)
        continue
      }
      if (report.verdict !== pinned.verdict) {
        failures.push(`${entry.id}: expected ${pinned.verdict}, got ${report.verdict}: ${report.reason ?? ''}`)
      }
      if (report.reason !== pinned.reason) {
        failures.push(`${entry.id}: expected reason ${pinned.reason ?? 'null'}, got ${report.reason ?? 'null'}`)
      }
      if (report.rooms.length !== pinned.rooms.length) {
        failures.push(`${entry.id}: expected ${pinned.rooms.length} rooms, got ${report.rooms.length}`)
      }
      for (let i = 0; i < Math.min(report.rooms.length, pinned.rooms.length); i++) {
        const room = report.rooms[i]!
        const want = pinned.rooms[i]!
        const id = pinned.ids?.[i] ?? i
        if (room.room !== id) failures.push(`${entry.id}: room at index ${i} is room ${room.room}, expected ${id}`)
        if (room.verdict !== want.verdict) {
          failures.push(`${entry.id} room ${i}: expected ${want.verdict}, got ${room.verdict}: ${room.reason ?? ''}`)
        }
        if (room.reason !== want.reason) {
          failures.push(`${entry.id} room ${i}: expected reason ${want.reason ?? 'null'}, got ${room.reason ?? 'null'}`)
        }
      }
    }
    // eslint-disable-next-line no-console
    console.log(`echo-room gate outcomes:\n${outcomes.join('\n')}`)
    expect(failures, failures.join('\n')).toEqual([])
    // The per-room state budget keeps each level well under five minutes, and a map that stands in the
    // game twice is asked once (SAME_MAP): the regular run takes about 3 minutes, the full one (FULL) 77.
  }, FULL ? 10_800_000 : 1_800_000)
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
