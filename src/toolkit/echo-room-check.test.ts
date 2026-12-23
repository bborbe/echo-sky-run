import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { findTestRoom } from '../levels/test-rooms.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { createSim } from '../game/sim.ts'
import type { EchoRoomRule } from '../game/echo-rooms.ts'
import { cloneSim, stateKey } from './reachability.ts'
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
  })

  it('fails when a won place cannot reach the exit without an Echo', () => {
    // The won box covers the sealed near pocket instead of the exit side.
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

  it('reports "no answer within the limit" as inconclusive, never as a pass', () => {
    const meta = findTestRoom('test-echo-rooms')!
    const report = checkEchoRooms(
      { rows: meta.rows, rules: simRulesFor('test-echo-rooms') as ProfileRules },
      { caps: { maxStates: 200, maxFrames: 200 } },
    )
    // Room 0's whole room is won and its exit is reachable; room 1's far side is won, but the near
    // side's no-Echo answer is not settled within the cap.
    expect(report.rooms[0]!.verdict).toBe('pass')
    expect(report.rooms[1]!.verdict).toBe('inconclusive')
    expect(report.verdict).toBe('inconclusive')
    expect(report.reason).toMatch(/^no answer within the limit:/)
    expect(report.rooms[1]!.spots.some((s) => !s.won && s.verdict === 'inconclusive')).toBe(true)
  })
})
